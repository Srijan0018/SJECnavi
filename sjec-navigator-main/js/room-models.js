/*
 * Rooms modelled from photographs of the real building.
 * ------------------------------------------------------------
 * A room in data/block3.js with `look: '<name>'` is drawn by the model of that name below instead of as a
 * plain block. Rooms without a `look` are not affected.
 *
 * Every model is written as you see the room from the corridor, facing its door:
 *   u = metres from the left end of the front wall, v = metres into the room (0 = front wall), z = height.
 * Walls are cut low so the inside stays visible from above; the door fronts are full height.
 * ADD A ROOM: write a function in MODELS, then put `look: 'its-name'` on the room.
 */
(function () {
  const COLORS = {
    wall: 0xf1eee6, wallCap: 0xd9d3c5, stucco: 0xf4f2ec, redTile: 0x6f2c1f, creamTile: 0xcfc2a8, carpet: 0x38322f,
    walnut: 0x361d17, walnutLight: 0x54291b, groove: 0x2a1713, steel: 0x8f9699, steelDark: 0x5f676a, black: 0x23262a,
    stoneA: 0x8d7f6b, stoneB: 0xa89a83, stoneC: 0x74685a, plaque: 0xcfe6df, panel: 0xc9cbbb, liftFrame: 0x4d2217,
    curtain: 0xc81e4a, wicker: 0x633a22, table: 0x9c8f84, wood: 0xb98a58, mesh: 0xb59b6c, fan: 0x33302f, glow: 0xfff3c4,
    screen: 0xf7f9fa, seat: 0x3c5673, blue: 0x2a4a9a, gold: 0xe8b23a, drum: 0x7a1c1c, frost: 0xffffff, glass: 0x9fc3cc,
    window: 0x9db9c4, monitor: 0x2f86c8, maroon: 0x7b1f2b, bookA: 0x2f5a86, bookB: 0x9a3f33, bookC: 0x4f7a4a, tan: 0xb9a48a, tanLow: 0x8d7c68, bench: 0x39434a, liquidA: 0x2f7fb8, liquidB: 0x4fa060, ball: 0xc8641e, teal: 0x2aa6a2, pink: 0xa5707e, alu: 0xb9b4a6, amber: 0xc98a1a, cabinWood: 0x5a2c20, boardGreen: 0x1f4a3f, benchTop: 0xa9713a, benchLeg: 0x3c474f,
  };
  const OPACITY = { glass: 0.22, frost: 0.8, window: 0.6 };
  const WALL = 1.25, T = 0.14;

  // ---- text boards (drawn on a small canvas) ----
  function boardTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new window.THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  const letters = (text, color, glow) => (x, w, h) => {
    x.font = `700 ${Math.round(h * 0.72)}px "Gill Sans", "Segoe UI", Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
    if (glow) { x.shadowColor = glow; x.shadowBlur = h * 0.2; }
    for (let i = 0; i < (glow ? 3 : 1); i++) x.fillText(text, w / 2, h / 2, w * 0.96);
  };
  const plate = (no, name) => (x, w, h) => {
    x.fillStyle = '#f3e7bd'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8b23a'; x.fillRect(0, 0, w * 0.27, h);
    x.fillStyle = '#23262a'; x.fillRect(w * 0.07, h * 0.2, w * 0.13, h * 0.35);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${Math.round(h * 0.36)}px Arial, sans-serif`;
    x.fillText(no, w * 0.63, h * 0.27, w * 0.68); x.fillText(name, w * 0.63, h * 0.74, w * 0.68);
    x.fillRect(w * 0.27, h * 0.49, w * 0.73, h * 0.03);
  };
  const label = (text) => (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b2733';
    x.font = `800 ${Math.round(h * 0.62)}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2, w * 0.9);
  };

  // ---- pieces shared by the models ----
  function kit(k) {
    const { box, cyl, sign } = k;
    const chair = (u, v, color, face = 1) => {          // face 1: looks at the front wall, -1: away from it
      box(color, u, v, 0.42, 0.46, 0.44, 0.06); box(color, u, v + 0.21 * face, 0.46, 0.46, 0.05, 0.44);
      [-0.19, 0.19].forEach((a) => [-0.18, 0.18].forEach((b) => box('black', u + a, v + b, 0, 0.035, 0.035, 0.42)));
    };
    const sideChair = (u, v, color) => {                // looks along the corridor (towards larger u)
      box(color, u, v, 0.42, 0.44, 0.46, 0.06); box(color, u - 0.21, v, 0.46, 0.05, 0.46, 0.44);
      [-0.18, 0.18].forEach((a) => box('black', u + a, v, 0, 0.035, 0.4, 0.42));
    };
    // plain brown door with a small glass slot, on a tan wall with high windows (the NCC / cabin corridor)
    const brownDoor = (u, side, span) => {              // side: which side of the door the wall with the boards is on
      [-0.53, 0.53].forEach((o) => box('walnut', u + o, 0.07, 0, 0.09, 0.2, 2.2)); box('walnut', u, 0.07, 2.12, 1.15, 0.2, 0.09);
      box('walnutLight', u, 0.08, 0, 0.98, 0.07, 2.12); box('window', u + side * 0.05, 0.036, 1.35, 0.15, 0.015, 0.5); box('steel', u + side * 0.38, 0.02, 0.95, 0.06, 0.04, 0.2);
      const c = u + side * (0.575 + span / 2);
      box('tan', c, T / 2, 0, span, T, 2.75); box('tanLow', c, -0.008, 0, span, 0.015, 0.16); box('tan', u, T / 2, 2.21, 1.15, T, 0.54);
      for (let i = 0; i < Math.floor(span / 1.3); i++) { const w = u + side * (0.575 + 0.75 + i * 1.3); box('black', w, -0.008, 2.17, 1.12, 0.02, 0.5); [-0.26, 0.26].forEach((o) => box('window', w + o, -0.022, 2.21, 0.46, 0.012, 0.42)); }
      return side > 0 ? [u - 0.575, u + 0.575 + span] : [u - 0.575 - span, u + 0.575];
    };
    const desk = (u, v) => { table(u, v, 1.4, 0.7, 'wood'); chair(u, v + 0.65, 'black', 1); chair(u - 0.35, v - 0.7, 'seat', -1); chair(u + 0.35, v - 0.7, 'seat', -1); box('black', u + 0.3, v, 0.77, 0.45, 0.05, 0.32); };
    const cupboard = (u, v, w) => { box('steelDark', u, v, 0, w, 0.42, 1.2); box('groove', u, v - 0.22, 0.05, 0.015, 0.01, 1.1); };
    const table = (u, v, w, d, top) => {
      box(top, u, v, 0.72, w, d, 0.05);
      [-1, 1].forEach((a) => [-1, 1].forEach((b) => box('black', u + a * (w / 2 - 0.07), v + b * (d / 2 - 0.07), 0, 0.05, 0.05, 0.72)));
    };
    const fan = (u, v) => {
      cyl('fan', u, v, 2.5, 0.2, 0.1);
      for (let i = 0; i < 3; i++) box('fan', u, v, 2.54, 0.62, 0.12, 0.02, 0.35 + i * Math.PI * 2 / 3, 0.36);
    };
    // low walls around the room, leaving [gap0, gap1] open in the front wall
    const shell = (W, D, gap0, gap1, floor, { left = true, right = true, tint = 'wall', gap2 = null } = {}) => {
      k.floor(floor, W, D);
      const wall = (u, v, w, d) => { if (w > 0.05 && d > 0.05) { box(tint, u, v, 0, w, d, WALL); box('wallCap', u, v, WALL, w, d, 0.05); } };
      wall(gap0 / 2, T / 2, gap0, T); (gap2 ? [[gap1, gap2[0]], [gap2[1], W]] : [[gap1, W]]).forEach(([p, q]) => wall((p + q) / 2, T / 2, q - p, T)); wall(W / 2, D - T / 2, W, T);
      if (left) wall(T / 2, D / 2, T, D);
      if (right) wall(W - T / 2, D / 2, T, D);
    };
    // dark walnut door in a panelled surround (Prerana, Melodium, Jam Room)
    const walnutDoor = (u, { w = 1.1, side = 0.45, h = 2.75, vision = false, handle = 1, wood = 'walnut' } = {}) => {
      const full = w + side * 2;
      box(wood, u - w / 2 - side / 2, 0.07, 0, side, 0.26, h); box(wood, u + w / 2 + side / 2, 0.07, 0, side, 0.26, h);
      box(wood, u, 0.07, 2.12, w, 0.26, h - 2.12);
      [2.12, 2.43].forEach((z) => box('groove', u, -0.063, z, full, 0.012, 0.018));
      [-1, 1].forEach((s) => box('walnutLight', u + s * (w / 2 - 0.03), 0.02, 0, 0.06, 0.2, 2.12));
      box(wood === 'walnut' ? 'walnutLight' : 'walnut', u, 0.1, 0, w - 0.1, 0.06, 2.1);
      [0.45, 1.75].forEach((z) => box('groove', u, 0.067, z, w - 0.12, 0.01, 0.015));
      if (vision) box('black', u + handle * -0.05, 0.065, 0.35, 0.16, 0.012, 1.5);
      box('steel', u + handle * (w / 2 - 0.17), 0.03, 0.9, 0.035, 0.035, vision ? 0.06 : 0.55);
      if (vision) box('steel', u + handle * (w / 2 - 0.22), 0.02, 0.98, 0.16, 0.03, 0.03);
      return [u - full / 2, u + full / 2];
    };
    const footwearNotice = (u) => sign(u, 1.62, 0.3, 0.36, 150, 180, (x, w, h) => {
      x.fillStyle = '#fafafa'; x.fillRect(0, 0, w, h); x.strokeStyle = '#222'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, h * 0.26, h * 0.17, 0, 7); x.stroke();
      x.fillStyle = '#c98a6a'; x.fillRect(w * 0.36, h * 0.2, w * 0.28, h * 0.1); x.fillStyle = '#222'; x.textAlign = 'center'; x.font = `700 ${h * 0.1}px Arial`;
      ['PLEASE LEAVE', 'YOUR', 'FOOTWEAR', 'OUTSIDE'].forEach((s, i) => x.fillText(s, w / 2, h * (0.57 + i * 0.12)));
    }, -0.075);
    return { chair, sideChair, brownDoor, desk, cupboard, table, fan, shell, walnutDoor, footwearNotice };
  }

  // generic front: brown door, name plate, high windows
  function front(k, W, D, du, name, side, no) {
    const s = kit(k), room = side > 0 ? W - du - 0.575 : du - 0.575, span = Math.min(2.7, room - 0.1);
    const [a, b] = s.brownDoor(du, side, span);
    const other = k.door2U;                             // a second entrance further along the same wall
    s.shell(W, D, a, b, 'creamTile', { tint: 'tan', gap2: other === null ? null : s.brownDoor(other, other > W / 2 ? -1 : 1, 1.4) });
    const c = du + side * 1.35;
    if (no) k.sign(c, 1.72, 1.1, 0.34, 460, 140, plate(no, name)); else k.sign(c, 1.72, 1.3, 0.26, 600, 120, label(name));
    return s;
  }
  function ncc(k, W, D, du, side, boards) {
    const s = kit(k), [a, b] = s.brownDoor(du, side, 2.7);
    s.shell(W, D, a, b, 'creamTile', { tint: 'tan' });
    boards.forEach(([title, unit], i) => k.sign(du + side * 1.5, 1.42 + i * 0.5, 1.5, 0.46, 660, 202, (x, w, h) => {
      x.fillStyle = '#f2f3f1'; x.fillRect(0, 0, w, h); x.fillStyle = '#27406f'; x.fillRect(0, h * 0.64, w, h * 0.36);
      [['#c5352f', 0], ['#1f3566', 1], ['#69b6dd', 2]].forEach(([c, j]) => { x.fillStyle = c; x.fillRect(w * 0.03 + j * w * 0.03, h * 0.1, w * 0.03, h * 0.42); });
      x.textAlign = 'center'; x.fillStyle = '#1b2d52'; x.font = `800 ${h * 0.3}px Arial`; x.fillText(title, w * 0.56, h * 0.36, w * 0.8);
      x.font = `700 ${h * 0.12}px Arial`; x.fillText(unit, w * 0.56, h * 0.54, w * 0.82);
      x.fillStyle = '#fff'; x.font = `700 ${h * 0.14}px Arial`; x.fillText('ST JOSEPH ENGINEERING COLLEGE', w / 2, h * 0.87, w * 0.92);
    }));
    s.desk(W * 0.5, D * 0.42); s.cupboard(W * 0.3, D - 0.4, 1.3); s.cupboard(W * 0.7, D - 0.4, 1.3); s.fan(W / 2, D / 2);
  }

  // Rooms on the upper floors. Furniture is typical for the kind of room, not a count of the real desks.
  const realNo = (room) => (/^\d{4}$/.test(room.name) ? room.name : room.no || '');
  const frontOf = (k, W, D, du, room, name) => front(k, W, D, du, name.toUpperCase(), du > W / 2 ? -1 : 1, realNo(room));
  // `t` runs from the back of the class to the board, whichever end the door (and so the board) is at
  const facing = (W, du) => { const dir = du > W / 2 ? 1 : -1; return { dir, at: (t) => (dir > 0 ? t : W - t) }; };
  const person = (k, u, v, dir, color) => {            // a chair whose sitter looks towards `dir` along the corridor
    k.box(color, u, v, 0.42, 0.42, 0.42, 0.05); k.box(color, u - dir * 0.2, v, 0.47, 0.05, 0.42, 0.4); k.box('benchLeg', u, v, 0.02, 0.06, 0.06, 0.4); k.box('benchLeg', u, v, 0, 0.36, 0.36, 0.03);
  };

  const MODELS = {
    classroom(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, 'Classroom'), { dir, at } = facing(W, du);
      const rows = Math.max(3, Math.floor((W - 3.9) / 1.05)), len = (D - 3.4) / 3;
      for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
        const u = at(0.85 + r * 1.05), v = 1.95 + len / 2 + c * (len + 0.45);
        k.box('benchTop', u + dir * 0.32, v, 0.72, 0.4, len, 0.05);             // desk
        k.box('benchTop', u + dir * 0.5, v, 0.36, 0.03, len, 0.34);             // its front panel
        k.box('benchTop', u - dir * 0.18, v, 0.42, 0.3, len, 0.045);            // bench
        k.box('benchTop', u - dir * 0.36, v, 0.62, 0.035, len, 0.2);            // back rest
        [-1, 1].forEach((o) => { const e = v + o * (len / 2 - 0.12); k.box('benchLeg', u + dir * 0.07, e, 0, 0.8, 0.05, 0.05); k.box('benchLeg', u + dir * 0.34, e, 0, 0.05, 0.05, 0.72); k.box('benchLeg', u - dir * 0.2, e, 0, 0.05, 0.05, 0.42); k.box('benchLeg', u - dir * 0.36, e, 0.4, 0.04, 0.04, 0.4); });
      }
      const wallU = at(W - T), mid = D / 2 + 0.5;
      k.box('wood', wallU - dir * 0.02, mid, 0.72, 0.05, 4.3, 1.45); k.box('boardGreen', wallU - dir * 0.055, mid, 0.79, 0.02, 4.1, 1.3);
      k.box('walnutLight', at(W - 0.85), mid, 0, 1.3, 3.6, 0.12);               // platform
      k.box('wood', at(W - 1.25), mid + 1, 0.85, 0.6, 1.25, 0.05); k.box('walnutLight', at(W - 1.25), mid + 1, 0.12, 0.5, 1.15, 0.73); person(k, at(W - 0.65), mid + 1, -dir, 'black');
      [[0.3, 0.35], [0.62, 0.35], [0.3, 0.75], [0.62, 0.75]].forEach(([p, q]) => s.fan(at(W * p), D * q));
    },
    computers(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name), { dir, at } = facing(W, du);
      const rows = Math.max(2, Math.floor((W - 2.3) / 1.75)), len = (D - 3.5) / 2, seats = Math.max(2, Math.floor(len / 1.0));
      for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
        const u = at(1.25 + r * 1.75), v = 1.9 + len / 2 + c * (len + 0.75);
        k.box('wood', u, v, 0.72, 0.7, len, 0.05); k.box('pink', u + dir * 0.31, v, 0.1, 0.03, len, 0.62);
        [-1, 1].forEach((o) => k.box('benchLeg', u, v + o * (len / 2 - 0.04), 0, 0.62, 0.05, 0.72));
        for (let i = 0; i < seats; i++) {
          const p = v + (i - (seats - 1) / 2) * (len / seats);
          k.box('black', u + dir * 0.16, p, 0.89, 0.04, 0.54, 0.34); k.box('monitor', u + dir * 0.135, p, 0.915, 0.012, 0.49, 0.29);
          k.box('black', u + dir * 0.17, p, 0.77, 0.14, 0.2, 0.02); k.box('black', u + dir * 0.18, p, 0.78, 0.03, 0.05, 0.13);
          k.box('black', u - dir * 0.14, p, 0.77, 0.15, 0.42, 0.02); k.box('benchLeg', u + dir * 0.1, p + 0.38, 0.05, 0.42, 0.18, 0.42);
          person(k, u - dir * 0.66, p, dir, 'blue');
        }
      }
      k.box('black', at(W - T - 0.02), D / 2, 0.9, 0.04, 2.9, 1.5); k.box('screen', at(W - T - 0.05), D / 2, 0.97, 0.02, 2.7, 1.36);
      for (let i = 0; i < Math.max(1, Math.round(W / 5)); i++) [0.35, 0.75].forEach((q) => s.fan(W * (i + 0.5) / Math.max(1, Math.round(W / 5)), D * q));
    },
    labTables(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name), n = Math.max(2, Math.round(W / 3.6));
      for (let i = 0; i < n; i++) [0.42, 0.76].forEach((q) => {
        const u = W * (i + 0.5) / n, v = D * q;
        s.table(u, v, 2.1, 1.0, 'wood'); k.box('steelDark', u - 0.5, v, 0.77, 0.45, 0.35, 0.25); k.box('blue', u + 0.45, v, 0.77, 0.4, 0.3, 0.16);
        [-0.55, 0.55].forEach((o) => { k.cyl('walnutLight', u + o, v - 0.85, 0, 0.34, 0.5); k.cyl('walnutLight', u + o, v + 0.85, 0, 0.34, 0.5); });
      });
      for (let i = 0; i < n; i += 2) s.fan(W * (i + 0.5) / n, D * 0.6);
    },
    // Photo of a faculty-cabin entrance: glazed double door with pink laminate below, teal and yellow board above it,
    // rows of wood-and-glass cubicles along an aisle, amber curtains at the far windows.
    cabins(k, W, D, du, room) {
      const s = kit(k), half = 0.95, H = 2.75;
      s.shell(W, D, du - half - 0.05, du + half + 0.05, 'creamTile', { tint: 'tan' });
      [-1, 0, 1].forEach((o) => k.box('alu', du + o * half, 0.05, 0, o ? 0.1 : 0.12, 0.1, o ? H : 2.1));
      [0, 0.86, 2.06, H - 0.07].forEach((z) => k.box('alu', du, 0.05, z, half * 2, 0.09, 0.08));
      [-1, 1].forEach((o) => { k.box('pink', du + o * half / 2, 0.05, 0.08, half - 0.1, 0.05, 0.78); k.box('glass', du + o * half / 2, 0.05, 0.94, half - 0.1, 0.03, 1.12); k.box('black', du + o * 0.11, -0.02, 1.05, 0.04, 0.06, 0.26); });
      k.box('glass', du, 0.05, 2.14, half * 2 - 0.1, 0.03, 0.54);
      k.sign(du, 2.41, 1.35, 0.32, 640, 152, (x, w, h) => {
        const no = realNo(room), name = room.name.toUpperCase();
        x.fillStyle = '#35bdb8'; x.fillRect(0, 0, w, h); x.fillStyle = '#f0b51d'; x.fillRect(0, 0, w * 0.22, h);
        x.strokeStyle = '#1b2733'; x.lineWidth = 5; x.strokeRect(w * 0.05, h * 0.28, w * 0.12, h * 0.3); x.beginPath(); x.moveTo(w * 0.05, h * 0.75); x.lineTo(w * 0.17, h * 0.75); x.stroke();
        x.fillStyle = '#14212b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${h * (no ? 0.34 : 0.4)}px Arial`;
        if (no) { x.fillText(no, w * 0.61, h * 0.26); x.fillRect(w * 0.22, h * 0.49, w * 0.78, 3); x.fillText(name, w * 0.61, h * 0.75, w * 0.72); } else x.fillText(name, w * 0.61, h * 0.52, w * 0.72);
      }, -0.02);
      if (W < 5) {                                      // a narrow room: one row of desks, no cubicles
        for (let v = 2.2; v < D - 1; v += 1.9) { k.box('wood', W - 0.5, v, 0.72, 0.65, 1.4, 0.05); k.box('cabinWood', W - 0.5, v, 0, 0.55, 1.25, 0.72); k.box('black', W - 0.35, v + 0.2, 0.8, 0.04, 0.5, 0.33); person(k, W - 1.15, v, 1, 'black'); }
        s.fan(W / 2, D * 0.35); s.fan(W / 2, D * 0.7); return;
      }
      const aisle = 0.85, v0 = 1.15, n = Math.max(2, Math.floor((D - v0 - 1.1) / 2.35)), pitch = (D - v0 - 1.1) / n, CH = 1.75;
      [-1, 1].forEach((o) => {
        const near = du + o * aisle, far = o < 0 ? T : W - T, depth = Math.abs(far - near), mid = (near + far) / 2;
        if (depth < 1.5) return;
        const cols = depth > 5.2 ? 2 : 1;
        for (let i = 0; i <= n; i++) { const v = v0 + i * pitch; k.box('pink', mid, v, 0, depth, 0.05, 0.9); k.box('glass', mid, v, 0.9, depth, 0.03, CH - 0.95); k.box('alu', mid, v, CH - 0.05, depth, 0.06, 0.05); k.box('alu', near, v, 0, 0.07, 0.07, CH + 0.3); }
        for (let i = 0; i < n; i++) {
          const v = v0 + i * pitch, dv = 0.8, rest = pitch - dv - 0.1;
          k.box('cabinWood', near, v + 0.07 + dv / 2, 0, 0.05, dv, CH); k.box('black', near - o * 0.035, v + 0.07 + dv / 2, CH - 0.32, 0.015, 0.5, 0.16); k.box('steel', near - o * 0.04, v + dv, 0.95, 0.04, 0.04, 0.14);
          k.box('pink', near, v + dv + 0.07 + rest / 2, 0, 0.05, rest, 0.9); k.box('glass', near, v + dv + 0.07 + rest / 2, 0.9, 0.03, rest, CH - 0.95); k.box('alu', near, v + pitch / 2, CH - 0.05, 0.06, pitch, 0.05);
          for (let c = 0; c < cols; c++) {
            const u = near + o * depth * (c + 0.62) / cols, m = v + pitch / 2;
            k.box('wood', u, m, 0.72, 0.65, 1.4, 0.05); k.box('cabinWood', u, m, 0, 0.55, 1.25, 0.72); k.box('black', u, m + 0.2, 0.8, 0.04, 0.5, 0.33); person(k, u + o * 0.68, m, -o, 'black'); if (depth / cols > 2.6) person(k, u - o * 0.75, m, o, 'seat');
          }
        }
        s.fan(mid, D * 0.35); s.fan(mid, D * 0.75);
      });
      if (!k.southSide) {                               // far wall with windows (left low where it would block the view in)
        k.box('tan', W / 2, D - T / 2, WALL, W, T, 1.2);
        const c = Math.max(3, Math.round(W / 2));
        for (let i = 0; i < c; i++) { const u = W * (i + 0.5) / c; k.box('window', u, D - T - 0.02, 1.95, 1.3, 0.02, 0.42); k.box('window', u, D - T - 0.02, 0.8, 1.3, 0.02, 1.05); [-0.45, 0.45].forEach((q) => k.box('amber', u + q, D - T - 0.06, 0.7, 0.5, 0.05, 1.2)); }
      }
    },
    office(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name), v = D * 0.62;
      k.box('cabinWood', W / 2, v, 0, 2.0, 0.85, 0.74); k.box('wood', W / 2, v, 0.74, 2.2, 1.0, 0.05); k.box('black', W / 2 + 0.5, v, 0.8, 0.55, 0.05, 0.36);
      s.chair(W / 2, v + 0.95, 'black', 1); [-0.65, 0, 0.65].forEach((o) => s.chair(W / 2 + o, v - 1.1, 'seat', -1));
      [0.2, 0.5, 0.8].forEach((p) => s.cupboard(W * p, D - 0.4, 1.5));
      k.box('seat', 0.6, D * 0.5, 0.1, 0.75, 1.9, 0.32); k.box('seat', 0.3, D * 0.5, 0.42, 0.2, 1.9, 0.42);   // sofa
      s.fan(W * 0.3, D / 2); s.fan(W * 0.7, D / 2);
    },
    meeting(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name), len = Math.max(1.8, D - 4.2);
      const across = W < D;
      if (across) { s.table(W / 2, D / 2 + 0.6, 1.3, len, 'wood'); for (let i = 0; i < Math.floor(len / 0.75); i++) [-1, 1].forEach((o) => person(k, W / 2 + o * 1.0, D / 2 + 0.6 + (i - (Math.floor(len / 0.75) - 1) / 2) * 0.75, -o, 'black')); }
      else { s.table(W / 2, D / 2 + 0.6, W * 0.6, 1.3, 'wood'); for (let i = 0; i < 6; i++) [-1, 1].forEach((o) => s.chair(W / 2 + (i - 2.5) * W * 0.095, D / 2 + 0.6 + o * 1.0, 'black', o)); }
      k.box('black', W / 2, D - T - 0.03, 0.9, 1.9, 0.05, 1.1); s.fan(W / 2, D / 2);
    },
    hall(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name), { dir, at } = facing(W, W - du);
      k.box('walnut', at(W - 1.4), D / 2, 0, 2.2, D * 0.72, 0.16); k.box('black', at(W - 0.2), D / 2, 0.75, 0.05, 3.9, 1.9); k.box('screen', at(W - 0.235), D / 2, 0.83, 0.02, 3.7, 1.74);
      for (let r = 0; r < Math.floor((W - 6.5) / 1.1); r++) for (let c = 0; c < 8; c++) person(k, at(3 + r * 1.1), D / 2 + 0.3 + (c - 3.5) * 0.78 + (c > 3 ? 0.5 : -0.5), dir, 'seat');
      for (let i = 0; i < 4; i++) [0.3, 0.75].forEach((q) => s.fan(W * (0.15 + i * 0.22), D * q));
    },
    commonRoom(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, room.name);
      for (let v = 2.6; v < D - 0.8; v += 2.2) { k.box('seat', W - 0.55, v, 0.1, 0.75, 1.8, 0.32); k.box('seat', W - 0.24, v, 0.42, 0.18, 1.8, 0.42); s.table(W - 1.45, v, 0.5, 0.9, 'wood'); }
      s.fan(W / 2, D * 0.4);
    },
    // shelves along one side, reading tables along the other; the strip by the entrance stays clear
    library(k, W, D, du, room) {
      const s = frontOf(k, W, D, du, room, 'Library'), { dir, at } = facing(W, W - du);
      for (let i = 0; i < 6; i++) {
        const u = at(W * 0.42 + i * (W * 0.56 / 6)), len = D - 4.5, v = 2.9 + len / 2;
        k.box('cabinWood', u, v, 0, 0.5, len, 0.12); k.box('cabinWood', u, v, 1.75, 0.5, len, 0.05); [0, 1].forEach((e) => k.box('cabinWood', u, v + (e ? 1 : -1) * len / 2, 0, 0.5, 0.06, 1.8));
        [0.14, 0.68, 1.22].forEach((z, r) => { k.box('wood', u, v, z - 0.03, 0.48, len, 0.03); for (let j = 0; j < Math.floor(len / 0.8); j++) k.box(['bookA', 'bookB', 'bookC', 'gold'][(j + r + i) % 4], u, v - len / 2 + 0.45 + j * 0.8, z, 0.42, 0.68, 0.32 + ((j * 7 + r) % 4) * 0.035); });
      }
      for (let i = 0; i < 2; i++) for (let j = 0; j < Math.floor((D - 4) / 2.6); j++) {
        const u = at(3.9 + i * 3.2), v = 3.6 + j * 2.6;
        s.table(u, v, 2.0, 0.95, 'wood'); [-0.5, 0.5].forEach((o) => { s.chair(u + o, v - 0.75, 'seat', -1); s.chair(u + o, v + 0.75, 'seat', 1); });
      }
      for (let i = 0; i < 3; i++) [0.3, 0.7].forEach((q) => s.fan(W * (0.2 + i * 0.3), D * q));
    },
    // Kalam Auditorium: two blocks of seats facing a stage with curtains and a screen. Typical layout, not measured.
    auditorium(k, W, D, du, room) {
      const s = kit(k), half = 1.25, side = k.door2U, sideV = room.door2 ? Math.abs(room.door2[1] - (room.rect[1] + room.rect[3])) : null;
      s.shell(W, D, du - half, du + half, 'creamTile', { tint: 'tan' });
      [-1, 1].forEach((o) => { k.box('cabinWood', du + o * half / 2, 0.06, 0, half - 0.06, 0.08, 2.2); k.box('steel', du + o * 0.15, -0.01, 0.95, 0.04, 0.05, 0.4); k.box('walnut', du + o * half, 0.06, 0, 0.14, 0.2, 2.95); });
      k.box('walnut', du, 0.06, 2.2, half * 2, 0.2, 0.75); k.sign(du, 2.58, 2.4, 0.42, 900, 158, letters(room.name.toUpperCase(), '#f1e3b8'), -0.06);
      if (side !== null) { k.box('cabinWood', side < W / 2 ? 0.07 : W - 0.07, sideV, 0, 0.2, 1.9, 2.2); k.box('walnut', side < W / 2 ? 0.07 : W - 0.07, sideV, 2.2, 0.24, 2.1, 0.3); }
      const stage = 6, front = D - stage, rows = Math.floor((front - 6.5) / 1.02), cols = Math.floor((W - 5.4) / 2 / 0.62);
      k.box('walnut', W / 2, D - stage / 2, 0, W - 3, stage - 0.3, 0.75); k.box('walnutLight', W / 2, front - 0.02, 0, W - 3, 0.35, 0.36);
      k.box('maroon', W / 2, D - 0.35, 0.75, W - 3.4, 0.1, 3.1); k.box('black', W / 2, D - 0.5, 1.45, 6.4, 0.06, 2.2); k.box('screen', W / 2, D - 0.54, 1.53, 6.2, 0.02, 2.04);
      [-1, 1].forEach((o) => { for (let i = 0; i < 5; i++) k.box('maroon', W / 2 + o * (W / 2 - 1.9 - i * 0.28), D - 0.9 - i * 0.12, 0.75, 0.26, 0.2, 3.1); k.box('black', W / 2 + o * (W / 2 - 2.6), front + 0.6, 0.75, 0.6, 0.5, 1.3); });
      k.box('cabinWood', W * 0.26, front + 1.2, 0.75, 0.65, 0.5, 1.15); s.table(W / 2, front + 2.4, 3.6, 0.8, 'wood'); k.box('maroon', W / 2, front + 1.98, 0.75, 3.6, 0.03, 0.7);
      for (let r = 0; r < rows; r++) { const v = 4.4 + r * 1.02; if (Math.abs(v - (sideV || -9)) < 1.0) continue;   // cross aisle at the side door
        [-1, 1].forEach((o) => { for (let c = 0; c < cols; c++) { const u = W / 2 + o * (1.0 + c * 0.62); k.box('maroon', u, v, 0.36, 0.5, 0.46, 0.1); k.box('maroon', u, v - 0.25, 0.44, 0.5, 0.09, 0.56); } k.box('black', W / 2 + o * (1.0 + (cols - 1) * 0.31), v, 0.02, cols * 0.62, 0.1, 0.34); }); }
    },
    // the link at the north-west stairs: along Block III's side, then west to Block II's door
    passage(k) {
      const w = 2.2, x1 = 17.85 - 12.9, len = 56.3 - 40.1;    // u from x = 12.9, v from y = 40.1
      k.box('creamTile', x1 + w / 2, len / 2, -0.06, w, len, 0.08); k.box('creamTile', x1 / 2, len - w / 2, -0.06, x1, w, 0.08);
      const rail = (u, v, a, b) => { k.box('wall', u, v, 0, a, b, 0.95); k.box('wallCap', u, v, 0.95, a + 0.04, b + 0.04, 0.06); };
      rail(x1 + w, len / 2, 0.12, len); rail(x1, (len - w) / 2, 0.12, len - w); rail((x1 + w) / 2, len, x1 + w, 0.12); rail(x1 / 2, len - w, x1, 0.12);
    },
    // one water cooler: steel cabinet, three taps over a drip tray, blue board
    water(k, W) {
      const u = W / 2;
      k.box('steel', u, 0.42, 0.08, 1.15, 0.55, 1.3); k.box('black', u, 0.42, 0, 1.05, 0.5, 0.08); k.box('steelDark', u, 0.14, 0.78, 1.05, 0.02, 0.36);
      k.box('steelDark', u, 0.02, 0.7, 1.05, 0.28, 0.05); k.box('steel', u, 0.02, 0.75, 0.95, 0.2, 0.01);
      [['blue', -0.34], ['steelDark', 0], ['drum', 0.34]].forEach(([c, o]) => { k.box('steel', u + o, 0.07, 1.0, 0.05, 0.16, 0.05); k.box('steel', u + o, 0.0, 0.92, 0.045, 0.045, 0.1); k.box(c, u + o, 0.07, 1.05, 0.09, 0.05, 0.05); });
      k.box('blue', u, 0.5, 1.38, 1.5, 0.06, 0.55);
      k.sign(u, 1.655, 1.45, 0.5, 520, 180, (x, w, h) => {
        x.fillStyle = '#1666b8'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w * 0.12, h * 0.2); x.quadraticCurveTo(w * 0.22, h * 0.6, w * 0.12, h * 0.8); x.quadraticCurveTo(w * 0.02, h * 0.6, w * 0.12, h * 0.2); x.fill();
        x.font = `800 ${h * 0.3}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DRINKING', w * 0.6, h * 0.32); x.fillText('WATER', w * 0.6, h * 0.68);
      }, 0.46);
    },
    // 3012 Prerana. Photo: door front, number plate, red granite corridor. Seating inside is generic.
    prerana(k, W, D, du) {
      const s = kit(k), [a, b] = s.walnutDoor(du, { w: 1.3, side: 0.55, vision: true });
      s.shell(W, D, a, b, 'creamTile');
      k.sign(du, 2.28, 1.75, 0.34, 700, 136, letters('PRERANA', '#e4e4e0'), -0.075);
      k.sign(b + 0.5, 1.72, 0.72, 0.28, 360, 140, plate('3012', 'PRERANA'));
      k.box('wall', b + 0.5, T / 2, WALL, 1.1, T, 0.8);
      k.box('blue', b + 0.45, -0.012, 1.18, 0.34, 0.02, 0.36);
      k.box('walnut', W - 1.4, D / 2, 0, 2.2, D * 0.72, 0.16);
      k.box('black', W - 0.2, D / 2, 0.75, 0.05, 3.9, 1.9); k.box('screen', W - 0.235, D / 2, 0.83, 0.02, 3.7, 1.74);
      k.box('walnutLight', W - 1.7, D * 0.2, 0.16, 0.45, 0.6, 1.05);
      for (let r = 0; r < 12; r++) for (let c = 0; c < 8; c++) s.sideChair(3.2 + r * 1.05, D / 2 + (c - 3.5) * 0.78 + (c > 3 ? 0.55 : -0.55), 'seat');
      for (let i = 0; i < 4; i++) [0.28, 0.72].forEach((q) => s.fan(W * (0.17 + i * 0.22), D * q));
    },
    // Melodium and the Jam Room: one joined room with two doors. Photos: studio door at the right with stone
    // cladding, plaque, lit sign and crest; second door at the left end with a shoe rack. Instruments are generic.
    melodium(k, W, D, du) {
      const s = kit(k), [a, b] = s.walnutDoor(du, { w: 1.1, side: 0.35, wood: 'walnutLight' }), ju = 1.05;
      k.floor('carpet', W, D);
      [[W / 2, D - T / 2, W, T], [T / 2, D / 2, T, D], [W - T / 2, D / 2, T, D]].forEach(([u, v, w, d]) => { k.box('wall', u, v, 0, w, d, WALL); k.box('wallCap', u, v, WALL, w, d, 0.05); });
      const [c, e] = s.walnutDoor(ju, { w: 1.05, side: 0.3 });
      const stone0 = a - 0.9;
      k.box('stucco', (e + stone0) / 2, T / 2, 0, stone0 - e, T, 2.75); k.box('glow', e + 0.03, -0.01, 0, 0.05, 0.03, 2.7); k.box('wall', c / 2, T / 2, 0, c, T, 2.75);
      ['stoneA', 'stoneB', 'stoneC'].forEach((col, i) => [[stone0, a], [b, W]].forEach(([p, q]) => { for (let u = p + 0.04 + i * 0.08; u < q; u += 0.24) k.box(col, u, 0.03 - i * 0.012, 0, 0.08, 0.2, 2.75); }));
      k.box('plaque', stone0 - 0.45, -0.03, 0.25, 0.75, 0.03, 1.9);
      k.sign(stone0 - 0.45, 1.25, 0.7, 1.2, 280, 480, (x, w, h) => {
        x.fillStyle = '#25443f'; x.textAlign = 'center';
        [['ST JOSEPH', 0.12, 30], ['ENGINEERING COLLEGE', 0.21, 20], ['SJEC STUDIO', 0.5, 28], ['MELODIUM', 0.62, 38], ['2021', 0.76, 24]].forEach(([t, y, px]) => { x.font = `700 ${px}px Arial`; x.fillText(t, w / 2, h * y); });
      }, -0.05);
      const mu = stone0 - 2.25;
      k.box('glow', mu, -0.004, 1.72, 2.0, 0.012, 0.03); k.box('glow', mu, -0.004, 2.14, 2.0, 0.012, 0.03);
      k.sign(mu, 1.94, 2.1, 0.44, 960, 200, letters('MELODIUM', '#6f757b', '#ffe9a0'), -0.03);
      k.box('plaque', mu - 1.4, -0.015, 1.75, 0.42, 0.03, 0.66);
      k.sign(mu - 1.4, 2.08, 0.34, 0.46, 120, 160, (x, w, h) => {
        x.fillStyle = '#2d7f78'; x.beginPath(); x.moveTo(8, 8); x.lineTo(w - 8, 8); x.lineTo(w - 8, h * 0.6); x.lineTo(w / 2, h - 6); x.lineTo(8, h * 0.6); x.fill();
        x.fillStyle = '#e8b23a'; x.fillRect(16, h * 0.36, w - 32, h * 0.14);
      }, -0.04);
      s.footwearNotice(a + 0.17); s.footwearNotice(e - 0.15);
      k.box('walnutLight', e + 0.75, -0.3, 0.42, 1.1, 0.42, 0.05); [-0.52, 0.52].forEach((o) => k.box('walnut', e + 0.75 + o, -0.3, 0, 0.05, 0.42, 0.42));
      for (let i = 0; i < 3; i++) s.chair(mu - 0.9 + i * 0.58, -0.42, 'black', 1);
      const p = W * 0.74;                                // studio side
      s.table(p, D - 1.2, 2.4, 0.8, 'wood'); k.box('black', p, D - 1.2, 0.77, 1.6, 0.5, 0.1); k.box('black', p, D - 0.9, 0.95, 0.95, 0.05, 0.5); s.chair(p, D - 2.1, 'black', -1);
      [-1.6, 1.6].forEach((o) => k.box('black', p + o, D - 0.8, 0, 0.4, 0.4, 1.2));
      const x0 = W * 0.27, y0 = D * 0.64;                // jam side: drums, keyboard, amplifiers
      k.cyl('black', x0, y0, 0.03, 2.4, 0.02); k.cyl('drum', x0, y0, 0.1, 0.62, 0.5); k.cyl('screen', x0, y0, 0.6, 0.58, 0.02);
      [[-0.6, -0.2], [0.6, -0.15], [-0.35, 0.5]].forEach(([m, q]) => { k.cyl('drum', x0 + m, y0 + q, 0.4, 0.4, 0.28); k.cyl('screen', x0 + m, y0 + q, 0.68, 0.38, 0.02); k.cyl('steelDark', x0 + m, y0 + q, 0, 0.05, 0.4); });
      [[-0.85, 0.35], [0.9, 0.4]].forEach(([m, q]) => { k.cyl('steelDark', x0 + m, y0 + q, 0, 0.04, 1.05); k.cyl('gold', x0 + m, y0 + q, 1.05, 0.5, 0.02); });
      s.table(W * 0.52, D * 0.5, 1.4, 0.4, 'black'); k.box('screen', W * 0.52, D * 0.5 - 0.06, 0.78, 1.28, 0.16, 0.03);
      [0.12, 0.45].forEach((q) => k.box('black', W * q, D * 0.9, 0, 0.6, 0.4, 0.65));
    },
    // Student Lounge. Photo: glass double door with frosted bands, beam with tube lights, barred windows,
    // red curtains, fans, wire-mesh enclosure on the right, woven chairs on cream tiles.
    lounge(k, W, D, du) {
      const s = kit(k), half = 1.05, h = 2.2;
      s.shell(W, D, du - half, du + half, 'creamTile');
      [-1, 1].forEach((o) => {
        k.box('glass', du + o * half / 2, 0.05, 0, half - 0.03, 0.03, h);
        for (let i = 0; i < 11; i++) k.box('frost', du + o * (half / 2 + 0.05), 0.03, 0.72 + i * 0.065, half - 0.18, 0.012, 0.042);
        k.box('steelDark', du + o * 0.13, -0.03, 0.78, 0.045, 0.045, 0.55); k.box('black', du + o * half, 0.05, 0, 0.07, 0.12, 2.75);
      });
      k.cyl('black', du, 0, 0.98, 0.14, 0.1); k.box('black', du, 0.05, h, half * 2, 0.12, 0.12);
      k.box('glass', du, 0.05, h + 0.12, half * 2, 0.03, 0.43); k.box('black', du, 0.05, 2.7, half * 2 + 0.07, 0.12, 0.06);
      // back wall at full height with two rows of barred windows
      k.box('wall', W / 2, D - T / 2, WALL, W, T, 1.5);
      for (let i = 0; i < 6; i++) {
        const u = (i + 0.5) * W / 6;
        [[0.75, 0.95], [1.95, 0.6]].forEach(([z, hh]) => {
          k.box('black', u, D - T - 0.012, z - 0.05, 1.22, 0.02, hh + 0.1); k.box('window', u, D - T - 0.028, z, 1.12, 0.02, hh);
          [-0.28, 0, 0.28].forEach((o) => k.box('black', u + o, D - T - 0.045, z, 0.022, 0.02, hh));
          k.box('black', u, D - T - 0.045, z + hh / 2, 1.12, 0.02, 0.022);
        });
        [-0.62, 0.62].forEach((o) => k.box('curtain', u + o, D - T - 0.08, 0.55, 0.26, 0.07, 1.25));
      }
      // wire-mesh enclosure (far right corner)
      const mu = W * 0.56, mv = D * 0.55;
      const post = (u, v) => k.box('mesh', u, v, 0, 0.06, 0.06, 2.4);
      for (let i = 0; i <= 4; i++) post(mu + (W - T - mu) * i / 4, mv);
      for (let i = 1; i <= 3; i++) post(mu, mv + (D - T - mv) * i / 3.2);
      [0.03, 1.5, 2.34].forEach((z) => { k.box('mesh', (mu + W - T) / 2, mv, z, W - T - mu, 0.05, 0.06); k.box('mesh', mu, (mv + D - T) / 2, z, 0.05, D - T - mv, 0.06); });
      k.mesh(mu, mv, W - T - mu, 0); k.mesh(mu, mv, D - T - mv, 1);
      [[0.2, 0.28], [0.2, 0.55], [0.2, 0.8], [0.8, 0.3]].forEach(([p, q]) => {
        const u = W * p, v = D * q; s.table(u, v, 1.3, 0.8, 'table');
        [-0.36, 0.36].forEach((o) => { s.chair(u + o, v - 0.72, 'wicker', -1); s.chair(u + o, v + 0.72, 'wicker', 1); });
      });
      s.table(W * 0.78, D * 0.78, 1.3, 0.8, 'table');
      [[0.22, 0.4], [0.22, 0.72], [0.78, 0.4], [0.78, 0.76]].forEach(([p, q]) => s.fan(W * p, D * q));
    },
    // NCC rooms. Photos: brown door with a glass slot, boards beside it, high windows, tan walls. Furniture is generic.
    nccArmy(k, W, D, du) { ncc(k, W, D, du, -1, [['ARMY WING', '3 KAR ENGR COY, SURATHKAL']]); },
    nccNavalAir(k, W, D, du) { ncc(k, W, D, du, 1, [['AIR WING', '6 KAR AIR SQN NCC, MANGALURU'], ['NAVAL WING', '6 KAR NAVAL SUB UNIT NCC']]); },
    // The rooms below are placed and named from the fire-escape plan; fronts and furniture are generic until photographed.
    pe(k, W, D, du) {
      const s = front(k, W, D, du, 'PHYSICAL EDUCATION', 1);
      s.desk(W * 0.55, D * 0.6); s.cupboard(W * 0.25, D - 0.4, 1.6); s.cupboard(W * 0.75, D - 0.4, 1.6);
      for (let i = 0; i < 4; i++) k.cyl('ball', W * 0.68 + i * 0.32, D - 0.4, 1.2, 0.24, 0.24);
      s.fan(W / 2, D / 2);
    },
    staff(k, W, D, du) {
      const s = front(k, W, D, du, 'CHEMISTRY HOD & STAFF', -1);
      [[0.25, 0.36], [0.62, 0.36], [0.25, 0.72], [0.62, 0.72]].forEach(([p, q]) => s.desk(W * p, D * q));
      [0.2, 0.5, 0.8].forEach((p) => s.cupboard(W * p, D - 0.4, 1.5)); [0.3, 0.7].forEach((p) => s.fan(W * p, D / 2));
    },
    workshop(k, W, D, du) {
      const s = front(k, W, D, du, 'APPLIED ENGINEERING', -1, '3003');
      [[0.22, 0.4], [0.6, 0.4], [0.22, 0.72], [0.6, 0.72]].forEach(([p, q]) => { s.table(W * p, D * q, 2.3, 0.9, 'wood'); k.box('steelDark', W * p - 0.5, D * q, 0.77, 0.5, 0.4, 0.28); k.box('blue', W * p + 0.5, D * q, 0.77, 0.4, 0.3, 0.18); [-0.5, 0.5].forEach((o) => s.chair(W * p + o, D * q + 0.8, 'seat', 1)); });
      [0.3, 0.7].forEach((p) => s.fan(W * p, D / 2));
    },
    chemlab(k, W, D, du, room) {
      const s = front(k, W, D, du, /research/i.test(room.name) ? 'CHEMISTRY RESEARCH' : 'CHEMISTRY LAB', k.southSide ? -1 : 1);
      const n = Math.max(2, Math.round(W / 4.2));
      for (let i = 0; i < n; i++) {
        const u = W * (i + 0.5) / n, len = D - 4.6, v = 2.6 + len / 2;
        k.box('wood', u, v, 0, 1.2, len, 0.82); k.box('bench', u, v, 0.82, 1.4, len + 0.15, 0.06);
        k.box('wood', u, v, 1.2, 0.3, len * 0.8, 0.04); [-1, 1].forEach((o) => k.box('wood', u, v + o * len * 0.38, 0.88, 0.28, 0.05, 0.5));
        for (let j = 0; j < 7; j++) k.cyl(j % 3 ? (j % 2 ? 'liquidA' : 'liquidB') : 'gold', u, v + (j - 3) * len * 0.11, 1.24, 0.1, 0.18);
        k.box('screen', u, v - len / 2 + 0.3, 0.885, 0.45, 0.4, 0.02); k.cyl('steel', u + 0.28, v - len / 2 + 0.3, 0.88, 0.04, 0.35);
        [-1, 1].forEach((o) => { for (let j = 0; j < 4; j++) k.cyl('walnutLight', u + o * 1.0, v + (j - 1.5) * len * 0.25, 0, 0.32, 0.5); });
        s.fan(u, D / 2);
      }
    },
    // Generic library (not photographed): book shelves across the back, reading tables in front.
    library(k, W, D, du, room) {
      const s = front(k, W, D, du, room.name.toUpperCase(), du < W / 2 ? 1 : -1);
      const books = ['blue', 'drum', 'teal', 'gold', 'walnutLight'], rows = Math.max(1, Math.floor((D * 0.5 - 1) / 2)), n = Math.max(1, Math.floor((W - 2) / 3.2));
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
        const u = 1 + (W - 2) * (i + 0.5) / n, v = D - 0.9 - r * 2;
        k.box('wood', u, v, 0, 2.4, 0.5, 1.5);
        [0.15, 0.6, 1.05].forEach((z, j) => { for (let b = 0; b < 5; b++) k.box(books[(b + i + j + r) % books.length], u - 0.92 + b * 0.46, v - 0.27, z, 0.4, 0.06, 0.32); });
      }
      const tn = Math.max(1, Math.floor((W - 2) / 3.6)), depth = D * 0.5 - 1.6, tr = Math.max(1, Math.floor(depth / 2.6));
      for (let r = 0; r < tr; r++) for (let i = 0; i < tn; i++) {
        const u = 1 + (W - 2) * (i + 0.5) / tn, v = 2.2 + r * 2.6; s.table(u, v, 1.9, 0.9, 'wood');
        [-0.5, 0.5].forEach((o) => { s.chair(u + o, v - 0.75, 'seat', -1); s.chair(u + o, v + 0.75, 'seat', 1); });
      }
    },
    // The two entrance lifts: steel doors, red-brown frames, pale glass panels. Photo shows "LIFT - B" on the right.
    lifts(k, W) {
      k.box('panel', W / 2, 0.5, 0, W, 1, 2.75);
      for (let i = 1; i < 5; i++) k.box('steelDark', W * i / 5, -0.004, 0, 0.02, 0.012, 2.75);
      k.box('steelDark', W / 2, -0.004, 2.2, W, 0.012, 0.02);
      [0.25, 0.75].forEach((p) => {
        const u = W * p;
        k.box('liftFrame', u, -0.02, 0, 1.36, 0.06, 2.2); k.box('steel', u - 0.29, -0.055, 0.02, 0.57, 0.02, 2.1); k.box('steel', u + 0.29, -0.055, 0.02, 0.57, 0.02, 2.1);
      });
      k.box('steel', W / 2, -0.02, 1.1, 0.2, 0.03, 0.42); k.box('black', W / 2, -0.04, 1.34, 0.15, 0.01, 0.1);
      k.sign(W * 0.75, 2.33, 0.75, 0.2, 360, 96, label('LIFT - B'), -0.03);
    },
  };

  // ---- drawing ----
  // frame: where the model's (u=0, v=0) corner is and which way u runs (x east, y north, metres)
  const UNIT = {};                                      // shared by every model
  const shared = new Map();                             // one material per colour, floor and block
  function material(ctx, color, opacity, kind) {
    const key = `${ctx.fi}|${ctx.block}|${color}|${kind}`;
    if (!shared.has(key)) { const m = ctx.mat(COLORS[color], opacity, ctx.fi, kind, ctx.block); if (color === 'glow') m.emissive = new window.THREE.Color(0xffd98a); if (color === 'monitor') m.emissive = new window.THREE.Color(0x0b3a5c); shared.set(key, m); }
    return shared.get(key);
  }
  function draw(name, frame, W, D, doorU, ctx) {
    const THREE = window.THREE, { fi, grp, mat, CX, CY, block, placeId } = ctx;
    const group = new THREE.Group(); group.name = `model-${name}`;
    group.position.set(frame.x - CX, 0.09, -(frame.y - CY)); group.rotation.y = Math.atan2(frame.uy, frame.ux);
    if (placeId) group.userData.placeId = placeId;
    const buckets = new Map(), dummy = new THREE.Object3D();
    const add = (shape, color, u, v, z, sx, sy, sz, rot = 0, off = 0) => {
      const key = `${shape}|${color}`; if (!buckets.has(key)) buckets.set(key, []);
      dummy.position.set(u + Math.cos(rot) * off, z + sy / 2, -v - Math.sin(rot) * off); dummy.rotation.y = rot; dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix(); buckets.get(key).push(dummy.matrix.clone());
    };
    const plane = (w, h, material, u, v, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.position.set(u, z, -v); group.add(m); return m; };
    const k = { southSide: frame.ux < 0,
      door2U: ctx.room && ctx.room.door2 ? (ctx.room.door2[0] - frame.x) * frame.ux + (ctx.room.door2[1] - frame.y) * frame.uy : null,
      box: (color, u, v, z, w, d, h, rot, off) => add('box', color, u, v, z, w, h, d, rot, off),
      cyl: (color, u, v, z, dia, h) => add('cyl', color, u, v, z, dia, h, dia),
      floor: (color, w, d) => { const m = plane(w, d, material(ctx, color, 1, 'room'), w / 2, d / 2, 0.03); m.rotation.x = -Math.PI / 2; },
      sign: (u, z, w, h, pw, ph, paint, v = -0.02) => {
        const m = mat(0xffffff, 0.99, fi, 'furn', block); m.map = boardTexture(pw, ph, (x, cw, ch) => paint(x, cw, ch));
        m.emissive = new THREE.Color(0x555555); m.emissiveMap = m.map; plane(w, h, m, u, v, z);
      },
      mesh: (u, v, len, along) => {                     // diamond wire mesh
        const pts = [], H = 2.35, step = 0.22;
        const P = (t, z) => (along ? [u, z, -(v + t)] : [u + t, z, -v]);
        for (let c = -H; c < len; c += step) {
          const t0 = Math.max(0, c), t1 = Math.min(len, c + H); if (t1 <= t0) continue;
          pts.push(...P(t0, t0 - c), ...P(t1, t1 - c), ...P(t0, H - (t0 - c)), ...P(t1, H - (t1 - c)));
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const m = new THREE.LineBasicMaterial({ color: COLORS.mesh, transparent: true, opacity: 0.5 }); ctx.registerMaterial(m, 0.5, fi, 'furn', block);
        group.add(new THREE.LineSegments(g, m));
      },
    };
    MODELS[name](k, W, D, doorU, ctx.room || {});
    if (!UNIT.box) { UNIT.box = new THREE.BoxGeometry(1, 1, 1); UNIT.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 20); }
    buckets.forEach((list, key) => {
      const [shape, color] = key.split('|'), m = material(ctx, color, OPACITY[color] || 1, 'furn');
      const inst = new THREE.InstancedMesh(UNIT[shape], m, list.length);
      list.forEach((mx, i) => inst.setMatrixAt(i, mx)); inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;                        // the unit geometry's bounds do not cover the instances
      group.add(inst);
    });
    grp.add(group);
  }

  // The room as seen from the corridor, whichever wall its door is in.
  function frameOf(room) {
    const [x, y, w, d] = room.rect, [dx, dy] = room.door;
    const side = [['south', Math.abs(dy - y)], ['north', Math.abs(dy - y - d)], ['west', Math.abs(dx - x)], ['east', Math.abs(dx - x - w)]].sort((p, q) => p[1] - q[1])[0][0];
    return {
      south: { frame: { x, y, ux: 1, uy: 0 }, W: w, D: d, doorU: dx - x },
      north: { frame: { x: x + w, y: y + d, ux: -1, uy: 0 }, W: w, D: d, doorU: x + w - dx },
      west: { frame: { x, y: y + d, ux: 0, uy: -1 }, W: d, D: w, doorU: y + d - dy },
      east: { frame: { x: x + w, y, ux: 0, uy: 1 }, W: d, D: w, doorU: dy - y },
    }[side];
  }
  // A model for rooms that name none (AB-I, AB-II, Admin). Generic furniture by type; small rooms stay plain.
  function lookFor(room) {
    if (!room.block || !Array.isArray(room.door) || Math.min(room.rect[2], room.rect[3]) < 3.2) return null;
    const { type, name } = room;
    if (type === 'classroom') return 'classroom';
    if (type === 'lab') return /comput|cad|caed/i.test(name) ? 'computers' : 'labTables';
    if (type === 'staff') return 'cabins';
    if (type === 'office') return /staff|faculty/i.test(name) ? 'cabins' : 'office';
    if (type === 'hall') return /meeting|board|conference/i.test(name) ? 'meeting' : 'hall';
    return type === 'library' ? 'library' : null;
  }
  const has = (room) => !!(room && room.look && MODELS[room.look]);
  function drawRoom(room, ctx) {
    const { frame, W, D, doorU } = frameOf(room);
    draw(room.look, frame, W, D, doorU, { ...ctx, room, block: room.block, placeId: room.id });
  }
  // Extra finishes listed in a floor's `finish` (block3.js): corridor tiles and the lift front.
  function drawFinish(item, ctx) {
    if (item.kind === 'passage') { draw('passage', { x: 12.9, y: 40.1, ux: 1, uy: 0 }, 1, 1, 0, { ...ctx, block: item.block }); return; }
    if (item.kind === 'lifts') { const [x, y0, y1] = item.at, up = ctx.fi * ctx.H;
      walls.push({ fi: ctx.fi, box: new window.THREE.Box3(new window.THREE.Vector3(x - ctx.CX, up, -(y1 - ctx.CY)), new window.THREE.Vector3(x + 1 - ctx.CX, up + 2.75, -(y0 - ctx.CY))) });
      draw('lifts', { x, y: y1, ux: 0, uy: -1 }, y1 - y0, 1, 0, { ...ctx, block: item.block }); return; }
    const THREE = window.THREE, [x, y, w, d] = item.rect;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ctx.mat(COLORS[item.kind], 1, ctx.fi, 'furn', item.block));
    m.rotation.x = -Math.PI / 2; m.position.set(x + w / 2 - ctx.CX, 0.12, -(y + d / 2 - ctx.CY)); ctx.grp.add(m);
  }
  // Full-height walls that hide what is behind them (used for the floating name tags).
  const walls = [];
  function hides(fi, eye, point) {
    const THREE = window.THREE, dir = new THREE.Vector3().subVectors(point, eye), far = dir.length(), ray = new THREE.Ray(eye, dir.normalize());
    return walls.some((w) => { if (w.fi !== fi) return false; const hit = ray.intersectBox(w.box, new THREE.Vector3()); return !!hit && hit.distanceTo(eye) < far - 0.3; });
  }
  window.RoomModels = { hides, has, lookFor, drawRoom, drawFinish, frameOf, names: Object.keys(MODELS) };
})();
