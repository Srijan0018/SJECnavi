import {
  allowedOrigin,
  databaseRequest,
  enforceRateLimit,
  jsonResponse,
  razorpayAuth,
} from '../_shared/edge.ts';

const idPattern = /^menu-\d+-\d+-\d+$/;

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
    if (rawBody.length > 16000) return jsonResponse({ error: 'Request is too large' }, 413, origin);
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Request must contain valid JSON.' }, 400, origin);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Request must contain a JSON object.' }, 400, origin);
    }
    if (!await enforceRateLimit(request)) {
      return jsonResponse({ error: 'Too many order attempts. Try again later.' }, 429, origin);
    }

    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const outletId = typeof body.outletId === 'string' ? body.outletId : '';
    if (customerName.length < 2 || customerName.length > 100) {
      return jsonResponse({ error: 'Enter a name between 2 and 100 characters.' }, 400, origin);
    }
    if (!/^\+?[0-9][0-9 ()-]{7,18}$/.test(customerPhone)) {
      return jsonResponse({ error: 'Enter a valid contact number.' }, 400, origin);
    }
    if (!/^outlet-[1-9]\d*$/.test(outletId)) {
      return jsonResponse({ error: 'Choose a valid food outlet.' }, 400, origin);
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
      return jsonResponse({ error: 'Choose between 1 and 20 menu items.' }, 400, origin);
    }

    const itemCounts = new Map<string, number>();
    for (const item of body.items) {
      if (!item || typeof item.menuItemId !== 'string' || !idPattern.test(item.menuItemId)
        || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 25) {
        return jsonResponse({ error: 'One or more cart items are invalid.' }, 400, origin);
      }
      itemCounts.set(item.menuItemId, (itemCounts.get(item.menuItemId) || 0) + item.quantity);
    }
    if ([...itemCounts.values()].some((quantity) => quantity > 25)) {
      return jsonResponse({ error: 'An item quantity cannot exceed 25.' }, 400, origin);
    }

    const settings = await databaseRequest('checkout_settings?select=checkout_enabled&singleton=eq.true');
    if (!settings?.[0]?.checkout_enabled) {
      return jsonResponse({ error: 'Online checkout is disabled until the outlet confirms exact prices.' }, 409, origin);
    }

    const outlet = await databaseRequest(
      `food_outlets?select=id,name,active&id=eq.${encodeURIComponent(outletId)}`,
    );
    if (!outlet?.[0]?.active) return jsonResponse({ error: 'This outlet is unavailable.' }, 409, origin);

    const ids = [...itemCounts.keys()];
    const filter = `(${ids.map(encodeURIComponent).join(',')})`;
    const menuItems = await databaseRequest(
      `menu_items?select=id,outlet_id,name,price_paise,price_estimated,checkout_eligible,active&id=in.${filter}`,
    );
    if (menuItems.length !== ids.length
      || menuItems.some((item: any) => item.outlet_id !== outletId || !item.active
        || !item.checkout_eligible || item.price_estimated
        || !Number.isInteger(item.price_paise) || item.price_paise <= 0)) {
      return jsonResponse({ error: 'The cart contains unavailable items or prices that are not confirmed.' }, 409, origin);
    }

    const lines = menuItems.map((item: any) => ({
      menu_item_id: item.id,
      item_name_snapshot: item.name,
      unit_price_paise: item.price_paise,
      quantity: itemCounts.get(item.id)!,
      line_total_paise: item.price_paise * itemCounts.get(item.id)!,
    }));
    const amount = lines.reduce((total, item) => total + item.line_total_paise, 0);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 10000000) {
      return jsonResponse({ error: 'The order total is outside the allowed range.' }, 400, origin);
    }

    const keyId = Deno.env.get('RAZORPAY_KEY_ID');
    const gatewayResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: razorpayAuth(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency: 'INR',
        receipt: crypto.randomUUID(),
        notes: { outlet_id: outletId },
      }),
    });
    const gatewayOrder = await gatewayResponse.json();
    if (!gatewayResponse.ok || typeof gatewayOrder.id !== 'string') {
      console.error('Razorpay order creation failed', gatewayResponse.status);
      return jsonResponse({ error: 'The payment provider could not start checkout.' }, 502, origin);
    }

    const orderId = crypto.randomUUID();
    await databaseRequest('orders', {
      method: 'POST',
      body: JSON.stringify({
        id: orderId,
        outlet_id: outletId,
        customer_name: customerName,
        customer_phone: customerPhone,
        amount_paise: amount,
        currency: 'INR',
        status: 'pending_payment',
        razorpay_order_id: gatewayOrder.id,
      }),
    });
    try {
      await databaseRequest('order_items', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(lines.map((line) => ({ ...line, order_id: orderId }))),
      });
    } catch (error) {
      await databaseRequest(`orders?id=eq.${orderId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      throw error;
    }

    return jsonResponse({
      orderId,
      razorpayOrderId: gatewayOrder.id,
      amount,
      currency: 'INR',
      keyId,
      customerName,
      customerPhone,
    }, 200, origin);
  } catch (error) {
    console.error('Unable to create payment order', error);
    return jsonResponse({ error: 'Unable to start checkout. Please try again later.' }, 500, origin);
  }
});
