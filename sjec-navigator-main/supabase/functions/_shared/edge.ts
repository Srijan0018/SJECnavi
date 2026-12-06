const encoder = new TextEncoder();

export function allowedOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return origin && allowed.includes(origin) ? origin : null;
}

export function corsHeaders(origin: string): HeadersInit {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(body: unknown, status: number, origin?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...(origin ? corsHeaders(origin) : {}),
    },
  });
}

export function adminHeaders(prefer = 'return=representation'): HeadersInit {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) throw new Error('Supabase service role key is not configured');
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: prefer,
  };
}

export async function databaseRequest(path: string, init: RequestInit = {}): Promise<any> {
  const url = Deno.env.get('SUPABASE_URL');
  if (!url) throw new Error('Supabase URL is not configured');
  const headers = new Headers(adminHeaders());
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers,
  });
  const text = await response.text();
  if (!response.ok) {
    console.error('Supabase request failed', response.status);
    throw new Error('Database operation failed');
  }
  return text ? JSON.parse(text) : null;
}

export async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function constantTimeEqual(left: string, right: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(left) || !/^[0-9a-f]{64}$/i.test(right)) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.toLowerCase().charCodeAt(index) ^ right.toLowerCase().charCodeAt(index);
  }
  return difference === 0;
}

export async function enforceRateLimit(request: Request): Promise<boolean> {
  const secret = Deno.env.get('ORDER_RATE_LIMIT_SECRET');
  if (!secret) throw new Error('Order rate limit secret is not configured');
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const address = request.headers.get('x-real-ip') || forwarded.split(',')[0].trim();
  if (!address) throw new Error('Client address is unavailable for rate limiting');
  const clientKey = await hmacHex(secret, address);
  return await databaseRequest('rpc/consume_order_rate_limit', {
    method: 'POST',
    body: JSON.stringify({
      p_client_key: clientKey,
      p_limit: 5,
      p_window_seconds: 3600,
    }),
  }) === true;
}

export function razorpayAuth(): string {
  const key = Deno.env.get('RAZORPAY_KEY_ID');
  const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!key || !secret) throw new Error('Razorpay credentials are not configured');
  return `Basic ${btoa(`${key}:${secret}`)}`;
}
