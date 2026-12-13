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

/** Removes [[map:ID]] tags from model text. A half-written tag at the end (while streaming) is hidden too. */
export function stripMapTags(text) {
  const ids = [];
  let clean = text.replace(MAP_TAG, (_, id) => { if (!ids.includes(id)) ids.push(id); return ''; });
  clean = clean.replace(/\[\[?[a-z]*:?[A-Za-z0-9_.@~\-]*\]?$/, '');
  return { text: clean.replace(/[ \t]+$/gm, '').trim(), ids };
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
    .replace(/\[\[map:[^\]]*\]\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STATUS_TO_CODE = { 400: 'bad_request', 403: 'not_configured', 404: 'not_configured', 413: 'too_long', 429: 'rate_limited', 503: 'busy' };

export function createSession({ endpoint, headers = {}, getContext = async () => '', fetchImpl = (...args) => fetch(...args) } = {}) {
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
      if (!endpoint) throw fail('not_configured');

      const turns = [...history, { role: 'user', text }].slice(-(LIMITS.maxMessages - 1));
      while (turns.length && turns[0].role !== 'user') turns.shift();
      let context = '';
      try { context = await getContext(text, language); } catch { /* answer without campus context rather than fail */ }

      this.abort();
      controller = new AbortController();
      const signal = controller.signal;
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ language, messages: turns, context }),
          signal,
        });
      } catch (error) {
        throw fail(error && error.name === 'AbortError' ? 'aborted' : 'network');
      }
      if (!response.ok) {
        let code = STATUS_TO_CODE[response.status] || 'upstream';
        try { const body = await response.json(); if (body && typeof body.error === 'string') code = ({ busy: 'busy', rate_limited: 'rate_limited', not_configured: 'not_configured', too_long: 'too_long' })[body.error] || code; } catch { /* keep status code */ }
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
          parser.feed(decoder.decode(value, { stream: true }));
        }
        parser.flush();
      } catch (error) {
        throw fail(error && error.name === 'AbortError' ? 'aborted' : 'network');
      }
      if (!answer.trim()) throw fail(streamError === 'blocked' ? 'blocked' : 'upstream');

      history = [...turns, { role: 'assistant', text: answer }].slice(-LIMITS.maxMessages);
      return stripMapTags(answer);
    },
  };
}
