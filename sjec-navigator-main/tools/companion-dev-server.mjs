#!/usr/bin/env node
/*
 * Local stand-in for the companion-chat Supabase function, for development.
 *
 *   GEMINI_API_KEY=... node tools/companion-dev-server.mjs        real Gemini (key stays in your terminal)
 *   node tools/companion-dev-server.mjs --mock                    canned replies, no key, no network
 *
 * Then put   VITE_COMPANION_ENDPOINT=http://127.0.0.1:8787/chat   in .env and run `npm run dev`.
 */
import { createServer } from 'node:http';
import { handleCompanion } from '../supabase/functions/_shared/companion-handler.js';
import { createRateLimiter } from '../supabase/functions/_shared/companion-rules.js';

const mock = process.argv.includes('--mock');
const port = Number(process.env.PORT || 8787);
const limiter = createRateLimiter({ limit: 200 });
const env = { ...process.env };
if (mock) env.GEMINI_API_KEY = 'mock-key';

const REPLIES = {
  en: ['The canteen is near the main academic blocks. I can show you the route on the map. ', 'Its food prices are estimates, so please confirm at the counter.'],
  hi: ['कैंटीन मुख्य शैक्षणिक ब्लॉकों के पास है। मैं आपको मैप पर रास्ता दिखा सकता हूँ। ', 'खाने की कीमतें अनुमानित हैं, इसलिए काउंटर पर पुष्टि कर लें।'],
  kn: ['ಕ್ಯಾಂಟೀನ್ ಮುಖ್ಯ ಶೈಕ್ಷಣಿಕ ಕಟ್ಟಡಗಳ ಹತ್ತಿರ ಇದೆ. ನಾನು ನಕ್ಷೆಯಲ್ಲಿ ದಾರಿ ತೋರಿಸಬಲ್ಲೆ. ', 'ಆಹಾರದ ಬೆಲೆಗಳು ಅಂದಾಜು, ಆದ್ದರಿಂದ ಕೌಂಟರ್‌ನಲ್ಲಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.'],
};

// A fake Gemini that streams Server-Sent Events in Gemini's response shape.
function mockGemini(_url, init) {
  const body = JSON.parse(init.body);
  const system = body.systemInstruction.parts[0].text;
  const language = (system.match(/reply in (English|Hindi|Kannada)/) || [])[1] || 'English';
  const key = language === 'Hindi' ? 'hi' : language === 'Kannada' ? 'kn' : 'en';
  const last = body.contents[body.contents.length - 1].parts[0].text.toLowerCase();
  const mapTag = /canteen|कैंटीन|ಕ್ಯಾಂಟೀನ್/.test(last) ? ' [[map:CANTEENMAIN-ENT]]' : '';
  const words = (REPLIES[key].join('') + mapTag).split(/(?<=\s)/);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < words.length; i += 3) {
        await new Promise((resolve) => setTimeout(resolve, 70));
        const text = words.slice(i, i + 3).join('');
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] })}\r\n\r\n`));
      }
      controller.close();
    },
  });
  return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
}

createServer(async (req, res) => {
  const origin = req.headers.origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin) ? req.headers.origin : null;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const response = await handleCompanion(request, {
    origin, getEnv: (name) => env[name], limiter, clientKey: req.socket.remoteAddress || 'local',
    fetchImpl: mock ? mockGemini : fetch,
  });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) return res.end();
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(value);
  }
  res.end();
}).listen(port, '127.0.0.1', () => {
  console.log(`companion dev server on http://127.0.0.1:${port}/chat  (${mock ? 'MOCK replies' : env.GEMINI_API_KEY ? 'real Gemini' : 'no GEMINI_API_KEY set: requests will answer not_configured'})`);
});
