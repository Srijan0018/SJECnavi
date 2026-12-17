// Re-arranges the north-east corner of the campus, as the team marked it on a screenshot of the 3D map:
//   - the outside road that runs behind the Boys Hostel and down the east side of the car park is removed
//   - the "Student Parking" marker (and the path made only for it) is removed; the grey car park is simply "Parking"
//   - the Substation moves to the spot beside the car park, long side north-south, one corner touching the car park
//   - a road is added from the end of the Bethania road, down past the substation spot, into the car park
//   - the Maintenance Depot and its yard are removed
// Edits the generated data files in place and is safe to run again. Run it after tools/build_sjec_campus.js,
// from the project root:  node tools/place_parking_area.js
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
const near = (p, q, e = 0.05) => Math.abs(p[0] - q[0]) < e && Math.abs(p[1] - q[1]) < e;
const dseg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
};
const G = C.data.floors[0];

// ---- 1. the outside road behind the Boys Hostel (OpenStreetMap way 1376961165) ----
const ROAD_OSM = '1376961165';
O.data.roads = O.data.roads.filter((r) => r.osm !== ROAD_OSM);
const gone = G.corridors.filter((c) => c.osm === ROAD_OSM);
if (gone.length) {
  const metres = gone.reduce((s, c) => s + Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]), 0);
  C.data.paths = { ...C.data.paths, ways: C.data.paths.ways - 1, metres: Math.round(C.data.paths.metres - metres) };
}
G.corridors = G.corridors.filter((c) => c.osm !== ROAD_OSM);

// ---- 2. the Maintenance Depot and its yard ----
O.data.buildings = O.data.buildings.filter((b) => b.id !== 'bldg-depot');
O.data.grounds = O.data.grounds.filter((g) => g.id !== 'parking-depot');
C.data.blocks = C.data.blocks.filter((b) => b.id !== 'DEPOT');
G.rooms = G.rooms.filter((r) => r.id !== 'DEPOT-ENT' && r.block !== 'DEPOT');

// ---- 3. the Substation: north-south, its south-west corner on the slanted top-right edge of the car park ----
const lot = O.data.grounds.find((g) => g.id === 'parking-north').poly;
const SW = 17.2, SL = 43.4;                                   // its real width and length, unchanged
const x1 = 79.2, x0 = r2(x1 - SW), y0 = 176.25;               // x1 = east side, y0 = north end
const A = lot[4], B2 = lot[5];                                // the car park corner (83.5, 213.6) and the next one down the slanted edge
const y1 = r2(A[1] + (B2[1] - A[1]) * (A[0] - x1) / (A[0] - B2[0]));   // the south end: exactly on that edge at x1
const subPoly = [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
const hill = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 8; j++) hill.push([x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * j / 8]);
const T = O.data.terrain, zAt = (x, y) => {                   // the map's terrain heights are in decimetres
  const gx = (x - T.x0) / T.step, gy = (y - T.y0) / T.step, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, Z = (a, b) => T.z[b * T.nx + a];
  return (Z(i, j) * (1 - fx) * (1 - fy) + Z(i + 1, j) * fx * (1 - fy) + Z(i, j + 1) * (1 - fx) * fy + Z(i + 1, j + 1) * fx * fy) / 10;
};
const sub = O.data.buildings.find((b) => b.id === 'bldg-substation');
sub.poly = subPoly; sub.base = r2(hill.reduce((s, p) => s + zAt(...p), 0) / hill.length);
const subB = C.data.blocks.find((b) => b.id === 'SUBSTATION');
Object.assign(subB, { rect: [x0, y0, r2(x1 - x0), r2(y1 - y0)], outline: subPoly });
const subDoor = [r2(x0 - 1.4), r2((y0 + y1) / 2)];             // the door faces the new road, on the west side
Object.assign(G.rooms.find((r) => r.id === 'SUBSTATION-ENT'), { rect: [r2(subDoor[0] - 1.5), r2(subDoor[1] - 1.5), 3, 3], door: subDoor });

// ---- 4. the road into the car park, from where the Bethania road ends ----
const JUNCTION = [-7.84, 174.1];
const ROAD = [JUNCTION, [2.1, 182.1], [10.7, 194.6], [20.7, 206.1], [29.9, 218.0], [39.0, 230.1], [49.5, 241.5], [63.0, 255.5]];
const ROAD_NAME = 'Road to the parking', road45 = O.data.roads.find((r) => r.pts[r.pts.length - 1] && near(r.pts[r.pts.length - 1], JUNCTION, 0.2));
O.data.roads = O.data.roads.filter((r) => r.name !== ROAD_NAME);
O.data.roads.push({ name: ROAD_NAME, kind: 'residential', ped: false, w: 6, pts: ROAD });
G.corridors = G.corridors.filter((c) => !c.lotRoad);
ROAD.slice(1).forEach((p, i) => G.corridors.push({ a: ROAD[i], b: p, zone: 'walkway', lotRoad: true }));
// nothing grows through the new building or road
const inSub = (x, y) => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2;
const onRoad = (x, y) => ROAD.slice(1).some((p, i) => dseg([x, y], ROAD[i], p) < 3 + 1.8);
O.data.trees = O.data.trees.filter((t) => !inSub(t[0], t[1]) && !onRoad(t[0], t[1]));
O.data.palms = (O.data.palms || []).filter((t) => !inSub(t[0], t[1]) && !onRoad(t[0], t[1]));

// ---- 5. "Student Parking" becomes "Parking": the grey car park, reached by the new road ----
const OLD_ACCESS = [[[-36.11, 272.56], [-38.7, 269.1]], [[-38.7, 269.1], [-28.34, 256.88]], [[-28.34, 256.88], [-4.1, 228.3]], [[-4.1, 228.3], [-4.6, 216.2]]];
G.corridors = G.corridors.filter((c) => !OLD_ACCESS.some(([a, b]) => near(c.a, a) && near(c.b, b)));   // the path that was made only for it
const lotDoor = ROAD[ROAD.length - 1];
Object.assign(G.rooms.find((r) => r.id === 'G-STUDENT-PARKING'), { name: 'Parking', rect: [r2(lotDoor[0] - 2), r2(lotDoor[1] - 2), 4, 4], door: lotDoor, byPathOnly: true });   // reached by its road only

save('data/sjec_outdoor.js', O); save('data/sjec_campus.js', C);
console.log(JSON.stringify({ substation: { poly: subPoly, base: sub.base, door: subDoor }, lotDoor, removedRoadSegments: gone.length, roadTouchesJunction: !!road45 }));
