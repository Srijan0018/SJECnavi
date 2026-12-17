// The way into the Josarena amphitheatre, as the team asked: along the road past the Chapel to Bethania House, then a
// short footpath that ends on the amphitheatre's curved seating arc (not through the academic block side to its centre).
// Edits the generated data files in place and is safe to run again. Run it after tools/build_sjec_campus.js:
//   node tools/place_amphi_path.js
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

const A = O.data.amphi, seatMid = ((A.stageDir + 180) % 360) * Math.PI / 180;   // the middle of the curved seating arc
const ARC = [r2(A.x + Math.cos(seatMid) * A.r), r2(A.y + Math.sin(seatMid) * A.r)];
const ROAD = [-26.07, 133.81];                                                  // the mapped road, beside Bethania House

const NAME = 'Path to the amphitheatre';
O.data.roads = O.data.roads.filter((r) => r.name !== NAME);
O.data.roads.push({ name: NAME, kind: 'footway', ped: true, w: 2.4, pts: [ROAD, ARC] });

const G = C.data.floors[0];
G.corridors = G.corridors.filter((c) => !c.arc);
G.corridors.push({ a: ROAD, b: ARC, zone: 'walkway', arc: true });
const amphi = G.rooms.find((r) => r.id === 'G-JOSARENA');
Object.assign(amphi, { rect: [r2(ARC[0] - 2), r2(ARC[1] - 2), 4, 4], door: ARC, byPathOnly: true });

save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ road: ROAD, arc: ARC }));
