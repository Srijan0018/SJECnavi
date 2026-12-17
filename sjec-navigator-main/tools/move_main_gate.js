// Puts the Main Gate frame across the two entrance carriageways (the Campus Access Road pair, a short way in from the highway
// junction) and makes it the Main Gate point. The guard booth is no longer drawn; its record stays as a 1 m stub in the median.
// Edits the generated data files in place and is safe to run again. Run from the project root:  node tools/move_main_gate.js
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

// the first segments of the two carriageways, leaving the highway junction
const A = { a: [-186.01, 161.01], b: [-175.57, 154.79] }, B = { a: [-184.45, 164.3], b: [-174.11, 158.15] };
const t = 0.8, mid = (s) => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
const pA = mid(A), pB = mid(B), at = [r2((pA[0] + pB[0]) / 2), r2((pA[1] + pB[1]) / 2)];
const dir = [-0.86, 0.51];                                                // along the road; the pylons stand across it

const gate = O.data.buildings.find((b) => b.id === 'bldg-main-gate');
const ref = (gate.gate && gate.gate.ref) || (gate.gate && gate.gate.at) || [-191.25, 145.9];   // the Admin Block still faces its old spot
gate.gate = { at, dir, ref };
gate.poly = [[at[0] - 0.5, at[1] - 0.5], [at[0] + 0.5, at[1] - 0.5], [at[0] + 0.5, at[1] + 0.5], [at[0] - 0.5, at[1] + 0.5]];
gate.moved = true;                                                       // the renderer must not shift it again
const TER = O.data.terrain;
{
  let fx = (at[0] - TER.x0) / TER.step, fy = (at[1] - TER.y0) / TER.step;
  fx = Math.max(0, Math.min(TER.nx - 1.001, fx)); fy = Math.max(0, Math.min(TER.ny - 1.001, fy));
  const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, z = TER.z, m = TER.nx;
  gate.base = r2((z[j * m + i] * (1 - a) * (1 - b) + z[j * m + i + 1] * a * (1 - b) + z[(j + 1) * m + i] * (1 - a) * b + z[(j + 1) * m + i + 1] * a * b) / 10);
}
const room = G.rooms.find((r) => r.id === 'G-MAINGATE');
room.rect = [r2(at[0] - 2), r2(at[1] - 2), 4, 4]; room.door = at;
// join the gate point to both carriageways so routes can start and end there
G.corridors = G.corridors.filter((c) => !c.gatefix);
[A, B].forEach((s) => { const h = dseg(at, s.a, s.b); G.corridors.push({ a: at, b: [r2(h.q[0]), r2(h.q[1])], zone: 'walkway', gatefix: true }); });
// trees that stand on the frame
const nGate = [-dir[1], dir[0]];
const onGate = (p) => { const rx = p[0] - at[0], ry = p[1] - at[1]; return Math.abs(rx * dir[0] + ry * dir[1]) < 3 && Math.abs(rx * nGate[0] + ry * nGate[1]) < 10; };
['trees', 'palms'].forEach((k) => { if (O.data[k]) O.data[k] = O.data[k].filter((p) => !onGate(p)); });
save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ at, base: gate.base }));
