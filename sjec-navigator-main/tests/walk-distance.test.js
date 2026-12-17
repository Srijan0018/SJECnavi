import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
for (const file of ['../data/block3.js', '../data/sjec_outdoor.js', '../data/sjec_campus.js', '../js/graph.js']) {
  vm.runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context);
}
const { BUILDING: B, NavGraph: NG } = context.window;
const graph = NG.build(B);
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

// the distance the live walking card counts: straight pieces between route points on one floor (js/tracking.js buildRoute)
function trackerMetres(res) {
  let d = 0;
  for (let i = 1; i < res.path.length; i++) {
    const a = res.path[i - 1], b = res.path[i];
    if (a.floor === b.floor) d += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return d;
}

const PAIRS = [['G-MAINGATE', 'AB2-6-01'], ['G-MAINGATE', '4-T3'], ['G-MAINGATE', '6-NW'], ['7-C1', 'AB2-6-01'], ['G-LOBBY', 'G-W1'], ['G-MAINGATE', 'G-GROUND'], ['G-MAINGATE', '7-C4']];

test('the walking distance in the route summary is what the walking card counts', () => {
  let checked = 0;
  for (const [from, to] of PAIRS) {
    const r = NG.route(graph, from, to);
    if (!r) continue;
    checked++;
    assert.ok(Math.abs(NG.levelWalk(r) - trackerMetres(r)) < 0.5, `${from} to ${to}: summary ${NG.levelWalk(r).toFixed(1)} m, walking card ${trackerMetres(r).toFixed(1)} m`);
  }
  assert.ok(checked >= 5, `only ${checked} routes could be checked`);
});

test('a lift or staircase adds no walking metres, only its own vertical cost', () => {
  let withLift = 0;
  for (const [from, to] of PAIRS) {
    const r = NG.route(graph, from, to);
    if (!r) continue;
    const vertical = r.edges.reduce((m, e, i) => m + (r.path[i].floor !== r.path[i + 1].floor ? e.distance : 0), 0);
    assert.ok(Math.abs(NG.levelWalk(r) + vertical - NG.totalWalk(r)) < 1e-6, `${from} to ${to}`);
    assert.ok(NG.levelWalk(r) <= NG.totalWalk(r) + 1e-9);
    if (vertical > 0) { withLift++; assert.ok(NG.levelWalk(r) < NG.totalWalk(r)); }
  }
  assert.ok(withLift >= 2, 'expected routes that change floor');
});

test('the step counter is loaded before tracking, used by it, and the summary shows steps', () => {
  const boot = read('js/bootstrap.js'), tracking = read('js/tracking.js'), app = read('js/app.js');
  assert.ok(boot.indexOf("'js/step-counter.js") > -1 && boot.indexOf("'js/step-counter.js") < boot.indexOf("'js/tracking.js"), 'step-counter.js must load before tracking.js');
  assert.match(tracking, /window\.SJSTEPS\.createCounter/);
  assert.doesNotMatch(tracking, /SENS\[sens\]/, 'the old fixed threshold is gone');
  assert.match(tracking, /stepLen\(\)/);
  assert.match(app, /NG\.levelWalk\(state\.res\)/);
  assert.match(app, /about \$\{stepsEst\} steps/);
});

test('one walking pace is used for every time estimate', () => {
  const app = read('js/app.js'), ar = read('js/ar.js');
  assert.match(app, /const WALK_SPEED = 1\.2/);
  assert.doesNotMatch(ar, /\/ 1\.25/);
  assert.match(ar, /NAV\.walkSpeed/);
});
