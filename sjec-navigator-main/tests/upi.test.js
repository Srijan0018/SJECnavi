import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearOrder, deviceKind, fixedPricePaise, isOrderCode, loadOrder, makeOrderCode, normalisePhone, normaliseReference,
  priceCart, rupees, saveOrder, upiLinks, upiQuery, upiUrl, billHtml, billNumber, archiveOrder, loadHistory, removeFromHistory,
} from '../js/upi.js';

const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) }; };

test('only a fixed price can be paid online', () => {
  assert.equal(fixedPricePaise('₹40'), 4000);
  assert.equal(fixedPricePaise(' ₹ 120 '), 12000);
  for (const label of ['₹40 / ₹60', '₹90–₹130', '', null, 'Ask', '₹0.5', '40', '₹1234567']) assert.equal(fixedPricePaise(label), null, String(label));
});

test('a cart is payable only when every line has an exact price and the total is sensible', () => {
  const ok = priceCart([{ name: 'Set Dosa', price: '₹40', quantity: 2 }, { name: 'Tea', price: '₹12', quantity: 1 }]);
  assert.equal(ok.payable, true); assert.equal(ok.totalPaise, 9200); assert.equal(rupees(ok.totalPaise), '₹92');
  const range = priceCart([{ name: 'Mango Shake', price: '₹90–₹130', quantity: 1 }, { name: 'Tea', price: '₹12', quantity: 1 }]);
  assert.equal(range.payable, false); assert.deepEqual(range.blocked, ['Mango Shake']);
  assert.equal(priceCart([]).payable, false);
  assert.equal(priceCart([{ name: 'Big', price: '₹5000', quantity: 2 }]).payable, false, 'over the online limit');
  assert.equal(priceCart([{ name: 'Tea', price: '₹12', quantity: 99 }]).payable, false, 'quantity outside 1-25');
  assert.equal(rupees(1250), '₹12.50');
});

test('order codes are short, unambiguous and valid', () => {
  for (let i = 0; i < 50; i++) assert.ok(isOrderCode(makeOrderCode()));
  assert.equal(makeOrderCode(() => new Uint8Array([0, 1, 2, 3, 4, 5])), 'SJ-ABCDEF');
  assert.ok(!isOrderCode('SJ-0O1I2L') && !isOrderCode('sj-abcdef') && !isOrderCode('SJ-ABCDE'));
});

test('phone numbers and UPI transaction IDs are checked', () => {
  assert.equal(normalisePhone('+91 98765-43210'), '9876543210');
  assert.equal(normalisePhone('09876543210'), '9876543210');
  for (const bad of ['12345', '5876543210', 'abcdefghij', '']) assert.equal(normalisePhone(bad), null, bad);
  assert.equal(normaliseReference('4123 4567 8901'), '412345678901');
  for (const bad of ['12345678901', '1234567890123', 'T2412011234567', '']) assert.equal(normaliseReference(bad), null, bad);
});

test('UPI links carry the exact amount, the order code and the payee', () => {
  const query = upiQuery({ vpa: 'owner@okaxis', payeeName: 'SJEC Food Order', amountPaise: 9200, code: 'SJ-K7M2QX' });
  const params = new URLSearchParams(query);
  assert.equal(params.get('pa'), 'owner@okaxis'); assert.equal(params.get('am'), '92.00'); assert.equal(params.get('cu'), 'INR');
  assert.equal(params.get('tn'), 'SJEC SJ-K7M2QX'); assert.equal(params.get('tr'), 'SJK7M2QX');
  assert.ok(!query.includes('+') && query.includes('SJEC%20SJ-K7M2QX'), 'spaces are %20 as UPI apps expect');
  assert.match(upiUrl(query), /^upi:\/\/pay\?pa=owner%40okaxis&/);
  const android = upiLinks(query), ios = upiLinks(query, { ios: true });
  assert.deepEqual(android.map((l) => l.id), ['gpay', 'phonepe', 'paytm', 'any']);
  assert.match(android[0].href, /^tez:\/\/upi\/pay\?/); assert.match(ios[0].href, /^gpay:\/\/upi\/pay\?/);
  assert.match(android[3].href, /^upi:\/\/pay\?/);
  assert.throws(() => upiQuery({ vpa: 'nope', payeeName: 'x', amountPaise: 100, code: 'SJ-K7M2QX' }));
  assert.throws(() => upiQuery({ vpa: 'a@b.co', payeeName: 'x', amountPaise: 50, code: 'SJ-K7M2QX' }));
  assert.throws(() => upiQuery({ vpa: 'a@b.co', payeeName: 'x', amountPaise: 100, code: 'bad' }));
});

test('device detection', () => {
  assert.deepEqual(deviceKind({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), { ios: false, android: true, mobile: true });
  assert.equal(deviceKind({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }).ios, true);
  assert.equal(deviceKind({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32' }).mobile, false);
});

test('a saved order survives a reload, expires, and rejects junk', () => {
  const store = memory();
  const order = { code: 'SJ-K7M2QX', amountPaise: 4000, lines: [], step: 'pay', createdAt: 1000 };
  saveOrder(order, store);
  assert.deepEqual(loadOrder(store, 2000), order);
  assert.equal(loadOrder(store, 1000 + 13 * 3600 * 1000), null, 'older than 12 hours');
  assert.equal(store.getItem('sjecUpiOrder'), null, 'expired order removed');
  store.setItem('sjecUpiOrder', '{"code":"nope"}'); assert.equal(loadOrder(store), null);
  store.setItem('sjecUpiOrder', 'not json'); assert.equal(loadOrder(store), null);
  saveOrder(order, store); clearOrder(store); assert.equal(loadOrder(store, 2000), null);
});

test('Android shows FamPay, BHIM, CRED and Amazon Pay as app-specific links; iOS keeps the safe set', () => {
  const query = upiQuery({ vpa: 'owner@okaxis', payeeName: 'SJEC', amountPaise: 4000, code: 'SJ-K7M2QX' });
  const android = upiLinks(query, { android: true });
  assert.deepEqual(android.map((l) => l.id), ['gpay', 'phonepe', 'paytm', 'fampay', 'bhim', 'cred', 'amazonpay', 'any']);
  assert.match(android.find((l) => l.id === 'fampay').href, /^intent:\/\/pay\?.*#Intent;scheme=upi;package=com\.fampay\.in;end$/);
  assert.deepEqual(upiLinks(query, { ios: true }).map((l) => l.id), ['gpay', 'phonepe', 'paytm', 'any']);
});

test('the bill lists the order, shows the amount and the transaction ID, and escapes what the customer typed', () => {
  const order = { code: 'SJ-K7M2QX', name: '<b>Asha</b>', amountPaise: 9200, outletName: 'College Canteen', reference: '412345678901',
    lines: [{ name: 'Set Dosa', quantity: 2, unitPaise: 4000, linePaise: 8000 }, { name: 'Tea', quantity: 1, unitPaise: 1200, linePaise: 1200 }] };
  const at = new Date(2026, 11, 17, 21, 5).getTime();
  assert.equal(billNumber(order, at), 'SJB-20261217-K7M2QX');
  const html = billHtml(order, { paidAt: at });
  assert.ok(html.includes('SJB-20261217-K7M2QX') && html.includes('₹92') && html.includes('412345678901') && html.includes('Set Dosa'));
  assert.ok(html.includes('09:05 pm') || html.includes('9:05 pm'));
  assert.ok(!html.includes('<b>Asha</b>') && html.includes('&lt;b&gt;Asha&lt;/b&gt;'));
});

test('an earlier order moves to the history, so ordering again is never blocked', () => {
  const storage = memory();
  const make = (code, step) => ({ code, step, createdAt: Date.now(), amountPaise: 4000, lines: [{ name: 'Tea', quantity: 1, unitPaise: 4000, linePaise: 4000 }] });
  archiveOrder(make('SJ-AAAAAA', 'pay'), storage);
  assert.deepEqual(loadHistory(storage), [], 'an unpaid order is not kept');
  archiveOrder(make('SJ-BBBBBB', 'submitted'), storage);
  archiveOrder(make('SJ-CCCCCC', 'paid'), storage);
  archiveOrder(make('SJ-BBBBBB', 'paid'), storage);
  assert.deepEqual(loadHistory(storage).map((o) => o.code), ['SJ-BBBBBB', 'SJ-CCCCCC'], 'newest first, no duplicates');
  removeFromHistory('SJ-BBBBBB', storage);
  assert.deepEqual(loadHistory(storage).map((o) => o.code), ['SJ-CCCCCC']);
  for (let i = 0; i < 12; i++) archiveOrder(make(`SJ-${'DEFGHJKLMNPQ'[i].repeat(6)}`, 'paid'), storage);
  assert.equal(loadHistory(storage).length, 8, 'at most 8 are kept');
});
