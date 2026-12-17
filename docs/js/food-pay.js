/*
 * Pay-first checkout for Canteen and Lassi Corner orders (UPI).
 *
 *   cart ──► name + phone ──► order created (server prices it, gives it a code) ──► pay with the app you choose
 *        ──► send the 12-digit UPI transaction ID ──► "waiting for the outlet" ──► outlet confirms ──► order confirmed
 *
 * An order is never shown as confirmed until the outlet has marked the payment verified. The order is saved on this
 * device, so coming back from the payment app (which often reloads the page) does not lose it.
 */
import { UPI } from '../data/payment-config.js';
import {
  clearOrder, deviceKind, loadOrder, makeOrderCode, normalisePhone, normaliseReference, priceCart, rupees, saveOrder,
  archiveOrder, billDate, billHtml, billNumber, loadHistory, removeFromHistory, upiLinks, upiQuery, upiUrl,
} from './upi.js';

const STATIC_QR = new URL('../assets/payment/upi-qr.png', import.meta.url).href;
const POLL_MS = 8000;
let stopPolling = null;

export const currentOrder = () => loadOrder();

/**
 * @param {{ make: Function, rpc: (name: string, args: object) => Promise<any>, hasBackend: boolean,
 *           onChange: () => void, clearCart: () => void }} deps
 *   rpc rejects with an Error whose `kind` is 'business' (the server refused: show its message) or 'unavailable'
 *   (could not reach the order system).
 */
export function createPayment({ make, rpc, hasBackend, onChange, clearCart }) {
  const device = deviceKind();

  const field = (name, label, attrs = {}) => {
    const wrap = make('label', 'upi-field');
    wrap.append(make('span', '', label));
    const input = make('input');
    input.name = name;
    input.required = true;
    Object.assign(input, attrs);
    wrap.append(input);
    return { wrap, input };
  };
  const errorLine = () => { const p = make('p', 'upi-error', ''); p.setAttribute('role', 'alert'); return p; };
  const receiptRows = (order) => {
    const list = make('ul', 'upi-lines');
    order.lines.forEach((line) => list.append(make('li', '', `${line.quantity} × ${line.name} · ${rupees(line.linePaise)}`)));
    return list;
  };

  /* ---------- 1. in the cart: details, then create the order ---------- */
  function checkoutForm(cartItems) {
    const box = make('section', 'upi-checkout');
    box.append(make('h4', '', 'Pay to place your order'));
    const outlets = new Set(cartItems.map(([, item]) => item.outletId));
    const priced = priceCart(cartItems.map(([, item]) => ({ name: item.name, price: item.price, quantity: item.quantity })));
    if (outlets.size > 1) {
      box.append(make('p', 'upi-note', 'The College Canteen and Lassi Corner have separate counters. Pay for one outlet at a time: remove the items of the other outlet and order them next.'));
      return box;
    }
    if (!priced.payable) {
      box.append(make('p', 'upi-note', priced.tooLarge
        ? 'This order is over ₹5,000, which is too much to pay online. Please order at the counter.'
        : `These items have a price range, so they cannot be paid online: ${priced.blocked.join(', ')}. Remove them, or order them at the counter.`));
      return box;
    }
    box.append(make('p', 'upi-total', `Total ${rupees(priced.totalPaise)}`));

    const form = make('form', 'upi-form');
    const name = field('customerName', 'Your name', { minLength: 2, maxLength: 100, autocomplete: 'name', placeholder: 'Name for pickup' });
    const phone = field('customerPhone', 'Mobile number', { type: 'tel', inputMode: 'numeric', autocomplete: 'tel', placeholder: '10-digit mobile number' });
    const submit = make('button', 'btn primary', `Continue to payment · ${rupees(priced.totalPaise)}`);
    submit.type = 'submit';
    const error = errorLine();
    form.append(name.wrap, phone.wrap, submit, error);
    box.append(form, make('p', 'upi-note', 'You pay first. The outlet confirms your order only after it sees your payment.'));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
      const customerName = name.input.value.trim();
      const customerPhone = normalisePhone(phone.input.value);
      if (customerName.length < 2) { error.textContent = 'Enter your name.'; return; }
      if (!customerPhone) { error.textContent = 'Enter a valid 10-digit mobile number.'; return; }
      submit.disabled = true;
      submit.textContent = 'Creating your order…';
      const outletId = cartItems[0][1].outletId;
      let code = '', amountPaise = priced.totalPaise, server = false;
      try {
        if (hasBackend) {
          try {
            const rows = await rpc('create_upi_order', {
              p_outlet_id: outletId, p_customer_name: customerName, p_customer_phone: customerPhone,
              p_items: cartItems.map(([id, item]) => ({ id, quantity: item.quantity })),
            });
            const row = Array.isArray(rows) ? rows[0] : rows;
            if (row && row.code && Number.isInteger(row.total_paise)) { code = row.code; amountPaise = row.total_paise; server = true; }
          } catch (problem) {
            if (problem && problem.kind === 'business') throw problem;   // the server said no: show why
            // the order system is not reachable or not set up yet: carry on, saved on this phone only
          }
        }
        if (!code) code = makeOrderCode();
        archiveOrder(loadOrder());   // a previous submitted / paid order moves to "Earlier orders"; ordering again is never blocked
        saveOrder({
          code, server, step: 'pay', createdAt: Date.now(), amountPaise,
          outletId, outletName: cartItems[0][1].outletName, name: customerName, phone: customerPhone, lines: priced.lines,
        });
        onChange();
      } catch (problem) {
        error.textContent = problem instanceof Error ? problem.message : 'Could not create the order. Please try again.';
        submit.disabled = false;
        submit.textContent = `Continue to payment · ${rupees(priced.totalPaise)}`;
      }
    });
    return box;
  }

  /* ---------- 2. the order: pay, send the transaction ID, wait, confirmed ---------- */
  function orderPanel(order) {
    stopPolling?.(); stopPolling = null;
    const panel = make('section', 'upi-order');
    const step = order.step;
    const code = make('span', 'upi-code', order.code);
    code.setAttribute('aria-label', `Order code ${order.code}`);
    const head = make('div', 'upi-head');
    const title = make('b', '', '');
    head.append(title, code);
    panel.append(head);
    if (!order.server) {
      panel.append(make('p', 'upi-note upi-note-warn', 'The online order list is not connected, so this order is saved on this phone only. Show this screen at the counter after you pay.'));
    }

    if (step === 'pay') {
      title.textContent = `Pay ${rupees(order.amountPaise)} to confirm`;
      const query = upiQuery({ vpa: UPI.vpa, payeeName: UPI.payeeName, amountPaise: order.amountPaise, code: order.code, notePrefix: UPI.notePrefix });
      panel.append(receiptRows(order));
      panel.append(make('h5', '', 'Choose how to pay'));

      {
        const apps = make('div', 'upi-apps');
        const fallback = make('p', 'upi-note upi-note-warn', '');
        fallback.hidden = true; fallback.setAttribute('role', 'status');
        upiLinks(query, { ios: device.ios, android: device.android }).forEach((app) => {
          const link = make('a', `upi-app upi-app-${app.id}`, app.label);
          link.href = app.href;
          link.rel = 'noopener';
          // The payment app opens in front of this page. If the page is still in front a moment later, nothing opened
          // (a laptop, or the app is not installed), so point to the QR code instead of leaving the tap silent.
          link.addEventListener('click', () => {
            fallback.hidden = true;
            setTimeout(() => {
              if (document.visibilityState === 'visible' && document.hasFocus()) {
                fallback.textContent = device.mobile
                  ? `${app.label} did not open. Try “Other UPI apps”, or show the QR code below and scan it from any UPI app.`
                  : `${app.label} cannot open on a computer. Scan the QR code below with any UPI app on your phone.`;
                fallback.hidden = false;
                const qr = panel.querySelector('.upi-qr-box'); if (qr && qr.hidden) panel.querySelector('.upi-qr-toggle')?.click();
              }
            }, 1800);
          });
          apps.append(link);
        });
        apps.append(fallback);
        fallback.style.gridColumn = '1 / -1';
        panel.append(apps, make('p', 'upi-note', 'Your app opens with the amount and order code filled in. Pay, then come back here and enter the transaction ID. If an app does not open (for example it is not installed), try “Other UPI apps” or scan the QR code from another phone.'));
      }
      const qrWrap = make('div', 'upi-qr');
      const qrBox = make('div', 'upi-qr-box');
      const drawQr = () => {
        if (qrBox.firstChild) return;
        if (window.QRCode) {
          new window.QRCode(qrBox, { text: upiUrl(query), width: 220, height: 220, colorDark: '#000000', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
        } else {
          const image = make('img'); image.src = STATIC_QR; image.alt = 'UPI payment QR code'; image.width = 220; image.height = 220;
          qrBox.append(image, make('small', '', `Enter ${rupees(order.amountPaise)} and add ${order.code} as the note.`));
        }
      };
      if (device.mobile) {
        const toggle = make('button', 'btn upi-qr-toggle', 'Show QR code');
        toggle.type = 'button';
        qrBox.hidden = true;
        toggle.addEventListener('click', () => { drawQr(); qrBox.hidden = !qrBox.hidden; toggle.textContent = qrBox.hidden ? 'Show QR code' : 'Hide QR code'; });
        qrWrap.append(toggle, qrBox);
      } else { drawQr(); qrWrap.append(qrBox); }
      panel.append(qrWrap);

      const done = make('form', 'upi-form upi-paid');
      done.append(make('h5', '', 'After paying'));
      const reference = field('upiReference', 'UPI transaction ID (12 digits)', { inputMode: 'numeric', autocomplete: 'off', maxLength: 16, placeholder: 'e.g. 412345678901' });
      const send = make('button', 'btn primary', 'I have paid · Submit');
      send.type = 'submit';
      const error = errorLine();
      done.append(reference.wrap, make('p', 'upi-note', 'Find it in your UPI app, in the payment details (it may be called UPI Ref No. or UTR).'), send, error);
      done.addEventListener('submit', async (event) => {
        event.preventDefault();
        error.textContent = '';
        const ref = normaliseReference(reference.input.value);
        if (!ref) { error.textContent = 'The UPI transaction ID is exactly 12 digits.'; return; }
        send.disabled = true; send.textContent = 'Submitting…';
        try {
          if (order.server) await rpc('submit_upi_payment', { p_code: order.code, p_phone: order.phone, p_reference: ref });
          saveOrder({ ...order, step: 'submitted', reference: ref, submittedAt: Date.now() });
          clearCart();
          onChange();
        } catch (problem) {
          error.textContent = problem instanceof Error ? problem.message : 'Could not submit. Please try again.';
          send.disabled = false; send.textContent = 'I have paid · Submit';
        }
      });
      panel.append(done);
      const cancel = make('button', 'btn upi-link', 'Cancel and change my cart');
      cancel.type = 'button';
      cancel.addEventListener('click', () => { clearOrder(); onChange(); });
      panel.append(cancel);
      return panel;
    }

    // the bill: shown once the payment is confirmed, with a button to print it or save it as a PDF
    const bill = (o) => {
      const paidAt = o.paidAt || Date.now();
      const box = make('article', 'upi-bill');
      box.setAttribute('aria-label', 'Bill');
      const top = make('div', 'upi-bill-top');
      top.append(make('b', '', 'Bill'), make('span', 'upi-stamp', 'PAID'));
      box.append(top);
      const meta = make('dl', 'upi-receipt');
      const row = (label, value) => { meta.append(make('dt', '', label), make('dd', '', value)); };
      row('Bill no.', billNumber(o, paidAt)); row('Date', billDate(paidAt)); row('Outlet', o.outletName || ''); row('Customer', o.name);
      box.append(meta, receiptRows(o));
      const total = make('p', 'upi-bill-total', `Total paid ${rupees(o.amountPaise)}`);
      box.append(total);
      const pay = make('dl', 'upi-receipt');
      pay.append(make('dt', '', 'Payment'), make('dd', '', 'UPI'));
      if (o.reference) pay.append(make('dt', '', 'UPI transaction ID'), make('dd', '', o.reference));
      box.append(pay);
      const save = make('button', 'btn', 'Print / save bill as PDF');
      save.type = 'button';
      save.addEventListener('click', () => {
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
        frame.srcdoc = billHtml(o, { paidAt, payeeName: UPI.payeeName });
        frame.onload = () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } finally { setTimeout(() => frame.remove(), 60000); } };
        document.body.append(frame);
      });
      box.append(save);
      return box;
    };

    const receipt = () => {
      const box = make('dl', 'upi-receipt');
      const row = (label, value) => { box.append(make('dt', '', label), make('dd', '', value)); };
      row('Outlet', order.outletName || '');
      row('Amount', rupees(order.amountPaise));
      if (order.reference) row('UPI transaction ID', order.reference);
      row('Name', order.name);
      return box;
    };

    if (step === 'submitted') {
      title.textContent = 'Payment submitted';
      const status = make('p', 'upi-status', order.server
        ? 'Waiting for the outlet to verify your payment. Keep this screen open; it updates by itself.'
        : 'Show this screen at the counter. The outlet checks your payment before preparing your order.');
      status.setAttribute('role', 'status');
      panel.append(status, receiptRows(order), receipt());
      panel.append(make('p', 'upi-note', 'Your order is not confirmed until the outlet sees your payment.'));
      const another = make('button', 'btn primary', 'Order something else');
      another.type = 'button';
      another.addEventListener('click', () => { archiveOrder(order); clearOrder(); onChange(); });
      panel.append(another);
      if (order.server) {
        const check = make('button', 'btn', 'Check status now');
        check.type = 'button';
        const tick = async () => {
          if (!panel.isConnected) { stopPolling?.(); return; }
          try {
            const rows = await rpc('upi_order_status', { p_code: order.code, p_phone: order.phone });
            const state = (Array.isArray(rows) ? rows[0] : rows)?.status;
            if (state === 'paid') { const at = Date.parse((Array.isArray(rows) ? rows[0] : rows)?.verified_at || '') || Date.now(); saveOrder({ ...order, step: 'paid', paidAt: at }); onChange(); }
            else if (state === 'failed' || state === 'cancelled') { saveOrder({ ...order, step: 'failed' }); onChange(); }
            else status.textContent = 'Still waiting for the outlet to verify your payment. Keep this screen open.';
          } catch { /* try again on the next tick */ }
        };
        check.addEventListener('click', tick);
        const timer = setInterval(tick, POLL_MS);
        stopPolling = () => clearInterval(timer);
        panel.append(check);
      }
      return panel;
    }

    if (step === 'paid') {
      panel.classList.add('is-paid');
      title.textContent = 'Order confirmed';
      const status = make('p', 'upi-status', 'The outlet has verified your payment. Show this screen at the counter to collect your order.');
      status.setAttribute('role', 'status');
      panel.append(status, bill(order));
    } else {
      panel.classList.add('is-failed');
      title.textContent = 'Payment not verified';
      const status = make('p', 'upi-status', 'The outlet could not match this payment. If money left your account, show your transaction ID at the counter. It will be sorted out there.');
      status.setAttribute('role', 'alert');
      panel.append(status, receipt());
    }
    const again = make('button', 'btn primary', step === 'paid' ? 'Order something else' : 'Start a new order');
    again.type = 'button';
    again.addEventListener('click', () => { archiveOrder(order); clearOrder(); onChange(); });
    panel.append(again);
    return panel;
  }

  /* ---------- earlier orders: still reachable (bill, status) after starting a new one ---------- */
  function historyPanel() {
    const list = loadHistory();
    if (!list.length) return null;
    const box = make('section', 'upi-history');
    box.append(make('h5', '', 'Earlier orders'));
    list.forEach((o) => {
      const row = make('div', 'upi-history-row');
      const status = o.step === 'paid' ? 'Paid' : o.step === 'failed' ? 'Not verified' : 'Waiting for the outlet';
      row.append(make('span', 'upi-history-main', `${o.code} · ${rupees(o.amountPaise)} · ${status}`));
      const open = make('button', 'btn small', 'Open');
      open.type = 'button';
      open.addEventListener('click', () => { removeFromHistory(o.code); archiveOrder(loadOrder()); saveOrder(o); onChange(); });
      row.append(open);
      box.append(row);
    });
    return box;
  }

  return { checkoutForm, orderPanel, historyPanel, currentOrder };
}
