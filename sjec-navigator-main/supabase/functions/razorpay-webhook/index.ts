import {
  constantTimeEqual,
  databaseRequest,
  hmacHex,
  jsonResponse,
} from '../_shared/edge.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  try {
    const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
    const suppliedSignature = request.headers.get('x-razorpay-signature') || '';
    if (!secret) throw new Error('Razorpay webhook secret is not configured');
    const payload = await request.text();
    const expected = await hmacHex(secret, payload);
    if (!constantTimeEqual(expected, suppliedSignature)) {
      return jsonResponse({ error: 'Invalid webhook signature' }, 401);
    }

    const event = JSON.parse(payload);
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const payment = event.payload?.payment?.entity;
      const paidOrder = event.payload?.order?.entity;
      const razorpayOrderId = payment?.order_id || paidOrder?.id;
      if (typeof razorpayOrderId !== 'string') return jsonResponse({ received: true }, 200);
      const matches = await databaseRequest(
        `orders?select=id,amount_paise,currency,status&razorpay_order_id=eq.${encodeURIComponent(razorpayOrderId)}`,
      );
      const order = matches?.[0];
      if (!order) return jsonResponse({ received: true }, 200);
      const amount = payment?.amount ?? paidOrder?.amount_paid;
      const currency = payment?.currency ?? paidOrder?.currency;
      if (amount !== order.amount_paise || currency !== order.currency) {
        console.error('Razorpay webhook amount does not match order', order.id);
        return jsonResponse({ error: 'Payment does not match order' }, 400);
      }
      if (order.status !== 'paid') {
        await databaseRequest(`orders?id=eq.${order.id}&status=eq.pending_payment`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'paid',
            razorpay_payment_id: payment?.id || null,
            updated_at: new Date().toISOString(),
          }),
        });
      }
    }
    return jsonResponse({ received: true }, 200);
  } catch (error) {
    console.error('Razorpay webhook processing failed', error);
    return jsonResponse({ error: 'Webhook processing failed' }, 500);
  }
});
