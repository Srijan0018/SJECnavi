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
const G = B.floors.find((f) => f.code === 'G');
const place = (id) => G.rooms.find((r) => r.id === id);
const walk = (from, to) => { const r = NG.route(graph, from, to); assert.ok(r, `${from} -> ${to} has a route`); return r.path; };
const length = (P) => P.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - P[i].x, p.y - P[i].y), 0);

test('the way from the Main Gate to the Canteen is the car-park footpath, past the Workshops, not the road on the other side', () => {
  const P = walk('G-MAINGATE', 'CANTEENMAIN-ENT');
  const at = (x, y, r) => P.some((p) => Math.hypot(p.x - x, p.y - y) < r);
  assert.ok(at(-104, 66, 8), 'passes the Workshops end of the footpath');
  assert.ok(at(-133, 42, 6) && at(-188, 30, 6), 'follows the footpath along the car park');
  assert.ok(!at(-199, 18.7, 6), 'does not come in from the access road beside the building');
  const end = P[P.length - 1];
  assert.ok(Math.hypot(end.x + 197.5, end.y - 37.1) < 4, 'ends at the entrance on the car-park wall');
});

test('no way round: every route to the Canteen entrance arrives along the car park', () => {
  for (const from of ['G-MAINGATE', 'G-LOBBY', 'G-STATUE', 'AB1-G-07']) {
    const P = walk(from, 'CANTEENMAIN-ENT');
    assert.ok(P.some((p) => Math.hypot(p.x + 188, p.y - 30) < 6), `${from}: arrives past the east corner of the car-park wall`);
    assert.ok(!P.some((p) => Math.hypot(p.x + 199, p.y - 18.7) < 4), `${from}: not by the access-road door`);
  }
});

test('the Punjab National Bank and the Xerox Centre are in the Canteen building: places of their own, with labels, reached the same way', () => {
  const bank = place('CANTEENMAIN-IN1'), xerox = place('CANTEENMAIN-IN2'), canteen = place('CANTEENMAIN-ENT');
  assert.match(bank.name, /Punjab National Bank/);
  assert.match(xerox.name, /Xerox/);
  for (const r of [bank, xerox, canteen]) assert.ok(r.landmark, `${r.name} can be chosen in the navigation section`);
  assert.ok(bank.pill && xerox.pill, 'both have a label on the map');
  const apart = Math.hypot(bank.door[0] - xerox.door[0], bank.door[1] - xerox.door[1]);
  assert.ok(apart > 3 && apart < 15, `beside each other (${apart.toFixed(1)} m)`);
  assert.notDeepEqual(bank.door, xerox.door);
  for (const r of [bank, xerox]) {
    for (const from of ['G-MAINGATE', 'G-LOBBY', 'G-STATUE', 'AB1-G-07']) {
      const P = walk(from, r.id);
      assert.ok(P.some((p) => Math.hypot(p.x + 188, p.y - 30) < 6), `${from} -> ${r.name}: along the car-park footpath, past the east corner`);
      assert.ok(!P.some((p) => Math.hypot(p.x + 199, p.y - 18.7) < 4), `${from} -> ${r.name}: not from the access road`);
    }
    const end = walk('G-MAINGATE', r.id).at(-1);
    assert.ok(Math.hypot(end.x - r.door[0], end.y - r.door[1]) < 3, `${r.name}: the route ends at its own entrance`);
  }
});
