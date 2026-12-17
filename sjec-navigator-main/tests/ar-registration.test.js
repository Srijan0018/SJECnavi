// The motion-tracked AR mode learns which way the route runs from the way the person walks (and measures the distance
// walked from the phone's own tracking). This simulates a phone with perfect tracking but a wrong starting heading.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const src = readFileSync(new URL('../js/ar.js', import.meta.url), 'utf8');
const from = src.indexOf('  const XR = {'), to = src.indexOf('  function xrFrame(');
assert.ok(from > 0 && to > from, 'XR section found');

class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
function makeRig(route) {   // route: [[x, y], ...] in map metres
  const segs = []; let d = 0;
  for (let i = 1; i < route.length; i++) { const len = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); segs.push({ a: { x: route[i - 1][0], y: route[i - 1][1] }, b: { x: route[i][0], y: route[i][1] }, d0: d, len }); d += len; }
  const total = d, state = { d: 0, stage: 0, arrived: false };
  const at = (dd) => { let s = segs[0]; for (const g of segs) if (dd >= g.d0) s = g; const k = Math.max(0, Math.min(1, (dd - s.d0) / s.len)); return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, floor: '3', zone: 'AB1' }; };
  const tr = { state, route: () => ({ id: 1 }), positionAt: (dd) => at(dd), addDistance(m) { state.d = Math.max(0, Math.min(total, state.d + m)); } };
  const ctx = { Math, Float32Array, isFinite, performance: { now: () => 0 }, navigator: {}, window: {}, document: {}, XRRay: undefined, $: () => ({}), TR: () => tr, S: { yawFix: 0, dragT: 0 },
    T3: { Vector3, PerspectiveCamera: class {} }, wrap180: (a) => ((a + 540) % 360) - 180, compassBearing: () => null, labelArButton() {}, ov: {} };
  vm.createContext(ctx);
  vm.runInContext(src.slice(from, to).replace('const XR = {', 'var XR = {').replace(/\bconst (xrPos|xrDir|xrUpV|dv|xrUserCam|D2R) =/g, 'var $1 =')
    + '\nthis.api = { XR, xrAnchor, xrWalk, xrToWorld, xrPos, xrDir, xrUpV, xrFacing };', ctx);
  return { ctx, tr, state, total, at };
}

// walk the route for real: the world is the map turned by truePhi and moved; the phone knows nothing of that
function simulate(route, truePhi, startError, wobble = 0) {
  const { ctx, tr, state, total, at } = makeRig(route), { XR, xrAnchor, xrWalk, xrToWorld, xrPos, xrDir } = ctx.api;
  const truth = { mx: route[0][0], my: route[0][1], px: 7, pz: -4, phi: truePhi };
  const world = (p) => { const vx = p.x - truth.mx, vz = -(p.y - truth.my), c = Math.cos(truth.phi), s = Math.sin(truth.phi); return { x: vx * c + vz * s + truth.px, z: -vx * s + vz * c + truth.pz }; };
  let dTrue = 0;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const place = () => {   // wobble: weaving about the centreline and tracking jitter
    const w = world(at(dTrue)), side = wobble * Math.sin(dTrue * 1.7);
    xrPos.x = w.x + side * Math.cos(truth.phi) + wobble * 0.1 * rnd(); xrPos.z = w.z - side * Math.sin(truth.phi) + wobble * 0.1 * rnd(); xrPos.y = 1.3;
  };
  // first heading of the route in the real world, then the person faces it, off by startError degrees
  const w0 = world(at(0)), w1 = world(at(1)); const routeDir = Math.atan2(w1.x - w0.x, -(w1.z - w0.z));
  const face = routeDir + startError * Math.PI / 180; xrDir.x = Math.sin(face); xrDir.z = -Math.cos(face);
  place();
  const A = () => { const here = at(state.d), nx = at(state.d + 3); return { here, line: [here, nx], pts: [nx], atStop: false }; };
  xrAnchor(A(), state);
  for (let i = 0; i < 400 && dTrue < total - 1; i++) { dTrue += 0.12; place(); xrWalk(A(), tr, 1000 + i * 100, 0.1); }
  return { XR, state, dTrue, errPhi: Math.abs(((XR.anchor.phi - truePhi) * 180 / Math.PI + 540) % 360 - 180), tr, xrToWorld, world, at };
}

const route = [[0, 0], [0, 30], [12, 30], [12, 55]];   // a corridor with a corner (map metres, y north)
for (const [truePhi, err] of [[0.4, 0], [0.4, 35], [-1.2, -50], [2.0, 90], [3.0, 170], [-2.5, 20]]) {
  test(`learns the route direction from walking (phone turned ${err} degrees off the way, world turned ${truePhi} rad)`, () => {
    const r = simulate(route, truePhi, err);
    assert.ok(r.XR.trust, 'direction confirmed by the walk');
    assert.ok(r.errPhi < 6, `heading error ${r.errPhi.toFixed(1)} degrees`);
    assert.ok(Math.abs(r.state.d - r.dTrue) < 1.5, `route progress ${r.state.d.toFixed(1)} m against ${r.dTrue.toFixed(1)} m really walked`);
    // the path under the person's feet lies where the route really is
    const a = r.at(r.state.d), p = r.xrToWorld(a), t = r.world(a);
    assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < 1.0, 'the path is within a metre of the real corridor line');
  });
}
test('without the learning the start heading would be wrong (the test is not vacuous)', () => {
  const r = simulate(route, 2.0, 90);
  const { ctx } = makeRig(route);
  assert.ok(r.errPhi < 6);
  // the very first guess, before any walking, was far off
  const rig = makeRig(route), { XR, xrAnchor, xrPos, xrDir } = rig.ctx.api;
  xrPos.x = 0; xrPos.z = 0; xrPos.y = 1.3; xrDir.x = 0; xrDir.z = -1;
  const here = rig.at(0); xrAnchor({ here, line: [here], pts: [rig.at(3)], atStop: false }, rig.state);
  assert.ok(Math.abs(XR.anchor.phi - 2.0) > 0.5, 'a guess made facing along the route is not the true heading here');
});

test('turning round makes you go back along the route; it does not run on', () => {
  const { ctx, tr, state, at } = makeRig(route), { XR, xrAnchor, xrWalk, xrPos, xrDir } = ctx.api;
  // world = map here (phi 0): x = map x, z = -map y
  const w = (p) => ({ x: p.x, z: -p.y });
  const A = () => { const here = at(state.d), nx = at(state.d + 3); return { here, line: [here, nx], pts: [nx], atStop: false }; };
  let dReal = 0; const put = () => { const q = w(at(dReal)); xrPos.x = q.x; xrPos.z = q.z; xrPos.y = 1.3; };
  xrDir.x = 0; xrDir.z = -1; put(); xrAnchor(A(), state);
  for (let i = 0; i < 100; i++) { dReal += 0.12; put(); xrWalk(A(), tr, 1000 + i * 100, 0.1); }
  assert.ok(XR.trust && state.d > 10, 'walked forward and the direction is confirmed');
  const forward = state.d;
  for (let i = 0; i < 60; i++) { dReal -= 0.12; put(); xrWalk(A(), tr, 20000 + i * 100, 0.1); }   // turn round and walk back
  assert.ok(state.d < forward - 3, `going back moved the route position back: ${forward.toFixed(1)} -> ${state.d.toFixed(1)} m`);
});

test('still right when the person weaves about the corridor and the tracking jitters', () => {
  for (const [truePhi, err] of [[0.4, 40], [2.0, 120], [-1.2, -70]]) {
    const r = simulate(route, truePhi, err, 0.4);
    assert.ok(r.XR.trust);
    assert.ok(r.errPhi < 12, `heading error ${r.errPhi.toFixed(1)} degrees`);
    assert.ok(Math.abs(r.state.d - r.dTrue) < 4, `progress ${r.state.d.toFixed(1)} vs ${r.dTrue.toFixed(1)}`);
  }
});

test('standing still and waving the phone about does not move you along the route', () => {
  const { ctx, tr, state, at } = makeRig(route), { XR, xrAnchor, xrWalk, xrPos, xrDir } = ctx.api;
  const A = () => { const here = at(state.d), nx = at(state.d + 3); return { here, line: [here, nx], pts: [nx], atStop: false }; };
  xrPos.x = 0; xrPos.y = 1.3; xrPos.z = 0; xrDir.x = 0; xrDir.z = -1; xrAnchor(A(), state);
  for (let i = 0; i < 200; i++) {   // 20 seconds: the phone is raised, lowered and swung about by up to 40 cm
    xrPos.x = 0.4 * Math.sin(i * 0.5); xrPos.z = 0.3 * Math.cos(i * 0.37); xrWalk(A(), tr, 1000 + i * 100, 0.1);
  }
  assert.ok(state.d < 3, `route position after waving about: ${state.d.toFixed(1)} m`);
});

test('the footstep sensor must agree: moving without any footstep is not walking', () => {
  const { ctx, tr, state, at } = makeRig(route), { xrAnchor, xrWalk, xrPos, xrDir } = ctx.api;
  tr.walking = () => false;
  const A = () => { const here = at(state.d), nx = at(state.d + 3); return { here, line: [here, nx], pts: [nx], atStop: false }; };
  xrPos.x = 0; xrPos.y = 1.3; xrPos.z = 0; xrDir.x = 0; xrDir.z = -1; xrAnchor(A(), state);
  for (let i = 0; i < 100; i++) { xrPos.z -= 0.12; xrWalk(A(), tr, 1000 + i * 100, 0.1); }   // glides 12 m, no steps felt
  assert.equal(state.d, 0);
});

test('with the phone aimed at the floor, the heading comes from the top of the phone, not the noisy forward direction', () => {
  const { ctx } = makeRig(route), { xrFacing, xrDir, xrUpV } = ctx.api;
  // looking straight down while the top of the phone points east (+x): the person faces east
  xrDir.x = 0.02; xrDir.y = -0.999; xrDir.z = -0.01; xrUpV.x = 1; xrUpV.y = 0; xrUpV.z = 0;
  assert.ok(Math.abs(xrFacing() - Math.PI / 2) < 0.05, `facing ${xrFacing().toFixed(2)}`);
  xrDir.x = 0; xrDir.y = 0; xrDir.z = -1;   // phone upright, aimed ahead: forward is used (north = -z)
  assert.ok(Math.abs(xrFacing()) < 0.01);
});
