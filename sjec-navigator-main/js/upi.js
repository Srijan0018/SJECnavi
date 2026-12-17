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

/** Buttons for the apps people use. "Other UPI apps" opens the phone's own chooser. iOS needs its own Google Pay scheme. */
export function upiLinks(query, { ios = false } = {}) {
  return [
    { id: 'gpay', label: 'Google Pay', href: `${ios ? 'gpay://upi/pay' : 'tez://upi/pay'}?${query}` },
    { id: 'phonepe', label: 'PhonePe', href: `phonepe://pay?${query}` },
    { id: 'paytm', label: 'Paytm', href: `paytmmp://pay?${query}` },
    { id: 'any', label: 'Other UPI apps', href: `upi://pay?${query}` },
  ];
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
export function clearOrder(storage = globalThis.localStorage) {
  try { storage.removeItem(STORAGE_KEY); } catch { /* nothing to clear */ }
}
