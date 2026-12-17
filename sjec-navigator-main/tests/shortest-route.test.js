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
const g = NG.build(B);

// An independent shortest-walk search: plain metres, the same rule that other buildings cannot be crossed.
function shortest(from, to) {
  const dest = g.nodes.get(to), target = dest.kind === 'room' && g.nodes.has(`${to}#door`) ? `${to}#door` : to;
  const other = dest.kind === 'room' && g.nodes.has(`${to}#door2`) ? `${to}#door2` : null;
  const own = new Set([from, target].flatMap((id) => {
    const n = g.nodes.get(id);
    return [(n.zone && n.zone !== 'walkway' ? n.zone : null) || (n.ref && n.ref.block) || n.block, ...(n.blocks || [])];
  }).filter((b) => b && g.blockIds.has(b)));
  const D = new Map([[from, 0]]), queue = [[0, from]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, u] = queue.shift();
    if (d > D.get(u)) continue;
    for (const e of g.adj.get(u)) {
      if (e.zone && g.blockIds.has(e.zone) && !own.has(e.zone)) continue;
      if (d + e.distance < (D.get(e.to) ?? Infinity)) { D.set(e.to, d + e.distance); queue.push([d + e.distance, e.to]); }
    }
  }
  return Math.min(D.get(target) ?? Infinity, other ? (D.get(other) ?? Infinity) : Infinity);
}

const places = [...g.nodes.keys()].filter((id) => {
  const n = g.nodes.get(id);
  return n.floor === 'G' && n.kind === 'door' && n.ref && (n.ref.landmark || /outdoor|gate/.test(n.ref.type || ''));
});

test('a route is never longer than the shortest walk through the same map', () => {
  let checked = 0;
  for (const a of places) for (const b of places) {
    if (a === b) continue;
    const r = NG.route(g, a, b, {});
    assert.ok(r, `no route ${a} to ${b}`);
    assert.ok(r.distance <= shortest(a, b) + 0.5, `${a} to ${b}: route ${r.distance.toFixed(0)} m, shortest ${shortest(a, b).toFixed(0)} m`);
    checked++;
  }
  assert.ok(checked > 500);
});

test('routes are chosen by walking distance: a stretch that is not on the map costs only its own length', () => {
  assert.ok(g.approaches.length > 0);
  g.adj.forEach((list) => list.forEach((e) => { if (e.kind === 'approach') assert.ok(e.cost === undefined || Math.abs(e.cost - e.distance) < 1e-9, 'an unmapped stretch is penalised'); }));
});

test('two paths that stop a few metres apart are joined, so there is no long way round', () => {
  assert.ok(g.gapLinks.length > 0, 'no gaps were closed');
  g.gapLinks.forEach((l) => assert.ok(l.distance <= 15, `gap link of ${l.distance.toFixed(1)} m`));
  // before: 239 m round the west side for 35 m as the crow flies
  assert.ok(NG.route(g, 'CANARA-ENT', 'G-MAINGATE', {}).distance < 200);
  // before: 537 m
  assert.ok(NG.route(g, 'DEPOT-ENT', 'CANARA-ENT', {}).distance < 400);
});

test('a route never walks up a path and straight back down it', () => {
  // two mapped paths that meet only at a far tip used to make routes go out to the tip and back (a spike on the map)
  let spikes = 0, routes = 0;
  const reverses = (r) => {
    const P = r.path.filter((n) => n.floor === 'G');
    for (let i = 1; i < P.length - 1; i++) {
      const a = P[i - 1], b = P[i], c = P[i + 1], l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
      if (l1 < 5 || l2 < 5) continue;
      if (((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (l1 * l2) < -0.8) return true;
    }
    return false;
  };
  for (const a of places) for (const b of places) {
    if (a === b) continue;
    const r = NG.route(g, a, b, {});
    routes++;
    if (r && reverses(r)) spikes++;
  }
  assert.equal(spikes, 0, `${spikes} of ${routes} routes double back on themselves`);
  // The Admin entrance is now on Upper Ground, so this route includes the mapped stair run to Student Square.
  assert.ok(NG.route(g, 'ADMIN-ENT', 'AB2-ENT2', {}).distance < 130);
});

test('the router asks only for the shortest route', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /NG\.route\(g, state\.from\.id, state\.to\.id, opts\)/);
  assert.doesNotMatch(readFileSync(new URL('../js/graph.js', import.meta.url), 'utf8'), /costFactor\) \? opts\.costFactor : 1\.6/);
});
