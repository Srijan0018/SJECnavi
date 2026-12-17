import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
for (const file of ['../data/block3.js', '../data/sjec_outdoor.js', '../data/sjec_campus.js', '../js/graph.js', '../js/gps-engine.js']) {
  vm.runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context);
}
const { BUILDING: B, NavGraph: NG, SJGPS: GPS } = context.window;
const graph = NG.build(B);
const osm = JSON.parse(readFileSync(new URL('../tools/sjec/sjec_real_highways.json', import.meta.url), 'utf8'));

function geoToLocal(lat, lng) {
  const A = B.geo, east = (lng - A.lng) * 111320 * Math.cos(A.lat * Math.PI / 180), north = (lat - A.lat) * 110540, r = (A.rotation || 0) * Math.PI / 180;
  return { x: A.x + east * Math.cos(r) - north * Math.sin(r), y: A.y + east * Math.sin(r) + north * Math.cos(r) };
}

test('outdoor paths come from the OpenStreetMap ways, at their GPS positions', () => {
  assert.match(B.paths.source, /OpenStreetMap/);
  const G = B.floors.find((floor) => floor.code === 'G');
  const walk = G.corridors.filter((seg) => seg.zone === 'walkway' || seg.zone === 'outer');
  // every OSM vertex near the campus is a vertex of the routing network (within rounding)
  const keys = new Set(walk.flatMap((seg) => [seg.a, seg.b]).map((p) => `${Math.round(p[0])},${Math.round(p[1])}`));
  let checked = 0, missing = 0;
  // the outside road behind the Boys Hostel was taken off the map on purpose (tools/place_parking_area.js)
  osm.features.filter((f) => String(f.properties.osm_id) !== '1376961165').forEach((f) => f.geometry.coordinates.forEach(([lng, lat]) => {
    const p = geoToLocal(lat, lng);
    if (Math.abs(p.x) > 300 || Math.abs(p.y) > 300) return;
    checked++;
    const near = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => keys.has(`${Math.round(p.x) + dx},${Math.round(p.y) + dy}`)));
    if (!near) missing++;
  }));
  assert.ok(checked > 200);
  assert.equal(missing, 0, `${missing} of ${checked} OSM vertices are not in the network`);
});

test('the main outdoor places and buildings are reachable from the Main Gate', () => {
  for (const id of ['ADMIN-1-10', 'AB1-G-07', 'CANTEEN-ENT', 'CHAPEL-ENT', 'G-SQUARE', 'G-JOSARENA', 'G-GROUND', 'G-STUDENT-PARKING', '7-C4']) {
    const r = NG.route(graph, 'G-MAINGATE', id);
    assert.ok(r, `${id} should be reachable`);
    assert.ok(Number.isFinite(r.distance) && Math.abs(r.distance - NG.totalWalk(r)) < 1e-9, `${id}: distance equals the walked edges`);
  }
});

test('stretches off the mapped paths are short, clear of buildings and announced in the directions', () => {
  assert.ok(graph.approaches.length > 0);
  graph.approaches.forEach((a) => assert.ok(a.distance <= 90, `${a.from} approach is ${a.distance.toFixed(1)} m`));
  const r = NG.route(graph, 'G-MAINGATE', 'G-GROUND');
  const off = NG.unmappedWalk(r);
  assert.ok(off > 0);
  const steps = NG.directions(graph, r, B);
  assert.ok(steps.some((s) => s.unmapped && /not on the map/.test(s.text)), 'the directions say which part is not mapped');
  // a route along mapped paths only has no such note
  const mapped = NG.route(graph, 'G-MAINGATE', 'G-STUDENT-PARKING');
  if (NG.unmappedWalk(mapped) === 0) assert.ok(!NG.directions(graph, mapped, B).some((s) => s.unmapped));
});

test('room destinations report a finite distance (regression: was undefined)', () => {
  const r = NG.route(graph, 'G-MAINGATE', '7-C4');
  assert.ok(Number.isFinite(r.distance) && Number.isFinite(r.cost));
  assert.ok(r.cost >= r.distance - 1e-9, 'cost includes the penalty for unmapped stretches');
});

// Simulated walks with a realistic GPS error model. This is a model, not a field test.
test('simulation: route-matched GPS beats raw GPS on a real campus route', () => {
  const r = NG.route(graph, 'G-MAINGATE', 'G-SQUARE');
  const P = r.path.filter((n) => n.floor === 'G');
  const segs = []; let d = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], len = Math.hypot(b.x - a.x, b.y - a.y); if (len > 0.01) segs.push({ a, b, d0: d, len }); d += len; }
  const at = (dd) => { for (const s of segs) if (dd <= s.d0 + s.len) { const t = (dd - s.d0) / s.len; return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, h: Math.atan2(s.b.x - s.a.x, s.b.y - s.a.y) * 180 / Math.PI }; } return null; };
  let seed = 11; const u = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const gauss = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
  const raw = [], matched = [];
  for (let run = 0; run < 20; run++) {
    const T = GPS.createTracker(); let ex = 0, ey = 0, prev = null;
    for (let t = 0, dd = 0; dd < d; t += 1000, dd += 1.35) {
      const tr = at(dd); if (!tr) break;
      const a = Math.exp(-1 / 25); ex = a * ex + Math.sqrt(1 - a * a) * 3 * gauss(); ey = a * ey + Math.sqrt(1 - a * a) * 3 * gauss();
      let nx = ex + gauss() * 1.2, ny = ey + gauss() * 1.2;
      if (u() < 0.04) { const R = 15 + 25 * u(), th = u() * 6.283; nx += R * Math.cos(th); ny += R * Math.sin(th); }
      for (let k = 0; k < 2; k++) T.addStep(0.675 * (1 + gauss() * 0.08), tr.h + gauss() * 10, t - 500 + k * 250);
      const e = T.ingest({ x: tr.x + nx, y: tr.y + ny, acc: Math.max(2, 5 + gauss() * 1.5), t }).estimate;
      const m = GPS.matchRoute(segs, e, prev, t); prev = { d: m.d, t };
      raw.push(Math.hypot(nx, ny)); matched.push(Math.hypot(m.x - tr.x, m.y - tr.y));
    }
  }
  const within5 = (a) => a.filter((v) => v <= 5).length / a.length;
  assert.ok(within5(matched) > within5(raw) + 0.1, `matched ${within5(matched).toFixed(2)} vs raw ${within5(raw).toFixed(2)}`);
});

test('Admin Block: the front door is a level entrance onto Upper Ground, Lower Ground is entered from Student Square', () => {
  const front = B.connectors.find((c) => c.id === 'ADM-ENT');
  assert.equal(front.kind, 'entry');
  const floorOf = (id) => B.floors.find((f) => f.rooms.some((r) => r.id === id))?.code;
  assert.equal(floorOf('ADMIN-ENT'), '1', 'the front entrance is on Upper Ground');
  assert.equal(floorOf('ADMIN-ENT2'), 'G', 'the Student Square door is on Lower Ground');
  // from the Main Gate to an Upper Ground room: through the front door, no stairs, so step-free routes work
  for (const opts of [{}, { avoidStairs: true }]) {
    const r = NG.route(graph, 'G-MAINGATE', 'ADMIN-1-10', opts);
    assert.ok(r, `Principal's Room is reachable ${JSON.stringify(opts)}`);
    assert.ok(r.path.some((n) => n.id === 'ADM-ENT@1') && !r.edges.some((e) => e.kind === 'stairs'), 'enters by the front door and climbs nothing');
    assert.ok(r.distance < 260, `the front way is short (${Math.round(r.distance)} m)`);
  }
  const text = NG.directions(graph, NG.route(graph, 'G-MAINGATE', 'ADMIN-1-10'), B).map((s) => s.text).join('\n');
  assert.match(text, /level entrance, no steps/);
  assert.doesNotMatch(text, /Take the Admin Block main entrance up/);
  // from a Lower Ground room to Upper Ground the way is the spiral stairs, never out of the front door
  const inside = NG.route(graph, 'ADMIN-G-03', 'ADMIN-1-10');
  assert.ok(inside.path.some((n) => n.id.startsWith('ADM-ST1@')) && !inside.path.some((n) => n.id === 'ADM-ENT@G'));
  // neighbours that rely on their own "not on the map" approach are still reachable
  assert.ok(NG.route(graph, 'G-MAINGATE', 'AB1-G-07'));
  assert.ok(graph.approaches.some((a) => a.from === 'ADM-ENT@G'), 'the front door has an announced approach from the mapped path');
});
