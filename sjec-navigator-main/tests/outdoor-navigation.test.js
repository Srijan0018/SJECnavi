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

test('every place on the campus can be reached from the Main Gate', () => {
  const places = [...graph.nodes.values()].filter((n) => n.ref && !n.id.endsWith('#door'));
  const missing = places.filter((p) => !NG.route(graph, 'G-MAINGATE', p.id)).map((p) => p.id);
  assert.deepEqual(missing, [], `unreachable: ${missing.join(', ')}`);
});

test('rooms whose door is a few metres from the corridor still connect (regression: AB-I stores, Admin dining)', () => {
  for (const id of ['AB1-G-01', 'AB1-G-02', 'AB1-G-09', 'AB1-G-12', 'ADMIN-G-01', 'ADMIN-G-02']) {
    assert.ok(NG.route(graph, 'G-MAINGATE', id), `${id} should be reachable`);
    assert.ok(NG.route(graph, id, 'G-MAINGATE'), `${id} should reach the gate`);
  }
});

test('open-air places are reached without huge detours (regression: statue 642 m, parking out of the gate)', () => {
  const straight = (a, b) => { const A = graph.nodes.get(a), C = graph.nodes.get(b); return Math.hypot(A.x - C.x, A.y - C.y); };
  for (const [a, b] of [['G-BASKETBALL', 'G-STATUE'], ['G-JOSARENA', 'G-STUDENT-PARKING'], ['G-SQUARE', 'G-STUDENT-PARKING']]) {
    const r = NG.route(graph, a, b);
    assert.ok(r, `${a} -> ${b}`);
    assert.ok(r.distance < 3 * straight(a, b) + 80, `${a} -> ${b} is ${Math.round(r.distance)} m for ${Math.round(straight(a, b))} m apart`);
  }
  // a route between two places inside the campus never leaves through the Main Gate road
  const r = NG.route(graph, 'G-JOSARENA', 'G-STUDENT-PARKING');
  assert.ok(!r.path.some((n) => n.id === 'G-MAINGATE#door' || n.id === 'G-MAINGATE'));
});

test('the amphitheatre is reached past the Chapel and Bethania and the route ends on its curved arc', () => {
  const amphi = graph.nodes.get('G-JOSARENA');
  for (const from of ['G-MAINGATE', '7-C4', 'G-SQUARE', 'CANTEEN-ENT', 'ADMIN-1-10']) {
    const path = NG.route(graph, from, 'G-JOSARENA').path;
    const end = path[path.length - 1], before = path.filter((n) => Math.hypot(n.x - end.x, n.y - end.y) > 1).pop();
    assert.ok(Math.hypot(end.x - amphi.x, end.y - amphi.y) < 0.1, `${from}: ends at the arc`);
    assert.ok(Math.abs(before.x + 26.07) < 0.1 && Math.abs(before.y - 133.81) < 0.1, `${from}: comes in from the road beside Bethania`);
  }
  const fromGate = NG.route(graph, 'G-MAINGATE', 'G-JOSARENA').path;
  assert.ok(fromGate.some((n) => Math.abs(n.x + 28.95) < 0.1 && Math.abs(n.y - 126.13) < 0.1), 'the Main Gate route passes between the Chapel and Bethania');
});

test('north-east corner: Parking, Substation and the road between them; no Maintenance Depot, yard or outside road', () => {
  const OD = context.window.SJEC_OUTDOOR, G = B.floors.find((f) => f.code === 'G');
  // removed on purpose
  assert.ok(!OD.buildings.some((b) => b.id === 'bldg-depot') && !OD.grounds.some((g) => g.id === 'parking-depot'));
  assert.ok(!B.blocks.some((b) => b.id === 'DEPOT') && !G.rooms.some((r) => /^DEPOT/.test(r.id)));
  assert.ok(!OD.roads.some((r) => r.osm === '1376961165') && !G.corridors.some((c) => c.osm === '1376961165'), 'the road behind the Boys Hostel is gone');
  // "Student Parking" is now plain "Parking", on the grey car park, at the end of the new road
  const lot = OD.grounds.find((g) => g.id === 'parking-north').poly, parking = G.rooms.find((r) => r.id === 'G-STUDENT-PARKING');
  assert.equal(parking.name, 'Parking');
  const inside = (p, poly) => poly.reduce((c, a, i) => { const b = poly[(i + 1) % poly.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
  assert.ok(inside(parking.door, lot), 'the Parking is on the car park');
  for (const from of ['G-MAINGATE', '7-C4', 'CHAPEL-ENT', 'G-JOSARENA']) {
    const r = NG.route(graph, from, 'G-STUDENT-PARKING'), end = r.path[r.path.length - 1];
    assert.ok(r && NG.unmappedWalk(r) === 0, `${from} reaches the Parking on mapped roads`);
    assert.ok(Math.hypot(end.x - parking.door[0], end.y - parking.door[1]) < 0.1);
    assert.ok(r.path.some((n) => Math.abs(n.x + 7.84) < 0.1 && Math.abs(n.y - 174.1) < 0.1), `${from}: comes down the new road from the end of the Bethania road`);
  }
  // the Substation stands north-south, one corner on the car park's slanted edge, and keeps its size
  const sub = OD.buildings.find((b) => b.id === 'bldg-substation').poly, xs = sub.map((p) => p[0]), ys = sub.map((p) => p[1]);
  assert.ok(Math.abs((Math.max(...xs) - Math.min(...xs)) - 17.2) < 0.1 && Math.abs((Math.max(...ys) - Math.min(...ys)) - 43.4) < 0.1);
  const corner = [Math.max(...xs), Math.max(...ys)], A = lot[4], C = lot[5];
  const dist = Math.abs((C[0] - A[0]) * (A[1] - corner[1]) - (A[0] - corner[0]) * (C[1] - A[1])) / Math.hypot(C[0] - A[0], C[1] - A[1]);
  assert.ok(dist < 0.1, 'its south-west corner touches the car park edge');
  assert.ok(!sub.some((p) => inside(p, lot)), 'and it does not overlap the car park');
});
