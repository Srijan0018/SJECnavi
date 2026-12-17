/*
 * Plan-bounded, provisional furnishings for indoor campus rooms.
 * The floor-plan rectangles and door points remain the source of room geometry.
 */
(function () {
  const MATERIALS = {
    wall: { color: 0xe9e1d3 },
    wallAccent: { color: 0xb69a78 },
    frame: { color: 0x303b43, metalness: 0.35, roughness: 0.48 },
    wood: { color: 0x815438, roughness: 0.72 },
    desk: { color: 0xd0a66c, roughness: 0.56 },
    trim: { color: 0x523c30 },
    metal: { color: 0x53636b, metalness: 0.55, roughness: 0.34 },
    seat: { color: 0x345c67 },
    upholstery: { color: 0x9b6047, roughness: 0.78 },
    board: { color: 0xeff0e8 },
    boardGreen: { color: 0x244d45, roughness: 0.9 },
    chalk: { color: 0xf0e5bd, emissive: 0x252117 },
    screen: { color: 0x172734, metalness: 0.18, roughness: 0.34 },
    screenGlow: { color: 0x36b9e8, emissive: 0x087bb5, roughness: 0.35 },
    keyboard: { color: 0x27343c, roughness: 0.45 },
    paper: { color: 0xf3ead5 },
    light: { color: 0xffe6a3, emissive: 0xc27a25 },
    storage: { color: 0x725441 },
    shelf: { color: 0x9a7049 },
    bookBlue: { color: 0x315b78 },
    bookRed: { color: 0x9a493b },
    bookGreen: { color: 0x55714d },
    bookGold: { color: 0xc18b3b },
    fixture: { color: 0xe5e8e2, roughness: 0.3 },
    chrome: { color: 0x9aa9ad, metalness: 0.7, roughness: 0.25 },
    plantPot: { color: 0x91563e },
    soil: { color: 0x43372d },
    leaf: { color: 0x39734b, roughness: 0.88 },
    leafLight: { color: 0x6e9a58, roughness: 0.86 },
    accent: { color: 0xb66543 },
    tile: { color: 0xb4a897 },
    blue: { color: 0x2a4a9a },
    gold: { color: 0xe8b23a, metalness: 0.4, roughness: 0.4 },
    ball: { color: 0xc8641e },
  };
  const DETAIL_TYPES = new Set(['classroom', 'office', 'staff', 'hall', 'lab', 'library', 'toilet', 'utility']);

  function roomLayout(room) {
    if (!room || !Array.isArray(room.rect) || !Array.isArray(room.door)) return null;
    const [x, y, width, depth] = room.rect;
    if (![x, y, width, depth, ...room.door].every(Number.isFinite) || width <= 0.8 || depth <= 0.8) return null;

    const x1 = x + width, y1 = y + depth;
    const sides = [
      ['north', Math.abs(room.door[1] - y1)],
      ['south', Math.abs(room.door[1] - y)],
      ['east', Math.abs(room.door[0] - x1)],
      ['west', Math.abs(room.door[0] - x)],
    ].sort((a, b) => a[1] - b[1]);
    const doorSide = sides[0][0];
    const horizontal = doorSide === 'north' || doorSide === 'south';
    const span = horizontal ? width : depth;
    const depthSpan = horizontal ? depth : width;
    const front = { north: 'south', south: 'north', east: 'west', west: 'east' }[doorSide];
    const doorU = horizontal ? room.door[0] - x : room.door[1] - y;
    const point = (u, v) => {
      if (horizontal) return { x: x + u, y: front === 'south' ? y + v : y1 - v };
      return { x: front === 'west' ? x + v : x1 - v, y: y + u };
    };
    return { x, y, width, depth, span, depthSpan, horizontal, doorSide, doorU, point };
  }

  function planRoom(room) {
    const layout = roomLayout(room);
    if (!layout || !DETAIL_TYPES.has(room.type)) return null;
    const { span, depthSpan: depth, doorU } = layout;
    const area = layout.width * layout.depth;
    const items = [];
    const put = (material, u, v, along, across, height, y, rotation = 0) => {
      items.push({ material, u, v, along, across, height, y, rotation });
    };
    const table = (u, v, along, across) => {
      put('desk', u, v, along, across, 0.1, 0.74);
      put('wood', u, v, along, 0.055, 0.09, 0.66);
      [-1, 1].forEach((a) => [-1, 1].forEach((b) => {
        put('metal', u + a * Math.max(0.12, along / 2 - 0.07), v + b * Math.max(0.08, across / 2 - 0.07), 0.055, 0.055, 0.68, 0.36);
      }));
    };
    const chair = (u, v, size = 0.46) => {
      put('seat', u, v, size, size * 0.9, 0.07, 0.48);
      put('upholstery', u, v, size * 0.86, size * 0.73, 0.035, 0.53);
      put('frame', u, v + size * 0.34, size, 0.06, 0.44, 0.76);
      put('upholstery', u, v + size * 0.34, size * 0.84, 0.025, 0.35, 0.77);
      [-1, 1].forEach((a) => [-1, 1].forEach((b) => {
        put('metal', u + a * (size / 2 - 0.04), v + b * (size / 2 - 0.04), 0.035, 0.035, 0.43, 0.22);
      }));
    };
    const monitor = (u, v, scale = 1) => {
      put('screen', u, v, 0.38 * scale, 0.055, 0.3 * scale, 1.04);
      put('screenGlow', u, v - 0.031, 0.31 * scale, 0.012, 0.22 * scale, 1.05);
      put('metal', u, v + 0.015, 0.08 * scale, 0.08, 0.08, 0.84);
      put('keyboard', u, v - 0.22, 0.34 * scale, 0.12, 0.025, 0.82);
      put('metal', u + 0.25 * scale, v - 0.21, 0.06, 0.085, 0.025, 0.82);
    };
    const books = (u, v, count = 4, spacing = 0.13, shelfHeight = 0.86) => {
      const palette = ['bookBlue', 'bookRed', 'bookGreen', 'bookGold'];
      for (let i = 0; i < count; i++) {
        const height = 0.2 + (i % 3) * 0.045;
        put(palette[i % palette.length], u + (i - (count - 1) / 2) * spacing, v,
          0.09, 0.15, height, shelfHeight + height / 2);
      }
    };
    const plant = (u, v, size = 1) => {
      put('cylinder-plantPot', u, v, 0.36 * size, 0.36 * size, 0.34 * size, 0.19 * size);
      put('cylinder-soil', u, v, 0.27 * size, 0.27 * size, 0.025 * size, 0.37 * size);
      put('cylinder-wood', u, v, 0.065 * size, 0.065 * size, 0.52 * size, 0.63 * size);
      [[-0.2, -0.02], [0.19, 0.01], [0, -0.19], [-0.12, 0.17], [0.13, 0.18]].forEach(([du, dv], i) => {
        put(`${i % 2 ? 'sphere-leaf' : 'sphere-leafLight'}`, u + du * size, v + dv * size,
          0.28 * size, 0.23 * size, 0.2 * size, (0.91 + (i % 2) * 0.12) * size);
      });
    };
    const wallArt = (u, v, width = 0.72) => {
      put('trim', u, v, width, 0.045, 0.5, 1.58);
      put('paper', u, v - 0.026, width * 0.82, 0.018, 0.38, 1.58);
      put('accent', u, v - 0.039, width * 0.42, 0.012, 0.07, 1.58);
    };
    const centerU = span / 2;
    const usableDeskWidth = Math.max(0.7, Math.min(1.5, span - 0.8));
    const deskDepth = Math.max(0.5, Math.min(0.72, depth - 1.2));

    // ---- rooms with a function of their own (from the room names in the architect's plans) ----
    // v = 0 is the wall facing the door, v = depth the door wall. A chair faces the far wall unless it is turned round.
    const chairFacing = (u, v, size, towardDoor) => {
      const s = towardDoor ? -1 : 1;
      put('seat', u, v, size, size * 0.9, 0.07, 0.48);
      put('upholstery', u, v, size * 0.86, size * 0.73, 0.035, 0.53);
      put('frame', u, v + s * size * 0.34, size, 0.06, 0.44, 0.76);
      put('upholstery', u, v + s * size * 0.34, size * 0.84, 0.025, 0.35, 0.77);
      [-1, 1].forEach((a) => [-1, 1].forEach((b) => put('metal', u + a * (size / 2 - 0.04), v + b * (size / 2 - 0.04), 0.035, 0.035, 0.43, 0.22)));
    };
    const sofa = (u, v, len, towardDoor) => {
      const s = towardDoor ? -1 : 1;
      put('upholstery', u, v, len, 0.82, 0.32, 0.3);
      put('upholstery', u, v + s * 0.33, len, 0.18, 0.55, 0.62);
      [-1, 1].forEach((k) => put('upholstery', u + k * (len / 2 - 0.09), v, 0.18, 0.82, 0.22, 0.56));
      put('wood', u, v, len - 0.1, 0.7, 0.06, 0.1);
    };
    const coffeeTable = (u, v, w = 0.9, d = 0.5) => { put('wood', u, v, w, d, 0.05, 0.42); put('trim', u, v, w - 0.12, d - 0.1, 0.38, 0.21); };
    const cabinet = (u, v, w, h = 1.5) => { put('storage', u, v, w, 0.42, h, h / 2); put('shelf', u, v - 0.2, w - 0.08, 0.02, h - 0.12, h / 2); put('chrome', u, v - 0.22, 0.04, 0.02, 0.12, h * 0.55); };
    const namedLayout = () => {
      const nm = room.name || '';
      if (/board ?room|conference/i.test(nm)) {
        const L = Math.max(2, Math.min(span - 1.6, 7)), W = Math.min(1.5, depth * 0.34), v0 = depth * 0.5;
        put('desk', centerU, v0, L, W, 0.1, 0.74); put('wood', centerU, v0, L - 0.4, W - 0.4, 0.58, 0.4);
        const n = Math.max(2, Math.floor(L / 0.78));
        for (let i = 0; i < n; i++) { const u = centerU - L / 2 + (i + 0.5) * L / n; chairFacing(u, v0 - W / 2 - 0.34, 0.46, true); chairFacing(u, v0 + W / 2 + 0.34, 0.46, false); }
        chairFacing(centerU - L / 2 - 0.4, v0, 0.46, false);
        put('frame', centerU, 0.16, Math.min(4.2, span - 1), 0.08, 1.4, 1.72); put('screen', centerU, 0.13, Math.min(3.9, span - 1.3), 0.035, 1.24, 1.75); put('screenGlow', centerU, 0.105, Math.min(3.65, span - 1.55), 0.015, 1.0, 1.75);
        cabinet(span * 0.12, 0.4, 1.1, 0.9); cabinet(span * 0.88, 0.4, 1.1, 0.9);
        plant(span * 0.07, depth * 0.55, 0.9); plant(span * 0.93, depth * 0.55, 0.9);
        return true;
      }
      if (/principal|director|chairman|president/i.test(nm)) {
        const dw = Math.min(2.1, span - 1.1), dv = Math.min(depth * 0.4, depth - 2.4);
        put('desk', centerU, dv, dw, 0.95, 0.1, 0.76); put('wood', centerU, dv, dw - 0.1, 0.85, 0.62, 0.4);
        put('paper', centerU - dw * 0.25, dv + 0.1, 0.4, 0.3, 0.02, 0.82); monitor(centerU + dw * 0.18, dv - 0.12, 1.0);
        put('frame', centerU, dv - 0.78, 0.62, 0.1, 0.95, 1.0); chairFacing(centerU, dv - 0.78, 0.55, true);       // the high-backed chair behind the desk
        chairFacing(centerU - 0.5, dv + 0.82, 0.44, false); chairFacing(centerU + 0.5, dv + 0.82, 0.44, false);    // two visitors' chairs facing the desk
        cabinet(span * 0.25, 0.28, Math.min(1.5, span * 0.3), 1.7); cabinet(span * 0.75, 0.28, Math.min(1.5, span * 0.3), 1.7);
        put('blue', span * 0.9, 0.24, 0.05, 0.05, 1.6, 0.8); put('gold', span * 0.9, 0.24, 0.5, 0.012, 0.34, 1.6);   // flag stand
        if (depth > 5.2) { sofa(span * 0.2, depth - 1.0, Math.min(2.0, span * 0.35), true); coffeeTable(span * 0.2, depth - 1.9); }
        plant(span * 0.93, depth * 0.45, 0.9); wallArt(centerU, 0.12, 0.9);
        return true;
      }
      if (/strong ?room|vault/i.test(nm)) {
        const n = Math.max(1, Math.min(4, Math.floor(span / 1.15)));
        for (let i = 0; i < n; i++) { const u = span * (i + 1) / (n + 1); put('metal', u, 0.45, 0.8, 0.7, 1.45, 0.73); put('frame', u, 0.78, 0.6, 0.04, 1.2, 0.76); put('chrome', u + 0.2, 0.82, 0.07, 0.04, 0.07, 0.8); }
        put('storage', span * 0.5, depth - 0.45, Math.min(1.8, span - 0.6), 0.45, 1.2, 0.6);
        return true;
      }
      if (/parlour|waiting|reception|visitor/i.test(nm)) {
        const long = span > depth;
        if (area > 24) { put('wood', span * 0.5, 0.55, Math.min(3.2, span - 1.2), 0.7, 1.05, 0.52); put('screen', span * 0.5, 0.2, 1.3, 0.04, 0.5, 1.6); chairFacing(span * 0.5, 1.15, 0.5, true); }
        const rows = Math.max(1, Math.min(3, Math.floor((depth - 2.6) / 2.4)));
        for (let r = 0; r < rows; r++) { const v = 2.6 + r * 2.3; sofa(span * 0.28, v, Math.min(1.9, span * 0.4), false); sofa(span * 0.72, v, Math.min(1.9, span * 0.4), false); coffeeTable(span * 0.5, v - 0.1, 0.8, 0.5); }
        if (!long || area <= 24) { /* small rooms: one sofa set */ }
        plant(span * 0.07, depth * 0.3, 1.0); plant(span * 0.93, depth * 0.3, 1.0); wallArt(centerU, 0.12, 1.0);
        return true;
      }
      if (/secretary/i.test(nm)) {
        const dv = Math.min(depth * 0.45, depth - 2.0), dw = Math.min(1.6, span - 1.0);
        put('desk', centerU, dv, dw, 0.8, 0.1, 0.74); put('wood', centerU, dv, dw - 0.1, 0.7, 0.62, 0.4); monitor(centerU, dv - 0.1, 0.95); put('paper', centerU - dw * 0.3, dv + 0.1, 0.4, 0.3, 0.02, 0.8);
        chairFacing(centerU, dv + 0.7, 0.46, false); chairFacing(centerU, dv - 0.68, 0.44, true);
        cabinet(span * 0.82, 0.3, Math.min(1.2, span * 0.3)); if (span > 3.4) { sofa(span * 0.22, depth - 0.8, 1.5, true); }
        plant(span * 0.1, depth * 0.22, 0.8);
        return true;
      }
      if (/interview/i.test(nm)) {
        const tw = Math.min(1.5, span - 1.2), v0 = depth * 0.5;
        put('desk', centerU, v0, tw, 0.8, 0.1, 0.74); put('wood', centerU, v0, tw - 0.1, 0.7, 0.62, 0.4);
        chairFacing(centerU, v0 - 0.7, 0.46, true); chairFacing(centerU - tw * 0.25, v0 + 0.7, 0.44, false); chairFacing(centerU + tw * 0.25, v0 + 0.7, 0.44, false);
        put('paper', centerU, v0, 0.3, 0.22, 0.02, 0.8); plant(span * 0.1, depth * 0.2, 0.7);
        return true;
      }
      if (/dining|canteen|mess/i.test(nm)) {
        const columns = Math.max(1, Math.floor((span - 1.0) / 2.2)), rows = Math.max(1, Math.floor((depth - 1.6) / 2.1));
        for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
          const u = span * (c + 1) / (columns + 1), v = 1.1 + r * (depth - 2.2) / Math.max(1, rows - 1 || 1);
          const vv = rows === 1 ? depth * 0.5 : v;
          put('desk', u, vv, 1.7, 0.8, 0.07, 0.74); put('wood', u, vv, 1.5, 0.08, 0.66, 0.38);
          [-0.55, 0.55].forEach((k) => { chairFacing(u + k, vv - 0.62, 0.4, true); chairFacing(u + k, vv + 0.62, 0.4, false); });
        }
        put('wood', span - 0.3, depth * 0.5, 0.5, Math.min(3.5, depth - 1), 0.95, 0.48);   // serving counter along the side wall
        plant(0.6, 0.6, 0.8);
        return true;
      }
      if (/sports/i.test(nm)) {
        const dv = Math.min(depth * 0.45, depth - 2.0);
        put('desk', centerU, dv, Math.min(1.6, span - 1), 0.8, 0.1, 0.74); put('wood', centerU, dv, Math.min(1.5, span - 1.1), 0.7, 0.62, 0.4); chairFacing(centerU, dv + 0.7, 0.46, false); chairFacing(centerU, dv - 0.68, 0.44, true);
        put('storage', span * 0.2, 0.3, Math.min(1.6, span * 0.4), 0.42, 1.7, 0.85); put('bookGold', span * 0.2, 0.1, 1.0, 0.02, 0.1, 1.3); put('bookGold', span * 0.2, 0.1, 0.8, 0.02, 0.1, 0.8); put('ball', span * 0.8, 0.5, 0.3, 0.3, 0.3, 0.15);
        return true;
      }
      if (/toilet|washroom|restroom|lavator/i.test(nm)) {
        const stalls = Math.max(1, Math.min(6, Math.floor((span - 0.4) / 1.05)));
        const sw = (span - 0.4) / stalls;
        for (let i = 0; i < stalls; i++) {
          const u = 0.2 + sw * (i + 0.5);
          put('fixture', u, 0.55, 0.42, 0.55, 0.4, 0.22); put('fixture', u, 0.28, 0.4, 0.16, 0.32, 0.56); put('chrome', u + 0.18, 0.28, 0.04, 0.05, 0.05, 0.76);
          put('frame', 0.2 + sw * i, 0.75, 0.04, 1.5, 1.1, 0.58);   // partition between cubicles
          put('frame', u, 1.5, sw - 0.08, 0.04, 1.0, 0.55);       // cubicle door
        }
        put('frame', span - 0.2, 0.75, 0.04, 1.5, 1.1, 0.58);
        const basins = Math.max(1, Math.min(4, Math.floor((span - 0.6) / 1.2)));
        for (let i = 0; i < basins; i++) {
          const u = span * (i + 1) / (basins + 1), v = Math.max(2.3, depth - 0.6);
          put('fixture', u, v, 0.5, 0.4, 0.14, 0.82); put('chrome', u, v + 0.15, 0.04, 0.04, 0.2, 0.95); put('screen', u, v + 0.22, 0.5, 0.02, 0.55, 1.35);
        }
        return true;
      }
      return false;
    };
    if (namedLayout()) {
      /* a room with its own layout, above */
    } else if (room.type === 'classroom') {
      const columns = span >= 8.5 ? 3 : span >= 5.2 ? 2 : 1;
      const benchWidth = Math.min(1.55, (span - 0.8 - (columns - 1) * 0.72) / columns);
      const gap = 0.72;
      const start = (span - (columns * benchWidth + (columns - 1) * gap)) / 2 + benchWidth / 2;
      const rowPitch = 1.25, front = 3.55, doorClearance = Math.min(1.4, depth * 0.25);
      const rows = Math.max(1, Math.min(4, Math.floor((depth - front - doorClearance - 0.85) / rowPitch) + 1));
      for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
        const u = start + c * (benchWidth + gap), v = front + r * rowPitch;
        table(u, v, benchWidth, 0.62);
        put('seat', u, v + 0.67, benchWidth * 0.88, 0.42, 0.09, 0.47);
        put('upholstery', u, v + 0.67, benchWidth * 0.82, 0.34, 0.035, 0.52);
        put('wood', u, v + 0.84, benchWidth * 0.82, 0.06, 0.38, 0.72);
        put('metal', u, v + 0.67, benchWidth * 0.82, 0.05, 0.42, 0.23);
        put('metal', u, v + 0.46, 0.055, 0.06, 0.54, 0.36);
      }
      table(centerU, 2.05, Math.min(1.4, span - 0.6), 0.68);
      chair(centerU, 2.82, 0.48);
      put('frame', centerU, 0.16, Math.min(5.2, span - 1.0), 0.09, 1.35, 1.58);
      put('boardGreen', centerU, 0.105, Math.min(4.98, span - 1.2), 0.035, 1.12, 1.58);
      put('chalk', centerU, 0.08, Math.min(3.2, span - 2.0), 0.012, 0.035, 1.83);
      put('board', centerU, 0.08, Math.min(0.82, span * 0.14), 0.014, 0.035, 1.48);
      put('board', centerU, 0.08, Math.min(0.82, span * 0.14), 0.014, 0.035, 1.38);
      put('wood', centerU, 0.22, Math.min(5.0, span - 1.1), 0.13, 0.055, 0.98);
      put('screen', centerU, 0.14, Math.min(3.15, span - 2.2), 0.045, 1.38, 2.25);
      put('screenGlow', centerU, 0.11, Math.min(2.92, span - 2.45), 0.018, 1.16, 2.25);
      put('frame', centerU, 1.42, 0.3, 0.2, 0.1, 2.72);
      put('light', centerU, 0.16, Math.min(3.1, span - 2.0), 0.025, 0.045, 2.66);
      const noticeU = doorU < span / 2 ? span - 0.55 : 0.55;
      wallArt(noticeU, 0.12, 0.52);
      books(centerU - Math.min(0.4, span * 0.12), 2.03, 3, 0.12);
      plant(span * 0.12, depth * 0.22, 0.82);
      plant(span * 0.88, depth * 0.22, 0.82);
    } else if (room.type === 'office' || room.type === 'staff') {
      const isStaff = /staff room|faculty room/i.test(room.name || '');
      const stations = isStaff ? Math.max(1, Math.min(4, Math.floor(area / 18))) : 1;
      const deskV = Math.max(0.65, Math.min(depth - 1.85, depth * 0.42));
      const columns = Math.min(stations, span >= 6 ? 2 : 1);
      const rows = Math.ceil(stations / columns);
      for (let i = 0; i < stations; i++) {
        const col = i % columns, row = Math.floor(i / columns);
        const u = columns === 1 ? (doorU < span / 2 ? span * 0.68 : span * 0.32) : span * (col + 1) / (columns + 1);
        const v = Math.min(depth - 1.65, deskV + row * Math.min(1.45, (depth - deskV - 1.65) / Math.max(1, rows - 1)));
        const w = Math.min(usableDeskWidth, span / (columns + 0.7));
        table(u, v, w, deskDepth);
        chair(u, Math.min(depth - 0.45, v + deskDepth * 0.9), 0.44);
        monitor(u, v - 0.12, 0.9);
        put('paper', u - w * 0.27, v - 0.12, 0.22, 0.18, 0.025, 0.81);
        put('accent', u + w * 0.28, v - 0.18, 0.11, 0.09, 0.08, 0.84);
        put('light', u + w * 0.3, v + 0.16, 0.24, 0.045, 0.045, 1.02);
        books(u - w * 0.27, v + 0.1, 3, 0.1);
      }
      if (/hod/i.test(room.name || '')) {
        [-1, 0, 1].forEach((offset) => chair(centerU + offset * 0.62, Math.max(0.4, deskV - 0.9), 0.42));
      } else if (!isStaff) {
        const visitors = area > 25 ? 2 : 1;
        for (let i = 0; i < visitors; i++) {
          chair(centerU + (i - (visitors - 1) / 2) * 0.55, Math.max(0.35, deskV - 0.9), 0.4);
        }
      }
      if (area > 13) {
        const shelfU = span * 0.78;
        const shelfWidth = Math.min(1.25, span * 0.32);
        put('storage', shelfU, 0.35, shelfWidth, 0.38, 1.4, 0.72);
        [0.36, 0.76, 1.16].forEach((level) => {
          put('shelf', shelfU, 0.13, shelfWidth, 0.42, 0.045, level);
          books(shelfU, 0.13, 4, Math.min(0.18, shelfWidth / 5), level + 0.025);
        });
      }
      if (span > 2.6 && depth > 2.6) {
        plant(span * 0.12, depth * 0.2, 0.72);
        wallArt(span * 0.52, 0.12, Math.min(0.8, span * 0.22));
      }
    } else if (room.type === 'hall') {
      if (/dining|canteen/i.test(room.name || '')) {
        const count = area > 35 ? 3 : area > 18 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const u = span * (i + 1) / (count + 1), v = depth * 0.5;
          table(u, v, Math.min(1.35, span / (count + 1) * 0.65), Math.min(0.72, depth * 0.28));
          chair(u, v - 0.58, 0.4); chair(u, v + 0.58, 0.4);
          plant(u, depth * 0.2, 0.62);
        }
      } else if (/seminar|webinar|prerana|lecture/i.test(room.name || '')) {
        const columns = span > 8 ? 5 : span > 5 ? 3 : 2;
        const rows = Math.min(5, Math.max(2, Math.floor((depth - 2) / 1.05)));
        for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
          const u = span * (c + 1) / (columns + 1), v = 2.0 + r * 0.95;
          chair(u, Math.min(depth - 1.2, v), 0.36);
          if (c % 2 === 0) put('desk', u, Math.min(depth - 0.9, v - 0.26), 0.58, 0.2, 0.055, 0.76);
        }
        put('frame', centerU, 0.16, Math.min(5.2, span - 0.9), 0.08, 1.5, 1.72);
        put('screen', centerU, 0.13, Math.min(4.8, span - 1.2), 0.035, 1.34, 1.75);
        put('screenGlow', centerU, 0.105, Math.min(4.55, span - 1.45), 0.015, 1.1, 1.75);
        table(centerU, Math.min(depth - 1.2, 1.05), 0.95, 0.58);
        put('wood', centerU, 1.05, 0.2, 0.38, 0.78, 1.16);
        put('paper', centerU, 0.98, 0.56, 0.28, 0.025, 0.84);
        plant(span * 0.12, depth * 0.22, 0.82);
        plant(span * 0.88, depth * 0.22, 0.82);
      } else {
        const chairs = Math.min(10, Math.max(4, Math.floor(area / 3)));
        const width = Math.min(2.4, span - 1);
        table(centerU, depth * 0.55, width, Math.min(1.0, depth * 0.2));
        for (let i = 0; i < Math.min(chairs, 8); i++) {
          const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
          chair(centerU + side * (width * 0.32), depth * 0.55 + (row - 1.5) * 0.42, 0.4);
        }
      }
    } else if (room.type === 'lab') {
      const computing = /computer|cad|cisco|iot/i.test(room.name || '');
      const columns = span >= 10 ? 3 : span >= 6 ? 2 : 1;
      const rows = Math.max(1, Math.min(4, Math.floor((depth - 1.6) / 1.5)));
      for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
        const u = span * (c + 1) / (columns + 1), v = 1.05 + r * 1.45;
        table(u, Math.min(depth - 1.1, v), Math.min(1.7, span / (columns + 0.6)), 0.72);
        if (computing) {
          monitor(u, Math.min(depth - 1.1, v - 0.12), 1.05);
          put('accent', u + 0.38, Math.min(depth - 1.1, v + 0.12), 0.12, 0.12, 0.04, 0.84);
        }
        else {
          put('fixture', u, Math.min(depth - 1.1, v), 0.38, 0.3, 0.18, 0.96);
          put('chrome', u - 0.28, Math.min(depth - 1.1, v + 0.13), 0.08, 0.08, 0.33, 1.08);
          put('fixture', u + 0.27, Math.min(depth - 1.1, v - 0.15), 0.18, 0.16, 0.12, 0.9);
        }
        chair(u, Math.min(depth - 0.55, v + 0.62), 0.38);
      }
      if (area > 25) {
        const cabinetU = span * 0.8;
        put('storage', cabinetU, 0.35, Math.min(1.4, span * 0.28), 0.4, 1.5, 0.75);
        put('accent', cabinetU, 0.135, Math.min(0.45, span * 0.08), 0.018, 0.06, 1.5);
      }
      if (span > 5) wallArt(centerU, 0.12, Math.min(1.2, span * 0.24));
    } else if (room.type === 'library') {
      [0.25, span - 0.25].forEach((u) => {
        put('storage', u, depth / 2, 0.4, depth - 0.8, 1.7, 0.85);
        [0.35, 0.78, 1.22].forEach((level, row) => {
          put('shelf', u, depth / 2, 0.46, depth - 0.88, 0.055, level);
          const count = Math.max(2, Math.min(10, Math.floor((depth - 1) / 0.6)));
          for (let i = 0; i < count; i++) {
            const material = ['bookBlue', 'bookRed', 'bookGreen', 'bookGold'][(i + row) % 4];
            put(material, u, 0.65 + i * (depth - 1.3) / Math.max(1, count - 1),
              0.28, 0.1, 0.25 + (i % 3) * 0.035, level + 0.17);
          }
        });
      });
      const count = Math.max(1, Math.min(4, Math.floor(area / 30)));
      for (let i = 0; i < count; i++) {
        const u = span * (i + 1) / (count + 1), v = depth * 0.5;
        table(u, v, Math.min(1.5, span / (count + 1) * 0.8), 0.75);
        chair(u, v - 0.62, 0.4); chair(u, v + 0.62, 0.4);
        put('light', u, v - 0.18, 0.2, 0.045, 0.04, 0.94);
      }
      plant(span * 0.5, depth * 0.2, 0.9);
      wallArt(centerU, 0.12, Math.min(1.1, span * 0.25));
    } else if (room.type === 'toilet') {
      const fixtures = Math.max(1, Math.min(3, Math.floor(Math.min(span, depth) / 1.1)));
      for (let i = 0; i < fixtures; i++) {
        const u = span * (i + 1) / (fixtures + 1);
        put('fixture', u, depth * 0.3, 0.46, 0.52, 0.42, 0.24);
        put('chrome', u, depth * 0.19, 0.12, 0.12, 0.22, 0.59);
        put('frame', u, depth * 0.68, 0.48, 0.06, 1.1, 0.58);
        put('fixture', u, depth * 0.68, 0.4, 0.018, 0.72, 1.32);
      }
    } else if (room.type === 'utility') {
      if (/electrical|panel|server/i.test(room.name || '')) {
        const panels = Math.max(1, Math.min(3, Math.floor(span / 1.1)));
        for (let i = 0; i < panels; i++) {
          const u = span * (i + 1) / (panels + 1);
          put('frame', u, 0.28, Math.min(0.9, span / (panels + 1) * 0.7), 0.12, 1.15, 1.38);
          put('screen', u, 0.34, Math.min(0.72, span / (panels + 1) * 0.55), 0.035, 0.7, 1.38);
        }
      } else if (/store|storage/i.test(room.name || '')) {
        const rows = Math.max(1, Math.min(3, Math.floor(span / 1.2)));
        for (let i = 0; i < rows; i++) {
          const u = span * (i + 1) / (rows + 1);
          const shelfWidth = Math.min(0.9, span / (rows + 1));
          put('storage', u, depth * 0.28, shelfWidth, 0.45, 1.65, 0.82);
          [0.35, 0.78, 1.22].forEach((level) => {
            put('shelf', u, depth * 0.28, shelfWidth, 0.5, 0.045, level);
            books(u, depth * 0.28, 4, Math.min(0.16, shelfWidth / 5), level + 0.025);
          });
        }
      }
    }

    const fixturesAllowed = !['toilet', 'utility'].includes(room.type) && area > 7;
    if (fixturesAllowed) {
      const fanCount = area > 38 ? 2 : 1;
      for (let i = 0; i < fanCount; i++) {
        const u = span * (i + 1) / (fanCount + 1), v = depth * 0.58;
        put('frame', u, v, 0.12, 0.12, 0.1, 2.68);
        for (let blade = 0; blade < 3; blade++) put('metal', u, v, 0.68, 0.09, 0.035, 2.66, blade * Math.PI * 2 / 3);
      }
      const lights = Math.max(1, Math.min(4, Math.floor(area / 16)));
      for (let i = 0; i < lights; i++) put('light', span * (i + 1) / (lights + 1), depth * 0.3, Math.min(1.2, span / (lights + 1)), 0.12, 0.05, 2.73);
    }

    const doorHalf = Math.min(0.52, span * 0.18);
    items.forEach((item) => {
      item.u = Math.max(item.along / 2, Math.min(span - item.along / 2, item.u));
      item.v = Math.max(item.across / 2, Math.min(depth - item.across / 2, item.v));
      if (item.y > 2.1 || item.v + item.across / 2 <= depth - 1.25) return;
      const intersectsDoorLane = item.u - item.along / 2 < doorU + doorHalf
        && item.u + item.along / 2 > doorU - doorHalf;
      if (!intersectsDoorLane) return;
      const clearance = doorHalf + item.along / 2 + 0.08;
      const candidates = [doorU - clearance, doorU + clearance]
        .filter((u) => u >= item.along / 2 && u <= span - item.along / 2)
        .sort((a, b) => Math.abs(a - item.u) - Math.abs(b - item.u));
      if (candidates.length) item.u = candidates[0];
      else item.v = Math.min(item.v, depth - 1.3 - item.across / 2);
    });

    return { roomId: room.id, category: room.type, layout, items, provisional: true };
  }

  function buildFloor({ B, F, fi, grp, mat, CX, CY, typeColor, registerMaterial }) {
    const THREE = window.THREE;
    const geometries = new Map([
      ['box', new THREE.BoxGeometry(1, 1, 1)],
      ['cylinder', new THREE.CylinderGeometry(0.5, 0.5, 1, 12)],
      ['sphere', new THREE.SphereGeometry(0.5, 12, 8)],
    ]);
    const buckets = new Map();
    const dummy = new THREE.Object3D();
    const px = (x) => x - CX, pz = (y) => -(y - CY);
    const indoorBlocks = new Set(B.blocks.filter((block) => block.indoor).map((block) => block.id));
    const pointFor = (layout, u, v) => layout.point(u, v);
    const tileLines = [];
    const floorColors = {
      classroom: 0xe2d6c1,
      office: 0xd9c4a4,
      staff: 0xd7dfd2,
      hall: 0xd9d0c0,
      lab: 0xd3dcde,
      library: 0xd9c9a9,
      toilet: 0xd8dedc,
      utility: 0xcfcac0,
    };

    function addBatchItem(component, block, layout, item) {
      const p = pointFor(layout, item.u, item.v);
      const [shape, materialName] = component.startsWith('cylinder-')
        ? ['cylinder', component.slice(9)]
        : component.startsWith('sphere-')
          ? ['sphere', component.slice(7)]
          : ['box', component];
      const key = `${block}|${shape}|${materialName}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        const settings = MATERIALS[materialName] || MATERIALS.fixture;
        const material = new THREE.MeshStandardMaterial({
          color: settings.color,
          roughness: settings.roughness === undefined ? 0.84 : settings.roughness,
          metalness: settings.metalness || 0,
          emissive: settings.emissive || 0x000000,
        });
        registerMaterial(material, fi, 'furn', block);
        bucket = { component: materialName, block, geometry: geometries.get(shape), material, transforms: [] };
        buckets.set(key, bucket);
      }
      const sizeX = layout.horizontal ? item.along : item.across;
      const sizeZ = layout.horizontal ? item.across : item.along;
      const rotation = (item.rotation || 0) * (layout.horizontal ? 1 : -1);
      dummy.position.set(px(p.x), item.y, pz(p.y));
      dummy.scale.set(sizeX, item.height, sizeZ);
      dummy.rotation.y = rotation;
      dummy.updateMatrix();
      bucket.transforms.push(dummy.matrix.clone());
    }

    function addWalls(room, layout) {
      const block = room.block, wallThickness = 0.14, wallHeight = 1.28;
      const doorWidth = Math.min(0.92, Math.max(0.72, layout.span * 0.16));
      const half = doorWidth / 2, u = Math.max(half, Math.min(layout.span - half, layout.doorU));
      const addWall = (u0, v0, along, across) => {
        if (along <= 0.08 || across <= 0.02) return;
        addBatchItem('wall', block, layout, { u: u0, v: v0, along, across, height: wallHeight, y: wallHeight / 2 });
        addBatchItem('wood', block, layout, { u: u0, v: v0, along, across, height: 0.07, y: 0.09 });
        addBatchItem('wallAccent', block, layout, { u: u0, v: v0, along, across, height: 0.065, y: wallHeight - 0.06 });
      };
      const side = layout.doorSide;
      const edgeV = side === 'south' || side === 'west' ? wallThickness / 2 : layout.depthSpan - wallThickness / 2;
      const edgeU = side === 'east' ? layout.span - wallThickness / 2 : wallThickness / 2;
      if (side === 'north' || side === 'south') {
        addWall((u - half) / 2, edgeV, u - half, wallThickness);
        addWall((u + half + layout.span) / 2, edgeV, layout.span - u - half, wallThickness);
        const opposite = side === 'north' ? wallThickness / 2 : layout.depthSpan - wallThickness / 2;
        addWall(layout.span / 2, opposite, layout.span, wallThickness);
        [wallThickness / 2, layout.span - wallThickness / 2].forEach((edge) => addWall(edge, layout.depthSpan / 2, wallThickness, layout.depthSpan));
      } else {
        addWall(edgeU, (u - half) / 2, wallThickness, u - half);
        addWall(edgeU, (u + half + layout.depthSpan) / 2, wallThickness, layout.depthSpan - u - half);
        const opposite = side === 'east' ? wallThickness / 2 : layout.span - wallThickness / 2;
        addWall(opposite, layout.depthSpan / 2, wallThickness, layout.depthSpan);
        [wallThickness / 2, layout.depthSpan - wallThickness / 2].forEach((edge) => addWall(layout.span / 2, edge, layout.span, wallThickness));
      }
      if (side === 'north' || side === 'south') {
        [-1, 1].forEach((sign) => addBatchItem('frame', block, layout, {
          u: u + sign * half, v: edgeV, along: 0.06, across: 0.07, height: 2.05, y: 1.025,
        }));
        addBatchItem('frame', block, layout, {
          u, v: edgeV, along: doorWidth + 0.06, across: 0.07, height: 0.07, y: 2.04,
        });
        addBatchItem('wood', block, layout, {
          u: u + half * 0.42, v: edgeV + (side === 'north' ? -0.3 : 0.3), along: doorWidth * 0.76, across: 0.045, height: 1.95, y: 0.98, rotation: 0.55,
        });
      } else {
        [-1, 1].forEach((sign) => addBatchItem('frame', block, layout, {
          u: edgeU, v: u + sign * half, along: 0.07, across: 0.06, height: 2.05, y: 1.025,
        }));
        addBatchItem('frame', block, layout, {
          u: edgeU, v: u, along: 0.07, across: doorWidth + 0.06, height: 0.07, y: 2.04,
        });
        addBatchItem('wood', block, layout, {
          u: edgeU + (side === 'east' ? -0.3 : 0.3), v: u + half * 0.42, along: 0.045, across: doorWidth * 0.76, height: 1.95, y: 0.98, rotation: 0.55,
        });
      }
    }

    F.rooms.forEach((room) => {
      const isIndoorRoom = room.block && indoorBlocks.has(room.block);
      const rectangles = [room.rect, ...(room.extra || [])].filter((rect) => Array.isArray(rect) && rect.length === 4 && rect[2] > 0 && rect[3] > 0);
      if (!rectangles.length) return;

      if (!isIndoorRoom) {
        rectangles.forEach(([x, y, width, depth]) => {
          const geometry = new THREE.BoxGeometry(Math.max(0.1, width - 0.3), 0.06, Math.max(0.1, depth - 0.3));
          const mesh = new THREE.Mesh(geometry, mat(typeColor[room.type] || 0xcccccc, 0.82, fi, 'room', room.block));
          mesh.position.set(x + width / 2 - CX, 0.03, -(y + depth / 2 - CY));
          mesh.userData.placeId = room.id;
          grp.add(mesh);
        });
        return;
      }

      const layout = roomLayout(room);
      if (!layout) return;
      rectangles.forEach(([x, y, width, depth]) => {
        const geometry = new THREE.PlaneGeometry(Math.max(0.1, width - 0.22), Math.max(0.1, depth - 0.22));
        const floor = new THREE.Mesh(geometry, mat(floorColors[room.type] || typeColor[room.type] || 0xd7d1c5, 1, fi, 'room', room.block));
        floor.name = `room-floor-${room.id}`;
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(x + width / 2 - CX, 0.025, -(y + depth / 2 - CY));
        floor.receiveShadow = true;
        floor.userData.placeId = room.id;
        grp.add(floor);
        const tileSize = 1.2;
        for (let tileX = x + tileSize; tileX < x + width - 0.12; tileX += tileSize) {
          tileLines.push(px(tileX), 0.034, -((y + 0.12) - CY), px(tileX), 0.034, -((y + depth - 0.12) - CY));
        }
        for (let tileY = y + tileSize; tileY < y + depth - 0.12; tileY += tileSize) {
          tileLines.push(px(x + 0.12), 0.034, -(tileY - CY), px(x + width - 0.12), 0.034, -(tileY - CY));
        }
      });
      addWalls(room, layout);
      const plan = planRoom(room);
      if (plan) plan.items.forEach((item) => addBatchItem(item.material, room.block, layout, item));
    });

    B.connectors.filter((connector) => !connector.floors || connector.floors.includes(F.code)).forEach((connector) => {
      const [x, y, width, depth] = connector.rect;
      const height = connector.kind === 'lift' || connector.kind === 'stairs' ? 1.3 : 0.12;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.1, width - 0.2), height, Math.max(0.1, depth - 0.2)),
        mat(typeColor[connector.kind] || 0x55606e, 0.82, fi, 'room', connector.block),
      );
      mesh.position.set(x + width / 2 - CX, height / 2, -(y + depth / 2 - CY));
      mesh.userData.placeId = `${connector.id}@${F.code}`;
      grp.add(mesh);
    });

    buckets.forEach((bucket) => {
      if (!bucket.transforms.length) return;
      const mesh = new THREE.InstancedMesh(bucket.geometry, bucket.material, bucket.transforms.length);
      mesh.name = `interior-${bucket.component}-${bucket.block}-${F.code}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bucket.transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      grp.add(mesh);
    });
    if (tileLines.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(tileLines, 3));
      const material = new THREE.LineBasicMaterial({
        color: MATERIALS.tile.color,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
      registerMaterial(material, fi, 'furn', '*');
      const lines = new THREE.LineSegments(geometry, material);
      lines.name = `interior-floor-joints-${F.code}`;
      grp.add(lines);
    }
  }

  function iconFor() { return ''; }
  window.Interior = { buildFloor, iconFor, planRoom, roomLayout };
})();
