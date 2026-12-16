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
 *  - Add a room:                copy a line in that floor's `rooms` list
 *  - `verify: true` means the plan label may not match the room's current use.
 *  - Fifth-floor rooms are provisional because no fifth-floor plan was supplied.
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
    { id: `${f}-GT`, name: "Girls' Toilet", type: 'toilet', rect: r(35.5, 44.6, 33.7, 37.46), door: [35.6, 35.7] },
    { id: `${f}-BT`, name: "Boys' Toilet", type: 'toilet', rect: r(G.xE, G.xEast, 2.5, 9.2), door: [55.6, 9.2] },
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
  const southBand = (f, count, makeName) => band(f, count, (index) => ({
    id: `${f}-C${index}`,
    name: makeName(index),
    verify: true,
  }));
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
    {
      code: '1', label: 'First', rooms: [
        ...upperWing('1', 'Maths HOD', 'Maths Staff Room'),
        midWest('1', 1, 'Class Room', 'classroom'),
        midWest('1', 2, 'Faculty Amenities', 'office'),
        midEast('1', 1, 'Sophia Chamber', 'office'),
        midEast('1', 2, 'Physics Research Center', 'lab'),
        ...southBand('1', 5, (n) => `1st Year Classroom ${pad(n)}`),
        ...fixedRooms('1'),
      ],
    },
    {
      code: '2', label: 'Second', rooms: [
        ...upperWing('2', 'Physics HOD & Staff Room', 'Physics Research Center', 'office', 'lab'),
        midWest('2', 1, 'Physics Lab', 'lab'),
        midEast('2', 1, 'Maths Lab', 'lab'),
        midEast('2', 2, 'Mathematics Faculty Cabin', 'office'),
        ...southBand('2', 5, (n) => `1st Year Classroom ${pad(n + 5)}`),
        ...fixedRooms('2'),
      ],
    },
    {
      code: '3', label: 'Third', rooms: [
        ...upperWing('3', 'Mechanical HOD', 'Mechanical Staff Room'),
        midWest('3', 1, 'Computer Aided Manufacturing Lab', 'lab'),
        midWest('3', 2, 'Project Lab', 'lab'),
        midEast('3', 1, 'CAD Lab', 'lab'),
        ...southBand('3', 5, (n) => `Mechanical Classroom ${pad(n)}`),
        ...fixedRooms('3'),
      ],
    },
    {
      code: '4', label: 'Fourth', rooms: [
        ...upperWing('4', 'Mechanical Staff Room', 'Mechanical Staff Room'),
        midWest('4', 1, 'Computer Integrated Manufacturing Lab', 'lab'),
        midWest('4', 2, 'Mechanical Measurements & Metrology Lab', 'lab'),
        midEast('4', 1, 'Design Lab', 'lab'),
        midEast('4', 2, 'Mechanical Staff Room', 'office'),
        room('4-C1', 'Industrial Automation & PLC Lab', 'lab', G.xW, 12.48, 0, G.bandS[1], 'north'),
        room('4-C2', 'Lecture Hall 01', 'hall', 12.48, 22.8, 0, G.bandS[1], 'north'),
        room('4-C3', 'Lecture Hall 02', 'hall', 22.8, G.cc[0], 0, G.bandS[1], 'north'),
        room('4-C4', 'Research Center', 'lab', G.cc[1], 43.28, 0, G.bandS[1], 'north'),
        room('4-C5', 'Heat Transfer Lab', 'lab', 43.28, G.xE, 0, G.bandS[1], 'north'),
        ...fixedRooms('4'),
      ],
    },
    {
      code: '5', label: 'Fifth', rooms: [
        ...upperWing('5', 'Provisional HOD Room', 'Provisional Staff Room'),
        room('5-W1', 'Provisional Seminar Hall', 'hall', G.hallW[0], G.hallW[1], G.mid[0], G.mid[1]),
        room('5-E1', 'Provisional Laboratory', 'lab', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1]),
        ...southBand('5', 6, (n) => `Provisional Tutorial Room ${pad(n)}`),
        ...fixedRooms('5').map((item) => ({ ...item, verify: true })),
      ],
    },
    {
      code: '6', label: 'Sixth', rooms: [
        ...upperWing('6', 'ICBS HOD Office', 'ICBS HOD Staff Room'),
        room('6-HW', 'Webinar Hall', 'hall', G.hallW[0], G.hallW[1], G.mid[0], G.mid[1], 'south'),
        midEast('6', 1, 'DBA Lab', 'lab'),
        midEast('6', 2, 'Artificial Intelligence Lab', 'lab'),
        ...southBand('6', 6, (n) => `Tutorial Room ${pad(n)}`),
        ...fixedRooms('6'),
      ],
    },
    {
      code: '7', label: 'Seventh', rooms: [
        room('7-DEAN', 'MBA Dean', 'office', G.roomNW[0], G.roomNW[1], G.north[0], 28.5, 'east'),
        room('7-MEETING', 'Meeting Room', 'hall', G.roomNW[0], G.roomNW[1], 28.5, G.north[1], 'east'),
        room('7-HR', 'HR Faculty Room', 'office', G.roomNE[0], 43.28, G.north[0], G.north[1], 'west'),
        room('7-RESEARCH', 'Research Lab', 'lab', G.hallW[0], G.roomNW[0], G.mid[0], G.mid[1], 'south'),
        room('7-COMPUTER', 'Computer Lab', 'lab', G.roomNW[0], G.hallW[1], G.mid[0], G.mid[1], 'south'),
        room('7-SPORTS', 'Sports Hall', 'hall', G.hallE[0], G.hallE[1], G.mid[0], G.mid[1], 'south'),
        room('7-C1', 'Tutorial Room 01', 'classroom', G.xW, 10.75, 0, G.bandS[1], 'north'),
        room('7-C2', 'Faculty Cabin 01', 'office', 10.75, 19.36, 0, G.bandS[1], 'north'),
        room('7-C3', 'Faculty Cabin 02', 'office', 19.36, 28.0, 0, G.bandS[1], 'north'),
        room('7-C4', 'Tutorial Room 02', 'classroom', 28.0, 37.0, 0, G.bandS[1], 'north'),
        room('7-C5', 'Tutorial Room 03', 'classroom', 37.0, 45.0, 0, G.bandS[1], 'north'),
        room('7-C6', 'Tutorial Room 04', 'classroom', 45.0, G.xE, 0, G.bandS[1], 'north'),
        ...fixedRooms('7'),
      ],
    },
  ];
  // keep floors in vertical order
  const order = ['G', '1', '2', '3', '4', '5', '6', '7'];
  floors.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));

  // ---- Vertical connections ----------------------------------------
  // `door` = where you enter it on each floor. `cost` = metres-equivalent per floor.
  const connectors = [
    { id: 'STA', name: 'Main Staircase', kind: 'stairs', rect: r(3.0, 9.8, 19.5, 23.41), door: [5.5, 19.5], costPerFloor: 14 },
    { id: 'STB', name: 'North-west Staircase', kind: 'stairs', rect: r(15.38, 20.09, 33.7, 40.21), door: [17.7, 35.7], costPerFloor: 14, verify: true,
      floors: ['1', '2', '3', '4', '5', '6', '7'] },   // the ground-floor plan shows an open passage to AB-II here, no stairs,
    { id: 'L1', name: 'Lift B', kind: 'lift', rect: r(7.6, 9.8, 13.4, 16.1), door: [7.6, 14.75], costPerFloor: 3, waitCost: 24 },
    { id: 'L2', name: 'Lift A', kind: 'lift', rect: r(7.6, 9.8, 16.1, 18.8), door: [7.6, 17.45], costPerFloor: 3, waitCost: 24 },
  ];

  return { name: 'Academic Block III', campus: 'St Joseph Engineering College', FLOOR_HEIGHT, grid: G, corridors, outline, floors, connectors };
})();
