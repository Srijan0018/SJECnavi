// Moves the Main Gate onto the entrance road and links the road from Bethania up to the Student Parking.
// Edits the generated data files in place and is safe to run again. Run from the project root:  node tools/fix_gate_and_parking_road.js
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
const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  const q = [a[0] + t * dx, a[1] + t * dy]; return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q }; };
const G = C.data.floors[0];

// ---- 1. the Main Gate: the entrance road is the pair of carriageways 1537925233 / 1537925235 leaving the highway junction.
// Put the gate across the middle of them, 0.8 of the way along their first segments, and the guard booth beside the road.
const same = (p, q) => Math.abs(p[0] - q[0]) < 0.02 && Math.abs(p[1] - q[1]) < 0.02;
const walkSeg = (a, b) => G.corridors.find((c) => (same(c.a, a) && same(c.b, b)) || (same(c.a, b) && same(c.b, a)));
const A0 = walkSeg([-186.01, 161.01], [-175.57, 154.79]), B0 = walkSeg([-184.45, 164.3], [-174.11, 158.15]);
if (!A0 || !B0) throw new Error('entrance carriageway segments not found');
// orient both from the junction outwards
const A = { a: [-186.01, 161.01], b: [-175.57, 154.79] }, B = { a: [-184.45, 164.3], b: [-174.11, 158.15] };                 // A: (-175.57,154.79)->(-186.01,161.01); B: (-184.45,164.3)->(-174.11,158.15)
const t = 0.8, pA = [A.a[0] + (A.b[0] - A.a[0]) * t, A.a[1] + (A.b[1] - A.a[1]) * t], pB = [B.a[0] + (B.b[0] - B.a[0]) * t, B.a[1] + (B.b[1] - B.a[1]) * t];
const at = [r2((pA[0] + pB[0]) / 2), r2((pA[1] + pB[1]) / 2)];
const dir = [-0.86, 0.51];                                                       // along the entrance road (the pylons then stand across it)
const gate = O.data.buildings.find((b) => b.id === 'bldg-main-gate');
{
  const cx = gate.poly.reduce((s, p) => s + p[0], 0) / gate.poly.length, cy = gate.poly.reduce((s, p) => s + p[1], 0) / gate.poly.length;
  const n = [-dir[1], dir[0]], booth = [at[0] + n[0] * 9.4, at[1] + n[1] * 9.4];  // 9.4 m to the south side of the road, clear of the carriageways
  const dx = booth[0] - cx, dy = booth[1] - cy;
  gate.poly = gate.poly.map((p) => [r2(p[0] + dx), r2(p[1] + dy)]);
  gate.gate = { at, dir };
  // level of the ground under the booth, from the terrain model
  const TER = O.data.terrain, demAt = (x, y) => { let fx = (x - TER.x0) / TER.step, fy = (y - TER.y0) / TER.step; fx = Math.max(0, Math.min(TER.nx - 1.001, fx)); fy = Math.max(0, Math.min(TER.ny - 1.001, fy));
    const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, z = TER.z, m = TER.nx;
    return (z[j * m + i] * (1 - a) * (1 - b) + z[j * m + i + 1] * a * (1 - b) + z[(j + 1) * m + i] * (1 - a) * b + z[(j + 1) * m + i + 1] * a * b) / 10; };
  gate.base = r2(demAt(at[0], at[1]));
}
const room = G.rooms.find((r) => r.id === 'G-MAINGATE');
room.rect = [r2(at[0] - 2), r2(at[1] - 2), 4, 4]; room.door = at;
// join the gate door to both carriageways so routes can start and end there
G.corridors = G.corridors.filter((c) => !c.fix);
[A, B].forEach((s) => { const h = dseg(at, s.a, s.b); G.corridors.push({ a: at, b: [r2(h.q[0]), r2(h.q[1])], zone: 'walkway', fix: true }); });
// the trees that stood on the gate line
const clearTrees = (key, test) => { if (O.data[key]) O.data[key] = O.data[key].filter((p) => !test(p)); };
const nGate = [-dir[1], dir[0]];
const onGate = (p) => { const rx = p[0] - at[0], ry = p[1] - at[1], along = rx * dir[0] + ry * dir[1], across = rx * nGate[0] + ry * nGate[1]; return Math.abs(along) < 3 && Math.abs(across) < 10; };
clearTrees('trees', onGate); clearTrees('palms', onGate);

// ---- 2. the road from Bethania up to the Student Parking: continues the road that ends at (-7.84, 174.1)
const park = G.rooms.find((r) => r.id === 'G-STUDENT-PARKING');
const roadPts = [[-7.84, 174.1], [-8.6, 186], [-7.6, 198], [-5.8, 208], park.door];
O.data.roads = O.data.roads.filter((r) => !r.fix);
O.data.roads.push({ name: 'Road from Bethania to the Student Parking', kind: 'residential', ped: false, w: 6, pts: roadPts, fix: true });
roadPts.slice(1).forEach((p, i) => G.corridors.push({ a: roadPts[i], b: p, zone: 'walkway', fix: true }));
const nearRoad = (p) => roadPts.slice(1).some((q, i) => dseg(p, roadPts[i], q).d < 5.5);
clearTrees('trees', nearRoad); clearTrees('palms', nearRoad);

save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ gateAt: at, boothPoly: gate.poly, base: gate.base, parkRoad: roadPts }, null, 1));
