/*
 * Request handler for the AI Companion. Web-standard Request/Response, so it runs unchanged in Deno
 * (supabase/functions/companion-chat) and in Node (tools/companion-dev-server.mjs).
 *
 * The browser never sees the Gemini key. It sends { language, messages, context } and gets back a simple
 * event stream:  data: {"text":"..."}  ...  data: {"done":true}   (or data: {"error":"code"}).
 */
import {
  LIMITS, OFF_SCOPE_REPLY, buildGeminiBody, createSseParser, extractText, hasRecords, modelOrder, validateRequest,
} from './companion-rules.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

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
export async function handleCompanion(request, { origin, getEnv, fetchImpl = fetch, limiter, clientKey, now = new Date() }) {
  if (request.method === 'OPTIONS') {
    return origin ? new Response('ok', { headers: corsHeaders(origin) }) : json({ error: 'origin_not_allowed' }, 403);
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin);
  if (!origin) return json({ error: 'origin_not_allowed' }, 403);

  const raw = await request.text();
  if (raw.length > LIMITS.maxBodyChars) return json({ error: 'too_large' }, 413, origin);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'bad_request', message: 'Request must be valid JSON.' }, 400, origin); }
  const checked = validateRequest(body);
  if (!checked.ok) return json({ error: checked.code || 'bad_request', message: checked.error }, 400, origin);

  if (!limiter.check(clientKey)) return json({ error: 'rate_limited' }, 429, origin);

  // No college records, no model call: this function only ever answers about SJEC.
  if (!hasRecords(checked.value.context)) {
    const reply = OFF_SCOPE_REPLY[checked.value.language] || OFF_SCOPE_REPLY.en;
    const text = `${sse({ text: reply })}${sse({ done: true, scope: 'refused' })}`;
    return new Response(text, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(origin) },
    });
  }

  const apiKey = getEnv('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'not_configured' }, 503, origin);
  const upstream = await askGemini(checked.value, { apiKey, models: modelOrder(getEnv('GEMINI_MODEL')), today: now.toISOString().slice(0, 10), fetchImpl, signal: request.signal });
  if (!upstream.ok) return json({ error: upstream.busy ? 'busy' : 'upstream' }, upstream.busy ? 503 : 502, origin);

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
