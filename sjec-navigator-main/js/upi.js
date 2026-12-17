/*
 * Pay-first ordering with UPI: the pure logic (no DOM, no network), so it can be tested.
 *
 *   price      only a fixed price ("₹40") can be paid online; a range or variants ("₹40 / ₹60", "₹90–₹130") cannot,
 *              because the amount has to be exact before anyone pays.
 *   code       every order gets a short code (SJ-K7M2QX). It travels in the UPI payment note, so the outlet can match
 *              a payment in its UPI app to the order.
 *   links      UPI deep links with the amount and code filled in, for Google Pay, PhonePe, Paytm and "any UPI app".
 *   reference  the 12-digit UPI transaction ID the customer sends after paying. The outlet checks it in its own app.
 */

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I
export const MAX_ONLINE_TOTAL_PAISE = 500000;                       // ₹5,000
export const STORAGE_KEY = 'sjecUpiOrder';
const ORDER_TTL_MS = 12 * 60 * 60 * 1000;

/** "₹40" -> 4000 paise. Ranges, variants and anything else -> null (not payable online). */
export function fixedPricePaise(label) {
  const match = /^\s*₹\s*(\d{1,5})\s*$/.exec(String(label ?? ''));
  return match ? Number(match[1]) * 100 : null;
}

/** Prices a cart of { name, price, quantity }. `payable` is false when any line has no exact price. */
export function priceCart(items) {
  const lines = [], blocked = [];
  let totalPaise = 0;
  for (const item of items) {
    const unitPaise = fixedPricePaise(item.price);
    const quantity = Number(item.quantity);
    if (unitPaise === null) { blocked.push(item.name); continue; }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 25) { blocked.push(item.name); continue; }
    lines.push({ name: item.name, quantity, unitPaise, linePaise: unitPaise * quantity });
    totalPaise += unitPaise * quantity;
  }
  const payable = items.length > 0 && blocked.length === 0 && totalPaise > 0 && totalPaise <= MAX_ONLINE_TOTAL_PAISE;
  return { lines, blocked, totalPaise, payable, tooLarge: totalPaise > MAX_ONLINE_TOTAL_PAISE };
}

export const rupees = (paise) => `₹${(paise / 100).toFixed(paise % 100 ? 2 : 0)}`;

/** A fresh order code such as SJ-K7M2QX. `random` returns n random bytes (crypto.getRandomValues by default). */
export function makeOrderCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(6);
  return `SJ-${Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')}`;
}
export const isOrderCode = (text) => /^SJ-[A-HJ-NP-Z2-9]{6}$/.test(String(text));

/** 10-digit Indian mobile number from what people type ("+91 98765-43210"), or null. */
export function normalisePhone(text) {
  let digits = String(text ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** The UPI transaction ID (UTR / reference number) shown by every UPI app is 12 digits. */
export function normaliseReference(text) {
  const digits = String(text ?? '').replace(/\s+/g, '');
  return /^\d{12}$/.test(digits) ? digits : null;
}

const enc = encodeURIComponent;

/** The query string of a UPI payment request. The amount and note are fixed so the customer cannot mistype them. */
export function upiQuery({ vpa, payeeName, amountPaise, code, notePrefix = 'SJEC' }) {
  if (!/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(vpa)) throw new Error('Invalid UPI ID');
  if (!Number.isInteger(amountPaise) || amountPaise < 100) throw new Error('Invalid amount');
  if (!isOrderCode(code)) throw new Error('Invalid order code');
  const pairs = [['pa', vpa], ['pn', payeeName], ['am', (amountPaise / 100).toFixed(2)], ['cu', 'INR'], ['tn', `${notePrefix} ${code}`], ['tr', code.replace('-', '')]];
  return pairs.map(([key, value]) => `${key}=${enc(value)}`).join('&');
}

/** Android package names of the UPI apps that can take a payment request directly (used in an Android "intent" link). */
const ANDROID_APPS = [
  { id: 'fampay', label: 'FamPay', pkg: 'com.fampay.in' },
  { id: 'bhim', label: 'BHIM', pkg: 'in.org.npci.upiapp' },
  { id: 'cred', label: 'CRED', pkg: 'com.dreamplug.androidapp' },
  { id: 'amazonpay', label: 'Amazon Pay', pkg: 'in.amazon.mShop.android.shopping' },
];

/**
 * Buttons for the apps people use. "Other UPI apps" opens the phone's own chooser, which lists every UPI app installed.
 * iOS needs its own Google Pay scheme. FamPay, BHIM, CRED and Amazon Pay have no link of their own, so on Android they
 * are opened with an intent that names the app; it works only if that app is installed (the others always work).
 */
export function upiLinks(query, { ios = false, android = false } = {}) {
  const links = [
    { id: 'gpay', label: 'Google Pay', href: `${ios ? 'gpay://upi/pay' : 'tez://upi/pay'}?${query}` },
    { id: 'phonepe', label: 'PhonePe', href: `phonepe://pay?${query}` },
    { id: 'paytm', label: 'Paytm', href: `paytmmp://pay?${query}` },
  ];
  if (android) ANDROID_APPS.forEach((app) => links.push({ id: app.id, label: app.label, href: `intent://pay?${query}#Intent;scheme=upi;package=${app.pkg};end` }));
  links.push({ id: 'any', label: 'Other UPI apps', href: `upi://pay?${query}` });
  return links;
}
export const upiUrl = (query) => `upi://pay?${query}`;   // what the QR code holds

export function deviceKind(nav = globalThis.navigator || {}) {
  const ua = String(nav.userAgent || '');
  const ios = /iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  return { ios, android, mobile: ios || android };
}

/** Saved on this device so a reload (common when you come back from the payment app) does not lose the order. */
export function loadOrder(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const order = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
    if (!order || !isOrderCode(order.code) || !Number.isInteger(order.amountPaise) || !Array.isArray(order.lines)) return null;
    if (!['pay', 'submitted', 'paid', 'failed'].includes(order.step)) return null;
    if (!(now - Number(order.createdAt) < ORDER_TTL_MS)) { storage.removeItem(STORAGE_KEY); return null; }
    return order;
  } catch { return null; }
}
export function saveOrder(order, storage = globalThis.localStorage) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(order)); } catch { /* private mode: the order still works for this visit */ }
}
/* Earlier orders. Only one order is "current" (the one being paid or tracked); when a new order starts, a submitted,
   paid or rejected one moves here, so ordering again is never blocked and the earlier bill can still be opened. */
export const HISTORY_KEY = 'sjecUpiOrderHistory';
const HISTORY_MAX = 8;
export function loadHistory(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const list = JSON.parse(storage.getItem(HISTORY_KEY) || '[]');
    return (Array.isArray(list) ? list : []).filter((o) => o && isOrderCode(o.code) && Array.isArray(o.lines) && ['submitted', 'paid', 'failed'].includes(o.step)
      && now - Number(o.createdAt) < 7 * 24 * 60 * 60 * 1000);
  } catch { return []; }
}
/** Moves an order into the history (an order still waiting to be paid is not kept). */
export function archiveOrder(order, storage = globalThis.localStorage) {
  if (!order || !['submitted', 'paid', 'failed'].includes(order.step)) return;
  try {
    const list = loadHistory(storage).filter((o) => o.code !== order.code);
    list.unshift(order);
    storage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)));
  } catch { /* private mode: history is optional */ }
}
export function removeFromHistory(code, storage = globalThis.localStorage) {
  try { storage.setItem(HISTORY_KEY, JSON.stringify(loadHistory(storage).filter((o) => o.code !== code))); } catch { /* optional */ }
}
export function clearOrder(storage = globalThis.localStorage) {
  try { storage.removeItem(STORAGE_KEY); } catch { /* nothing to clear */ }
}

/* ---------- the bill, made once the outlet has confirmed the payment ---------- */

const pad = (n) => String(n).padStart(2, '0');
const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Bill number such as SJB-20261217-K7M2QX: the day the payment was confirmed plus the order code. */
export function billNumber(order, paidAt = Date.now()) {
  const d = new Date(paidAt);
  return `SJB-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${String(order.code).replace('SJ-', '')}`;
}

export function billDate(paidAt = Date.now()) {
  const d = new Date(paidAt);
  const h = d.getHours() % 12 || 12;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(h)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'am' : 'pm'}`;
}

/** The bill as a small, self-contained HTML page (for printing or saving as a PDF). Every value is escaped. */
export function billHtml(order, { paidAt = Date.now(), payeeName = 'SJEC Food Order' } = {}) {
  const rows = order.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="n">${l.quantity}</td><td class="n">${esc(rupees(l.unitPaise))}</td><td class="n">${esc(rupees(l.linePaise))}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bill ${esc(billNumber(order, paidAt))}</title>
<style>body{font:14px/1.5 system-ui,Arial,sans-serif;margin:0;padding:24px;color:#111}.bill{max-width:420px;margin:0 auto}h1{font-size:18px;margin:0}small{color:#555}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}th.n,td.n{text-align:right}
.tot td{font-weight:700;border-bottom:2px solid #111}.paid{display:inline-block;margin:6px 0;padding:2px 10px;border:2px solid #0a7a3d;color:#0a7a3d;font-weight:800;border-radius:6px;letter-spacing:.06em}
dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:8px 0}dt{color:#555}dd{margin:0;text-align:right;word-break:break-all}</style></head><body><div class="bill">
<h1>St Joseph Engineering College</h1><small>Vamanjoor, Mangaluru 575028 · ${esc(order.outletName || 'Campus food outlet')}</small>
<div class="paid">PAID</div>
<dl><dt>Bill no.</dt><dd>${esc(billNumber(order, paidAt))}</dd><dt>Order code</dt><dd>${esc(order.code)}</dd><dt>Date</dt><dd>${esc(billDate(paidAt))}</dd><dt>Customer</dt><dd>${esc(order.name)}</dd></dl>
<table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr class="tot"><td colspan="3">Total paid</td><td class="n">${esc(rupees(order.amountPaise))}</td></tr></tfoot></table>
<dl><dt>Payment</dt><dd>UPI to ${esc(payeeName)}</dd>${order.reference ? `<dt>UPI transaction ID</dt><dd>${esc(order.reference)}</dd>` : ''}</dl>
<small>Prices are as listed on the menu. Verified by the outlet before the order was confirmed. Show this bill at the counter to collect your order.</small></div></body></html>`;
}
