/*
 * Request handler for the AI Companion. Web-standard Request/Response, so it runs unchanged in Deno
 * (supabase/functions/companion-chat) and in Node (tools/companion-dev-server.mjs).
 *
 * The browser never sees the Gemini key. It sends { language, messages, context } and gets back a simple
 * event stream:  data: {"text":"..."}  ...  data: {"done":true}   (or data: {"error":"code"}).
 */
import {
  DEFAULT_MODEL, DEFAULT_TTS_MODELS, LIMITS, buildGeminiBody, buildTtsBody, createSseParser, extractAudio, extractText, isSafeModelName, validateRequest, validateTtsRequest,
} from './companion-rules.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
// Tried in order after the configured model. Aliases track whichever model Google currently serves.
const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest'];
const FIRST_BYTE_MS = 12000;
const VOICE_FIRST_BYTE_MS = 7000;   // someone is waiting on a call: move on to the next model sooner
const TTS_TIMEOUT_MS = 15000;

function corsHeaders(origin) {
  return origin ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  } : {};
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders(origin) },
  });
}

/** Tries each model in turn until one starts answering. The log names the model and status of every failure. */
async function askGemini(value, { apiKey, models, today, fetchImpl, signal }) {
  let busy = false;
  for (const model of models) {
    for (const withThinking of [true, false]) {
      const attempt = new AbortController();
      const stop = () => attempt.abort();
      const timer = setTimeout(stop, LIMITS.attemptMs);      // only until the reply starts; a running stream is not cut
      signal?.addEventListener('abort', stop);
      let response;
      try {
        response = await fetchImpl(`${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(buildGeminiBody(value, today, model, withThinking)),
          signal: attempt.signal,
        });
      } catch (error) {
        console.error('Gemini request failed', model, error && error.name);
        if (signal?.aborted) return { ok: false, busy: false };
        break;
      } finally { clearTimeout(timer); }
      if (response.ok && response.body) return { ok: true, response };
      console.error('Gemini returned', response.status, model);
      busy = response.status === 429;
      if (response.status === 401 || response.status === 403) return { ok: false, busy: false };   // the key itself: other models will not help
      if (response.status !== 400) break;                    // 400: this model may not accept the thinking setting, so ask once without it
    }
  }
  return { ok: false, busy };
}

const sse = (payload) => `data: ${JSON.stringify(payload)}\n\n`;

/**
 * @param {Request} request
 * @param {{ origin: string|null, getEnv: (name: string) => string|undefined, fetchImpl?: typeof fetch,
 *           limiter: { check(key: string): boolean }, clientKey: string, now?: Date }} options
 */
export async function handleCompanion(request, { origin, getEnv, fetchImpl = fetch, limiter, ttsLimiter = null, clientKey, now = new Date() }) {
  if (request.method === 'OPTIONS') {
    return origin ? new Response('ok', { headers: corsHeaders(origin) }) : json({ error: 'origin_not_allowed' }, 403);
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin);
  if (!origin) return json({ error: 'origin_not_allowed' }, 403);

  const raw = await request.text();
  if (raw.length > LIMITS.maxBodyChars) return json({ error: 'too_large' }, 413, origin);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'bad_request', message: 'Request must be valid JSON.' }, 400, origin); }
  if (body && typeof body === 'object' && body.mode === 'tts') return handleTts(body, { origin, getEnv, fetchImpl, limiter: ttsLimiter || limiter, clientKey });
  const checked = validateRequest(body);
  if (!checked.ok) return json({ error: checked.code || 'bad_request', message: checked.error }, 400, origin);

  if (!limiter.check(clientKey)) return json({ error: 'rate_limited' }, 429, origin);

  const apiKey = getEnv('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'not_configured' }, 503, origin);
  const configured = getEnv('GEMINI_MODEL');
  const model = isSafeModelName(configured) ? configured : DEFAULT_MODEL;

  // Google retires and renames models, and the older ones answer 404 ("no longer available") or stall. Try the
  // configured model first, then the aliases that always point at a live one. 401/403 means the key itself is
  // wrong, so another model will not help.
  const queue = [...new Set([model, ...FALLBACK_MODELS])].map((name) => ({ name, thinkingOff: true }));
  let upstream = null;
  let lastStatus = 0;
  while (queue.length && !upstream) {
    const attempt = queue.shift();
    const geminiBody = buildGeminiBody(checked.value, now.toISOString().slice(0, 10));
    if (!attempt.thinkingOff) delete geminiBody.generationConfig.thinkingConfig;
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (request.signal) request.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, checked.value.mode === 'voice' ? VOICE_FIRST_BYTE_MS : FIRST_BYTE_MS);
    try {
      const res = await fetchImpl(`${GEMINI_BASE}/${attempt.name}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(geminiBody),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok && res.body) { upstream = res; break; }
      lastStatus = res.status;
      console.error('Gemini returned', res.status, 'for', attempt.name);
      try { await res.body?.cancel(); } catch { /* ignore */ }
      if (res.status === 401 || res.status === 403) break;
      // Some newer models refuse thinkingBudget 0: retry the same model once without it.
      if (res.status === 400 && attempt.thinkingOff) queue.unshift({ name: attempt.name, thinkingOff: false });
    } catch (error) {
      clearTimeout(timer);
      lastStatus = 0;
      console.error('Gemini request failed for', attempt.name, error && error.name);
    } finally {
      if (request.signal) request.signal.removeEventListener('abort', abort);
    }
  }
  if (!upstream) {
    const busy = lastStatus === 429;
    return json({ error: busy ? 'busy' : 'upstream', upstreamStatus: lastStatus }, busy ? 503 : 502, origin);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const stream = new ReadableStream({
    async start(controller) {
      let sentText = false;
      const parser = createSseParser((data) => {
        let chunk;
        try { chunk = JSON.parse(data); } catch { return; }
        const { text, blocked } = extractText(chunk);
        if (text) { sentText = true; controller.enqueue(encoder.encode(sse({ text }))); }
        else if (blocked) controller.enqueue(encoder.encode(sse({ error: 'blocked' })));
      });
      try {
        const reader = upstream.response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parser.feed(decoder.decode(value, { stream: true }));
        }
        parser.flush();
        if (!sentText) controller.enqueue(encoder.encode(sse({ error: 'empty' })));
        controller.enqueue(encoder.encode(sse({ done: true })));
      } catch (error) {
        console.error('Gemini stream failed', error && error.name);
        controller.enqueue(encoder.encode(sse({ error: 'upstream' })));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      ...corsHeaders(origin),
    },
  });
}

/** Reads one short reply out loud with Gemini TTS, for devices that have no voice for the language. */
async function handleTts(body, { origin, getEnv, fetchImpl, limiter, clientKey }) {
  const checked = validateTtsRequest(body);
  if (!checked.ok) return json({ error: checked.code || 'bad_request', message: checked.error }, 400, origin);
  if (!limiter.check(`tts:${clientKey}`)) return json({ error: 'rate_limited' }, 429, origin);
  const apiKey = getEnv('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'not_configured' }, 503, origin);
  const configured = getEnv('GEMINI_TTS_MODEL');
  const models = [...new Set([isSafeModelName(configured) ? configured : null, ...DEFAULT_TTS_MODELS].filter(Boolean))];
  let lastStatus = 0;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
    try {
      const res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(buildTtsBody(model, checked.value.text)),
        signal: controller.signal,
      });
      clearTimeout(timer);
      lastStatus = res.status;
      if (res.ok) {
        const audio = extractAudio(await res.json());
        if (audio) return json({ audio: audio.data, mime: audio.mime }, 200, origin);
        continue;
      }
      console.error('Gemini TTS returned', res.status, 'for', model);
      if (res.status === 401 || res.status === 403 || res.status === 429) break;
    } catch (error) {
      clearTimeout(timer);
      console.error('Gemini TTS failed for', model, error && error.name);
    }
  }
  return json({ error: lastStatus === 429 ? 'busy' : 'upstream', upstreamStatus: lastStatus }, lastStatus === 429 ? 503 : 502, origin);
}
