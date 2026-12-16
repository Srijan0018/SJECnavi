/*
 * Academic Block II: what the rooms are really called and numbered, laid over the architect's plan.
 * ------------------------------------------------------------
 * tools/sjec_plans.json gives the room shapes; this file gives their names. Read by tools/build_sjec_campus.js
 * (run `npm run build:campus-data` after a change).
 *
 * ROOMS[floor code][n] is the n-th room of that floor in sjec_plans.json, counted from 1:
 *   name, no     what the door board says; a classroom is named by its number
 *   rect, door, look   optional: outline, entrance point and 3D model, otherwise worked out from the plan
 * Floor codes: G ground, 1 mezzanine, 2 first, 3 second, 4 third, 5 fourth, 6 fifth floor.
 *
 * NUMBERS: only 2401 (Faculty Cabins) has been read off a door. The rest continue that pattern - cabins 01, then
 * the classrooms in the plan's own order - and keep `verify` until somebody has checked them on site.
 */
const classroom = (no, plan) => ({ name: no, alt: `Class Room ${plan}`, type: 'classroom' });
const washrooms = { name: 'Washrooms', alt: 'toilet restroom', label: true, labelY: 74.6 };
// the cabins are L-shaped around the washrooms: drawn as the part in front of them
const besideWashrooms = { rect: [0.94, 66.84, 6.7, 6.56], labelY: 68.2 };
const cabins = (no, more = {}) => ({ name: 'Faculty Cabins', alt: 'staff room', no, ...more });

// mezzanine and first floor share one layout, third and fourth another
const lower = (p) => ({ 1: washrooms, 2: cabins(`${p}01`, besideWashrooms), 3: classroom(`${p}02`, 1), 4: classroom(`${p}03`, 2), 5: classroom(`${p}04`, 2), 6: classroom(`${p}05`, 3), 7: classroom(`${p}06`, 4) });
const upper = (p, more) => ({ 1: washrooms, 2: cabins(`${p}01`, { ...besideWashrooms, ...more }), 3: classroom(`${p}02`, 1), 4: classroom(`${p}03`, 2), 5: classroom(`${p}04`, 3), 6: classroom(`${p}05`, 4), 7: classroom(`${p}06`, 5), 8: classroom(`${p}07`, 6) });

export const ROOMS = {
  G: { 1: { look: 'library' }, 2: { look: 'library' } },
  1: lower('20'),
  2: lower('21'),
  3: {
    1: { name: 'Staff Room', alt: 'room staff' }, 2: { name: 'Boys Washroom', alt: 'gents toilet restroom', label: true }, 4: { name: 'Ladies Washroom', alt: 'girls toilet restroom', label: true },
    5: cabins('2201'), 13: classroom('2202', 1), 11: classroom('2203', 2), 7: classroom('2204', 3), 12: classroom('2205', 4), 10: classroom('2206', 5), 6: classroom('2207', 6), 3: classroom('2208', 7),
    9: { look: 'commonRoom' }, 8: { name: 'CED Computer / CAD Lab', no: '2209' },
  },
  4: upper('23'),
  5: upper('24', { verify: false }),
  6: { 1: { name: 'Kalam Auditorium', alt: 'APJ Abdul Kalam auditorium main hall', look: 'auditorium', door2: [12.69, 55.19], verify: false } },
};

/*
 * The passage at Block III's north-west stairs. The floors are not numbered alike: Block III's 6th floor is level
 * with Block II's 4th, and its 7th with the 5th (Kalam Auditorium). `stated: false` = same offset, not yet checked.
 */
export const PASSAGES = [
  { ab3: '3', ab2: '2', stated: false },
  { ab3: '4', ab2: '3', stated: false },
  { ab3: '5', ab2: '4', stated: false },
  { ab3: '6', ab2: '5', stated: true },
  { ab3: '7', ab2: '6', stated: true },
];
// x of the passage next to the stairs, where it leaves Block III, where it turns, and where the two blocks meet
export const PASSAGE = { x: 18.95, from: 35.7, turn: 55.19, meet: 15.5, door: 12.75, width: 2.2, wall: 40.21 };

// The plan marks a door by a corner of the room. Put it on the wall that faces a corridor, a little in from the corner
// (in the middle for cabins, which have an aisle behind the door).
export function entrance(room, corridors, middle) {
  const [x, y, w, d] = room.rect, [dx, dy] = room.door, near = (a, b) => Math.abs(a - b) < 0.1;
  const gap = (px, py) => Math.min(...corridors.map(([a, b]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * ux + (py - a[1]) * uy) / (ux * ux + uy * uy)));
    return Math.hypot(a[0] + ux * t - px, a[1] + uy * t - py);
  }));
  const along = (value, start, size) => (middle ? start + size / 2 : Math.max(start + 1.3, Math.min(start + size - 1.3, value)));
  const options = [];
  if (near(dx, x) || near(dx, x + w)) options.push([dx < x + w / 2 ? x : x + w, along(dy, y, d)]);
  if (near(dy, y) || near(dy, y + d)) options.push([along(dx, x, w), dy < y + d / 2 ? y : y + d]);
  if (!options.length) return room.door;
  return options.sort((p, q) => gap(...p) - gap(...q))[0];
}
