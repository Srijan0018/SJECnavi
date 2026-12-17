/*
 * The campus map's voice and chat assistant: the same Gemini proxy as the AI Companion (the key stays on the
 * server), asked in "voice" mode so answers are short, spoken-style and never repeat themselves.
 *
 *   const assistant = createMapAssistant({ endpoint, headers, brain, getMapContext });
 *   const { text, spoken, ids } = await assistant.ask('where is the library?', { language: 'en' });
 *   assistant.reset();   // start a new conversation
 *
 * The conversation (last turns) is kept here, so "and its timings?" or "take me there" continue the topic.
 * js/voice.js (a classic script) reaches this through window.SJECAssistant, and falls back to its own
 * keyword matcher when the assistant is not available.
 */
import { createSession, speakable } from './core.js';

const MAP_LINE_MAX = 170;

/** Keeps at most `maxSentences` sentences (and `maxChars`), so a long answer is still short out loud. */
export function shortSpoken(text, maxSentences = 2, maxChars = 260) {
  const plain = speakable(text);
  if (!plain) return '';
  const parts = plain.match(/[^.!?।॥]+[.!?।॥]+|[^.!?।॥]+$/g) || [plain];
  let out = '';
  for (const part of parts.slice(0, maxSentences)) {
    if (out && (out + part).length > maxChars) break;
    out += (out ? ' ' : '') + part.trim();
  }
  return out.length > maxChars ? `${out.slice(0, maxChars - 1).trimEnd()}…` : out;
}

/** Wraps raw 16-bit mono PCM in a WAV header so an <audio> element can play it. */
export function pcmToWav(bytes, sampleRate = 24000) {
  const header = new ArrayBuffer(44), v = new DataView(header);
  const str = (o, t) => { for (let i = 0; i < t.length; i += 1) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, bytes.length, true);
  return new Blob([header, bytes], { type: 'audio/wav' });
}

/** Said when the message could not be understood: this sentence and nothing else. */
export const NOT_UNDERSTOOD = {
  en: 'Sorry, I didn’t catch you.',
  hi: 'माफ़ कीजिए, मैं आपकी बात समझ नहीं पाया।',
  kn: 'ಕ್ಷಮಿಸಿ, ನನಗೆ ಕೇಳಿಸಲಿಲ್ಲ.',
  ml: 'ക്ഷമിക്കണം, എനിക്ക് മനസ്സിലായില്ല.',
};

export function createMapAssistant({ endpoint, headers = {}, brain = null, getMapContext = () => '', getHints = null, fetchImpl } = {}) {
  const mapLine = () => {
    let line = '';
    try { line = String(getMapContext() || '').replace(/\s+/g, ' ').trim(); } catch { line = ''; }
    return line ? `CURRENT MAP: ${line}`.slice(0, MAP_LINE_MAX) : '';
  };

  const plan = async (input) => {
    let planned;
    // The college records are in English. For another language, add the English names of the places mentioned (from
    // the map's own 4-language word list) so the right records are found; the model still sees the real question.
    const lastUser = [...(input.history || [])].reverse().find((m) => m.role === 'user');
    const hint = (text) => { try { return getHints && input.language !== 'en' && text ? String(getHints(text, input.language) || '') : ''; } catch { return ''; } };
    const searchText = [input.question, hint(input.question), lastUser ? hint(lastUser.text) : ''].filter(Boolean).join(' ');
    try { planned = brain ? await brain.plan({ ...input, question: searchText }) : { action: 'answer', context: '', docs: [] }; } catch { planned = { action: 'answer', context: '', docs: [] }; }
    // On a call, greetings and thanks go to the model too, so it can answer briefly instead of repeating a fixed reply.
    if (planned.action === 'local' && planned.kind !== 'refuse') planned = { action: 'answer', context: '', docs: [] };
    if (planned.action !== 'answer') return planned;
    if (planned.context) planned.context = planned.context.replace('if it is unclear, ask one short question', 'if it is unclear, reply with [[unclear]] only');
    const line = mapLine();
    if (!line) return planned;
    const context = planned.context || '';
    // right after the "RECORDS" heading, so it survives the server's length limit
    planned.context = /^RECORDS[^\n]*\n/.test(context) ? context.replace(/^(RECORDS[^\n]*\n)/, `$1${line}\n`) : `RECORDS\n${line}\n${context}`;
    return planned;
  };

  const session = createSession({ endpoint, headers, mode: 'voice', plan, ...(fetchImpl ? { fetchImpl } : {}) });

  // Spoken replies for devices that have no voice for the language: Gemini reads the reply, the same proxy.
  const doFetch = fetchImpl || ((...args) => fetch(...args));
  const speechCache = new Map();
  async function speech(text, language = 'en') {
    const clean = speakable(text).slice(0, 400);
    if (!endpoint || !clean) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
    const key = `${language}|${clean}`;
    if (speechCache.has(key)) return speechCache.get(key);
    const res = await doFetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ mode: 'tts', text: clean, language }) });
    if (!res.ok) throw Object.assign(new Error('tts_failed'), { code: 'tts_failed', status: res.status });
    const { audio, mime = 'audio/wav' } = await res.json();
    if (!audio) throw Object.assign(new Error('tts_failed'), { code: 'tts_failed' });
    const raw = Uint8Array.from(atob(audio), (ch) => ch.charCodeAt(0));
    const rate = Number((/rate=(\d+)/.exec(mime) || [])[1]) || 24000;
    const blob = /wav|mpeg|mp3|ogg/i.test(mime) ? new Blob([raw], { type: mime.split(';')[0] }) : pcmToWav(raw, rate);
    const url = URL.createObjectURL(blob);
    if (speechCache.size >= 20) { URL.revokeObjectURL(speechCache.values().next().value); speechCache.delete(speechCache.keys().next().value); }
    speechCache.set(key, url);
    return url;
  }

  return {
    get configured() { return Boolean(endpoint); },
    get turns() { return session.messages.length; },
    ready: () => (brain && brain.ready ? brain.ready().catch(() => {}) : Promise.resolve()),
    reset: () => session.reset(),
    /** Resolves with a playable audio URL for `text` in `language` (Gemini text-to-speech). */
    speech,
    abort: () => session.abort(),
    /** @returns {Promise<{text:string, spoken:string, ids:string[], unknown:boolean}>}; rejects with an Error whose .code says why. */
    async ask(question, { language = 'en', onText } = {}) {
      // Gemini now and then drops a request or a stream. Try once more before telling the person anything.
      let reply;
      try { reply = await session.send(question, { language, onText }); } catch (error) {
        if (!error || !['upstream', 'network'].includes(error.code)) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
        reply = await session.send(question, { language, onText });
      }
      if (reply.unclear) { const said = NOT_UNDERSTOOD[language] || NOT_UNDERSTOOD.en; return { text: said, spoken: said, ids: [], unknown: false, unclear: true }; }
      const text = String(reply.text || '').replace(/\*\*/g, '').trim();
      // A voice reply is one short paragraph. If the server sends the long chat layout (headings, bullets, room codes),
      // only its first paragraph, the direct answer, is shown and spoken.
      const paragraphs = text.split(/\n\s*\n/);
      let direct = paragraphs[0];
      if (/:\s*$/.test(direct) && paragraphs[1]) {   // "It opens at these times:" + a list: keep the first items
        const items = paragraphs[1].split('\n').map((line) => line.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean).slice(0, 3);
        direct = `${direct.replace(/:\s*$/, ': ')}${items.join('; ')}.`;
      }
      // no follow-up talk: a closing question ("Anything else?") after the answer is dropped
      const parts = direct.match(/[^.!?।॥]+[.!?।॥]+|[^.!?।॥]+$/g) || [direct];
      while (parts.length > 1 && /[?？]\s*$/.test(parts[parts.length - 1])) parts.pop();
      const spoken = shortSpoken(parts.join('').trim(), 3, 300);
      return { text: spoken || text, spoken, ids: reply.ids || [], unknown: Boolean(reply.unknown) };
    },
  };
}
