import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../js/step-counter.js', import.meta.url), 'utf8'), context);
const SJSTEPS = context.window.SJSTEPS;

// Simulated accelerometer: a phone with its own noise, carried in different ways. Same seed = same result.
function rig(seed = 12345, sens = 'normal') {
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) * Math.SQRT2; };
  let now = 1000, counted = 0;
  const c = SJSTEPS.createCounter({ sens, onSteps: (n) => { counted += n; } });
  const send = (mag) => { const th = 0.5; c.push({ x: 0, y: mag * Math.sin(th), z: mag * Math.cos(th) }, null, now); };
  const still = (secs, sd = 0.15, hz = 60) => { for (let t = 0; t < secs * 1000; t += 1000 / hz) { now += 1000 / hz; send(9.81 + sd * gauss()); } };
  // `n` real steps at `f` steps/s; A = bounce size (m/s²); asym = left/right foot difference; harm = second harmonic
  const walk = (n, { f = 1.8, A = 1.5, hz = 60, sd = 0.15, asym = 0.25, harm = 0.35 } = {}) => {
    const dt = 1000 / hz, dur = n / f * 1000;
    for (let t = 0; t < dur; t += dt) {
      const ph = 2 * Math.PI * f * t / 1000;
      now += dt; send(9.81 + A * (Math.sin(ph) + harm * Math.sin(2 * ph + 0.8)) * (1 + asym * Math.sin(ph / 2)) + sd * gauss());
    }
  };
  const fidget = (secs, shake, hz = 60) => { let v = 0; for (let t = 0; t < secs * 1000; t += 1000 / hz) { now += 1000 / hz; v += (gauss() * shake - v) * 0.15; send(9.81 + v); } };
  return { c, walk, still, fidget, count: () => counted, mark: () => { const m = counted; return () => counted - m; } };
}

const WALKS = [
  ['phone in hand, normal walk', { A: 1.5, f: 1.8 }],
  ['phone in hand, gentle stroll', { A: 0.6, f: 1.4 }],
  ['reading the phone while walking', { A: 0.45, f: 1.6 }],
  ['phone in a pocket', { A: 4, f: 1.9 }],
  ['phone in a bag', { A: 0.8, f: 1.7 }],
  ['brisk walk', { A: 2.2, f: 2.4 }],
  ['slow walk', { A: 1.2, f: 1.1 }],
  ['20 readings a second', { A: 1.5, f: 1.8, hz: 20 }],
  ['strong second bump in each step', { A: 1.5, f: 1.8, harm: 0.8 }],
  ['noisy sensor', { A: 1.0, f: 1.7, sd: 0.3 }],
];

for (const [name, opts] of WALKS) {
  test(`counts 100 steps within 5 %: ${name}`, () => {
    const r = rig();
    r.still(2);
    r.walk(100, opts);
    r.still(2);
    assert.ok(Math.abs(r.count() - 100) <= 5, `${name}: counted ${r.count()} of 100`);
  });
}

test('counts the same steps for the other two sensitivity settings', () => {
  for (const sens of ['low', 'high']) {
    const r = rig(7, sens);
    r.still(2); r.walk(100, { A: 1.5, f: 1.8 }); r.still(2);
    assert.ok(Math.abs(r.count() - 100) <= 5, `${sens}: counted ${r.count()}`);
  }
});

test('standing still and handling the phone adds no steps', () => {
  for (const shake of [0.3, 0.6]) {
    const runs = [];
    for (let seed = 1; seed <= 12; seed++) { const r = rig(seed * 31); r.still(2); r.fidget(60, shake); runs.push(r.count()); }
    runs.sort((p, q) => p - q);
    assert.equal(runs[6], 0, `handling ${shake}: typical run counted ${runs[6]} false steps`);
    assert.ok(runs[11] <= 8, `handling ${shake}: worst run counted ${runs[11]} false steps in 60 s`);
  }
});

test('even sustained waving of the phone stays far below a real walk', () => {
  // random motion as big as a gentle walk, for a full minute: a walker takes about 100 steps in that minute
  const runs = [];
  for (let seed = 1; seed <= 12; seed++) { const r = rig(seed * 31); r.still(2); r.fidget(60, 1.5); runs.push(r.count()); }
  runs.sort((p, q) => p - q);
  assert.ok(runs[6] <= 15 && runs[11] <= 30, `waving counted ${runs.join(', ')} false steps in 60 s`);
});

test('a phone lying on a table adds no steps', () => {
  const r = rig(5);
  r.still(120, 0.05);
  assert.equal(r.count(), 0);
});

test('stop and start walking does not lose steps', () => {
  const r = rig(3);
  r.still(2);
  let want = 0;
  for (const n of [20, 12, 30, 8, 25]) { r.walk(n, { A: 0.9, f: 1.7 }); r.still(3); want += n; }
  assert.ok(Math.abs(r.count() - want) <= 8, `counted ${r.count()} of ${want}`);
});

test('the first steps of a walk are counted once the rhythm is clear', () => {
  const r = rig(11);
  r.still(2); r.walk(10, { A: 1.5, f: 1.8 }); r.still(3);
  assert.ok(r.count() >= 8 && r.count() <= 11, `counted ${r.count()} of 10`);
});

test('step length grows with cadence and stays within bounds', () => {
  const slow = rig(1), fast = rig(1);
  slow.still(2); slow.walk(40, { A: 1.5, f: 1.3 });
  fast.still(2); fast.walk(40, { A: 1.5, f: 2.4 });
  const a = slow.c.stepLength(0.7), b = fast.c.stepLength(0.7);
  assert.ok(a < 0.7 && b > 0.7, `slow ${a.toFixed(2)} fast ${b.toFixed(2)}`);
  assert.ok(a >= 0.7 * 0.8 - 1e-9 && b <= 0.7 * 1.25 + 1e-9);
  const idle = rig(1);
  assert.equal(idle.c.stepLength(0.7), 0.7);
});

test('readings without any acceleration are ignored', () => {
  const c = SJSTEPS.createCounter({});
  assert.equal(c.push(null, null, 1000), false);
  assert.equal(c.push({ x: null, y: null, z: null }, { x: null }, 1016), false);
  assert.equal(c.push({ x: 0, y: 0, z: 0 }, null, 1032), false);
});

test('the sensor rate is reported once a second', () => {
  let ticks = 0;
  const c = SJSTEPS.createCounter({ onTick: () => { ticks++; } });
  for (let t = 0; t < 3100; t += 1000 / 50) c.push({ x: 0, y: 4, z: 9 }, null, 1000 + t);
  assert.equal(ticks, 3);
  assert.ok(Math.abs(c.det.hz - 50) <= 2);
});

test('the estimate for a route uses the step length of a normal walking pace', () => {
  const len = SJSTEPS.lengthAtSpeed(0.7, 1.2);
  assert.ok(len > 0.64 && len < 0.7, `length at 1.2 m/s is ${len.toFixed(3)} m`);
  // consistent with the live counter: walking at 1.2 m/s with that length gives the cadence stepLength() assumes
  const r = rig(2); r.still(2); r.walk(60, { A: 1.5, f: 1.2 / len });
  assert.ok(Math.abs(r.c.stepLength(0.7) - len) < 0.02, `live ${r.c.stepLength(0.7).toFixed(3)} vs estimate ${len.toFixed(3)}`);
  assert.equal(SJSTEPS.lengthAtSpeed(0.7, 100), 0.7 * 1.25);
  assert.ok(Math.abs(SJSTEPS.lengthAtSpeed(0.4, 0.1) - 0.4 * 0.8) < 1e-9);
});
