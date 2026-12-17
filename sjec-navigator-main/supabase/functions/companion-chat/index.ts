// AI Companion proxy. The Gemini API key lives only here, as a Supabase secret:
//   supabase secrets set GEMINI_API_KEY=... ALLOWED_ORIGINS=https://your-site.example
// Optional: GEMINI_MODEL (the default and the fallbacks are in ../_shared/companion-rules.js).
import { allowedOrigin, hmacHex } from '../_shared/edge.ts';
import { handleCompanion } from '../_shared/companion-handler.js';
import { LIMITS, createRateLimiter } from '../_shared/companion-rules.js';

const limiter = createRateLimiter();
const ttsLimiter = createRateLimiter({ limit: LIMITS.ttsRateLimit });

Deno.serve(async (request) => {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const address = request.headers.get('x-real-ip') || forwarded.split(',')[0].trim() || 'unknown';
  // Hash the address so raw IPs are never kept, even in memory.
  const clientKey = await hmacHex(Deno.env.get('ORDER_RATE_LIMIT_SECRET') || 'companion', address);
  return handleCompanion(request, {
    origin: allowedOrigin(request),
    getEnv: (name: string) => Deno.env.get(name),
    limiter,
    ttsLimiter,
    clientKey,
  });
});
