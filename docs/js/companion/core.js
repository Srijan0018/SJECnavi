/*
 * Framework core for the AI Companion: no DOM, no browser APIs except fetch, so it is unit-testable.
 *
 *   const session = createSession({ endpoint, headers, getContext });
 *   const reply = await session.send('Where is the canteen?', { language: 'en', onText: (so_far) => ... });
 *
 * The session keeps the conversation, sends only the last few turns, and turns every failure into a short
 * error code the UI can translate: not_configured | network | rate_limited | busy | upstream | blocked | too_long | aborted
 */
import { LIMITS, createSseParser } from '../../supabase/functions/_shared/companion-rules.js';

const MAP_TAG = /\[\[map:([A-Za-z0-9_.@~\-]{1,60})\]\]/g;
const SRC_TAG = /\[\[src:([Ss0-9,\s]{1,40})\]\]/g;

/**
 * Removes the machine tags from model text and returns what they said:
 *   [[map:ID]]  places to show on the map      [[src:S1,S3]]  records the answer used
 *   [[unknown]] the records did not have it    [[offtopic]]   the question was not about SJEC
 * A half-written tag at the end (while streaming) is hidden too.
 */
export function parseReply(text) {
  const ids = [];
  const sources = [];
  let clean = text.replace(MAP_TAG, (_, id) => { if (!ids.includes(id)) ids.push(id); return ''; });
  clean = clean.replace(SRC_TAG, (_, list) => {
    for (const part of list.split(',')) { const n = Number(part.replace(/\D/g, '')); if (n > 0 && !sources.includes(n)) sources.push(n); }
    return '';
  });
  const unknown = /\[\[unknown\]\]/.test(clean);
  const offtopic = /\[\[offtopic\]\]/.test(clean);
  const unclear = /\[\[unclear\]\]/.test(clean);
  clean = clean.replace(/\[\[(unknown|offtopic|unclear)\]\]/g, '');
  clean = clean.replace(/\[\[?[a-z]*:?[A-Za-z0-9_.@~,\s\-]*\]?$/, '');
  return { text: tidyReply(clean), ids, sources, unknown, offtopic, unclear };
}

/**
 * Last line of defence for answer layout: drops a line or bullet that was already said, headings left with nothing under
 * them, and runs of blank lines. Code blocks are left exactly as written.
 */
export function tidyReply(text) {
  const key = (line) => line.toLowerCase().replace(/[*_`#>\-\s.,;:!?'"“”‘’()]+/g, ' ').trim();
  const out = [], seen = new Set();
  let inCode = false;
  for (const raw of String(text).replace(/[ \t]+$/gm, '').split('\n')) {
    if (/^\s*```/.test(raw)) { inCode = !inCode; out.push(raw); continue; }
    if (inCode) { out.push(raw); continue; }
    const k = key(raw);
    if (k.length > 8 && seen.has(k)) continue;           // the same sentence, bullet or step again
    if (k.length > 8) seen.add(k);
    out.push(raw);
  }
  // a bold heading line with no bullets or text under it before the next heading or the end
  const lines = out.filter((line, i) => {
    if (!/^\s*\*\*[^*]+\*\*:?\s*$/.test(line)) return true;
    for (let j = i + 1; j < out.length; j++) { if (!out[j].trim()) continue; return !/^\s*\*\*[^*]+\*\*:?\s*$/.test(out[j]); }
    return false;
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Same as parseReply, for callers that only need the visible text and map ids. */
export function stripMapTags(text) {
  const { text: clean, ids } = parseReply(text);
  return { text: clean, ids };
}

/** Splits streamed text into complete sentences (for speaking while the rest is still arriving). */
export function takeSentences(buffer, final = false) {
  const sentences = [];
  let rest = buffer;
  for (;;) {
    const match = /^([\s\S]*?[.!?।॥])(\s+|$)/.exec(rest);
    if (!match || (!final && match[0].length === rest.length && !/\s$/.test(rest))) break;
    sentences.push(match[1].trim());
    rest = rest.slice(match[0].length);
    if (!rest) break;
  }
  if (final && rest.trim()) { sentences.push(rest.trim()); rest = ''; }
  return { sentences: sentences.filter(Boolean), rest };
}

/** Makes text pleasant to hear: drops markdown marks, links and emoji. */
export function speakable(text) {
  return text
    .replace(/\[\[[^\]]*\]\]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STATUS_TO_CODE = { 400: 'bad_request', 403: 'not_configured', 404: 'not_configured', 413: 'too_long', 429: 'rate_limited', 503: 'busy' };

const OFFLINE_CODES = new Set(['not_configured', 'network', 'busy', 'rate_limited', 'upstream']);

/**
 * plan({ question, history, language }) decides what to do with a question (see brain.js):
 *   { action: 'local', text }                         answer without calling the model (refusals, greetings)
 *   { action: 'answer', context, docs, refuseText }   send `context` (numbered records) to the model
 * offlineAnswer(plan) may return { text, docs } to answer from the best record when the model is unreachable.
 * Without `plan`, getContext(question, language) is used and every question goes to the model.
 */
export function createSession({ endpoint, headers = {}, mode = 'chat', getContext = async () => '', plan = null, offlineAnswer = null, silenceMs = 20_000, fetchImpl = (...args) => fetch(...args) } = {}) {
  let history = [];
  let controller = null;

  const fail = (code) => Object.assign(new Error(code), { code });

  return {
    get configured() { return Boolean(endpoint); },
    get messages() { return history.slice(); },
    reset() { this.abort(); history = []; },
    abort() { if (controller) controller.abort(); },

    async send(question, { language = 'en', onText = () => {} } = {}) {
      const text = String(question || '').trim();
      if (!text) throw fail('empty');
      if (text.length > LIMITS.maxMessageChars) throw fail('too_long');

      const turns = [...history, { role: 'user', text }].slice(-(LIMITS.maxMessages - 1));
      while (turns.length && turns[0].role !== 'user') turns.shift();
      let planned;
      try {
        planned = plan
          ? await plan({ question: text, history, language })
          : { action: 'answer', context: await getContext(text, language), docs: [] };
      } catch { planned = { action: 'answer', context: '', docs: [] }; }

      if (planned.action === 'local') {
        onText(planned.text);
        return { text: planned.text, ids: [], sources: [], local: true, kind: planned.kind, suggestions: Boolean(planned.suggestions) };
      }
      const sourcesOf = (numbers) => numbers.map((n) => planned.docs?.[n - 1]).filter(Boolean)
        .map((doc) => ({ title: doc.title, label: doc.source?.label || '', url: doc.source?.url || '', kind: doc.kind }));
      const answerOffline = (why = 'upstream') => {
        const local = offlineAnswer && offlineAnswer(planned);
        if (!local) return null;
        onText(local.text);
        return { text: local.text, ids: local.docs.flatMap((d) => d.places || []).slice(0, 2), sources: sourcesOf([1]), offline: why, unknown: false };
      };
      const context = planned.context || '';
      if (!endpoint) {
        const local = answerOffline('not_configured');
        if (local) return local;
        throw fail('not_configured');
      }

      this.abort();
      controller = new AbortController();
      const { signal } = controller, own = controller;
      // Give up when nothing arrives for a while, so "Thinking…" can never hang.
      let timedOut = false, timer;
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; own.abort(); }, silenceMs); };
      arm();
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(mode === 'chat' ? { language, messages: turns, context } : { language, messages: turns, context, mode }),
          signal,
        });
      } catch (error) {
        clearTimeout(timer);
        if (timedOut) { const local = answerOffline('upstream'); if (local) return local; throw fail('upstream'); }
        if (!(error && error.name === 'AbortError')) { const local = answerOffline('network'); if (local) return local; }
        throw fail(error && error.name === 'AbortError' ? 'aborted' : 'network');
      }
      if (!response.ok) {
        clearTimeout(timer);
        let code = STATUS_TO_CODE[response.status] || 'upstream';
        try { const body = await response.json(); if (body && typeof body.error === 'string') code = ({ busy: 'busy', rate_limited: 'rate_limited', not_configured: 'not_configured', too_long: 'too_long' })[body.error] || code; } catch { /* keep status code */ }
        if (OFFLINE_CODES.has(code)) { const local = answerOffline(code); if (local) return local; }
        throw fail(code);
      }

      let answer = '';
      let streamError = null;
      const parser = createSseParser((data) => {
        let event;
        try { event = JSON.parse(data); } catch { return; }
        if (typeof event.text === 'string') { answer += event.text; onText(answer); }
        else if (event.error) streamError = event.error;
      });
      try {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          arm();
          parser.feed(decoder.decode(value, { stream: true }));
        }
        parser.flush();
      } catch (error) {
        if (timedOut) { const local = answerOffline('upstream'); if (local) return local; throw fail('upstream'); }
        throw fail(error && error.name === 'AbortError' ? 'aborted' : 'network');
      } finally { clearTimeout(timer); }
      if (!answer.trim() && streamError !== 'blocked') { const local = answerOffline('upstream'); if (local) return local; }
      if (!answer.trim()) throw fail(streamError === 'blocked' ? 'blocked' : 'upstream');
      // the model's stream broke part-way: a cut-off answer is worse than none, so report it and let the caller retry
      if (streamError === 'upstream') { const local = answerOffline('upstream'); if (local) return local; throw fail('upstream'); }

      const parsed = parseReply(answer);
      if (parsed.offtopic) {
        // The model judged the question off-topic. Show the fixed refusal, and keep the question out of the conversation.
        const text = planned.refuseText || parsed.text || '';
        return { text, ids: [], sources: [], local: true, kind: 'refuse', suggestions: true };
      }
      if (parsed.unclear) return { text: '', ids: [], sources: [], unknown: false, unclear: true };   // a message nobody understood is not kept in the conversation
      history = [...turns, { role: 'assistant', text: answer }].slice(-LIMITS.maxMessages);
      return {
        text: parsed.text,
        ids: parsed.ids,
        sources: parsed.unknown ? [] : sourcesOf(parsed.sources),
        unknown: parsed.unknown,
      };
    },
  };
}
