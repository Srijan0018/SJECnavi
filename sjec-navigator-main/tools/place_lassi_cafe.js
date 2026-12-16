// Places the Lassi Corner, the cafe beside it and the footpath to them where the team marked them on the map
// (a screenshot of the 3D map with "LC", "CA" and a red path drawn on it, registered to the map's own coordinates).
// Edits the generated data files in place and is safe to run again. Run from the project root:  node tools/place_lassi_cafe.js
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (file, name) => {
  const text = readFileSync(resolve(root, file), 'utf8');
  const start = text.indexOf(`window.${name} = `) + `window.${name} = `.length, end = text.lastIndexOf('}') + 1;
  return { head: text.slice(0, start), tail: text.slice(end), data: JSON.parse(text.slice(start, end)) };
};
const save = (file, { head, tail, data }) => writeFileSync(resolve(root, file), head + JSON.stringify(data) + tail);
const O = read('data/sjec_outdoor.js', 'SJEC_OUTDOOR'), C = read('data/sjec_campus.js', 'BUILDING');
const r2 = (n) => Math.round(n * 100) / 100;

// ---- the marked places, in map metres (x east, y north); u = the long side, v = the depth ----
const LC = { c: [21.5, 124.3], u: [0.542, -0.84], Lu: 8.8, Lv: 6.7 };          // Lassi Corner (kiosk and forecourt)
const CA = { c: [28.4, 104.0], u: [0.938, 0.348], Lu: 8.7, Lv: 6.0 };            // Cafe, fronting south, its back to the road
const COURT = { c: [40.4, 108.2], u: [0.938, 0.348], Lu: 9.0, Lv: 6.4 };         // seating court east of the cafe
const PATH = [[16.0, 117.5], [8.5, 114.0], [3.0, 110.8]];   // footpath from the Lassi Corner (kept outside the amphitheatre wall) towards the Parking Pavilion

const frame = (f) => { const u = f.u, v = [-u[1], u[0]], O0 = [f.c[0] - u[0] * f.Lu / 2 - v[0] * f.Lv / 2, f.c[1] - u[1] * f.Lu / 2 - v[1] * f.Lv / 2];
  const at = (a, b) => [r2(O0[0] + u[0] * a + v[0] * b), r2(O0[1] + u[1] * a + v[1] * b)];
  return { u, v, at, poly: [at(0, f.Lv), at(0, 0), at(f.Lu, 0), at(f.Lu, f.Lv)] }; };   // poly: [P0, P1(origin), P2, P3] as the drawing code expects
const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  const q = [a[0] + t * dx, a[1] + t * dy]; return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q }; };

// the cafe stays exactly where it was marked; report how close the nearest mapped road runs
const roadsNear = O.data.roads.filter((r) => !r.user);
const clearance = (poly) => Math.min(...poly.flatMap((p) => roadsNear.flatMap((r) => r.pts.slice(1).map((q, i) => dseg(p, r.pts[i], q).d - r.w / 2))));
const ca = { ...CA }, fc = frame(ca), moved = 0;
// the amphitheatre's stone stage wall (photo) stands about 9 m from its centre: keep the Lassi Corner outside it, 1.5 m clear, moving it straight away from the amphitheatre only as far as needed
const A = O.data.amphi; let lc = { ...LC }, shifted = 0;
for (let k = 0; k < 80; k++) {
  const f = frame(lc), dmin = Math.min(...f.poly.map((q) => Math.hypot(q[0] - A.x, q[1] - A.y)));
  if (dmin >= 10.4) break;
  const dx = lc.c[0] - A.x, dy = lc.c[1] - A.y, d = Math.hypot(dx, dy); lc = { ...lc, c: [lc.c[0] + dx / d * 0.25, lc.c[1] + dy / d * 0.25] }; shifted += 0.25;
}
const fl = frame(lc), fcourt = frame(COURT);
const door = (f, ratio) => f.at(ratio, -0.9);                    // a point just outside the front (v = 0) face

// ---- outdoor scene ----
const bld = O.data.buildings;
// ground level under a footprint: the mean of the terrain model (decimetres on a 5 m grid) at the corners, edge midpoints and centre
const TER = O.data.terrain;
const demAt = (x, y) => { let fx = (x - TER.x0) / TER.step, fy = (y - TER.y0) / TER.step; fx = Math.max(0, Math.min(TER.nx - 1.001, fx)); fy = Math.max(0, Math.min(TER.ny - 1.001, fy));
  const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, z = TER.z, n = TER.nx;
  return (z[j * n + i] * (1 - a) * (1 - b) + z[j * n + i + 1] * a * (1 - b) + z[(j + 1) * n + i] * (1 - a) * b + z[(j + 1) * n + i + 1] * a * b) / 10; };
const levelOf = (f, Lu, Lv) => { const v = []; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) v.push(demAt(...f.at(Lu * i / 2, Lv * j / 2))); return r2(v.reduce((x, y) => x + y, 0) / v.length); };
const putB = (b) => { const i = bld.findIndex((x) => x.id === b.id); if (i >= 0) bld[i] = b; else bld.push(b); };
putB({ id: 'bldg-canteen', name: 'Lassi Corner', short: 'Lassi Corner', cat: 'amenity', levels: 1, h: 4, roof: 'flat', wall: '#d9cdb2', roofColor: '#7a4c33', base: levelOf(fl, lc.Lu, lc.Lv), poly: fl.poly, placed: 'team-marked' });
putB({ id: 'bldg-cafe', name: 'Cafe (beside the Lassi Corner)', short: 'Cafe', cat: 'amenity', levels: 1, h: 4, roof: 'flat', wall: '#cfc5ad', roofColor: '#7d2f2a', base: levelOf(fc, CA.Lu, CA.Lv), poly: fc.poly, court: fcourt.poly, placed: 'team-marked' });

// the footpath from the Lassi Corner door, past the amphitheatre, down to the nearest mapped road
const lcDoor = fl.at(LC.Lu * 0.4, -0.9), cafeDoor = fc.at(CA.Lu / 2, -0.9);
const walk = (C.data.floors[0].corridors || []).filter((c) => c.zone === 'walkway');
let best = null; walk.forEach((s) => { const h = dseg(PATH[PATH.length - 1], s.a, s.b); if (!best || h.d < best.d) best = h; });
const pathPts = [lcDoor, ...PATH.slice(0, -1), PATH[PATH.length - 1]];
if (best && best.d < 14) pathPts.push([r2(best.q[0]), r2(best.q[1])]);           // joins the mapped road network
O.data.roads = O.data.roads.filter((r) => !r.user);
O.data.roads.push({ name: 'Path from the amphitheatre to the Lassi Corner', kind: 'footway', ped: true, w: 2.4, pts: pathPts, user: true });
// a short link from the cafe's front to the nearest road so the cafe can be reached too
let bestC = null; roadsNear.forEach((r) => r.pts.slice(1).forEach((q, i) => { const h = dseg(cafeDoor, r.pts[i], q); if (!bestC || h.d < bestC.d) bestC = h; }));
if (bestC && bestC.d < 14) O.data.roads.push({ name: 'Path to the cafe', kind: 'footway', ped: true, w: 2.4, pts: [cafeDoor, [r2(bestC.q[0]), r2(bestC.q[1])]], user: true });

// ---- routing data: blocks, entrances and walkway segments ----
const bb = (poly) => { const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); return [r2(Math.min(...xs)), r2(Math.min(...ys)), r2(Math.max(...xs) - Math.min(...xs)), r2(Math.max(...ys) - Math.min(...ys))]; };
const putBlock = (b) => { const i = C.data.blocks.findIndex((x) => x.id === b.id); if (i >= 0) C.data.blocks[i] = { ...C.data.blocks[i], ...b }; else C.data.blocks.push(b); };
putBlock({ id: 'CANTEEN', name: 'Lassi Corner', short: 'Lassi Corner', osm: 'bldg-canteen', indoor: false, floors: ['G'], rect: bb(fl.poly), outline: fl.poly });
putBlock({ id: 'CAFE', name: 'Cafe (beside the Lassi Corner)', short: 'Cafe', osm: 'bldg-cafe', indoor: false, floors: ['G'], rect: bb(fc.poly), outline: fc.poly });
const G = C.data.floors[0], putRoom = (rm) => { const i = G.rooms.findIndex((x) => x.id === rm.id); if (i >= 0) G.rooms[i] = { ...G.rooms[i], ...rm }; else G.rooms.push(rm); };
putRoom({ id: 'CANTEEN-ENT', name: 'Lassi Corner entrance', type: 'lobby', block: 'CANTEEN', rect: [r2(lcDoor[0] - 1.5), r2(lcDoor[1] - 1.5), 3, 3], door: lcDoor, landmark: true });
putRoom({ id: 'CAFE-ENT', name: 'Cafe entrance', type: 'lobby', block: 'CAFE', rect: [r2(cafeDoor[0] - 1.5), r2(cafeDoor[1] - 1.5), 3, 3], door: cafeDoor, landmark: true });
G.corridors = G.corridors.filter((c) => !c.user);
const addWay = (pts) => pts.slice(1).forEach((p, i) => G.corridors.push({ a: pts[i], b: p, zone: 'walkway', user: true }));
addWay(pathPts); if (bestC && bestC.d < 14) addWay([cafeDoor, [r2(bestC.q[0]), r2(bestC.q[1])]]);

save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ lcMovedAwayFromStageWallBy: shifted, cafeRoadClearance: +clearance(fc.poly).toFixed(1), lc: fl.poly, cafe: fc.poly, court: fcourt.poly, path: pathPts, lcDoor, cafeDoor, cafeLink: bestC && [bestC.d.toFixed(1), bestC.q] }, null, 1));
