/*
 * Request handler for the AI Companion. Web-standard Request/Response, so it runs unchanged in Deno
 * (supabase/functions/companion-chat) and in Node (tools/companion-dev-server.mjs).
 *
 * The browser never sees the Gemini key. It sends { language, messages, context } and gets back a simple
 * event stream:  data: {"text":"..."}  ...  data: {"done":true}   (or data: {"error":"code"}).
 */
import {
  DEFAULT_MODEL, LIMITS, OFF_SCOPE_REPLY, buildGeminiBody, createSseParser, extractText, hasRecords, isSafeModelName, validateRequest,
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
  const configured = getEnv('GEMINI_MODEL');
  const model = isSafeModelName(configured) ? configured : DEFAULT_MODEL;

  let upstream;
  try {
    upstream = await fetchImpl(`${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(buildGeminiBody(checked.value, now.toISOString().slice(0, 10))),
      signal: request.signal,
    });
  } catch (error) {
    console.error('Gemini request failed', error && error.name);
    return json({ error: 'upstream' }, 502, origin);
  }
  if (!upstream.ok || !upstream.body) {
    console.error('Gemini returned', upstream.status);
    return json({ error: upstream.status === 429 ? 'busy' : 'upstream' }, upstream.status === 429 ? 503 : 502, origin);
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
        const reader = upstream.body.getReader();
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
