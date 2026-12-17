/*
 * Academic Block III – map data
 * ------------------------------------------------------------
 * Room layouts are based on the supplied architectural and fire-escape
 * plan photos. Coordinates align them to the existing campus-map grid;
 * they are illustrative, not a measured survey.
 *
 * Units: metres. x runs west -> east, y runs south -> north.
 * Origin (0,0) = south-west corner of the lobby / classroom wing.
 *
 * HOW TO EDIT
 *  - Change a room's name:      edit `name`
 *  - Add the real room number:  fill `no` (e.g. '3602'); it becomes searchable
 *  - Photographed room:         `look` picks its 3D model from js/room-models.js
 *  - Second door:              `door2: [x, y]`; routes end at whichever door is nearer
 *  - Add a room:                copy a line in that floor's `rooms` list
 *  - `verify: true` means the plan label may not match the room's current use.
 */

window.BLOCK3 = (function () {
  const FLOOR_HEIGHT = 3.6;

  // ---- Shared structural grid (same on every floor) -----------------
  const G = {
    bandS: [0, 10.07],          // classroom band, south side
    corr: [10.07, 13.12],       // main E-W corridor (3.05 m wide)
    mid: [13.12, 23.41],        // halls band
    north: [23.41, 33.70],      // north wing rooms
    ncorr: [33.70, 37.70],      // north corridor (4.00 m wide)
    xW: 2.14, xE: 53.84,        // classroom band west / east walls (51.70 m)
    xEast: 57.50,               // east toilet strip edge (+3.66 m)
    hallW: [9.80, 30.16],       // west hall (20.36 m)
    cc: [30.16, 33.21],         // central N-S corridor (3.05 m)
    hallE: [33.21, 53.57],      // east hall (20.36 m)
    roomNW: [20.09, 30.16],     // north-west room (10.07 m)
    roomNE: [33.21, 43.28],     // north-east room (10.07 m)
  };

  // Corridor centre-lines. Doors snap to the nearest one.
  const corridors = [
    [[1.6, 11.6], [55.6, 11.6]],        // main corridor
    [[31.69, 11.6], [31.69, 35.7]],     // central corridor
    [[17.7, 35.7], [35.6, 35.7]],       // north corridor
    [[5.5, 11.6], [5.5, 18.6]],         // lobby, up to stairs and lifts
    [[55.6, 11.6], [55.6, 9.2]],        // to boys' toilet
  ];

  // Outline of one floor slab, used for drawing.
  const outline = [
    [0, 10.07], [G.xW, 10.07], [G.xW, 0], [G.xE, 0],
    [G.xEast, 0], [G.xEast, 13.12], [G.hallE[1], 13.12], [G.hallE[1], 23.41],
    [G.roomNE[1], 23.41], [G.roomNE[1], 33.70], [45.0, 33.70], [45.0, 37.70],
    [20.09, 37.70], [20.09, 40.21], [15.38, 40.21], [15.38, 31.0], [20.09, 31.0],
    [20.09, 23.41], [9.80, 23.41], [3.0, 23.41], [3.0, 19.5], [0, 19.5],
  ];

  const r = (x0, x1, y0, y1) => [x0, y0, x1 - x0, y1 - y0]; // rect [x,y,w,h]

  // Rooms that sit in the same place on every floor.
  const fixed = (f) => [
    // `label: true` shows the name on the map (toilets are otherwise drawn without one)
    { id: `${f}-GT`, name: 'Ladies Washroom', alt: 'girls toilet restroom', type: 'toilet', rect: r(35.5, 44.6, 33.7, 37.46), door: [35.6, 35.7], label: true },
    { id: `${f}-BT`, name: 'Boys Washroom', alt: 'gents toilet restroom', type: 'toilet', rect: r(G.xE, G.xEast, 2.5, 9.2), door: [55.6, 9.2], label: true },
    { id: `${f}-WATER`, name: 'Drinking Water', alt: 'water cooler filter', type: 'water', rect: r(24.0, 25.8, 35.3, 36.1), door: [24.9, 35.7], label: true, labelY: 34.6, look: 'water' },   // on the north-corridor deck, well clear of the north-west stairs on the opposite side of the corridor
    { id: `${f}-LOBBY`, name: f === 'G' ? 'Main Lobby (entrance)' : 'Lift Lobby', type: 'lobby', rect: r(0, 7.6, 10.07, 19.5), door: [3.0, 15.0], landmark: true },
  ];

  // Classroom band split into n equal rooms along the corridor.
  const band = (f, n, mk) => {
    const w = (G.xE - G.xW) / n, out = [];
    for (let i = 0; i < n; i++) {
      const x0 = G.xW + i * w;
      out.push(Object.assign({
        type: 'classroom',
        rect: r(x0, x0 + w, 0, G.bandS[1]),
        door: [x0 + w / 2, G.bandS[1]],
      }, mk(i + 1)));
    }
    return out;
  };

  const room = (id, name, type, x0, x1, y0, y1, edge = 'south', verify = true) => {
    const rect = r(x0, x1, y0, y1);
    const door = edge === 'north' ? [(x0 + x1) / 2, y1]
      : edge === 'east' ? [x1, (y0 + y1) / 2]
        : edge === 'west' ? [x0, (y0 + y1) / 2]
          : [(x0 + x1) / 2, y0];
    return { id, name, type, rect, door, ...(verify ? { verify: true } : {}) };
  };
  const upperWing = (f, westName, eastName, westType = 'office', eastType = 'office') => [
    room(`${f}-NW`, westName, westType, G.roomNW[0], G.roomNW[1], G.north[0], G.north[1], 'east'),
    room(`${f}-NE`, eastName, eastType, G.roomNE[0], G.roomNE[1], G.north[0], G.north[1], 'west'),
  ];
  const fixedRooms = (f) => fixed(f);
  const midWest = (f, index, name, type) => room(
    `${f}-W${index}`, name, type,
    index === 1 ? G.hallW[0] : G.roomNW[0],
    index === 1 ? G.roomNW[0] : G.hallW[1],
    G.mid[0], G.mid[1], 'south',
  );
  const midEast = (f, index, name, type) => room(
    `${f}-E${index}`, name, type,
    index === 1 ? G.roomNE[0] : 43.28,
    index === 1 ? 43.28 : G.hallE[1],
    G.mid[0], G.mid[1], 'south',
  );
  // A room checked on site: real rectangle, door position and 3D model (js/room-models.js).
  const site = (id, name, type, rect, door, look, more = {}) => ({ id, name, type, rect, door, look, ...more });
  const SW = (G.xE - G.xW) / 5;                                  // width of one south-side room
  const south = (i) => r(G.xW + i * SW, G.xW + (i + 1) * SW, 0, G.bandS[1]);
  // South-side classrooms known by their door number, first one nearest the lobby: 3201, 3202 ...
  const numbered = (f, count, alt = () => '') => band(f, count, (i) => ({ id: `${f}-C${i}`, name: `3${f}${pad(i)}`, alt: alt(i) }));
  const withNo = (rm, no, more = {}) => ({ ...rm, no, ...more });
  const pad = (n) => String(n).padStart(2, '0');
  const floors = [
    {
      // From the fire-escape plan on this floor, door photos and a site check (Dec 2026).
      // Where they differ the door boards win: the plan's "Tinkering Lab-1" is now the two NCC rooms.
      code: 'G', label: 'Ground',
      corridors: [...corridors, [[17.7, 35.7], [17.7, 40.21]]],   // the passage marked "Connected to AB II"
      finish: [
        { kind: 'redTile', rect: r(0, 13.2, G.corr[0], G.corr[1]) },
        { kind: 'redTile', rect: r(0, 7.6, G.corr[1], 19.5) },
        { kind: 'creamTile', rect: r(13.2, G.xEast, G.corr[0], G.corr[1]) },
        { kind: 'creamTile', rect: r(G.cc[0], G.cc[1], G.corr[1], G.ncorr[1]) },
        { kind: 'creamTile', rect: r(15.38, G.cc[0], G.ncorr[0], G.ncorr[1]) },
        { kind: 'creamTile', rect: r(15.38, 20.09, G.ncorr[1], 40.21) },
        { kind: 'lifts', at: [7.6, 13.4, 18.8] },        // x of the lift doors, from y to y
      ],
      rooms: [
        site('G-W1', 'Prerana Hall', 'hall', r(G.hallW[0], G.hallW[1], G.mid[0], G.mid[1]), [11.3, G.mid[0]], 'prerana', { no: '3012' }),
        site('G-E1', 'Chemistry Lab', 'lab', r(G.hallE[0], G.hallE[1], G.mid[0], G.mid[1]), [34.6, G.mid[0]], 'chemlab'),
        site('G-NW', 'Physical Education Department', 'office', r(G.roomNW[0], G.roomNW[1], 24.6, G.north[1]), [G.roomNW[1], 25.7], 'pe', { alt: 'PE cabin sports' }),
        site('G-NE', 'NCC Army Wing', 'office', r(G.roomNE[0], G.roomNE[1], G.north[0], 28.55), [G.roomNE[0], 24.6], 'nccArmy'),
        site('G-NE2', 'NCC Naval & Air Wing', 'office', r(G.roomNE[0], G.roomNE[1], 28.55, G.north[1]), [G.roomNE[0], 32.6], 'nccNavalAir', { alt: 'navy airwing' }),
        site('G-C1', 'Melodium & Jam Room', 'hall', south(0), [G.xW + 1.75, G.bandS[1]], 'melodium', { alt: 'SJEC music studio jam room' }),
        site('G-C2', 'Student Lounge', 'hall', south(1), [G.xW + 2 * SW - 2.4, G.bandS[1]], 'lounge', { alt: 'studio lounge' }),
        site('G-C3', 'Applied Engineering (AECAL)', 'lab', south(2), [G.xW + 2 * SW + 1.3, G.bandS[1]], 'workshop', { no: '3003' }),
        site('G-C4', 'Chemistry HOD & Staff Room', 'office', south(3), [G.xW + 3 * SW + 1.3, G.bandS[1]], 'staff'),
        site('G-C5', 'Chemistry Research Center', 'lab', south(4), [G.xW + 4 * SW + 1.3, G.bandS[1]], 'chemlab'),
        { id: 'G-EXIT-AB2', name: 'Exit to Academic Block II', type: 'lobby', rect: r(15.6, 19.8, 38.2, 40.21), door: [17.7, 40.21], landmark: true },
        ...fixedRooms('G'),
      ],
    },
    // Floors 1-7: names and numbers from a site check (Dec 2026). A room without `no` has no confirmed number,
    // and `verify: true` marks names that still come only from the plan photos.
    {
      code: '1', label: 'First', rooms: [
        ...upperWing('1', 'Maths HOD', 'Maths Staff Room'),
        { ...midWest('1', 1, '3106', 'classroom') },
        midWest('1', 2, 'Faculty Amenities', 'office'),
        // one lab across the whole east hall
        { ...room('1-E1', 'Lab', 'lab', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1], 'south', false), no: '3107', door: [34.6, G.mid[0]] },
        ...numbered('1', 5, (n) => `1st Year Classroom ${pad(n)}`),
        ...fixedRooms('1'),
      ],
    },
    {
      code: '2', label: 'Second', rooms: [
        ...upperWing('2', 'Physics HOD & Staff Room', 'Physics Faculty Cabin'),
        withNo(room('2-W1', 'Integrated Lab', 'lab', G.hallW[0], G.hallW[1], G.mid[0], G.mid[1], 'south', false), '3206'),
        withNo(midEast('2', 1, 'Maths Lab', 'lab'), '3208'),
        midEast('2', 2, 'Mathematics Faculty Cabin', 'office'),
        ...numbered('2', 5, (n) => `1st Year Classroom ${pad(n + 5)}`),
        ...fixedRooms('2'),
      ],
    },
    {
      code: '3', label: 'Third', rooms: [
        ...upperWing('3', 'Mechanical HOD', 'Mechanical Staff Room'),
        // 3306 and 3307 are one lab
        withNo(room('3-W1', 'CAED Lab', 'lab', G.hallW[0], G.hallW[1], G.mid[0], G.mid[1], 'south', false), '3306 / 3307', { alt: 'computer aided engineering drawing' }),
        withNo(midEast('3', 1, 'CAED Lab', 'lab'), '3308', { alt: 'computer aided engineering drawing', verify: false }),
        { ...midEast('3', 2, 'CAED Lab', 'lab'), alt: 'computer aided engineering drawing', verify: false },
        ...numbered('3', 5, (n) => `Mechanical Classroom ${pad(n)}`),
        ...fixedRooms('3'),
      ],
    },
    {
      code: '4', label: 'Fourth', rooms: [
        ...upperWing('4', 'CS Faculty Cabins', 'CS Faculty Cabins'),
        // two integrated labs side by side between the lifts and the CS cabins
        withNo(room('4-W1', 'Integrated Lab', 'lab', G.hallW[0], 14.95, G.mid[0], G.mid[1], 'south', false), '3410', { labelY: 21.4 }),   // labelY: name tags staggered, the rooms are narrow
        withNo(room('4-W1B', 'Integrated Lab', 'lab', 14.95, G.roomNW[0], G.mid[0], G.mid[1], 'south', false), '3411', { labelY: 15 }),
        midWest('4', 2, 'CS Faculty Cabins', 'office'),
        room('4-E1', 'Integrated Lab', 'lab', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1], 'south', false),
        ...numbered('4', 5),
        ...fixedRooms('4'),
      ],
    },
    {
      code: '5', label: 'Fifth', rooms: [
        ...upperWing('5', 'HOD Cabin', 'Faculty Cabin'),
        midWest('5', 1, 'Lab 1', 'lab'),
        midWest('5', 2, 'Lab 2', 'lab'),
        // two labs joined into one, each with its own door; put both door numbers in `no` as 'A / B' (near door first)
        { ...room('5-E1', 'Laboratory', 'lab', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1], 'south', false), door: [35.4, G.mid[0]], door2: [51.4, G.mid[0]] },
        ...numbered('5', 6),
        ...fixedRooms('5'),
      ],
    },
    {
      code: '6', label: 'Sixth', rooms: [
        ...upperWing('6', 'ICBS HOD Office', 'ICBS Faculty Cabin'),
        midWest('6', 1, 'Faculty Cabin', 'office'),
        withNo(midWest('6', 2, 'Lab', 'lab'), '3607'),
        withNo(midEast('6', 1, 'DBA Lab', 'lab'), '3609', { verify: false }),
        withNo(midEast('6', 2, 'Artificial Intelligence Lab', 'lab'), '3608'),
        ...numbered('6', 6, (n) => `Tutorial Room ${pad(n)}`),
        ...fixedRooms('6'),
      ],
    },
    {
      code: '7', label: 'Seventh', rooms: [
        room('7-DEAN', 'MBA Dean', 'office', G.roomNW[0], G.roomNW[1], G.north[0], 28.5, 'east'),
        room('7-MEETING', 'Meeting Room', 'hall', G.roomNW[0], G.roomNW[1], 28.5, G.north[1], 'east'),
        room('7-HR', 'HR Faculty Room', 'office', G.roomNE[0], 43.28, G.north[0], G.north[1], 'west'),
        withNo(room('7-RESEARCH', 'Research Lab', 'lab', G.hallW[0], G.roomNW[0], G.mid[0], G.mid[1], 'south'), '3705'),
        withNo(room('7-COMPUTER', 'Computer Lab', 'lab', G.roomNW[0], G.hallW[1], G.mid[0], G.mid[1], 'south'), '3706'),
        room('7-SPORTS', 'Spoorthi Hall', 'hall', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1], 'south', false),
        { ...room('7-C1', '3701', 'classroom', G.xW, 10.75, 0, G.bandS[1], 'north', false), alt: 'Tutorial Room 01' },
        room('7-C2', 'Faculty Cabin 01', 'office', 10.75, 19.36, 0, G.bandS[1], 'north'),
        room('7-C3', 'Faculty Cabin 02', 'office', 19.36, 28.0, 0, G.bandS[1], 'north'),
        { ...room('7-C4', '3702', 'classroom', 28.0, 37.0, 0, G.bandS[1], 'north', false), alt: 'Tutorial Room 02' },
        { ...room('7-C5', '3703', 'classroom', 37.0, 45.0, 0, G.bandS[1], 'north', false), alt: 'Tutorial Room 03' },
        { ...room('7-C6', '3704', 'classroom', 45.0, G.xE, 0, G.bandS[1], 'north', false), alt: 'Tutorial Room 04' },
        ...fixedRooms('7'),
      ],
    },
  ];
  // ---- furniture for floors 1-7 (models in js/room-models.js) ----
  // Chosen from the room's type and name, so a renamed or added room is furnished by itself. Set `look` to override.
  const lookFor = ({ type, name }) => {
    if (type === 'classroom') return 'classroom';
    if (type === 'lab') return /^Lab$|maths|research/i.test(name) ? 'labTables' : 'computers';
    if (type === 'office') return /faculty (cabin|room)|staff room/i.test(name) ? 'cabins' : 'office';
    if (type === 'hall') return /meeting/i.test(name) ? 'meeting' : 'hall';
    return null;
  };
  floors.filter((F) => F.code !== 'G').forEach((F) => F.rooms.forEach((rm) => {
    const look = rm.look || lookFor(rm);
    if (!look) return;
    rm.look = look;
    // classrooms, labs and halls are entered near the end closest to the lobby, as on the ground-floor plan
    const [x, , w] = rm.rect, middle = Math.abs(rm.door[0] - (x + w / 2)) < 0.01;
    if (middle && ['classroom', 'labTables', 'computers', 'hall'].includes(look)) rm.door = [x + 1.3, rm.door[1]];
  }));
  // keep floors in vertical order
  const order = ['G', '1', '2', '3', '4', '5', '6', '7'];
  floors.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));

  // ---- Vertical connections ----------------------------------------
  // `door` = where you enter it on each floor. `cost` = metres-equivalent per floor.
  const connectors = [
    { id: 'STA', name: 'Main Staircase', kind: 'stairs', rect: r(3.0, 9.8, 19.5, 23.41), door: [5.5, 19.5], costPerFloor: 14 },
    { id: 'STB', name: 'North-west Staircase', kind: 'stairs', rect: r(15.38, 20.09, 33.7, 40.21), door: [17.7, 35.7], costPerFloor: 14, verify: true,
      floors: ['1', '2', '3', '4', '5', '6', '7'] },   // the ground-floor plan shows an open passage to AB-II here, no stairs
    { id: 'L1', name: 'Lift B', kind: 'lift', rect: r(7.6, 9.8, 13.4, 16.1), door: [7.6, 14.75], costPerFloor: 3, waitCost: 24 },
    { id: 'L2', name: 'Lift A', kind: 'lift', rect: r(7.6, 9.8, 16.1, 18.8), door: [7.6, 17.45], costPerFloor: 3, waitCost: 24 },
  ];

  return { name: 'Academic Block III', campus: 'St Joseph Engineering College', FLOOR_HEIGHT, grid: G, corridors, outline, floors, connectors, lookFor };
})();
