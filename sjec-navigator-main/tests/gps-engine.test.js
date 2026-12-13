import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../js/gps-engine.js', import.meta.url), 'utf8'), context);
const GPS = context.window.SJGPS;

// deterministic noise
function rng(seed) {
  let s = seed;
  const u = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return { u, gauss: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()) };
}

test('filter averages out white GPS noise for a person standing still', () => {
  const T = GPS.createTracker(), r = rng(7);
  T.setMoving(false);   // no footsteps detected
  let last;
  for (let i = 0; i < 60; i++) last = T.ingest({ x: 10 + r.gauss() * 4, y: -5 + r.gauss() * 4, acc: 6, t: i * 1000 });
  const e = last.estimate;
  assert.ok(Math.hypot(e.x - 10, e.y + 5) < 2.5, `estimate ${e.x.toFixed(1)},${e.y.toFixed(1)} should be near 10,-5`);
  assert.ok(e.radius < 6, 'the estimated radius shrinks below a single fix');
});

test('a wild fix is rejected, and repeated consistent jumps reset the filter', () => {
  const T = GPS.createTracker();
  for (let i = 0; i < 10; i++) T.ingest({ x: 0, y: i * 1.3, acc: 4, t: i * 1000 });
  const wild = T.ingest({ x: 60, y: 12, acc: 4, t: 10000 });
  assert.equal(wild.accepted, false);
  assert.ok(Math.hypot(wild.estimate.x, wild.estimate.y - 13) < 4, 'the estimate stays on the walk');
  T.ingest({ x: 60, y: 14, acc: 4, t: 11000 });
  const third = T.ingest({ x: 60, y: 15, acc: 4, t: 12000 });
  assert.equal(third.accepted, true);
  assert.equal(third.reason, 'reset');
  assert.ok(Math.hypot(third.estimate.x - 60, third.estimate.y - 15) < 0.5);
  assert.ok(T.stats.rejected >= 2 && T.stats.resets === 1);
});

test('fixes reporting very poor accuracy are ignored, not averaged in', () => {
  const T = GPS.createTracker();
  T.ingest({ x: 0, y: 0, acc: 4, t: 0 });
  const bad = T.ingest({ x: 200, y: 0, acc: 120, t: 1000 });
  assert.equal(bad.accepted, false);
  assert.equal(bad.reason, 'accuracy');
});

test('footsteps move the estimate between fixes in the walking direction', () => {
  const T = GPS.createTracker();
  T.ingest({ x: 0, y: 0, acc: 3, t: 0 });
  for (let i = 0; i < 10; i++) T.addStep(0.7, 90, 100 * i);   // 90° = map east
  const e = T.estimate();
  assert.ok(Math.abs(e.x - 7) < 0.6 && Math.abs(e.y) < 0.6, `moved to ${e.x.toFixed(2)},${e.y.toFixed(2)}`);
});

test('compass offset is learned from the GPS course while walking', () => {
  const H = GPS.createHeading();
  for (let i = 0; i < 10; i++) { H.addCompass(40, i * 1000); H.addCourse(52, 1.4, i * 1000 + 10); }
  const v = H.value(10000);
  assert.equal(v.source, 'compass+gps');
  assert.ok(Math.abs(GPS.wrap180(v.deg - 52)) < 1, `corrected heading ${v.deg}`);
  // slow or standing still: the course is ignored
  const H2 = GPS.createHeading();
  H2.addCompass(10, 0); H2.addCourse(200, 0.2, 10);
  assert.equal(H2.value(100).deg, 10);
});

test('route matching keeps progress continuous where the route doubles back', () => {
  // an out-and-back corridor: 0..50 m north, then back south along a parallel line 3 m east
  const segs = [
    { a: { x: 0, y: 0 }, b: { x: 0, y: 50 }, d0: 0, len: 50 },
    { a: { x: 0, y: 50 }, b: { x: 3, y: 50 }, d0: 50, len: 3 },
    { a: { x: 3, y: 50 }, b: { x: 3, y: 0 }, d0: 53, len: 50 },
  ];
  let prev = { d: 0, t: -1000 };   // tracking.js seeds the match with the current progress
  for (let t = 0; t <= 20; t++) {
    const est = { x: 1.6, y: t * 1.3, sigma: 3 };   // ambiguous between the two legs
    const m = GPS.matchRoute(segs, est, prev, t * 1000);
    prev = { d: m.d, t: t * 1000 };
    assert.ok(m.d < 50, `t=${t}: stays on the outbound leg (d=${m.d.toFixed(1)})`);
  }
});

test('confidence levels follow the estimated radius and say so honestly', () => {
  assert.equal(GPS.confidence(4).level, 'high');
  assert.equal(GPS.confidence(8).level, 'medium');
  assert.equal(GPS.confidence(15).level, 'low');
  assert.equal(GPS.confidence(30).level, 'poor');
  assert.equal(GPS.confidence(30).usable, false);
  assert.equal(GPS.confidence(Infinity).level, 'none');
});
