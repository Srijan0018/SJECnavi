// The Canteen building, as the team asked:
//  - the way to the Canteen is the footpath along the car park (past the Workshops and the roundabout), arriving at the
//    car-park wall of the building, not along the road on its other side;
//  - the Punjab National Bank and the Stationery & Xerox Centre are in the same building (its only floor): two places of
//    their own, side by side along the same car-park wall as the Canteen entrance, each with a map label and its own
//    entrance, so they can be chosen in the navigation section and are reached by the same footpath as the Canteen.
// Edits the generated data files in place and is safe to run again. Run it after tools/build_sjec_campus.js:
//   node tools/place_canteen_front.js
// It also adds the short grey road that joins the canteen car park to the road past the Workshops.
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
const near = (p, q, tol = 0.06) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;

// the building: its walls, and the long wall that faces the car park
const poly = O.data.buildings.find((b) => b.id === 'bldg-canteen-main').poly;   // [NW end, east corner, south corner, west corner]
const [NW, EAST] = poly, len = Math.hypot(NW[0] - EAST[0], NW[1] - EAST[1]);
const along = [(NW[0] - EAST[0]) / len, (NW[1] - EAST[1]) / len];
const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
let out = [along[1], -along[0]];
if ((EAST[0] - cx) * out[0] + (EAST[1] - cy) * out[1] < 0) out = [-out[0], -out[1]];   // pointing away from the building
const onWall = (f, away) => [r2(EAST[0] + (NW[0] - EAST[0]) * f + out[0] * away), r2(EAST[1] + (NW[1] - EAST[1]) * f + out[1] * away)];

const OLD_DOOR = [-198.28, 20.11], OLD_END = [-201.9, 27.03], CORNER = [-188, 30];
const DOOR = onWall(0.25, 1);                 // the Canteen entrance, on the car-park wall near the east corner
const XEROX = onWall(0.40, 1), BANK = onWall(0.55, 1);   // beside the Canteen entrance, further along the same wall

const G = C.data.floors[0];
// the other ways in come off: the old door beside the road, the short cut through the building, the loop round its west corner
const cut = (c) => (near(c.a, OLD_DOOR) || near(c.b, OLD_DOOR))
  || (near(c.a, OLD_END) && near(c.b, CORNER)) || (near(c.b, OLD_END) && near(c.a, CORNER))
  || (near(c.a, OLD_END) && near(c.b, [-225, 35])) || (near(c.b, OLD_END) && near(c.a, [-225, 35]));
G.corridors = G.corridors.filter((c) => !cut(c) && !c.canteenFront);
// the footpath runs along the wall: east corner, Canteen entrance, Xerox Centre, Bank
for (const [a, b] of [[CORNER, DOOR], [DOOR, XEROX], [XEROX, BANK]]) G.corridors.push({ a, b, zone: 'walkway', canteenFront: true });

const room = (id) => G.rooms.find((r) => r.id === id);
const put = (id, patch, at, size) => Object.assign(room(id), patch, { door: at, rect: [r2(at[0] - size / 2), r2(at[1] - size / 2), size, size] });
put('CANTEENMAIN-ENT', { name: 'Canteen entrance' }, DOOR, 3);
put('CANTEENMAIN-IN1', { name: 'Punjab National Bank', pill: 'Punjab National Bank', pillZ: 10 }, BANK, 2);
put('CANTEENMAIN-IN2', { name: 'Stationery & Xerox Centre', pill: 'Xerox Centre', pillZ: 4.5 }, XEROX, 2);

// the car park and the road past the Workshops stopped a few metres short of each other: a short grey road joins them
const LINK = 'Road from the canteen car park to the Workshops road';
O.data.roads = O.data.roads.filter((r) => r.name !== LINK);
O.data.roads.push({ name: LINK, kind: 'service', w: 6, pts: [[-145, 37], [-133, 42]], user: true });

save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ door: DOOR, bank: BANK, xerox: XEROX }));
