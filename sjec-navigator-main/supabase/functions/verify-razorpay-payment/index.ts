import {
  allowedOrigin,
  constantTimeEqual,
  databaseRequest,
  hmacHex,
  jsonResponse,
  razorpayAuth,
} from '../_shared/edge.ts';

Deno.serve(async (request) => {
  const origin = allowedOrigin(request);
  if (request.method === 'OPTIONS') {
    return origin
      ? new Response('ok', { headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Vary': 'Origin',
      } })
      : jsonResponse({ error: 'Origin is not allowed' }, 403);
  }
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin || undefined);
  if (!origin) return jsonResponse({ error: 'Origin is not allowed' }, 403);

  try {
    const rawBody = await request.text();
    if (rawBody.length > 8000) return jsonResponse({ error: 'Request is too large.' }, 413, origin);
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Request must contain valid JSON.' }, 400, origin);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Request must contain a JSON object.' }, 400, origin);
    }
    const orderId = typeof body.orderId === 'string' ? body.orderId : '';
    const razorpayOrderId = typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId : '';
    const paymentId = typeof body.razorpayPaymentId === 'string' ? body.razorpayPaymentId : '';
    const signature = typeof body.razorpaySignature === 'string' ? body.razorpaySignature : '';
    if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^order_[A-Za-z0-9]+$/.test(razorpayOrderId)
      || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[0-9a-f]{64}$/i.test(signature)) {
      return jsonResponse({ error: 'Payment verification details are invalid.' }, 400, origin);
    }

    const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!secret) throw new Error('Razorpay secret is not configured');
    const expected = await hmacHex(secret, `${razorpayOrderId}|${paymentId}`);
    if (!constantTimeEqual(expected, signature)) {
      return jsonResponse({ error: 'Payment signature could not be verified.' }, 400, origin);
    }

    const matches = await databaseRequest(
      `orders?select=id,amount_paise,currency,status,razorpay_order_id&id=eq.${orderId}&razorpay_order_id=eq.${encodeURIComponent(razorpayOrderId)}`,
    );
    const order = matches?.[0];
    if (!order) return jsonResponse({ error: 'Order not found.' }, 404, origin);
    if (order.status === 'paid') return jsonResponse({ orderId, status: 'paid' }, 200, origin);

    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: razorpayAuth() },
    });
    const payment = await response.json();
    if (!response.ok || payment.order_id !== razorpayOrderId
      || payment.amount !== order.amount_paise || payment.currency !== 'INR') {
      return jsonResponse({ error: 'Payment details do not match this order.' }, 400, origin);
    }
    if (payment.status !== 'captured') {
      return jsonResponse({ error: 'Payment is not captured yet. Please wait and retry verification.' }, 409, origin);
    }

    const updated = await databaseRequest(`orders?id=eq.${orderId}&status=eq.pending_payment`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'paid',
        razorpay_payment_id: paymentId,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!Array.isArray(updated) || updated.length !== 1) {
      const current = await databaseRequest(`orders?select=status&id=eq.${orderId}`);
      if (current?.[0]?.status !== 'paid') throw new Error('Order could not be marked paid');
    }
    return jsonResponse({ orderId, status: 'paid' }, 200, origin);
  } catch (error) {
    console.error('Payment verification failed', error);
    return jsonResponse({ error: 'Unable to verify payment. Contact the outlet before paying again.' }, 500, origin);
  }
});
