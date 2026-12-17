/*
 * SJEC campus, outdoors.
 * Builds the 3D campus around Academic Block III from data/sjec_outdoor.js
 * (OpenStreetMap footprints, already in Block 3's frame, metres).
 * Look: olive-sage stucco walls, laterite plinths, terracotta hipped roofs,
 * dense tropical canopy with coconut palms, like the drone photos of the campus.
 */
(function () {
  const T = window.THREE;
  const ADMIN_STOREY = 3.6;   // one floor (the data's FLOOR_HEIGHT): Upper Ground sits this far above Lower Ground
  // Phones: ~8,600 trees at 100-220 triangles each made a frame cost over 2 million triangles. On touch / small
  // screens the vegetation is thinned and simplified (?quality=low|high overrides, for testing).
  const LOW = (() => {
    try { const q = new URLSearchParams(location.search).get('quality'); if (q === 'low') return true; if (q === 'high') return false; } catch (e) { /* ignore */ }
    return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
  })();
  // the Student Square terrace: the strip between the Administrative Block's east face and the pedestrian road (annotated screenshot)
  const SQ_POLY = [[-48.2, 44], [-37.2, 44], [-35.4, 50], [-33.8, 57], [-34.6, 66], [-38.6, 73], [-39.8, 79.4], [-49.6, 79.4]];

  // ---- small geometry helpers ----
  function mergeGeos(list) {
    // merge non-indexed BufferGeometries that each have position + normal (+ optional color)
    let n = 0; list.forEach((g) => { n += g.attributes.position.count; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0, hasCol = false;
    list.forEach((g) => {
      const p = g.attributes.position.array, nm = g.attributes.normal.array, c = g.attributes.color;
      pos.set(p, o * 3); nor.set(nm, o * 3);
      if (c) { col.set(c.array, o * 3); hasCol = true; } else col.fill(1, o * 3, o * 3 + p.length);
      o += g.attributes.position.count;
    });
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    if (hasCol) out.setAttribute('color', new T.BufferAttribute(col, 3));
    return out;
  }
  const flat = (g) => (g.index ? g.toNonIndexed() : g);
  function tint(g, color) {
    const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  const area2 = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; a += x1 * y2 - x2 * y1; } return a / 2; };
  const centroid = (poly) => { let x = 0, y = 0; poly.forEach((p) => { x += p[0]; y += p[1]; }); return [x / poly.length, y / poly.length]; };

  // ---- procedural surface textures (drawn once on canvases; 1 texture unit = 1 metre via repeat) ----
  let rnd = 12345; const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  function canvasTex(size, draw, metres) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / metres, 1 / metres); return t;
  }
  function speckle(g, S, base, n, r0, r1, spread, alpha) {
    g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const v = Math.round(base + (rand() - 0.5) * spread), r = r0 + rand() * (r1 - r0), x = rand() * S, y = rand() * S;
      g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 6.283); g.fill(); }
    }
  }
  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    TEX = {
      grass: canvasTex(1024, (g, S) => {
        g.fillStyle = '#7a8450'; g.fillRect(0, 0, S, S);
        const blob = (n, r0, r1, cols, a) => { for (let i = 0; i < n; i++) { const x = rand() * S, y = rand() * S, r = r0 + rand() * (r1 - r0), c = cols[Math.floor(rand() * cols.length)];
          for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } } };
        blob(40, 80, 260, ['92,110,58', '120,124,72', '140,128,82', '84,98,52'], 0.55);   // lush / dry swathes
        blob(26, 20, 70, ['150,108,78', '128,96,70'], 0.35);                                // bare red earth
        for (let i = 0; i < 26000; i++) { const v = rand(); g.fillStyle = v < 0.5 ? `rgba(60,78,38,${0.25 + rand() * 0.3})` : v < 0.8 ? `rgba(150,150,96,${0.2 + rand() * 0.25})` : `rgba(40,50,28,${0.3 + rand() * 0.3})`; g.fillRect(rand() * S, rand() * S, 1 + rand() * 1.5, 2 + rand() * 3); }
      }, 60),
      pitch: canvasTex(512, (g, S) => { speckle(g, S, 222, 700, 8, 36, 50, 0.2); g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, 0, S / 2, S); for (let i = 0; i < 40; i++) { const x = rand() * S, y = rand() * S, r = 20 + rand() * 60; g.fillStyle = 'rgba(150,130,90,0.10)'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); } speckle0(g, S, 5000, 0.5, 1.8, 60, 0.5); }, 22),
      asphalt: canvasTex(256, (g, S) => { speckle(g, S, 215, 300, 4, 18, 30, 0.2); speckle0(g, S, 4000, 0.4, 1.3, 90, 0.6); }, 4),
      pavers: canvasTex(256, (g, S) => {
        speckle(g, S, 225, 200, 3, 10, 30, 0.2); const n = 8, w = S / n;
        for (let r = 0; r < n * 2; r++) for (let k = -1; k < n; k++) { const v = 200 + rand() * 45; g.fillStyle = `rgba(${v},${v},${v},0.55)`; g.fillRect(k * w + (r % 2) * w / 2 + 1.5, r * w / 2 + 1.5, w - 3, w / 2 - 3); }
      }, 2.4),
      // red-brown interlocking pavers (Student Square, the walkways and the paving by the canteen in the photographs)
      redpavers: canvasTex(256, (g, S) => {
        g.fillStyle = '#5b3f36'; g.fillRect(0, 0, S, S);
        const cols = 8, w = S / cols, h = S / 16;
        for (let r = 0; r < 16; r++) for (let k = -1; k < cols; k++) {
          const t = rand(), rr = 152 + rand() * 40 + (t < 0.18 ? -34 : 0), gg = 66 + rand() * 22 + (t < 0.18 ? -10 : 0), bb = 58 + rand() * 16;
          g.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`; g.fillRect(k * w + (r % 2) * w / 2 + 1.2, r * h + 1.2, w - 2.4, h - 2.4);
        }
        speckle0(g, S, 2500, 0.5, 1.8, 60, 0.35);
      }, 2.4),
      rubble: canvasTex(256, (g, S) => {   // rough dark-grey rubble masonry, as on the retaining wall beside the Academic Block III path
        g.fillStyle = '#74777a'; g.fillRect(0, 0, S, S);
        for (let i = 0; i < 70; i++) { const x = rand() * S, y = rand() * S, w = 18 + rand() * 40, h = 10 + rand() * 22, v = 92 + rand() * 60;
          g.fillStyle = `rgb(${v | 0},${(v + 2) | 0},${(v + 4) | 0})`; g.beginPath(); g.ellipse(x, y, w / 2, h / 2, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,42,44,0.55)'; g.lineWidth = 1.6; g.stroke(); }
        speckle0(g, S, 4200, 0.4, 1.8, 40, 0.5);
      }, 2.6),
      carvedstone: canvasTex(256, (g, S) => {   // pale grey stamped-stone cladding, each block with a shallow carved pattern (Student Square terrace wall)
        g.fillStyle = '#6f7371'; g.fillRect(0, 0, S, S);
        const cols = 6, rows = 8, w = S / cols, h = S / rows;
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const x = k * w, y = r * h, v = 176 + rand() * 22;
          g.fillStyle = `rgb(${v | 0},${(v + 1) | 0},${(v - 2) | 0})`; g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
          g.strokeStyle = 'rgba(95,100,100,0.6)'; g.lineWidth = 1.3; g.beginPath();
          for (let q = 0; q < 5; q++) { const px = x + 5 + rand() * (w - 10), py = y + 5 + rand() * (h - 10); g.moveTo(px, py); g.lineTo(px + (rand() - 0.5) * 14, py + (rand() - 0.5) * 9); g.lineTo(px + (rand() - 0.5) * 14, py + (rand() - 0.5) * 9); }
          g.stroke(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 1.6);
        }
        speckle0(g, S, 1200, 0.3, 1.2, 60, 0.3);
      }, 2.4),
      roughcast: canvasTex(256, (g, S) => {   // grey rough-cast concrete with faint horizontal shuttering lines
        g.fillStyle = '#ecebe5'; g.fillRect(0, 0, S, S);
        speckle0(g, S, 5200, 0.4, 1.6, 55, 0.25);
        g.strokeStyle = 'rgba(120,120,115,0.35)'; g.lineWidth = 2; for (let y = 0; y < S; y += S / 5) { g.beginPath(); g.moveTo(0, y + 1); g.lineTo(S, y + 1); g.stroke(); }
      }, 2.4),
      stonewall: canvasTex(256, (g, S) => {   // dark grey squared stone cladding laid in neat courses (amphitheatre and compound walls in the photographs)
        g.fillStyle = '#2f3234'; g.fillRect(0, 0, S, S);
        const cols = 12, rows = 16, w = S / cols, h = S / rows;
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const v = 96 + rand() * 46 + (rand() < 0.12 ? -26 : 0), warm = rand() * 6;
          g.fillStyle = `rgb(${(v + warm) | 0},${v | 0},${(v + 3) | 0})`; g.fillRect(k * w + 1, r * h + 1, w - 2, h - 2);
        }
        speckle0(g, S, 1800, 0.4, 1.3, 55, 0.3);
      }, 2.4),
      concrete: canvasTex(256, (g, S) => { speckle(g, S, 230, 400, 3, 22, 34, 0.16); speckle0(g, S, 1500, 0.4, 1.2, 50, 0.4); }, 5),
      plaster: canvasTex(512, (g, S) => {
        speckle(g, S, 236, 700, 6, 40, 26, 0.14);
        for (let i = 0; i < 40; i++) { const x = rand() * S, w = 4 + rand() * 18, v = 190 + rand() * 30; const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, `rgba(${v},${v},${v},0)`); gr.addColorStop(1, `rgba(${v},${v},${v},0.25)`); g.fillStyle = gr; g.fillRect(x, rand() * S * 0.5, w, S); }
      }, 7),
      laterite: canvasTex(256, (g, S) => {
        g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, S, S); const rows = 6, cols = 3, h = S / rows, w = S / cols;
        for (let r = 0; r < rows; r++) for (let k = -1; k <= cols; k++) { const v = 205 + rand() * 50; g.fillStyle = `rgb(${v},${v - 6},${v - 10})`; g.fillRect(k * w + (r % 2) * w / 2 + 2, r * h + 2, w - 4, h - 4); }
        speckle0(g, S, 2500, 0.6, 2.4, 80, 0.5);
      }, 1.2),
      tiles: canvasTex(256, (g, S) => {
        g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S); const rows = 8, cols = 10, h = S / rows, w = S / cols;
        for (let r = 0; r < rows; r++) for (let k = -1; k <= cols; k++) {
          const x = k * w + (r % 2) * w / 2, y = r * h, v = 200 + rand() * 55;
          const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgb(${v - 45},${v - 45},${v - 45})`); gr.addColorStop(0.35, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v - 25},${v - 25},${v - 25})`);
          g.fillStyle = gr; g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + w - 1, y); g.lineTo(x + w - 2, y + h); g.quadraticCurveTo(x + w / 2, y + h + 3, x + 2, y + h); g.closePath(); g.fill();
        }
        speckle0(g, S, 1500, 0.5, 1.6, 60, 0.35);
      }, 2.2),
      metal: canvasTex(128, (g, S) => { for (let x = 0; x < S; x++) { const v = 200 + 40 * Math.sin(x / S * Math.PI * 16); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, S); } speckle0(g, S, 300, 0.4, 1.2, 40, 0.3); }, 2.5),
      track: canvasTex(256, (g, S) => { speckle(g, S, 215, 500, 3, 22, 50, 0.25); speckle0(g, S, 8000, 0.4, 1.1, 80, 0.6); }, 5),
      soil: canvasTex(512, (g, S) => { speckle(g, S, 210, 900, 4, 30, 60, 0.25); speckle0(g, S, 9000, 0.5, 2.0, 90, 0.6); }, 8),
      // photovoltaic modules: dark cells in a light aluminium frame, 1 m x 2 m modules
      solar: canvasTex(256, (g, S) => {
        g.fillStyle = '#d9dde3'; g.fillRect(0, 0, S, S);
        const cols = 4, rows = 2, w = S / cols, h = S / rows;
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const gr = g.createLinearGradient(k * w, r * h, k * w + w, r * h + h); gr.addColorStop(0, '#5d6f93'); gr.addColorStop(1, '#3a4866');
          g.fillStyle = gr; g.fillRect(k * w + 3, r * h + 3, w - 6, h - 6);
          g.strokeStyle = 'rgba(200,210,230,0.25)'; g.lineWidth = 1;
          for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(k * w + 3, r * h + 3 + i * (h - 6) / 6); g.lineTo(k * w + w - 3, r * h + 3 + i * (h - 6) / 6); g.stroke(); }
          for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(k * w + 3 + i * (w - 6) / 3, r * h + 3); g.lineTo(k * w + 3 + i * (w - 6) / 3, r * h + h - 3); g.stroke(); }
        }
      }, 4),
      // car park: asphalt with painted bay lines every 2.5 m
      parking: canvasTex(256, (g, S) => {
        speckle(g, S, 205, 300, 4, 18, 30, 0.2); speckle0(g, S, 3000, 0.4, 1.3, 90, 0.5);
        g.fillStyle = 'rgba(245,245,240,0.85)';
        for (let k = 0; k < 4; k++) g.fillRect(k * S / 4, 0, 3, S * 0.45);
        for (let k = 0; k < 4; k++) g.fillRect(k * S / 4, S * 0.55, 3, S * 0.45);
      }, 10),
    };
    return TEX;
  }
  function speckle0(g, S, n, r0, r1, spread, alpha) {
    for (let i = 0; i < n; i++) { const v = Math.round(128 + (rand() - 0.5) * 2 * spread); g.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`; g.fillRect(rand() * S, rand() * S, r0 + rand() * (r1 - r0), r0 + rand() * (r1 - r0)); }
  }
  const ROUGH = { solar: 0.25, parking: 0.92, soil: 1, asphalt: 0.92, concrete: 0.9, plaster: 0.95, tiles: 0.8, metal: 0.55, grass: 1, pitch: 1, laterite: 0.95, stonewall: 0.95, rubble: 0.97, roughcast: 0.96, carvedstone: 0.95, pavers: 0.9, redpavers: 0.85, track: 0.95 };
  const matCache = new Map();
  function mat(color, tex, extra) {
    const c = color instanceof T.Color ? color : new T.Color(color);
    const key = c.getHexString() + '|' + (tex || '') + '|' + (extra ? JSON.stringify(Object.keys(extra)) + (extra.side || '') : '');
    if (matCache.has(key) && !(extra && extra.transparent)) return matCache.get(key);
    const m = new T.MeshStandardMaterial(Object.assign({ color: c, envMapIntensity: 0.6, roughness: tex ? ROUGH[tex] : 0.9, metalness: tex === 'metal' ? 0.25 : tex === 'solar' ? 0.35 : 0, map: tex ? textures()[tex] : null }, extra || {}));
    matCache.set(key, m); return m;
  }
  // planar (top-down) texture coordinates in metres for hand-built geometry
  function planarUV(g) {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = -p.getZ(i); }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }

  function build(D, opt) {
    const CX = opt.CX, CY = opt.CY;
    const V = (x, y, z) => new T.Vector3(x - CX, z, -(y - CY));
    const group = new T.Group(); group.name = 'sjec-outdoor';
    let target = group;                   // meshes go here; a building's parts go into a group raised to its pad
    const labels = [];
    // ---- ground height (data/sjec_outdoor.js terrain: SRTM-based, decimetres on a regular grid) ----
    const TER = D.terrain;
    // the gate cabin was mapped half on the slip road: stand it on the verge, between the road and the compound wall
    const cabin = D.buildings.find((b) => b.id === 'bldg-main-gate');
    if (cabin && cabin.gate && !cabin.moved) { cabin.moved = true; cabin.poly = cabin.poly.map(([x, y]) => [x - 0.3, y - 6.7]); }
    // The elevation grid (5 m) is too coarse to hold the level platforms buildings, courts and car parks stand on, so
    // the ground is re-shaped here on a 1.25 m grid: exactly level under each footprint (and 1.5 m beyond it), then
    // easing back into the natural slope over 8 m. Everything (meshes, roads, trees, GPS marker) uses this one surface.
    let H = () => 0, FG = null;
    if (TER) {
      const demAt = (x, y) => {
        let fx = (x - TER.x0) / TER.step, fy = (y - TER.y0) / TER.step;
        fx = Math.max(0, Math.min(TER.nx - 1.001, fx)); fy = Math.max(0, Math.min(TER.ny - 1.001, fy));
        const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, z = TER.z, n = TER.nx;
        return (z[j * n + i] * (1 - u) * (1 - v) + z[j * n + i + 1] * u * (1 - v) + z[(j + 1) * n + i] * (1 - u) * v + z[(j + 1) * n + i + 1] * u * v) / 10;
      };
      const st = 1.25, NX = Math.round((TER.nx - 1) * TER.step / st) + 1, NY = Math.round((TER.ny - 1) * TER.step / st) + 1;
      const z = new Float32Array(NX * NY), w = new Float32Array(NX * NY), pz = new Float32Array(NX * NY);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) z[j * NX + i] = demAt(TER.x0 + i * st, TER.y0 + j * st);
      const FLAT = 1.5, BLEND = 8, A = D.amphi;
      const pads = [];
      // only surfaces that are really level get a platform (courts, car parks, the sports field); lawns and paving
      // are laid over the natural slope instead (see drapePoly)
      // The AB-I yard (basketball court and its paved surround) is level and stands higher than the path beside it (video stills):
      // the path falls away along its straight east edge while the yard stays level, so the retaining wall grows taller towards AB-III.
      // Its north end runs up to the Student Square forecourt; the east edge is one straight line.
      D.grounds.forEach((g) => {
        if (g.id === 'parking-ab1') { g.poly = [[-64, 37.9], [-58.4, 40.5], [-49.2, 48], [-48.2, 43.5], [-37.2, 43.5], [-35.2, 49], [-32.5, 52], [-17.9, 9.7], [-32.9, -0.8], [-60.7, -2.5], [-66, 16.9]]; g.base = 0.6; }
        if (g.id === 'plaza-student-square') g.poly = SQ_POLY;   // the real Student Square: the strip between the Administrative Block and the pedestrian road (annotated screenshot)
        if (g.id === 'court-basketball-ab1') g.base = 0.64;
      });
      const LEVEL = /court|parking|sports_ground|pitch|track/;
      D.grounds.forEach((g) => { if (Number.isFinite(g.base) && LEVEL.test(g.type)) pads.push({ poly: g.poly, base: g.base, pri: 0, blend: g.id === 'parking-ab1' ? 1.8 : undefined }); });
      D.grounds.forEach((g) => { if (g.id === 'plaza-student-square' && Number.isFinite(g.base)) pads.push({ poly: g.poly, base: g.base, pri: 0, blend: 2.2 }); });   // Student Square is a level terrace   // the level AB-I court yard drops away steeply to the path beside it (retaining wall)
      D.buildings.forEach((b) => { if (b.id === 'bldg-admin' && window.SJEC_ADMIN_PLAN) return; if (Number.isFinite(b.base)) pads.push({ poly: b.poly, base: b.base, pri: 1 }); });   // the Admin Block has its own sloping pad, below
      const adm = D.buildings.find((b) => b.id === 'bldg-admin');
      if (adm && Number.isFinite(adm.base)) {   // the Administrative Block's entrance porch stands on the same level
        // photographs show the porch, the drive and the statue's island at one level: the forecourt in front of the
        // entrance (porch, drive, island) is level with the building, then falls away with the natural slope
        const F = adminFront(adm), at = (sN, o) => [F.mid[0] + F.nx * sN + F.ux * o, F.mid[1] + F.ny * sN + F.uy * o];
        const planned = !!window.SJEC_ADMIN_PLAN;
        // The Administrative Block has two ground floors. The road and forecourt in front are level with the UPPER ground
        // floor (the main entrance, one storey up), and the ground falls away along the building to the LOWER ground floor,
        // which opens onto Student Square. So the front is raised a whole storey, flat, and the ground eases down beside the
        // building to the square.
        const UGL = adm.base + (planned ? ADMIN_STOREY : 0);
        if (planned) {
          const pcx = centroid(window.SJEC_ADMIN_PLAN.PORCH), sq = centroid(SQ_POLY), dx = sq[0] - pcx[0], dy = sq[1] - pcx[1], dl = Math.hypot(dx, dy);
          const ramp = (x, y) => { const sd = ((x - pcx[0]) * dx + (y - pcx[1]) * dy) / dl, t = Math.max(0, Math.min(1, (sd - 8) / 26)), e = t * t * (3 - 2 * t); return UGL + (adm.base - UGL) * e; };
          pads.push({ poly: adm.poly, base: ramp, pri: 1 });
        }
        pads.push({ poly: [at(0, -9), at(0, 9), at(24, 9), at(24, -9)], base: UGL, pri: 1, blend: 12 });
      }
      const statueLevels = [];
      D.grounds.forEach((g) => {   // the statue's round lawn is level
        if (g.type !== 'architectural_monument') return;
        statueLevels.push(statuePos(g));
      });
      if (A && A.sunken && Number.isFinite(A.rim)) {   // the ground round the seating comes up to the amphitheatre's rim
        // only behind and beside the seats: the seating is cut into the higher ground, the stage side stays open
        const sm = (A.stageDir + 180) * Math.PI / 180, sp = (A.span || 82) * Math.PI / 180 + 0.45, poly = [[A.x, A.y]];
        for (let i = 0; i <= 32; i++) { const ang = sm - sp + 2 * sp * i / 32; poly.push([A.x + Math.cos(ang) * (A.r + 2.2), A.y + Math.sin(ang) * (A.r + 2.2)]); }
        pads.push({ poly, base: A.rim, pri: 0.5 });
      }
      const inPoly = (P, x, y) => { let c = false; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const [xi, yi] = P[i], [xk, yk] = P[k]; if ((yi > y) !== (yk > y) && x < (xk - xi) * (y - yi) / (yk - yi) + xi) c = !c; } return c; };
      const dist = (P, x, y) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return d; };
      pads.forEach((pd) => {
        const BL = pd.blend || BLEND, xs = pd.poly.map((p) => p[0]), ys = pd.poly.map((p) => p[1]), R = FLAT + BL;
        const i0 = Math.max(0, Math.floor((Math.min(...xs) - R - TER.x0) / st)), i1 = Math.min(NX - 1, Math.ceil((Math.max(...xs) + R - TER.x0) / st));
        const j0 = Math.max(0, Math.floor((Math.min(...ys) - R - TER.y0) / st)), j1 = Math.min(NY - 1, Math.ceil((Math.max(...ys) + R - TER.y0) / st));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = TER.x0 + i * st, y = TER.y0 + j * st, k = j * NX + i;
          const d = inPoly(pd.poly, x, y) ? 0 : dist(pd.poly, x, y);
          if (d >= R) continue;
          const t = d <= FLAT ? 1 : 1 - (d - FLAT) / BL, wt = t * t * (3 - 2 * t) + (d === 0 ? pd.pri : 0);   // inside a building beats a plaza
          if (wt > w[k]) { w[k] = wt; pz[k] = typeof pd.base === 'function' ? pd.base(x, y) : pd.base; }
        }
      });
      for (let k = 0; k < z.length; k++) if (w[k] > 0) z[k] = z[k] + (pz[k] - z[k]) * Math.min(1, w[k]);
      statueLevels.forEach((S) => {   // level the statue's lawn at the height the drive has there
        const ci = Math.round((S.sx - TER.x0) / st), cj = Math.round((S.sy - TER.y0) / st), hc = z[cj * NX + ci], RR = S.R + 4;
        for (let j = cj - Math.ceil(RR / st); j <= cj + Math.ceil(RR / st); j++) for (let i = ci - Math.ceil(RR / st); i <= ci + Math.ceil(RR / st); i++) {
          if (i < 0 || j < 0 || i >= NX || j >= NY) continue;
          const d = Math.hypot(TER.x0 + i * st - S.sx, TER.y0 + j * st - S.sy); if (d > RR) continue;
          const t = d <= S.R + 0.5 ? 1 : 1 - (d - S.R - 0.5) / 3.5, e = t * t * (3 - 2 * t), k = j * NX + i;
          z[k] = z[k] + (hc - z[k]) * e;
        }
      });
      if (A && A.sunken) {
        // the bowl floor is level with the stage; on the open (stage) side the ground eases up from it to the natural slope
        const sm = (A.stageDir + 180) * Math.PI / 180, sp = (A.span || 82) * Math.PI / 180 + 0.45, r0 = A.r - 1.6, R = 8;
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          const x = TER.x0 + i * st, y = TER.y0 + j * st, d = Math.hypot(x - A.x, y - A.y), k = j * NX + i;
          if (d >= r0 + R) continue;
          if (d < r0) { z[k] = A.base - 0.02; continue; }
          let da = Math.atan2(y - A.y, x - A.x) - sm; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) <= sp) continue;                 // seat side: held up at the rim by the pad above
          const t = (d - r0) / R, e = t * t * (3 - 2 * t);
          z[k] = A.base + (z[k] - A.base) * e;
        }
      }
      FG = { st, NX, NY, z };
      H = (x, y) => {
        let fx = (x - TER.x0) / st, fy = (y - TER.y0) / st;
        fx = Math.max(0, Math.min(NX - 1.001, fx)); fy = Math.max(0, Math.min(NY - 1.001, fy));
        const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
        return z[j * NX + i] * (1 - u) * (1 - v) + z[j * NX + i + 1] * u * (1 - v) + z[(j + 1) * NX + i] * (1 - u) * v + z[(j + 1) * NX + i + 1] * u * v;
      };
    }
    const groundH = H;
    const VG = (x, y, z) => V(x, y, z + H(x, y));   // z above the ground at that point
    const padGroup = (z) => { const g2 = new T.Group(); g2.position.y = z || 0; group.add(g2); return g2; };
    const L = (c) => new T.MeshLambertMaterial(Object.assign({ color: c }, typeof c === 'object' ? {} : {}));
    const shapeOf = (poly) => new T.Shape(poly.map(([x, y]) => new T.Vector2(x - CX, y - CY)));
    // a flat polygon lying on the ground at height z
    function flatPoly(poly, color, z, extra = {}, tex = 'concrete') {
      const g = new T.ShapeGeometry(shapeOf(poly));
      const m = new T.Mesh(g, mat(color, tex, Object.keys(extra).length ? extra : null));
      m.rotation.x = -Math.PI / 2; m.position.y = z; m.userData.ground = true; target.add(m); return m;
    }
    // a prism: polygon extruded from z0 to z1
    function prism(poly, z0, z1, color, tex = 'concrete') {
      const g = new T.ExtrudeGeometry(shapeOf(poly), { depth: z1 - z0, bevelEnabled: false });
      const m = new T.Mesh(g, mat(color, tex));
      m.rotation.x = -Math.PI / 2; m.position.y = z0; target.add(m); return m;
    }
    // hipped roof: polygon at z0, shrunk towards its centre at z1 (reads as clay-tile hip roofs from above)
    function hipRoof(poly, z0, z1, color, shrink = 0.5, overhang = 0.7, tex = 'tiles') {
      const ccw = area2(poly) > 0; const [cx, cy] = centroid(poly);
      // grow the base a little for eaves overhang
      const base = poly.map(([x, y]) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; return [x + dx / d * overhang, y + dy / d * overhang]; });
      const top = base.map(([x, y]) => [cx + (x - cx) * shrink, cy + (y - cy) * shrink]);
      const pos = [];
      const P = (p, z) => { const v = V(p[0], p[1], z); pos.push(v.x, v.y, v.z); };
      for (let i = 0; i < base.length; i++) {
        const j = (i + 1) % base.length;
        const a = base[i], b = base[j], c = top[j], d = top[i];
        if (ccw) { P(a, z0); P(b, z0); P(c, z1); P(a, z0); P(c, z1); P(d, z1); }
        else { P(a, z0); P(c, z1); P(b, z0); P(a, z0); P(d, z1); P(c, z1); }
      }
      const tris = T.ShapeUtils.triangulateShape(top.map(([x, y]) => new T.Vector2(x, y)), []);
      tris.forEach(([i, j, k]) => { const q = [top[i], top[j], top[k]]; const cw = area2(q) < 0; (cw ? [q[0], q[2], q[1]] : q).forEach((p) => P(p, z1)); });
      // underside of eaves
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); planarUV(g);
      const m = new T.Mesh(g, mat(color, tex, { side: T.DoubleSide })); target.add(m); return m;
    }
    // a roof generated from the footprint itself: every point rises with its distance from the eave line (the wall
    // outline pushed out by the overhang), so the ridges follow the building's real shape. The eave edge is the exact
    // offset outline (no grid steps), and a soffit slab closes the gap down to the wall top.
    function offsetPoly(poly, d) {
      let A = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; });
      const sgn = A > 0 ? 1 : -1, n = poly.length, out = [];
      for (let i = 0; i < n; i++) {
        const p0 = poly[(i - 1 + n) % n], p1 = poly[i], p2 = poly[(i + 1) % n];
        const e1 = [p1[0] - p0[0], p1[1] - p0[1]], e2 = [p2[0] - p1[0], p2[1] - p1[1]];
        const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
        const n1 = [sgn * e1[1] / l1, -sgn * e1[0] / l1], n2 = [sgn * e2[1] / l2, -sgn * e2[0] / l2];
        let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const ml = Math.hypot(mx, my);
        if (ml < 1e-6) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
        const k = Math.min(2.5, 1 / Math.max(0.4, mx * n1[0] + my * n1[1]));
        out.push([p1[0] + mx * d * k, p1[1] + my * d * k]);
      }
      return out;
    }
    // a surface laid over the ground (lawn, paving): the outline is cut into small cells and every vertex follows the terrain
    function drapePoly(poly, color, tex, zoff = 0.04, cell = 2.5) {
      const n = poly.length;
      const ccwP = (() => { let A = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }); return A > 0 ? poly : poly.slice().reverse(); })();
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), nx = Math.ceil((Math.max(...xs) - x0) / cell), ny = Math.ceil((Math.max(...ys) - y0) / cell);
      const pos = [], idx = [];
      const clip = (P, cx0, cy0, cx1, cy1) => {
        const sides = [[(p) => p[0] >= cx0, (a, b) => [cx0, a[1] + (b[1] - a[1]) * (cx0 - a[0]) / (b[0] - a[0])]],
          [(p) => p[0] <= cx1, (a, b) => [cx1, a[1] + (b[1] - a[1]) * (cx1 - a[0]) / (b[0] - a[0])]],
          [(p) => p[1] >= cy0, (a, b) => [a[0] + (b[0] - a[0]) * (cy0 - a[1]) / (b[1] - a[1]), cy0]],
          [(p) => p[1] <= cy1, (a, b) => [a[0] + (b[0] - a[0]) * (cy1 - a[1]) / (b[1] - a[1]), cy1]]];
        let out = P;
        for (const [ins, cut] of sides) {
          const inp = out; out = []; if (!inp.length) break;
          for (let i = 0; i < inp.length; i++) { const cur = inp[i], prev = inp[(i - 1 + inp.length) % inp.length]; if (ins(cur)) { if (!ins(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (ins(prev)) out.push(cut(prev, cur)); }
        }
        return out;
      };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const piece = clip(ccwP, x0 + i * cell, y0 + j * cell, x0 + (i + 1) * cell, y0 + (j + 1) * cell).filter((p, k, arr) => { const q = arr[(k + 1) % arr.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
        if (piece.length < 3) continue;
        const faces = piece.length === 3 ? [[0, 1, 2]] : T.ShapeUtils.triangulateShape(piece.map((p) => new T.Vector2(p[0], p[1])), []);
        const b0 = pos.length / 3;
        piece.forEach(([x, y]) => { const v = VG(x, y, zoff); pos.push(v.x, v.y, v.z); });
        faces.forEach(([a, b, c]) => idx.push(b0 + a, b0 + c, b0 + b));
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); planarUV(g);
      const m = new T.Mesh(g, mat(color, tex, { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
      m.userData.ground = true; group.add(m); return m;
    }
    function footprintRoof(poly0, z0, pitch, color, overhang = 0.6, maxRise = 6, cell = 0.8) {
      const poly = overhang > 0 ? offsetPoly(poly0, overhang) : poly0;
      const n = poly.length;
      const inP2 = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
      const edgeD = (x, y) => { let d = Infinity; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return d; };
      const hAt = (x, y) => z0 + Math.min(maxRise, edgeD(x, y) * pitch);
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), nx = Math.ceil((Math.max(...xs) - x0) / cell), ny = Math.ceil((Math.max(...ys) - y0) / cell);
      const pos = [], idx = [];
      const tri = (pts) => {   // pts: [[x,y]...] simple polygon -> triangles, each vertex lifted to the roof surface
        if (pts.length < 3) return;
        const faces = pts.length === 3 ? [[0, 1, 2]] : T.ShapeUtils.triangulateShape(pts.map((p) => new T.Vector2(p[0], p[1])), []);
        const b0 = pos.length / 3;
        pts.forEach(([x, y]) => { const v = V(x, y, hAt(x, y)); pos.push(v.x, v.y, v.z); });
        faces.forEach(([i, j, k]) => idx.push(b0 + i, b0 + k, b0 + j));
      };
      // clip the outline to one grid cell (Sutherland-Hodgman against the cell's four sides)
      const clip = (P, cx0, cy0, cx1, cy1) => {
        const sides = [[(p) => p[0] >= cx0, (a, b) => [cx0, a[1] + (b[1] - a[1]) * (cx0 - a[0]) / (b[0] - a[0])]],
          [(p) => p[0] <= cx1, (a, b) => [cx1, a[1] + (b[1] - a[1]) * (cx1 - a[0]) / (b[0] - a[0])]],
          [(p) => p[1] >= cy0, (a, b) => [a[0] + (b[0] - a[0]) * (cy0 - a[1]) / (b[1] - a[1]), cy0]],
          [(p) => p[1] <= cy1, (a, b) => [a[0] + (b[0] - a[0]) * (cy1 - a[1]) / (b[1] - a[1]), cy1]]];
        let out = P;
        for (const [ins, cut] of sides) {
          const inp = out; out = []; if (!inp.length) break;
          for (let i = 0; i < inp.length; i++) {
            const cur = inp[i], prev = inp[(i - 1 + inp.length) % inp.length];
            if (ins(cur)) { if (!ins(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (ins(prev)) out.push(cut(prev, cur));
          }
        }
        return out;
      };
      const ccw = (P) => { let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }); return A > 0 ? P : P.slice().reverse(); };
      const polyCCW = ccw(poly);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const cx0 = x0 + i * cell, cy0 = y0 + j * cell, cx1 = cx0 + cell, cy1 = cy0 + cell, mx = cx0 + cell / 2, my = cy0 + cell / 2;
        const inner = inP2(mx, my) && edgeD(mx, my) > cell * 0.75;
        if (inner) { tri([[cx0, cy0], [cx1, cy0], [cx1, cy1]]); tri([[cx0, cy0], [cx1, cy1], [cx0, cy1]]); continue; }
        const piece = clip(polyCCW, cx0, cy0, cx1, cy1).filter((p, k, arr) => { const q = arr[(k + 1) % arr.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
        if (piece.length >= 3) tri(piece);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      g.computeVertexNormals(); planarUV(g);
      const m = new T.Mesh(g, mat(color, 'tiles', { side: T.DoubleSide })); target.add(m);
      // soffit / fascia: a thin slab under the overhang, so the roof visibly rests on the walls
      prism(poly, z0 - 0.35, z0 + 0.02, new T.Color(color).clone().offsetHSL(0, -0.1, -0.12), 'concrete');
      return m;
    }
    // a ribbon along a polyline (roads, paths, court lines)
    // `layer` settles which surface wins where roads, kerbs and paving overlap; `caps` rounds the two ends.
    function ribbon(pts0, w, color, z, tex = null, onGround = true, layer = 0, caps = true) {
      // wide strips are cut into ~1.2 m cells in both directions, so the ground never shows through between vertices
      const capEnds = Array.isArray(caps) ? caps : [caps, caps];
      const wide = onGround && w >= 2, step = wide ? 1.2 : 4, across = wide ? Math.ceil(w / 1.2) : 1;
      const pts = [];
      pts0.forEach((p, i) => { if (i) { const q = pts0[i - 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]), n = Math.ceil(L / step); for (let k = 1; k < n; k++) pts.push([q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n]); } pts.push(p); });
      const Vr = onGround ? VG : V;
      const pos = [], idx = [];
      const put = (x, y) => { const v = Vr(x, y, z); pos.push(v.x, v.y, v.z); };
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        for (let s = 0; s <= across; s++) { const o = w / 2 - w * s / across; put(p[0] - dy * o, p[1] + dx * o); }
        if (i > 0) for (let s = 0; s < across; s++) { const k = i * (across + 1) + s, q = k - across - 1; idx.push(q, q + 1, k, q + 1, k + 1, k); }
      }
      // round joints so bends don't show gaps; they follow the ground like the strip does
      if (w >= 2) {
        const rings = wide ? Math.ceil(w / 2 / 1.2) : 1, seg = 16;
        pts0.forEach((p, i) => {
          if ((i === 0 && !capEnds[0]) || (i === pts0.length - 1 && !capEnds[1])) return;
          const c = pos.length / 3; put(p[0], p[1]);
          for (let r = 1; r <= rings; r++) for (let s = 0; s < seg; s++) { const t = s / seg * Math.PI * 2, R = w / 2 * r / rings; put(p[0] + Math.cos(t) * R, p[1] + Math.sin(t) * R); }
          for (let s = 0; s < seg; s++) {
            const n = (s + 1) % seg; idx.push(c, c + 1 + s, c + 1 + n);
            for (let r = 1; r < rings; r++) { const i0 = c + 1 + (r - 1) * seg, i1 = i0 + seg; idx.push(i0 + s, i1 + s, i1 + n, i0 + s, i1 + n, i0 + n); }
          }
        });
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); planarUV(g);
      const m = new T.Mesh(g, mat(color, tex, layer ? { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -2 * layer } : { side: T.DoubleSide }));
      m.userData.ground = true; target.add(m);
      return m;
    }

    // ---- what lies where: nothing is drawn on top of, or through, something else ----
    const within = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const toLine = (pts, x, y, closed) => { let best = { d: Infinity }; for (let i = closed ? 0 : 1; i < pts.length; i++) { const a = pts[(i || pts.length) - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best.d) best = { d, ux: dx / Math.sqrt(l), uy: dy / Math.sqrt(l) }; } return best; };
    const SQUARE = (D.grounds.find((g) => g.id === 'plaza-student-square') || {}).poly;
    // the brick walk from the road behind Student Square, past its east wall, down to Academic Block III
    const WALK = SQUARE ? [[-22, 77], [-22.6, 70], [-17, 36], [-16, 33], [2, -10]] : null;
    // Mapped at the wrong spot (under AB-I, on its level yard, across the canteen and the compound wall, and through Student Square's wall). The real forecourt,
    // roundabout and gate are drawn from photographs elsewhere in this file.
    const MISPLACED = new Set(['plaza-admin-forecourt', 'lawn-admin-roundabout', 'plaza-main-gate', 'plaza-chapel-steps']);
    // Roads as drawn: cut where a building or Student Square stands, and where the brick walk has taken their place.
    // (Routing is not affected: it has its own copy of the paths in data/sjec_campus.js.)
    const drawnRoads = [];
    D.roads.forEach((r) => {
      const shown = (x, y, ux, uy) => {
        if (D.buildings.some((b) => within(b.poly, x, y)) || (SQUARE && within(SQUARE, x, y))) return false;
        if (!WALK) return true;
        // past the walk's end (the junction at Academic Block III) the road carries on: only the stretch the walk replaces is hidden
        const wE = WALK[WALK.length - 1], wP = WALK[WALK.length - 2], wl = Math.hypot(wE[0] - wP[0], wE[1] - wP[1]) || 1;
        if ((x - wE[0]) * (wE[0] - wP[0]) / wl + (y - wE[1]) * (wE[1] - wP[1]) / wl > 0) return true;
        const n = toLine(WALK, x, y); return !(n.d < 9 && Math.abs(n.ux * ux + n.uy * uy) > 0.8);      // runs along the walk, not across it
      };
      let run = null, cut = false;
      const end = (whole) => { if (run && run.pts.length > 1) drawnRoads.push({ ...r, pts: run.pts, caps: [run.start, whole] }); run = null; };
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.max(1, Math.ceil(L)), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const p = k === n ? b : [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
          if (!shown(p[0], p[1], ux, uy)) { if (run) { if (run.last && run.pts[run.pts.length - 1] !== run.last) run.pts.push(run.last); end(false); } cut = true; continue; }
          if (!run) run = { pts: [p], start: !cut };
          else if (k === n) run.pts.push(p);
          run.last = p;
        }
      }
      end(true);
    });

    // ---- terrain ----
    const [bx0, by0, bx1, by1] = D.bounds;
    const ccx = (bx0 + bx1) / 2, ccy = (by0 + by1) / 2, R = Math.max(bx1 - bx0, by1 - by0) * 0.85;
    if (TER) {
      // the ground itself: a height-field from the terrain grid, lighter lawn inside the campus wall
      const pos = [], col = [], idx = [], inB = (x, y) => { const P = D.boundary; let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
      const cIn = new T.Color(0xa9ac86), cOut = new T.Color(0x989b7d);   // grass-and-laterite tones, as before
      // every second point of the height grid is enough for the mesh (a quarter of the triangles)
      const SUB = 2, st = FG.st * SUB, NX = Math.floor((FG.NX - 1) / SUB) + 1, NY = Math.floor((FG.NY - 1) / SUB) + 1;
      // The drawn mesh is coarser than the height grid, so on uneven ground its triangles can rise above a road laid on the
      // exact heights. Under roads and paving the mesh is let down to the lowest height nearby: nothing grows through them.
      const under = new Uint8Array(NX * NY);
      const letDown = (pts, half) => { for (let s = 1; s < pts.length; s++) {
        const a = pts[s - 1], b = pts[s], R0 = half + 1.8;
        for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - R0 - TER.y0) / st)); j <= Math.min(NY - 1, Math.ceil((Math.max(a[1], b[1]) + R0 - TER.y0) / st)); j++)
          for (let i = Math.max(0, Math.floor((Math.min(a[0], b[0]) - R0 - TER.x0) / st)); i <= Math.min(NX - 1, Math.ceil((Math.max(a[0], b[0]) + R0 - TER.x0) / st)); i++)
            if (!under[j * NX + i] && toLine([a, b], TER.x0 + i * st, TER.y0 + j * st).d < R0) under[j * NX + i] = 1;
      } };
      drawnRoads.forEach((r) => letDown(r.pts, r.w / 2)); if (WALK) letDown(WALK, 4.2);
      const meshZ = (i, j) => {
        const ci = i * SUB, cj = j * SUB, at = (a, b) => FG.z[Math.max(0, Math.min(FG.NY - 1, b)) * FG.NX + Math.max(0, Math.min(FG.NX - 1, a))];
        if (!under[j * NX + i]) return at(ci, cj) - 0.03;
        let m = Infinity; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.min(m, at(ci + a, cj + b)); return m - 0.16;
      };
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const x = TER.x0 + i * st, y = TER.y0 + j * st, v = V(x, y, meshZ(i, j));
        pos.push(v.x, v.y, v.z); const c = inB(x, y) ? cIn : cOut; col.push(c.r, c.g, c.b);
        if (i && j) { const a = (j - 1) * NX + i - 1, b = a + 1, c2 = a + NX, d = c2 + 1; idx.push(a, b, c2, b, d, c2); }   // faces up (north is -z)
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); planarUV(g);
      const terrainMat = mat(0xffffff, 'grass', { vertexColors: true });
      const terrain = new T.Mesh(g, terrainMat); terrain.userData.ground = true; terrain.userData.terrain = true; group.add(terrain);
      // The Administrative Block stands on ground that slopes (Upper Ground at the front, Lower Ground at the square). The ground
      // outside the walls follows the slope, but there must be NO earth inside the walls at any height, or it fills the rooms
      // when the interior is opened. So the ground is cut out exactly along the building's outline, per pixel.
      if (window.SJEC_ADMIN_PLAN && window.SJEC_ADMIN_PLAN.UG) {
        const hole = window.SJEC_ADMIN_PLAN.UG, N = hole.length;
        terrainMat.onBeforeCompile = (sh) => {
          sh.uniforms.uHole = { value: hole.map(([hx, hy]) => new T.Vector2(hx - CX, -(hy - CY))) };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHoleXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoleXZ = position.xz;');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
varying vec2 vHoleXZ;
uniform vec2 uHole[${N}];
bool inHole(vec2 p) {
  bool c = false;
  for (int i = 0; i < ${N}; i++) {
    int j = i == 0 ? ${N - 1} : i - 1;
    vec2 a = uHole[i], b = uHole[j];
    if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) c = !c;
  }
  return c;
}`)
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (inHole(vHoleXZ)) discard;');
        };
        terrainMat.customProgramCacheKey = () => 'terrain-admin-hole';
      }
      let zmin = Infinity; FG.z.forEach((z) => { if (z < zmin) zmin = z * 10; });
      const land = new T.Mesh(planarUV(new T.CircleGeometry(R + 1600, 64).rotateX(-Math.PI / 2)), mat(0x9a9886, 'grass'));
      land.position.set(ccx - CX, zmin / 10 - 3, -(ccy - CY)); land.userData.ground = true; group.add(land);
    } else {
      const land = new T.Mesh(planarUV(new T.CircleGeometry(R + 1600, 64).rotateX(-Math.PI / 2)), mat(0x9a9886, 'grass'));
      land.position.set(ccx - CX, -0.6, -(ccy - CY)); land.userData.ground = true; group.add(land);
      flatPoly(D.boundary, 0xd9d6c4, -0.35, {}, 'grass');
    }

    // ---- colours read from the college's own photographs (campus photo set, Dec 2026) ----
    // Academic blocks, civil, mechanical and the canteen building are painted olive-sage with paler columns and
    // sunshades; paths and plazas are red-brown / pinkish interlocking pavers; the basketball court is red and yellow.
    const PHOTO_WALL = {
      'bldg-ab1': 0x868c5f, 'bldg-ab2': 0x838a5c, 'bldg-ab3': 0x82885b, 'bldg-ab4': 0x858b5e,
      'bldg-civil-south': 0x868d5f, 'bldg-mech-complex': 0x868c5f, 'bldg-link-ab2-ab3': 0x838a5c, 'bldg-link-ab2-ab4': 0x838a5c,
      'bldg-lab-sheds': 0xa2a67c, 'bldg-canteen-main': 0xa0a47a, 'bldg-canteen': 0xc9c2a2,
    };
    const PLAZA_COLOR = { 'plaza-student-square': 0xf2e6e0, 'plaza-chapel-steps': 0xb8a89a };
    const PLAZA_TEX = { 'plaza-student-square': 'redpavers' };

    // ---- roads and paths ----
    drawnRoads.forEach((r) => {
      if (r.ped) ribbon(r.pts, r.w, r.kind === 'steps' ? 0x9d968a : 0xe6d2c8, 0.07, r.kind === 'steps' ? 'pavers' : 'redpavers', true, 3, r.caps);
      else { ribbon(r.pts, r.w + 1.6, 0x8e6a52, -0.06, 'soil', true, 1, r.caps); ribbon(r.pts, r.w, 0x55585a, 0.07, 'asphalt', true, 2, r.caps); }   // laterite verge + asphalt
    });

    // ---- the path from Student Square to Academic Block III (video stills): a wide red-brick walk that falls steadily towards
    // the building. On its west side the AB-I yard (basketball court) stays level and higher; its straight east edge is held up
    // by a grey rough-cast concrete wall that begins at a thick end pier beside the barricade and grows taller down the slope.
    // At the foot of the wall run grey concrete planter boxes that step down with the path, planted, with white pedestal lamps.
    {
      target = group;
      const W0 = [-32.5, 52], W1 = [-17.9, 9.7], wl = Math.hypot(W1[0] - W0[0], W1[1] - W0[1]), dd = [(W1[0] - W0[0]) / wl, (W1[1] - W0[1]) / wl], nn = [-dd[1], dd[0]];   // nn points east, towards the path
      const P = (a, c) => [W0[0] + dd[0] * a + nn[0] * c, W0[1] + dd[1] * a + nn[1] * c];
      const walk = [[-24.5, 63], [-17, 36], [-16, 33], [2, -10]];
      const offs = (pts, o) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l; return [p[0] + dy * o, p[1] - dx * o]; });
      const eastEdge = offs(walk, 4.2);
      const dense = []; for (let a = 0; a <= wl + 0.01; a += 4) dense.push(P(a, 2.6));
      const paved = [[-30.4, 57.4], ...dense, ...eastEdge.slice(1).reverse(), eastEdge[0]];
      void paved; [5.0, 9.8, 14.6].forEach((c) => ribbon([P(-6, c), P(wl * 0.5, c), P(wl + 1, c)], 5.0, 0xab8f80, 0.09, 'pavers'));   // the wide red-brick walk, from the trough line across to the building side
      ribbon(eastEdge, 0.3, 0x9a9a98, 0.1, 'concrete');                     // granite kerb on the building side
      ribbon(WALK.slice(1), 8.4, 0x9a9a98, 0.02, 'concrete', true, 4, false);   // road kerb line, under the asphalt
      ribbon(WALK, 7.6, 0x55585b, 0.16, 'asphalt', true, 5, false);   // the road itself is grey asphalt like the other roads; one shade off 0x55585a because materials are cached by colour and the walk must sit above its kerb at every distance
      ribbon([[-27.4, 60.8], [-21, 59.8], [-13.6, 57.2]], 2.4, 0xe6d2c8, 0.03, 'redpavers');   // the footpath branching east from the road to the AB-II entrance (annotated screenshot)
      const top0 = 0.6 + 0.15;                                             // the yard level plus the coping
      const lowAt = (x, y) => { let m = 1e9; for (let c = 0.4; c <= 2.4; c += 1) m = Math.min(m, groundH(x + nn[0] * c, y + nn[1] * c)); return m; };
      const wallPts = [P(0, 0.9), P(wl, 0.9)];
      const wallTop = () => top0;   // the wall top is one level, straight line (photos): only its height above the path changes
      wallRun(wallPts, false, 0.5, (x, y) => [Math.min(lowAt(x, y) - 0.5, top0 - 0.3), top0], null, 0xffffff, 'roughcast');
      wallRun(wallPts, false, 0.66, (x, y) => [wallTop(x, y) - 0.02, wallTop(x, y) + 0.1], null, 0xf0efea, 'concrete');   // flat coping
      {   // thick end pier where the wall begins, with a sloping plinth reaching out over the path side
        const pc = P(0.4, 0.9), z1 = wallTop(...pc) + 0.45, zl = lowAt(...pc) - 0.4, q = (a, c) => P(a, c);
        prism([q(-0.4, 0.2), q(1.2, 0.2), q(1.2, 1.6), q(-0.4, 1.6)], Math.min(zl, z1 - 1.2), z1, 0xe6e5df, 'roughcast');
        prism([q(-0.5, 0.1), q(1.3, 0.1), q(1.3, 1.7), q(-0.5, 1.7)], z1, z1 + 0.1, 0xf0efea, 'concrete');
        prism([q(-0.4, 1.6), q(1.2, 1.6), q(1.2, 3.4), q(-0.4, 3.4)], zl, lowAt(...P(0.4, 2.5)) + 0.22, 0xdcdad3, 'concrete');
      }
      // stepped planter boxes along the foot of the wall: each sits at the level of the ground in front of it
      const lampM = new T.MeshLambertMaterial({ color: 0xe4e4df }), soilM = 0x4b3a2a, shrubG = [new T.MeshLambertMaterial({ color: 0x3f7a3a }), new T.MeshLambertMaterial({ color: 0x5c9a46 })], shrubP = new T.MeshLambertMaterial({ color: 0xc86b80 });
      const sphP = new T.SphereGeometry(0.3, 7, 5);
      for (let a0 = 2.2; a0 + 2.4 < wl - 1; a0 += 2.6) {
        const a1 = a0 + 2.4, c0 = 1.25, c1 = 2.3, mid = P((a0 + a1) / 2, (c0 + c1) / 2), g = groundH(...mid), zb = g - 0.2, zt = g + 0.5, t = 0.14;
        const rim = (u0, u1, v0, v1) => prism([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], zb, zt, 0xeeede8, 'concrete');
        rim(a0, a1, c0, c0 + t); rim(a0, a1, c1 - t, c1); rim(a0, a0 + t, c0, c1); rim(a1 - t, a1, c0, c1);
        prism([P(a0 + t, c0 + t), P(a1 - t, c0 + t), P(a1 - t, c1 - t), P(a0 + t, c1 - t)], zb, zt - 0.1, soilM);
        for (let k = 0; k < 5; k++) { const pp = P(a0 + 0.35 + k * 0.4 + (rand() - 0.5) * 0.2, c0 + 0.35 + rand() * 0.35), m = new T.Mesh(sphP, k % 3 === 1 ? shrubP : shrubG[k % 2]); m.position.copy(V(pp[0], pp[1], zt - 0.05 + 0.2)); m.scale.set(1, 0.8 + rand() * 0.5, 1); target.add(m); }
        if (a0 > 2.3) { const lp = P(a0 - 0.15, c1 + 0.15), gl = groundH(...lp);   // white pedestal lamp at the joint between boxes
          const col = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 0.9, 10), lampM); col.position.copy(V(lp[0], lp[1], gl + 0.45)); target.add(col);
          const cap = new T.Mesh(new T.CylinderGeometry(0.26, 0.2, 0.14, 10), lampM); cap.position.copy(V(lp[0], lp[1], gl + 0.97)); target.add(cap); }
      }
      {   // the barricade: a yellow-and-timber A-frame rack with a grey panel, standing in the yard beside the wall's end
        const bp = P(5.5, -4.2), bz = 0.64, yaw = Math.atan2(dd[0], -dd[1]), yellow = new T.MeshLambertMaterial({ color: 0xd9a52a }), grey = new T.MeshLambertMaterial({ color: 0x777b7c });
        const grp = new T.Group();
        [-0.55, 0.55].forEach((k) => { const l = new T.Mesh(new T.BoxGeometry(0.06, 1.9, 0.06), yellow); l.position.set(k, 0.95, 0); l.rotation.z = -k * 0.12; grp.add(l); const f = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 0.9), yellow); f.position.set(k * 1.25, 0.03, 0); grp.add(f); });
        [0.3, 0.75, 1.2, 1.65].forEach((h) => { const r = new T.Mesh(new T.BoxGeometry(1.05, 0.05, 0.05), yellow); r.position.set(0, h, 0); grp.add(r); });
        const pn = new T.Mesh(new T.BoxGeometry(0.5, 0.9, 0.03), grey); pn.position.set(0, 1.0, 0); grp.add(pn);
        grp.position.copy(V(bp[0], bp[1], bz)); grp.rotation.y = yaw + Math.PI / 2; target.add(grp);
      }
    }

    // ---- sports grounds, plazas, courts ----
    const order = { sports_ground: 0, parking: 0, running_track: 0, football_pitch: 1, plaza_pavement: 0, manicured_lawn: 2, sports_court_apron: 1, basketball_court: 2, volleyball_court: 2, court_marking_zone: 3, court_key_box: 3, court_center_circle: 4, court_circle: 4 };
    const LEVEL_G = /court|parking|sports_ground|pitch|track/;
    D.grounds.forEach((g) => {
      if (g.id === 'plaza-student-square') { drawStudentSquare(g); return; }
      const z = TER ? 0.05 + (order[g.type] ?? 1) * 0.04 : 0.12 + (order[g.type] ?? 1) * 0.22;
      if (TER && /manicured_lawn|plaza_pavement/.test(g.type)) {   // laid over the slope, not a level sheet
        const col = PLAZA_COLOR[g.id] || { manicured_lawn: 0xc2cfa6, plaza_pavement: 0xa59c88 }[g.type], tx = PLAZA_TEX[g.id] || { manicured_lawn: 'grass', plaza_pavement: 'pavers' }[g.type];
        drapePoly(g.poly, col, tx, g.type === 'plaza_pavement' ? 0.06 : 0.04);
        return;
      }
      target = padGroup(Number.isFinite(g.base) ? g.base : H(...centroid(g.poly)));
      try { groundItem(g, z); } finally { target = group; }
    });
    function groundItem(g, z) {
      if (g.type === 'amphitheatre_steps') { const k = parseInt(g.id.split('-').pop(), 10) || 1; prism(g.poly, 0, 0.35 * (9 - k), g.color === '#22c55e' ? 0xbac79c : 0xbdb6a8, g.color === '#22c55e' ? 'grass' : 'concrete'); return; }
      if (g.type === 'amphitheatre_stage') { prism(g.poly, 0, 1.0, 0xa9a59a); return; }
      if (g.type === 'architectural_monument' && TER) { drawStatue(g); return; }
      if (g.type === 'architectural_monument') {
        prism(g.poly, 0, 1.4, 0xece8df);
        const [sx, sy] = centroid(g.poly);
        const statue = new T.Mesh(new T.CylinderGeometry(0.35, 0.55, 2.4, 10), new T.MeshLambertMaterial({ color: 0xf4f1ea }));
        statue.position.copy(V(sx, sy, 2.6)); target.add(statue);
        return;
      }
      if (g.type === 'sports_ground') {
        // bare laterite field with a grassed pitch in the middle (aerial image + college drone photo)
        flatPoly(g.poly, 0xb98a63, z, {}, 'soil');
        const [gx, gy] = centroid(g.poly);
        flatPoly(g.poly.map(([x, y]) => [gx + (x - gx) * 0.62, gy + (y - gy) * 0.62]), 0x7d9545, z + 0.05, {}, 'pitch');
        return;
      }
      if (g.type === 'parking' && g.id === 'parking-ab1') { flatPoly(g.poly, 0xab9883, z, {}, 'pavers'); return; }   // the yard is beige interlocking pavers, not asphalt (photos)
      if (g.type === 'parking') { flatPoly(g.poly, 0x8d8e88, z, {}, 'parking'); return; }
      if (g.fenced) fence(g.poly, 3.2);
      if (g.type === 'basketball_court' || g.type === 'volleyball_court') {
        if (g.type === 'basketball_court') {
          flatPoly(g.poly, 0xc19a30, z + 0.1, {}, 'concrete');                                   // yellow apron
          const [bx, by] = centroid(g.poly);
          flatPoly(g.poly.map(([x, y]) => [bx + (x - bx) * 0.8, by + (y - by) * 0.8]), 0x93372a, z + 0.12, {}, 'concrete');   // red court
        } else flatPoly(g.poly, 0x6f8a97, z + 0.1, {}, 'concrete');
        const P = g.poly, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        ribbon(P.concat([P[0]]), 0.12, 0xf3f1ea, z + 0.13, null, false);
        ribbon([mid(P[0], P[1]), mid(P[3], P[2])], 0.12, 0xf3f1ea, z + 0.13, null, false);          // half-way line
        return;
      }
      const col = PLAZA_COLOR[g.id] || { football_pitch: 0x5f7a40, manicured_lawn: 0xc2cfa6, running_track: 0x8a5446, plaza_pavement: 0xa59c88 }[g.type] || new T.Color(g.color).lerp(new T.Color(0x8a8a80), 0.6).offsetHSL(0, -0.15, 0);
      const tx = PLAZA_TEX[g.id] || { football_pitch: 'pitch', manicured_lawn: 'grass', running_track: 'track', plaza_pavement: 'pavers' }[g.type] || 'concrete';
      flatPoly(g.poly, col, z, {}, tx);
    }
    // Student Square (photos): terracotta paving edged with low white raised beds of potted plants. The beds are drawn
    // inside the traced plaza outline, in short runs with gaps, so every side stays open to walk in.
    // Student Square, from the video stills: a raised red-brick terrace. Its south edge is a retaining wall of pale carved-stone
    // blocks with a concrete coping, its east edge (towards the Academic Block III path) a low white-painted wall. Inside: white
    // concrete planter beds full of potted spider plants, a curved stone-clad tier at the back with potted plants along its top,
    // wooden benches with scrolled iron legs, white concrete benches with sloping backs, a white pedestal lamp and the
    // "STUDENT SQUARE" board on a black pole. Large clay pots of tropical plants stand along the front.
    function drawStudentSquare(g) {   // laid out in SQ_POLY, west of the pedestrian road, in front of the Admin Block's east face
      prism(SQ_POLY, g.base - 1.4, g.base + 0.03, 0xe6d2c8, 'redpavers');   // a level paved slab (not draped over the slope)
      const z0 = g.base, white = 0xeeeeea, clay = new T.MeshLambertMaterial({ color: 0xb4532f });
      const mats = { green: new T.MeshLambertMaterial({ color: 0x3a6f35 }), dark: new T.MeshLambertMaterial({ color: 0x2c5530 }), light: new T.MeshLambertMaterial({ color: 0x77a34e }),
        spider: new T.MeshLambertMaterial({ color: 0x9fb87a, side: T.DoubleSide }), croton: new T.MeshLambertMaterial({ color: 0x5b2b33 }), wood: new T.MeshLambertMaterial({ color: 0x8a5a36 }), iron: new T.MeshLambertMaterial({ color: 0x1b1b1c }), conc: new T.MeshLambertMaterial({ color: 0xe8e7e1 }) };
      const lowGround = (x, y) => { let m = 1e9; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) m = Math.min(m, groundH(x + dx * 2.2, y + dy * 2.2)); return m; };
      const add = (m) => { m.userData.ground = true; target.add(m); return m; };   // 'ground' = still drawn when you are inside a block, so Student Square keeps its beds, benches and plants
      const box = (cx, cy, z, w, h, d, mat0, yaw = 0) => { const m = add(new T.Mesh(new T.BoxGeometry(w, h, d), mat0)); m.position.copy(V(cx, cy, z)); m.rotation.y = yaw; return m; };
      function pot(x, y, r, h, mat0) { const p = add(new T.Mesh(new T.CylinderGeometry(r, r * 0.68, h, 12), mat0 || clay)); p.position.copy(V(x, y, z0 + 0.04 + h / 2)); return p; }
      function spiderPlant(x, y, zb, sc) {   // a clay pot with a fountain of long pale-striped leaves
        const p = add(new T.Mesh(new T.CylinderGeometry(0.24 * sc, 0.17 * sc, 0.34 * sc, 10), clay)); p.position.copy(V(x, y, zb + 0.17 * sc));
        const origin = new T.Vector3(x, y, zb + 0.3 * sc);
        for (let i = 0; i < 16; i++) {   // each leaf rises, then arches over and droops
          const a = i / 16 * Math.PI * 2 + rand() * 0.3, yaw = -a + Math.PI / 2, mt = i % 3 ? mats.spider : mats.light;
          let px = origin.x + Math.cos(a) * 0.05 * sc, py = origin.y + Math.sin(a) * 0.05 * sc, pz = origin.z, t = 0.25 + rand() * 0.25;
          for (let k = 0; k < 3; k++) {
            const len = (0.3 + rand() * 0.06) * sc, w = 0.03 * sc * (1 - k * 0.25), seg = add(new T.Mesh(new T.CylinderGeometry(w * 0.7, w, len, 3), mt));
            seg.geometry.translate(0, len / 2, 0); seg.position.copy(V(px, py, pz)); seg.rotation.order = 'YXZ'; seg.rotation.y = yaw; seg.rotation.x = t;
            const d = new T.Vector3(0, Math.cos(t) * len, Math.sin(t) * len).applyEuler(new T.Euler(0, yaw, 0, 'YXZ'));   // three-space offset (x, up, z)
            px += d.x; pz += d.y; py += -d.z; t += 0.38 + rand() * 0.15;
          }
        }
      }
      function tropical(x, y, zb, sc, red) {   // broad-leaved plant in a big clay pot
        const p = add(new T.Mesh(new T.CylinderGeometry(0.34 * sc, 0.24 * sc, 0.55 * sc, 12), clay)); p.position.copy(V(x, y, zb + 0.275 * sc));
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, lf = add(new T.Mesh(new T.SphereGeometry(0.3 * sc, 7, 5), red && i % 2 ? mats.croton : (i % 3 ? mats.green : mats.dark)));
          lf.scale.set(0.5, 0.18, 1.1); lf.position.copy(V(x + Math.cos(a) * 0.3 * sc, y + Math.sin(a) * 0.3 * sc, zb + (0.75 + (i % 2) * 0.22) * sc)); lf.rotation.y = -a; lf.rotation.z = 0.4; }
      }
      // --- retaining walls
      const lowZ = (x, y) => [lowGround(x, y) - 0.5, Math.max(z0 + 0.22, lowGround(x, y) + 0.25)];
      const south = [SQ_POLY[0], SQ_POLY[1]], east = SQ_POLY.slice(1, 7);
      wallRun(south, false, 0.4, lowZ, null, 0xffffff, 'carvedstone');
      wallRun(south, false, 0.62, (x, y) => { const h = lowZ(x, y)[1]; return [h - 0.02, h + 0.11]; }, null, 0xd5d6d2, 'concrete');
      wallRun(east, false, 0.32, (x, y) => [lowGround(x, y) - 0.5, Math.max(z0 + 0.5, lowGround(x, y) + 0.3)], null, 0xf2f2ee, 'concrete');
      wallRun(east, false, 0.46, (x, y) => { const h = Math.max(z0 + 0.5, lowGround(x, y) + 0.3); return [h - 0.02, h + 0.1]; }, null, 0xd8d9d5, 'concrete');
      // --- white planter beds with spider plants
      function bed(x0, x1, y0, y1, pots) {   // a raised platform: white plastered walls, red-brick paving on top, spider plants in pots standing on it
        const t = 0.22, hh = 0.55, rim = (a0, a1, b0, b1) => prism([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], z0, z0 + hh, white, 'concrete');
        rim(x0, x1, y0, y0 + t); rim(x0, x1, y1 - t, y1); rim(x0, x0 + t, y0, y1); rim(x1 - t, x1, y0, y1);
        prism([[x0 + t, y0 + t], [x1 - t, y0 + t], [x1 - t, y1 - t], [x0 + t, y1 - t]], z0, z0 + hh - 0.04, 0xe6d2c8, 'redpavers');
        pots.forEach(([px, py]) => spiderPlant(px, py, z0 + hh - 0.04, 1.45 + rand() * 0.2));
      }
      bed(-46.4, -38.4, 56.4, 59.4, [-45.3, -43.7, -42.1, -40.5, -38.9].map((x) => [x, 57.9]));
      bed(-46.4, -43.4, 59.4, 64.6, [61, 62.3, 63.6].map((y) => [-44.9, y]));
      // --- the curved tier at the back
      const C = [-44.8, 77.4], R = 5.2, a0 = 190 * Math.PI / 180, a1 = 350 * Math.PI / 180, arc = (r, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]; });
      const tierH = 0.9;
      prism([...arc(R - 0.2), ...arc(R - 0.2).slice().reverse().map(() => null)].filter(Boolean).concat([[C[0] + Math.cos(a1) * (R - 0.2), C[1] + 1.8], [C[0] + Math.cos(a0) * (R - 0.2), C[1] + 1.8]]), z0 - 0.02, z0 + tierH - 0.04, 0xe6d2c8, 'redpavers');
      wallRun(arc(R), false, 0.36, () => [z0 - 0.4, z0 + tierH], null, 0xffffff, 'carvedstone');
      wallRun(arc(R), false, 0.6, () => [z0 + tierH - 0.02, z0 + tierH + 0.1], null, 0xd5d6d2, 'concrete');
      for (let i = 0; i <= 20; i++) { const a = a0 + (a1 - a0) * i / 20, x = C[0] + Math.cos(a) * (R - 0.55), y = C[1] + Math.sin(a) * (R - 0.55); tropical(x, y, z0 + tierH + 0.1, 0.85, i % 4 === 2); }   // potted plants along the top
      // --- wooden benches with scrolled iron legs, in front of the tier
      function woodBench(x, y, yaw) {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        box(x, y, z0 + 0.5, 1.7, 0.06, 0.5, mats.wood, -yaw + Math.PI / 2 * 0);   // seat slats
        void c; void sn;
      }
      [250, 290].forEach((deg) => { const a = deg * Math.PI / 180, x = C[0] + Math.cos(a) * (R + 1.4), y = C[1] + Math.sin(a) * (R + 1.4), rot = Math.atan2(Math.cos(a), -Math.sin(a)) + Math.PI / 2;
        const grp = new T.Group();
        const seat = new T.Mesh(new T.BoxGeometry(1.7, 0.06, 0.5), mats.wood); seat.position.y = 0.46; grp.add(seat);
        const back = new T.Mesh(new T.BoxGeometry(1.7, 0.42, 0.05), mats.wood); back.position.set(0, 0.8, -0.24); back.rotation.x = -0.18; grp.add(back);
        [-0.75, 0.75].forEach((k) => { const l = new T.Mesh(new T.BoxGeometry(0.06, 0.46, 0.5), mats.iron); l.position.set(k, 0.23, 0); grp.add(l); const r2 = new T.Mesh(new T.BoxGeometry(0.06, 0.55, 0.06), mats.iron); r2.position.set(k, 0.7, -0.26); grp.add(r2); });
        grp.position.copy(V(x, y, z0 + 0.04)); grp.rotation.y = rot - Math.PI / 2 + Math.PI; add(grp); void woodBench; });
      // --- white concrete benches with sloping backs, and the white pedestal lamp
      [[-34.6, 60.5], [-34.9, 64.8]].forEach(([x, y]) => {
        const grp = new T.Group();
        [-0.75, 0.75].forEach((k) => { const l = new T.Mesh(new T.BoxGeometry(0.12, 0.45, 0.5), mats.conc); l.position.set(k, 0.225, 0); grp.add(l); });
        const seat = new T.Mesh(new T.BoxGeometry(1.7, 0.1, 0.5), mats.conc); seat.position.y = 0.46; grp.add(seat);
        const back = new T.Mesh(new T.BoxGeometry(1.7, 0.5, 0.09), mats.conc); back.position.set(0, 0.78, -0.22); back.rotation.x = -0.28; grp.add(back);
        grp.position.copy(V(x, y, z0 + 0.04)); grp.rotation.y = Math.PI / 2; add(grp);
      });
      { const x = -35.8, y = 54.6; box(x, y, z0 + 0.2, 0.7, 0.4, 0.7, mats.conc); box(x, y, z0 + 0.65, 0.3, 0.5, 0.3, mats.conc);
        const cup = add(new T.Mesh(new T.CylinderGeometry(0.3, 0.14, 0.26, 12), mats.conc)); cup.position.copy(V(x, y, z0 + 1.05)); }
      { const x = -37.2, y = 52.2, cy = add(new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.7, 16), new T.MeshLambertMaterial({ color: 0xd2552a }))); cy.position.copy(V(x, y, z0 + 0.39));
        for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, f = add(new T.Mesh(new T.ConeGeometry(0.07, 1.5, 4), i % 2 ? mats.green : mats.dark)); f.geometry.translate(0, 0.75, 0); f.position.copy(V(x, y, z0 + 0.7)); f.rotation.order = 'YXZ'; f.rotation.y = -a; f.rotation.x = 0.5; } }
      // --- large potted plants along the front edge
      [-46.2, -43.2, -40.2, -37.6].forEach((x, i) => tropical(x, 45.3, z0 + 0.04, 1.15, i === 2));
      // --- the board on its black pole
      {
        const bx = -38.6, by = 47.6, pole = add(new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 2.3, 8), mats.iron)); pole.position.copy(V(bx, by, z0 + 1.19));
        const c = document.createElement('canvas'); c.width = 256; c.height = 176; const cg = c.getContext('2d');
        cg.fillStyle = '#e9e1c8'; cg.fillRect(0, 0, 256, 176); cg.strokeStyle = '#2a2a28'; cg.lineWidth = 7; cg.strokeRect(8, 8, 240, 160);
        cg.fillStyle = '#1a1a18'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.font = 'bold 54px Georgia, serif'; cg.fillText('STUDENT', 128, 62); cg.fillText('SQUARE', 128, 120);
        const tx = new T.CanvasTexture(c); tx.anisotropy = 8; const bd = add(new T.Mesh(new T.PlaneGeometry(1.0, 0.69), new T.MeshBasicMaterial({ map: tx, toneMapped: false })));
        bd.position.copy(V(bx, by - 0.05, z0 + 1.95));
      }
    }
    // a wall run along a polyline as one mesh: neat stone cladding on both faces and the top, following the ground (or the
    // heights zf gives), with gaps wherever skip() says (gates and road crossings)
    function wallRun(pts, closed, thick, zf, skip, color = 0xcfd2d3, texName = 'stonewall') {
      const pos = [], uvs = [], nrm = [], n = closed ? pts.length : pts.length - 1;
      const quad = (A, B, C, D, ua, ub, vA, vB, vC, vD, N) => {
        for (let i = 0; i < 6; i++) nrm.push(N[0], N[1], N[2]);   // A,B: bottom/top at one end; C,D: bottom/top at the other
        [A, B, D, A, D, C].forEach((p) => pos.push(p.x, p.y, p.z));
        uvs.push(ua, vA, ua, vB, ub, vD, ua, vA, ub, vD, ub, vC);
      };
      const S = [];   // samples about every 1.5 m along the whole run
      let run = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
        const m = Math.max(1, Math.round(L / 1.5));
        for (let k = 0; k < m; k++) S.push({ x: a[0] + (b[0] - a[0]) * k / m, y: a[1] + (b[1] - a[1]) * k / m, u: run + L * k / m });
        run += L;
      }
      if (!closed && n > 0) { const e = pts[pts.length - 1]; S.push({ x: e[0], y: e[1], u: run }); }
      const cnt = S.length, last = closed ? cnt : cnt - 1;
      S.forEach((p, i) => {   // mitred offset from the direction between the neighbouring samples, so adjoining pieces meet without gaps
        const pr = S[closed ? (i + cnt - 1) % cnt : Math.max(0, i - 1)], nx2 = S[closed ? (i + 1) % cnt : Math.min(cnt - 1, i + 1)];
        let dx = nx2.x - pr.x, dy = nx2.y - pr.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; p.ox = -dy * thick / 2; p.oy = dx * thick / 2; });
      for (let i = 0; i < last; i++) {
        const p = S[i], q = S[(i + 1) % cnt]; let u1 = q.u; if (closed && i === cnt - 1) u1 = run;
        const dxs = q.x - p.x, dys = q.y - p.y, dl = Math.hypot(dxs, dys) || 1, dx = dxs / dl, dy = dys / dl;
        if (skip && (skip(p.x, p.y) || skip(q.x, q.y) || skip((p.x + q.x) / 2, (p.y + q.y) / 2))) continue;
        const [lo0, hi0] = zf(p.x, p.y), [lo1, hi1] = zf(q.x, q.y), P = (x, y, z) => V(x, y, z);
        quad(P(p.x + p.ox, p.y + p.oy, lo0), P(p.x + p.ox, p.y + p.oy, hi0), P(q.x + q.ox, q.y + q.oy, lo1), P(q.x + q.ox, q.y + q.oy, hi1), p.u, u1, lo0, hi0, lo1, hi1, [-dy, 0, -dx]);
        quad(P(p.x - p.ox, p.y - p.oy, lo0), P(p.x - p.ox, p.y - p.oy, hi0), P(q.x - q.ox, q.y - q.oy, lo1), P(q.x - q.ox, q.y - q.oy, hi1), p.u, u1, lo0, hi0, lo1, hi1, [dy, 0, dx]);
        quad(P(p.x + p.ox, p.y + p.oy, hi0), P(p.x - p.ox, p.y - p.oy, hi0), P(q.x + q.ox, q.y + q.oy, hi1), P(q.x - q.ox, q.y - q.oy, hi1), p.u, u1, 0, thick, 0, thick, [0, 1, 0]);
      }
      if (!pos.length) return null;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
      const m = new T.Mesh(g, mat(color, texName, { side: T.DoubleSide })); m.userData.ground = true; target.add(m); return m;
    }
    // chain-link fence: posts and a see-through mesh panel along a polygon
    function fence(poly, h) {
      const postGeo = new T.CylinderGeometry(0.05, 0.05, h, 6), postMat = mat(0x6f7478, 'metal');
      const netMat = new T.MeshBasicMaterial({ color: 0x8b9095, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false });
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 3));
        for (let k = 0; k < n; k++) { const p = new T.Mesh(postGeo, postMat), t = k / n; p.position.copy(V(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h / 2)); p.userData.ground = true; target.add(p); }
        const net = new T.Mesh(new T.PlaneGeometry(L, h), netMat); const m = V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, h / 2); net.position.copy(m);
        net.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); net.userData.ground = true; target.add(net);
      }
    }
    // ---- Josarena open-air amphitheatre: grass terraces stepping down into the ground to a round stage ----
    if (D.amphi) {
      const A = D.amphi, rad = Math.PI / 180;
      target = padGroup(Number.isFinite(A.base) ? A.base : 0);   // y = 0 here is the stage floor, below the surrounding ground
      const sd = A.stageDir * rad;                       // direction from the centre to the stage (0 = east, ccw)
      const seatMid = sd + Math.PI, span = (A.span || 82) * rad;   // seats wrap round the far side (traced: about ±60°)
      const sector = (r0, r1, a0, a1, n = 28) => {
        const pts = [];
        for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([A.x + Math.cos(a) * r1, A.y + Math.sin(a) * r1]); }
        for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; pts.push([A.x + Math.cos(a) * r0, A.y + Math.sin(a) * r0]); }
        return pts;
      };
      const tiers = 9, r0 = 7.5, r1 = A.r - 1.5, step = A.sunken ? (A.depth - 0.25) / tiers : 0.62, dr = (r1 - r0) / tiers;
      const a0 = seatMid - span, a1 = seatMid + span;
      for (let k = 0; k < tiers; k++) {
        const ri = r0 + k * dr, ro = r0 + (k + 1) * dr, h = 0.25 + (k + 1) * step;
        prism(sector(ri, ro, a0, a1), 0, h, 0x8fb070, 'grass');                                // grass terrace
        prism(sector(ri, ri + 0.8, a0, a1), 0, h + 0.06, 0x555b5d);                            // dark charcoal concrete step edge (photos)
      }
      // stone aisles cutting through the terraces
      [-0.55, 0, 0.55].forEach((t) => {
        const a = seatMid + t * span;
        for (let k = 0; k < tiers; k++) {
          const ri = r0 + k * dr, h = 0.25 + (k + 1) * step;
          const w = 0.9 / (ri + dr / 2);
          prism(sector(ri, ri + dr, a - w, a + w, 3), 0, h + 0.07, 0xa9a9a2);
        }
      });
      prism(sector(r0 - 1.1, r0 - 0.15, a0, a1, 30), 0, 0.06, 0x23272a);                      // drain grille along the foot of the seating
      const topH = 0.25 + tiers * step;
      // the bowl is cut into the ground: the top terrace, its kerb and the side retaining walls finish flush with
      // the surrounding ground (A.sunken), so nothing stands up above ground level
      const lip = A.sunken ? 0.12 : 1.1;
      prism(sector(r1, r1 + 0.6, a0, a1, 36), 0, topH + lip, 0x8a8d8a);                           // top kerb
      prism(sector(r1 + 0.6, r1 + 2.2, a0, a1, 36), topH - 0.1, topH + 0.04, 0xd4ccbb);          // paved walk round the rim
      [a0, a1].forEach((a) => { const w = 0.5 / r0; prism(sector(r0, r1 + 0.6, a - w, a + w, 2), -0.4, topH + lip, 0xcfd2d3, 'stonewall'); });  // retaining walls, stone-clad (photo)
      {   // the compound wall round the back of the stage (photo): a curved dark stone wall as high as the bowl is deep, with the college crest, then a wire fence on top of the side walls
        const wt = topH + lip, ring = []; for (let i = 0; i <= 40; i++) { const a = a1 + (a0 + 2 * Math.PI - a1) * i / 40; ring.push([A.x + Math.cos(a) * 8.9, A.y + Math.sin(a) * 8.9]); }
        wallRun(ring, false, 0.7, () => [-0.5, wt + 0.6], null);
        const crest = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.06, 16), new T.MeshStandardMaterial({ color: 0xc9a23a, roughness: 0.4, metalness: 0.6 }));
        crest.rotation.x = Math.PI / 2; crest.position.copy(V(A.x + Math.cos(sd) * 8.58, A.y + Math.sin(sd) * 8.58, wt * 0.62)); crest.rotation.z = 0; crest.rotation.y = 0;
        crest.lookAt(V(A.x, A.y, wt * 0.62)); crest.rotateX(Math.PI / 2); target.add(crest);
        const netM = new T.MeshBasicMaterial({ color: 0x8b9095, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }), postM = mat(0x6f7478, 'metal');
        [a0, a1].forEach((a) => { const p0 = [A.x + Math.cos(a) * r0, A.y + Math.sin(a) * r0], p1 = [A.x + Math.cos(a) * (r1 + 0.6), A.y + Math.sin(a) * (r1 + 0.6)], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), fh = 1.2, z0f = wt;
          for (let k = 0; k <= Math.round(L / 3); k++) { const t = k / Math.round(L / 3), pp = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, fh, 6), postM); pp.position.copy(V(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, z0f + fh / 2)); target.add(pp); }
          const net = new T.Mesh(new T.PlaneGeometry(L, fh), netM); net.position.copy(V((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, z0f + fh / 2)); net.rotation.y = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); target.add(net); });
      }
      // stage: a half-round stone platform facing the seats
      const st = []; for (let i = 0; i <= 24; i++) { const a = sd - Math.PI / 2 + Math.PI * i / 24; st.push([A.x + Math.cos(a) * 6.5, A.y + Math.sin(a) * 6.5]); }
      prism(st.map(([x, y]) => [A.x + (x - A.x) * 1.15, A.y + (y - A.y) * 1.15]), -0.5, 0.6, 0xc9c5ba);
      labels.push({ id: 'josarena', name: 'Josarena Amphitheatre', short: 'Josarena', cat: 'grounds', x: A.x, y: A.y, z: (A.rim ?? 0) + 4 });
      target = group;
    }

    // ---- the compound wall round the campus: dark grey stone-clad wall along the traced boundary, open where a road or path
    // runs through it (those are the gates). Wall height 1.9 m, as in the photographs of the gate and the road-side wall.
    if (D.boundary && D.boundary.length > 2) {
      const gates = D.roads.map((r) => ({ pts: r.pts, w: Math.max(r.w || 4, 3) }));
      const nearRoad = (x, y) => gates.some((r) => r.pts.some((p, i) => { if (!i) return false; const a = r.pts[i - 1], dx = p[0] - a[0], dy = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < r.w / 2 + 2.5; }));
      target = group;
      wallRun(D.boundary, true, 0.45, (x, y) => { const g = groundH(x, y); return [g - 0.5, g + 1.9]; }, nearRoad);
    }

    D.marks.forEach((mk) => ribbon(mk.pts, Math.max(0.1, (mk.w || 0.3) * 0.3), new T.Color(mk.color).lerp(new T.Color(0xb8b4a8), 0.45), 1.15));

    // ---- buildings ----
    const roofParts = {}; D.roofs.forEach((r) => { (roofParts[r.b] = roofParts[r.b] || []).push(r); });
    // colours from the campus itself (data/sjec_outdoor.js: roofs measured from aerial imagery, walls from photos),
    // only lightly weathered so neighbouring buildings don't look identical
    // (aerial colours are hazy, so roofs get back a little saturation; sunlight brightens the walls, so they are toned down)
    const terracotta = (c, k = 0) => new T.Color(c).offsetHSL((k - 0.5) * 0.015, 0.16, -0.07 + (k - 0.5) * 0.04);
    const sage = (c, k = 0) => new T.Color(c).lerp(new T.Color(0x8f8c80), 0.18).offsetHSL(0, 0.04, -0.05 + (k - 0.5) * 0.03);
    const winSpots = [], pickables = [];


    // ---- signs: painted lettering on a facade (canvas texture) ----
    function sign(text, w, h, bg, fg, x, y, z, faceDeg = 0, font = 'bold') {
      const c = document.createElement('canvas'), k = 64; c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = c.height * 0.62; g.font = `${font} ${fs}px Georgia, 'Times New Roman', serif`;
      while (g.measureText(text).width > c.width * 0.92 && fs > 6) { fs -= 2; g.font = `${font} ${fs}px Georgia, 'Times New Roman', serif`; }
      g.fillText(text, c.width / 2, c.height / 2 + fs * 0.04);
      const tex = new T.CanvasTexture(c); tex.anisotropy = 8;
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
      m.position.copy(V(x, y, z)); m.rotation.y = faceDeg * Math.PI / 180; target.add(m); return m;
    }
    // ---- Administrative Block, from photographs of the building (Wikimedia Commons, 2012-13) and current aerial
    // imagery: a square central pavilion with a wide-eaved pyramid roof in red tiles over a dark band of clerestory
    // glazing, topped by a glazed lantern with its own small pyramid; two-storey wings round it with a tiled roof skirt
    // and a pale flat terrace (solar panels); and on the south face, towards the St Joseph statue, a flat-roofed porch on
    // square piers with projecting beam ends, the "ADMINISTRATIVE BLOCK" lintel and, above it, two round columns and a
    // box carrying "ST JOSEPH ENGINEERING COLLEGE". The footprint and pavilion/lantern squares are the traced ones.
    // The statue as mapped (OpenStreetMap) falls a few metres inside AB-I's outline, while the aerial image shows it in
    // open paving outside the building; so if it lands inside a footprint it is moved out to the nearest clear spot.
    // The St Joseph statue stands on a round island in front of the Administrative Block's entrance, across the drive
    // (photographs; the access road from the Main Gate loops round it). The mapped statue point lies inside AB-I's
    // outline and the mapped road loop runs partly through the Admin footprint, so the island is placed from the
    // entrance itself: 6 m porch, a 3.5 m drive, then a 5 m-radius island on the entrance axis.
    function statuePos(g) {
      const adm = D.buildings.find((b) => b.id === 'bldg-admin');
      if (adm) { const F = adminFront(adm), R = 5, sN = F.depth + 3.5 + R; return { sx: F.mid[0] + F.nx * sN, sy: F.mid[1] + F.ny * sN, R, moved: true }; }
      const [sx, sy] = centroid(g.poly); return { sx, sy, R: 3.8, moved: false };
    }
    // the Administrative Block's front: the outline edge (at least 8 m long) that faces the Main Gate most directly
    function adminFront(b) {
      const gate = D.buildings.find((q) => q.id === 'bldg-main-gate'), G = gate && gate.gate ? (gate.gate.ref || gate.gate.at) : [-191, 146];
      const P = b.poly, ccw = area2(P) > 0, c = centroid(P); let best = null;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 8) continue;
        const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len, nx = ccw ? uy : -uy, ny = ccw ? -ux : ux;
        const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], gx = G[0] - mid[0], gy = G[1] - mid[1], gl = Math.hypot(gx, gy);
        const score = (nx * gx + ny * gy) / gl;
        if (!best || score > best.score) best = { score, mid, ux, uy, nx, ny, len };
      }
      void c; best.depth = 6; return best;
    }
    // ---- Administrative Block rebuilt from the architect's drawings (upper-ground, first-floor and roof plans, and the A-B
    // section): see data/sjec_admin_plan.js (generated by tools/admin_fit.py). What the drawings show, and what is built here:
    //  - upper-ground storey: one L-shaped body ringed by a colonnade, its NE corner a quarter circle round the curved stair hall
    //  - a flat slab over it, then first-floor rooms on three sides of the 14.3 x 14.25 m entrance lobby, and a second-floor
    //    room over the curved stair hall (the L-shaped enclosed part of the roof plan)
    //  - the entrance lobby is a double-height pavilion: walls, a band of clerestory glazing, a wide-eaved pyramid roof,
    //    then a glazed lantern with its own smaller pyramid (the three tiers of the section)
    //  - the main entrance: a platform with steps up on the diagonal side, under a tall sloping tiled canopy on round columns
    // Floor heights are read off the section (about 3.6 m a storey); the colours are those of the 2013 photographs.
    function drawAdminPlan(b, base, bk, blockId, P) {
      const wall = new T.Color(0x8d8f5f), trim = 0xd6d1bd, tile = new T.Color(0x9a5642), glass = 0x283035;
      // Heights are above the Lower Ground floor (the pad level). The Upper Ground storey is one floor higher: it is the one
      // entered from the road in front; the Lower Ground storey below it is only exposed on the Student Square side.
      const LGH = ADMIN_STOREY, Z = { ug0: 0.6 + LGH, ug1: 4.2 + LGH, ff1: 7.4 + LGH, sf1: 10.8 + LGH, clere: 12.2 + LGH, lanternTop: 15.8 + LGH };
      const ctr = (Q) => centroid(Q);
      let low = 0; P.UG.forEach((p, k) => { const q = P.UG[(k + 1) % P.UG.length]; for (let t = 0; t < 1; t += 0.25) low = Math.min(low, groundH(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) - base); });
      {   // the Lower Ground storey: plain walls carried down to the ground (buried at the front, fully shown towards the square)
        const lg = prism(P.UG, low - 0.8, Z.ug0 - 0.4, wall.clone().offsetHSL(0, -0.02, -0.04), 'plaster'); lg.userData.building = b.id; lg.userData.block = blockId; pickables.push(lg);
        prism(offsetPoly(P.UG, 0.03), low - 0.8, 0.9, 0x7a5040, 'laterite');            // laterite base course
        prism(offsetPoly(P.UG, 0.55), Z.ug0 - 0.4, Z.ug0, trim, 'plaster');             // edge of the Upper Ground floor slab
      }
      const body = prism(P.UG, Z.ug0, Z.ug1, wall, 'plaster'); body.userData.building = b.id; body.userData.block = blockId; pickables.push(body);
      const slab = prism(offsetPoly(P.UG, 0.55), Z.ug1 - 0.05, Z.ug1 + 0.35, trim, 'plaster');       // the slab, with its edge beam
      void slab;
      // colonnade round the ground storey (the black dots on the plan)
      const colGeo = new T.CylinderGeometry(0.28, 0.3, Z.ug1 - Z.ug0, 12), colM = mat(trim, 'plaster');
      for (let i = 0; i < P.UG.length; i++) {
        if (i === 17) continue;   // the opening towards the corridor to AB-I
        const a = P.UG[i], q = P.UG[(i + 1) % P.UG.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.2) continue;
        const n = Math.max(1, Math.round(L / 4.2));
        for (let k = (L < 5 && i > 0 && i < 17 ? 1 : 0); k < n + (i === P.UG.length - 1 ? 1 : 0); k++) {
          const t = k / n, x = a[0] + (q[0] - a[0]) * t, y = a[1] + (q[1] - a[1]) * t;
          const c = new T.Mesh(colGeo, colM); c.position.copy(V(x, y, (Z.ug0 + Z.ug1) / 2)); target.add(c);
        }
      }
      // first-floor rooms: flat roofs with a pale terrace edge
      const storey = (Q, z0, z1, parapet = 0.7) => {
        const m = prism(Q, z0, z1, wall.clone().offsetHSL(0, 0, 0.02), 'plaster'); m.userData.building = b.id; m.userData.block = blockId; pickables.push(m);
        prism(Q, z1 - 0.05, z1 + 0.12, 0xd9d8d0, 'concrete');
        const par = prism(Q, z1, z1 + parapet, trim, 'plaster'); par.scale.set(1.003, 1.003, 1);
        const c = ctr(Q); par.position.set(0, 0, 0); void c;
      };
      [P.FW, P.FE, P.FS].forEach((Q) => storey(Q, Z.ug1 + 0.3, Z.ff1));
      storey(P.TOW2, Z.ug1 + 0.3, Z.sf1, 0.9);   // the curved stair hall and the second-floor room over it
      // windows: two bands on the long walls of the ground storey, one on each first-floor room
      const wins = (Q, zAbs, step, buried) => {
        const ccw = area2(Q) > 0;
        for (let i = 0; i < Q.length; i++) {
          const [x1, y1] = Q[i], [x2, y2] = Q[(i + 1) % Q.length], len = Math.hypot(x2 - x1, y2 - y1); if (len < 3.5) continue;
          const ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = ccw ? uy : -uy, ny = ccw ? -ux : ux, n = Math.max(1, Math.floor((len - 1.2) / step));
          for (let k = 0; k < n; k++) { const t = (k + 0.5) / n * len, wx = x1 + ux * t + nx * 0.06, wy = y1 + uy * t + ny * 0.06; if (buried && groundH(wx + nx, wy + ny) > zAbs - 0.2) continue; winSpots.push({ x: wx, y: wy, z: zAbs, nx, ny }); }
        }
      };
      {   // the Lower Ground entrance, on the Student Square side (east wall): a door under a flat canopy, with a landing and two steps
        const dx = -54.09, dy = 58.0, ex = 0.08;
        prism([[dx - 0.1, dy - 1.1], [dx + ex, dy - 1.1], [dx + ex, dy + 1.1], [dx - 0.1, dy + 1.1]], 0.04, 2.55, 0x26333a, null);
        prism([[dx - 0.1, dy - 1.35], [dx + 1.7, dy - 1.35], [dx + 1.7, dy + 1.35], [dx - 0.1, dy + 1.35]], 2.65, 2.85, trim, 'plaster');
        prism([[dx, dy - 1.35], [dx + 1.2, dy - 1.35], [dx + 1.2, dy + 1.35], [dx, dy + 1.35]], -0.9, 0.04, 0xc9c5b8, 'concrete');
        prism([[dx + 1.2, dy - 1.35], [dx + 2.0, dy - 1.35], [dx + 2.0, dy + 1.35], [dx + 1.2, dy + 1.35]], -0.9, -0.12, 0xc9c5b8, 'concrete');
        [-1.2, 1.2].forEach((o) => prism([[dx + 1.55, dy + o - 0.1], [dx + 1.75, dy + o - 0.1], [dx + 1.75, dy + o + 0.1], [dx + 1.55, dy + o + 0.1]], 0.04, 2.65, trim, 'plaster'));
      }
      wins(P.UG, base + 1.6, 3.4, true);   // Lower Ground windows, only where the ground has fallen away below them
      wins(P.UG, base + LGH + 2.4, 3.4); wins(P.FW, base + LGH + 5.8, 3.2); wins(P.FE, base + LGH + 5.8, 3.2); wins(P.TOW2, base + LGH + 9.2, 3.4);
      // the entrance lobby pavilion: walls, clerestory glazing, pyramid roof, lantern, second pyramid
      const pav = P.PAV;
      const pw = prism(pav, Z.ff1, Z.sf1, wall, 'plaster'); pw.userData.building = b.id; pw.userData.block = blockId; pickables.push(pw);
      prism(offsetPoly(pav, -0.25), Z.sf1, Z.clere, glass, null);
      for (let i = 0; i < pav.length; i++) {
        const a = pav[i], q = pav[(i + 1) % pav.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), n = Math.round(L / 2.2);
        for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (q[0] - a[0]) * t, y = a[1] + (q[1] - a[1]) * t; prism([[x - 0.12, y - 0.12], [x + 0.12, y - 0.12], [x + 0.12, y + 0.12], [x - 0.12, y + 0.12]], Z.sf1, Z.clere, trim); }
      }
      footprintRoof(pav, Z.clere, 0.42, tile, 1.5, 2.4);
      const c = ctr(pav), top = Z.clere + 2.4, hw = 2.6;
      const lan = [[c[0] - hw, c[1] - hw], [c[0] + hw, c[1] - hw], [c[0] + hw, c[1] + hw], [c[0] - hw, c[1] + hw]];
      // square lantern, turned to the pavilion's own axes
      const ax = [pav[1][0] - pav[0][0], pav[1][1] - pav[0][1]], al = Math.hypot(...ax), ux = ax[0] / al, uy = ax[1] / al;
      const lanR = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]].map(([x, y]) => [c[0] + x * ux - y * uy, c[1] + x * uy + y * ux]); void lan;
      prism(lanR, top - 0.1, top + 1.3, glass, null);
      footprintRoof(lanR, top + 1.3, 0.55, tile, 0.9, 2.2);
      // main entrance: platform, steps up on the diagonal side, tall sloping canopy on round columns
      const PO = P.PORCH, pc = ctr(PO);
      let pl = 0; PO.forEach((p) => { pl = Math.min(pl, groundH(p[0], p[1]) - base); });
      prism(PO, Math.min(pl, 0) - 0.6, Z.ug0 - 0.1, 0xd2cfc4, 'pavers');
      {   // steps: five risers along the side nearest the road (the plan's diagonal flight)
        const e0 = PO[1], e1 = PO[2], ex = e1[0] - e0[0], ey = e1[1] - e0[1], el = Math.hypot(ex, ey), eux = ex / el, euy = ey / el;
        const out = [-euy, eux], toC = [pc[0] - e0[0], pc[1] - e0[1]], sg = (out[0] * toC[0] + out[1] * toC[1]) > 0 ? -1 : 1;
        for (let k = 0; k < 4; k++) { const d0 = 0.35 * k, d1 = 0.35 * (k + 1) + 0.05, o = sg; prism([[e0[0] + out[0] * o * d1 + eux * 1.5, e0[1] + out[1] * o * d1 + euy * 1.5], [e1[0] + out[0] * o * d1 - eux * 1.5, e1[1] + out[1] * o * d1 - euy * 1.5], [e1[0] + out[0] * o * d0 - eux * 1.5, e1[1] + out[1] * o * d0 - euy * 1.5], [e0[0] + out[0] * o * d0 + eux * 1.5, e0[1] + out[1] * o * d0 + euy * 1.5]], Math.min(pl, 0) - 0.6, Z.ug0 - 0.1 - 0.15 * k, 0xc9c5b8, 'concrete'); }
      }
      {   // canopy: the two corners against the building are high, the outer two low (section A-B)
        const zH = 11.4 + LGH, zL = 9.2 + LGH, ov = 0.7;
        const grow = (p) => [pc[0] + (p[0] - pc[0]) * (1 + ov / 9), pc[1] + (p[1] - pc[1]) * (1 + ov / 9)];
        const V4 = PO.map(grow), zs = [zH, zH, zL, zL];
        const pos = [], uv = [];
        V4.forEach((p, i) => { const v = V(p[0], p[1], zs[i]); pos.push(v.x, v.y, v.z); uv.push(i === 1 || i === 2 ? 4 : 0, i >= 2 ? 4 : 0); });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
        const roof = new T.Mesh(g, mat(tile, 'tiles', { side: T.DoubleSide })); target.add(roof);
        // fascia and round columns
        for (let i = 0; i < 4; i++) {
          const a = V4[i], q = V4[(i + 1) % 4]; if (i === 0) continue;   // the edge against the building has no fascia
          prism([[a[0], a[1]], [q[0], q[1]], [q[0] + 0.05, q[1] + 0.05], [a[0] + 0.05, a[1] + 0.05]], Math.min(zs[i], zs[(i + 1) % 4]) - 0.5, Math.max(zs[i], zs[(i + 1) % 4]) + 0.05, trim, 'plaster');
        }
        const cg = new T.CylinderGeometry(0.34, 0.34, 1, 14);
        for (let i = 0; i < 4; i++) { const a = PO[i], q = PO[(i + 1) % 4]; for (let k = 0; k < 3; k++) { const t = k / 3, x = a[0] + (q[0] - a[0]) * t, y = a[1] + (q[1] - a[1]) * t; if (i === 0 && k === 0) continue; const z = i < 1 ? zH : (i === 1 ? zH + (zL - zH) * t : zL); const m = new T.Mesh(cg, mat(trim, 'plaster')); const h = z - Z.ug0; m.scale.set(1, h, 1); m.position.copy(V(x, y, Z.ug0 + h / 2)); target.add(m); } }
        const mid = [(V4[2][0] + V4[3][0]) / 2, (V4[2][1] + V4[3][1]) / 2], ex2 = V4[3][0] - V4[2][0], ey2 = V4[3][1] - V4[2][1], nl = Math.hypot(ex2, ey2);
        let nx = ey2 / nl, ny = -ex2 / nl; if ((mid[0] - pc[0]) * nx + (mid[1] - pc[1]) * ny < 0) { nx = -nx; ny = -ny; }
        const faceRot = Math.atan2(nx, -ny) * 180 / Math.PI;
        sign('ADMINISTRATIVE BLOCK', 6.4, 0.62, '#1f2a44', '#ece8da', mid[0] + nx * 0.16, mid[1] + ny * 0.16, zL - 0.15, faceRot);
      }
      return { top: Z.lanternTop + 3 };
    }
    const ADMIN = { wing: 4.6, skirt: 1.5, terrace: 7.4, pavWall: 7.6, clere: 9.6, roofRise: 2.9, lanternGlass: 1.4 };
    function drawAdmin(b, base, bk, blockId) {
      if (window.SJEC_ADMIN_PLAN && window.SJEC_ADMIN_PLAN.UG) return drawAdminPlan(b, base, bk, blockId, window.SJEC_ADMIN_PLAN);
      const parts = (D.roofs || []).filter((r) => r.b === b.id);
      const pav = (parts.find((r) => !/skylight/i.test(r.name || '')) || {}).poly;
      const lan = (parts.find((r) => /skylight/i.test(r.name || '')) || {}).poly;
      const wall = new T.Color(0x8d8f5f);   // sage-olive paint, as in the 2013 photographs
      const trim = 0xd6d1bd, tile = new T.Color(0x9a5642), glass = 0x283035;   // cream trim, weathered red-brown tiles
      // plinth down to the ground, then the two-storey wings
      let low = 0; b.poly.forEach((p, k) => { const q = b.poly[(k + 1) % b.poly.length]; for (let t = 0; t < 1; t += 0.25) low = Math.min(low, groundH(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) - base); });
      prism(b.poly, low - 0.8, 0.6, 0x7a5040, 'laterite');
      const body = prism(b.poly, 0.6, ADMIN.terrace, wall, 'plaster'); body.userData.building = b.id; body.userData.block = blockId; pickables.push(body);
      const band = prism(b.poly, ADMIN.wing - 0.3, ADMIN.wing + 0.05, trim, 'plaster'); band.scale.set(1.004, 1.004, 1);
      // tiled skirt roof round the wings (seen in the photos), with a pale terrace and parapet above it
      footprintRoof(b.poly, ADMIN.wing, 0.5, tile, 0.9, ADMIN.skirt);
      const inner = offsetPoly(b.poly, -2.4);
      prism(inner, ADMIN.wing + ADMIN.skirt - 0.05, ADMIN.terrace, wall.clone().offsetHSL(0, 0, 0.03), 'plaster');
      prism(inner, ADMIN.terrace - 0.05, ADMIN.terrace + 0.05, 0xd9d8d0, 'concrete');                          // terrace
      const par = prism(inner, ADMIN.terrace, ADMIN.terrace + 0.8, trim, 'plaster'); par.scale.set(1.002, 1.002, 1);
      // windows: two storeys on every long wall
      const ccw = area2(b.poly) > 0;
      for (let i = 0; i < b.poly.length; i++) {
        const [x1, y1] = b.poly[i], [x2, y2] = b.poly[(i + 1) % b.poly.length], len = Math.hypot(x2 - x1, y2 - y1); if (len < 4) continue;
        const ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = ccw ? uy : -uy, ny = ccw ? -ux : ux, n = Math.max(1, Math.floor((len - 1.5) / 3.2));
        for (let k = 0; k < n; k++) { const t = (k + 0.5) / n * len; winSpots.push({ x: x1 + ux * t + nx * 0.06, y: y1 + uy * t + ny * 0.06, z: base + 2.3, nx, ny }); }
      }
      if (pav) {
        // central pavilion: walls, a dark clerestory band, then the big pyramid roof with deep eaves
        prism(pav, ADMIN.terrace, ADMIN.pavWall, wall, 'plaster');
        prism(offsetPoly(pav, -0.25), ADMIN.pavWall, ADMIN.clere, glass, null);
        // mullions on the clerestory
        for (let i = 0; i < pav.length; i++) {
          const a = pav[i], q = pav[(i + 1) % pav.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), n = Math.round(L / 2.2);
          for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (q[0] - a[0]) * t, y = a[1] + (q[1] - a[1]) * t; prism([[x - 0.12, y - 0.12], [x + 0.12, y - 0.12], [x + 0.12, y + 0.12], [x - 0.12, y + 0.12]], ADMIN.pavWall, ADMIN.clere, trim); }
        }
        footprintRoof(pav, ADMIN.clere, 0.42, tile, 2.2, ADMIN.roofRise);
        const top = ADMIN.clere + ADMIN.roofRise;
        if (lan) {   // the lantern: glazing all round and its own small pyramid roof
          prism(lan, top - 0.1, top + ADMIN.lanternGlass, glass, null);
          footprintRoof(lan, top + ADMIN.lanternGlass, 0.5, tile, 1.0, 6);
        }
      }
      // entrance: a drive-through porch on the corner that faces the Main Gate (the campus access road arrives there and
      // the 2012 photograph shows a car under it): flat slab on square piers, projecting beam ends, the
      // "ADMINISTRATIVE BLOCK" lintel, and above it two round columns beside the box lettered with the college's name
      const F = adminFront(b), slab = 4.3, pw = Math.min(12, F.len - 0.4), PD = F.depth;
      const at = (sN, oU) => [F.mid[0] + F.nx * sN + F.ux * oU, F.mid[1] + F.ny * sN + F.uy * oU];
      const rbox = (s0, s1, o0, o1, z0, z1, col, tex) => prism([at(s0, o0), at(s0, o1), at(s1, o1), at(s1, o0)], z0, z1, col, tex);
      const faceRot = Math.atan2(F.nx, -F.ny) * 180 / Math.PI;
      let pl = 0; for (let sN = 0; sN <= PD; sN += 1.5) for (let o = -pw / 2; o <= pw / 2; o += 2) pl = Math.min(pl, groundH(...at(sN, o)) - base);
      rbox(-1.5, PD + 0.4, -pw / 2 - 0.4, pw / 2 + 0.4, slab, slab + 0.55, trim, 'concrete');                       // flat porch roof
      rbox(0, PD, -pw / 2, pw / 2, pl - 0.6, 0.12, 0x8d8a82, 'asphalt');                                           // drive under the porch
      [-pw / 2 + 0.4, -pw / 6, pw / 6, pw / 2 - 0.4].forEach((o) => rbox(PD - 0.8, PD - 0.1, o - 0.35, o + 0.35, pl - 0.6, slab, wall, 'plaster'));   // piers
      for (let o = -pw / 2; o <= pw / 2 + 0.01; o += 1.2) rbox(PD + 0.4, PD + 1.0, o - 0.12, o + 0.12, slab + 0.15, slab + 0.5, trim);              // beam ends
      for (let sN = -1.2; sN <= PD; sN += 1.2) [-1, 1].forEach((k) => rbox(sN - 0.12, sN + 0.12, k * (pw / 2 + 0.4), k * (pw / 2 + 1.0), slab + 0.15, slab + 0.5, trim));
      rbox(-0.2, 0.8, -pw / 2, pw / 2, 0.12, 0.6, 0xd2cfc4, 'pavers');                                             // step up into the lobby
      // upper storey over the porch: balcony parapet, two round columns and the lettered box
      rbox(PD - 1.5, PD - 1.2, -pw / 2 + 0.6, pw / 2 - 0.6, slab + 0.55, slab + 1.5, wall, 'plaster');
      const colGeo = new T.CylinderGeometry(0.32, 0.32, ADMIN.terrace + 0.8 - slab - 0.55, 14);
      [-5.0, 5.0].forEach((o) => { const c = new T.Mesh(colGeo, mat(trim, 'plaster')); c.position.copy(V(...at(PD - 2.2, o), (ADMIN.terrace + 0.8 + slab + 0.55) / 2)); target.add(c); });
      rbox(0, PD - 2.0, -4.6, 4.6, ADMIN.terrace - 0.4, ADMIN.terrace + 1.4, wall, 'plaster');
      sign('ST JOSEPH ENGINEERING COLLEGE', 8.6, 0.95, '#8f9268', '#1f2a40', ...at(PD - 1.97, 0), ADMIN.terrace + 0.55, faceRot);
      sign('ADMINISTRATIVE BLOCK', 6.4, 0.62, '#1f2a44', '#ece8da', ...at(PD + 1.06, 0), slab + 0.3, faceRot);
      return { top: ADMIN.clere + ADMIN.roofRise + ADMIN.lanternGlass + 2.5 };
    }
    // St Joseph statue on its round lawn (white kerb, clipped hedge), as in the photographs of the roundabout
    function drawStatue(g) {
      const S = statuePos(g), sx = S.sx, sy = S.sy, R = S.R, z0 = groundH(sx, sy);
      target = padGroup(z0);
      const ring = (r0, r1, n = 48) => { const pts = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([sx + Math.cos(a) * r1, sy + Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = i / n * Math.PI * 2; pts.push([sx + Math.cos(a) * r0, sy + Math.sin(a) * r0]); } return pts; };
      const disc = (r, n = 40) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([sx + Math.cos(a) * r, sy + Math.sin(a) * r]); } return pts; };
      prism(ring(R - 0.35, R, 64), -0.6, 0.5, 0xf1efe8, 'concrete');          // white kerb
      prism(disc(R - 0.3, 48), -0.6, 0.42, 0x6f9a3e, 'grass');                // lawn
      prism(ring(Math.max(1.1, R - 1.0), R - 0.4, 64), 0.42, 1.0, 0x3f6a2c, 'grass');       // hedge
      prism(disc(0.75, 16), 0.42, 1.0, 0xe6e2d6, 'concrete');                 // pedestal
      // the figure: brown robe over a pale blue tunic, holding the child Jesus in his left arm
      const M = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.6 });
      const fig = new T.Group(); fig.position.copy(V(sx, sy, 1.0)); target.add(fig);
      const add = (geo, c, x, y, z) => { const m = new T.Mesh(geo, M(c)); m.position.set(x, y, z); fig.add(m); return m; };
      add(new T.CylinderGeometry(0.26, 0.42, 1.3, 16), 0x6b4a32, 0, 0.65, 0);        // robe
      add(new T.CylinderGeometry(0.2, 0.25, 0.6, 16), 0x9fb3c4, 0, 1.55, 0.03);       // tunic and chest
      add(new T.CylinderGeometry(0.24, 0.2, 0.55, 16), 0x6b4a32, 0, 1.55, -0.05);     // cloak over the shoulders
      add(new T.SphereGeometry(0.15, 16, 12), 0xc79a76, 0, 2.0, 0);                   // head
      add(new T.SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x3b2a20, 0, 2.03, -0.01);   // hair
      add(new T.ConeGeometry(0.1, 0.18, 10), 0x3b2a20, 0, 1.86, 0.07).rotation.x = Math.PI;                 // beard
      add(new T.SphereGeometry(0.11, 12, 10), 0xd4a984, -0.22, 1.72, 0.14);            // the child: head
      add(new T.CylinderGeometry(0.08, 0.1, 0.3, 10), 0xe9e4d6, -0.22, 1.5, 0.14);     // and white garment
      const lily = add(new T.CylinderGeometry(0.015, 0.015, 0.9, 6), 0x5c7a3a, 0.26, 1.35, 0.12);      // lily stem
      add(new T.SphereGeometry(0.06, 8, 6), 0xf6f3ea, 0.26, 1.82, 0.12);
      { const adm = D.buildings.find((b) => b.id === 'bldg-admin'); const F = adm ? adminFront(adm) : { nx: 0, ny: -1 }; fig.rotation.y = Math.atan2(F.nx, -F.ny); }   // faces out, away from the porch
      void lily;
      target = group;
    }

    // ---- The Lassi Corner and the cafe beside it, from the photographs, placed where the team marked them on the map.
    // Lassi Corner: a small single-storey kiosk clad in beige stone with a dark timber-slat roof, a black "THE LASSI CORNER"
    // board with red lettering and a service window, a round red-brick planter at its corner and a corrugated-roofed
    // seating bay on slim steel posts. Cafe: a low open-fronted pavilion under a dark-red corrugated roof with glass display
    // cabinets, a green bin, red-brick paving with yellow guide strips, and teal umbrellas over tables on the forecourt and
    // in the seating court beside it. Sizes come from the marked rectangles; the details are arranged from the photos.
    const frameOf = (P) => {
      const O = P[1], eu = [P[2][0] - O[0], P[2][1] - O[1]], ev = [P[0][0] - O[0], P[0][1] - O[1]];
      const Lu = Math.hypot(eu[0], eu[1]), Lv = Math.hypot(ev[0], ev[1]), u = [eu[0] / Lu, eu[1] / Lu], v = [ev[0] / Lv, ev[1] / Lv];
      const loc = (a, c) => [O[0] + u[0] * a + v[0] * c, O[1] + u[1] * a + v[1] * c];
      return { O, Lu, Lv, u, v, loc, at: (a, c, z) => V(...loc(a, c), z), yaw: Math.atan2(u[0], -u[1]),
        faceS: Math.atan2(-v[0], v[1]) * 180 / Math.PI, box: (a0, a1, c0, c1, z0, z1, color, tex) => prism([loc(a0, c0), loc(a1, c0), loc(a1, c1), loc(a0, c1)], z0, z1, color, tex) };
    };
    const umbMat = new T.MeshStandardMaterial({ color: 0x1f9a96, roughness: 0.85, side: T.DoubleSide });
    const chairMat = new T.MeshLambertMaterial({ color: 0x141517 }), tableMat = new T.MeshStandardMaterial({ color: 0x23282b, roughness: 0.2, metalness: 0.3 });
    // a pad that sits at the highest ground under the points, with the lower side built up to it
    const padFor = (pts) => { const cb = Math.max(...pts.map((q) => groundH(q[0], q[1]))) + 0.04; return { cb, low: Math.min(...pts.map((q) => groundH(q[0], q[1]) - cb)) }; };
    const sampleArea = (F, a0, a1, c0, c1) => { const pts = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) pts.push(F.loc(a0 + (a1 - a0) * i / 4, c0 + (c1 - c0) * j / 4)); return pts; };
    function addTable(F, a, c, umbrella) {
      const top = new T.Mesh(new T.BoxGeometry(0.95, 0.06, 0.95), tableMat); top.position.copy(F.at(a, c, 0.78)); top.rotation.y = F.yaw; target.add(top);
      const leg = new T.Mesh(new T.BoxGeometry(0.08, 0.64, 0.08), chairMat); leg.position.copy(F.at(a, c, 0.45)); target.add(leg);
      [[-0.78, 0], [0.78, 0], [0, -0.78], [0, 0.78]].forEach(([da, dc]) => {
        const ch = new T.Group(); const seat = new T.Mesh(new T.BoxGeometry(0.42, 0.05, 0.42), chairMat); seat.position.y = 0.45; ch.add(seat);
        const back = new T.Mesh(new T.BoxGeometry(0.42, 0.45, 0.04), chairMat); back.position.set(0, 0.7, -0.2); ch.add(back);
        ch.position.copy(F.at(a + da, c + dc, 0.14)); { const wx = F.u[0] * -da + F.v[0] * -dc, wy = F.u[1] * -da + F.v[1] * -dc; ch.rotation.y = Math.atan2(wx, -wy); } target.add(ch);
      });
      if (umbrella) {
        const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.4, 6), new T.MeshLambertMaterial({ color: 0x555555 })); pole.position.copy(F.at(a, c, 1.35)); target.add(pole);
        const can = new T.Mesh(new T.ConeGeometry(1.55, 0.55, 12, 1, true), umbMat); can.position.copy(F.at(a, c, 2.7)); target.add(can);
      }
    }
    function drawLassiCorner(b, base, bk) {
      void base; void bk;
      const P = b.poly, F = frameOf(P), { Lu, Lv, box, at } = F;
      const ext = [F.loc(-0.5, -1.2), F.loc(Lu + 0.5, -1.2), F.loc(Lu + 0.5, Lv + 3.3), F.loc(-0.5, Lv + 3.3)];     // footprint plus paving; the umbrella tables go on the open side away from the amphitheatre
      const { cb, low } = padFor(sampleArea(F, -0.5, Lu + 0.5, -1.2, Lv + 3.3));
      const saved = target; target = padGroup(cb);
      const floor = prism(ext, low - 0.8, 0.14, 0xefe0d8, 'redpavers'); floor.userData.building = b.id; pickables.push(floor);
      const k0 = 0.3, k1 = Math.min(4.4, Lu * 0.5), kc0 = 2.0, kc1 = Lv - 0.4;                       // kiosk, at the west end
      const kiosk = box(k0, k1, kc0, kc1, 0.14, 3.7, 0xd9cdb2, 'laterite'); kiosk.userData.building = b.id; pickables.push(kiosk);
      box(k0, k1, kc0, kc1, 0.14, 0.9, 0xb9ad98, 'laterite');
      box(k0 - 0.6, k1 + 0.6, kc0 - 0.7, kc1 + 0.6, 3.7, 4.0, 0x7a4c33, 'plaster');                    // wide timber-slat roof
      box(k0 - 0.5, k1 + 0.5, kc0 - 0.6, kc1 + 0.5, 4.0, 4.12, 0x6e4a36, 'plaster');
      const wa = (k0 + k1) / 2;
      box(wa - 1.5, wa + 1.5, kc0 - 0.06, kc0 + 0.02, 1.15, 3.0, 0x1b1f22);                            // service window, dark inside
      box(wa - 1.7, wa + 1.7, kc0 - 0.12, kc0 - 0.02, 1.0, 1.15, 0xbdb3a0, 'laterite');                // counter ledge
      box(wa - 1.7, wa + 1.7, kc0 - 0.1, kc0, 3.0, 3.1, 0x3a2a20);                                     // lintel
      const SG = sign('THE LASSI CORNER', 3.6, 1.0, '#111214', '#e8394d', 0, 0, 3.45, F.faceS, 'bold'); SG.position.copy(at(wa, kc0 - 0.22, 3.45)); target.add(SG);
      const pa = k1 + 1.4, pc = 1.2;                                                                    // round red-brick planter with a small tree
      const pl = new T.Mesh(new T.CylinderGeometry(0.85, 0.95, 0.55, 18), mat(0x9a4a38, 'laterite')); pl.position.copy(at(pa, pc, 0.4)); target.add(pl);
      const soil = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.06, 14), new T.MeshLambertMaterial({ color: 0x4b3a2a })); soil.position.copy(at(pa, pc, 0.7)); target.add(soil);
      const trunk = new T.Mesh(new T.CylinderGeometry(0.07, 0.1, 1.3, 6), new T.MeshLambertMaterial({ color: 0x4a3a2b })); trunk.position.copy(at(pa, pc, 1.2)); target.add(trunk);
      const tree = new T.Mesh(new T.SphereGeometry(0.7, 9, 7), new T.MeshLambertMaterial({ color: 0x3f6b36 })); tree.position.copy(at(pa, pc, 1.9)); target.add(tree);
      const a0 = k1 + 0.9, a1 = Lu - 0.2, c0 = 2.4, c1 = Lv - 0.3, roofZ = 3.3;                         // covered seating bay: corrugated roof on steel posts
      if (a1 - a0 > 2) {
        box(a0, a1, c0, c1, roofZ, roofZ + 0.1, 0x9a7f63, 'metal');
        [[a0, c0], [a1, c0], [a0, c1], [a1, c1]].forEach(([a, c]) => box(a - 0.06, a + 0.06, c - 0.06, c + 0.06, 0.14, roofZ, 0x4c5255));
        addTable(F, (a0 + a1) / 2, (c0 + c1) / 2, false);
      }
      [[1.6, Lv + 1.6], [Lu - 1.8, Lv + 1.7]].forEach(([a, c]) => addTable(F, a, c, true));            // teal umbrellas
      target = saved;
      labels.push({ id: b.id, name: b.name, short: b.short, cat: b.cat, x: centroid(P)[0], y: centroid(P)[1], z: cb + 5.4 });
    }
    function drawCafe(b, base, bk) {
      void base; void bk;
      const P = b.poly, F = frameOf(P), { Lu, Lv, box, at } = F;
      const CF = b.court ? frameOf(b.court) : null;
      const ext = [F.loc(-0.4, -3.4), F.loc(Lu + 0.4, -3.4), F.loc(Lu + 0.4, Lv + 0.4), F.loc(-0.4, Lv + 0.4)];
      const { cb, low } = padFor(sampleArea(F, -0.4, Lu + 0.4, -3.4, Lv + 0.4));
      const saved = target; target = padGroup(cb);
      const floor = prism(ext, low - 0.8, 0.12, 0xefe0d8, 'redpavers'); floor.userData.building = b.id; pickables.push(floor);
      box(0.6, Lu - 0.6, 0.3, 0.5, 0.12, 0.14, 0xd9b13a);                                               // yellow guide strip
      box(0.6, Lu - 0.6, 0.0, 0.15, 0.12, 0.14, 0xa8392e);
      const bc = Lv - 1.2;                                                                               // back wall
      const wall = box(0.6, Lu - 0.6, bc, bc + 0.35, 0.12, 3.15, 0xcfc5ad, 'plaster'); wall.userData.building = b.id; pickables.push(wall);
      [0.6, Lu - 0.95].forEach((a) => box(a, a + 0.35, 1.5, bc + 0.35, 0.12, 3.15, 0xcfc5ad, 'plaster'));
      box(0.9, Lu - 0.9, 1.9, 2.4, 0.12, 1.0, 0xcdbfa4, 'laterite');                                    // counter
      box(0.8, Lu - 0.8, 1.8, 2.5, 1.0, 1.08, 0x3a312b);
      const glassM = new T.MeshStandardMaterial({ color: 0xbfd6de, transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.2 });
      const n = Math.max(2, Math.floor((Lu - 2) / 2.3)), w = (Lu - 2) / n;
      for (let i = 0; i < n; i++) {
        const a0 = 1 + i * w + 0.1, a1 = 1 + (i + 1) * w - 0.1;
        const cab = new T.Mesh(new T.BoxGeometry(a1 - a0, 0.9, 0.6), glassM); cab.position.copy(at((a0 + a1) / 2, 2.15, 1.55)); cab.rotation.y = F.yaw; target.add(cab);
        box(a0 + 0.1, a1 - 0.1, 1.95, 2.35, 1.35, 1.4, 0xd9a35f);
      }
      for (let a = 0.9; a <= Lu - 0.8; a += (Lu - 1.8) / 3) box(a - 0.06, a + 0.06, 1.5 - 0.06, 1.5 + 0.06, 0.12, 3.15, 0x4a4f52);   // front posts
      hipRoof([F.loc(0.1, 1.0), F.loc(Lu - 0.1, 1.0), F.loc(Lu - 0.1, Lv - 0.4), F.loc(0.1, Lv - 0.4)], 3.15, 4.05, new T.Color(0x7d2f2a), 0.86, 0.5, 'metal');
      const cs = sign('CAFE', 2.6, 0.62, '#3b2a22', '#f1e7d6', 0, 0, 2.6, F.faceS, 'bold'); cs.position.copy(at(Lu / 2, 1.45, 2.7)); target.add(cs);
      const bin = new T.Mesh(new T.BoxGeometry(0.55, 0.95, 0.55), new T.MeshLambertMaterial({ color: 0x2f8a46 })); bin.position.copy(at(0.5, 0.7, 0.6)); bin.rotation.y = F.yaw; target.add(bin);
      target = saved;
      if (CF) {   // the seating court beside the cafe: red pavers with teal-umbrella tables
        const cx = frameOf(b.court), { cb: cc, low: cl } = padFor(sampleArea(cx, 0, cx.Lu, 0, cx.Lv));
        const sv = target; target = padGroup(cc);
        prism(b.court, cl - 0.8, 0.12, 0xefe0d8, 'redpavers');
        [[cx.Lu * 0.28, cx.Lv * 0.3], [cx.Lu * 0.72, cx.Lv * 0.3], [cx.Lu * 0.28, cx.Lv * 0.72], [cx.Lu * 0.72, cx.Lv * 0.72]].forEach(([a, c]) => addTable(cx, a, c, true));
        target = sv;
      }
      labels.push({ id: b.id, name: b.name, short: b.short, cat: b.cat, x: centroid(P)[0], y: centroid(P)[1], z: cb + 5.4 });
    }
    D.buildings.forEach((b) => {
      if (b.id === D.host && !opt.drawHost) return;   // Block 3 itself is drawn by app.js on the single-block page
      const blockId = (opt.blockOf || {})[b.id] || null;
      const H = b.h, lv = Math.max(1, b.levels), fh = Math.min(3.6, (H - 1.2) / lv);
      const base = Number.isFinite(b.base) ? b.base : 0;                 // the building's level pad on the terrain
      target = padGroup(base);
      const bk = ((b.id.length * 7919 + b.id.charCodeAt(b.id.length - 1) * 31) % 100) / 100;   // stable per-building variation
      if (b.id === 'bldg-canteen') { drawLassiCorner(b, base, bk); target = group; return; }
      if (b.id === 'bldg-cafe') { drawCafe(b, base, bk); target = group; return; }
      if (b.id === 'bldg-main-gate' && b.gate) {
        // the entrance frame across both carriageways: four tall pylons joined by a beam carrying the college name (no booth)
        const G = b.gate, [ux, uy] = G.dir, nx = -uy, ny = ux, gm = mat(0xa39f7c, 'plaster'), yaw = Math.atan2(uy, ux);
        [-7.4, -5.6, 5.6, 7.4].forEach((d) => { const pyl = new T.Mesh(new T.BoxGeometry(0.9, 9, 0.9), gm); pyl.position.copy(V(G.at[0] + nx * d, G.at[1] + ny * d, 4.5)); pyl.rotation.y = yaw; target.add(pyl); });
        const beam = new T.Mesh(new T.BoxGeometry(0.8, 1.7, 15.6), gm); beam.position.copy(V(G.at[0], G.at[1], 8.5)); beam.rotation.y = yaw; target.add(beam);
        const face = Math.atan2(ux, -uy) * 180 / Math.PI;   // the sign's normal points along the road, one sign on each side of the beam
        [1, -1].forEach((s) => sign('ST JOSEPH ENGINEERING COLLEGE', 10.8, 1.05, '#a39f7c', '#1f2a40', G.at[0] + ux * 0.43 * s, G.at[1] + uy * 0.43 * s, 8.5, face + (s < 0 ? 180 : 0)));
        labels.push({ id: b.id, name: b.name, short: b.short, cat: b.cat, x: G.at[0], y: G.at[1], z: base + 11.2 });
        target = group; return;
      }
      if (b.id === 'bldg-admin' && TER) {
        const r = drawAdmin(b, base, bk, blockId);
        labels.push({ id: b.id, name: b.name, short: b.short, cat: b.cat, x: centroid(b.poly)[0], y: centroid(b.poly)[1], z: base + r.top });
        target = group; return;
      }
      const wall = b.roof === 'gabled_metal' ? new T.Color(0x80877f) : PHOTO_WALL[b.id] ? new T.Color(PHOTO_WALL[b.id]).offsetHSL(0, 0, (bk - 0.5) * 0.03) : sage(b.wall, bk);
      const plinthH = b.cat === 'utility' || b.levels <= 1 ? 0.5 : 1.2;
      const isFlat = /flat|terraced/.test(b.roof);
      const bodyTop = isFlat ? H : H - (roofParts[b.id] ? 0 : 0);
      // laterite plinth, carried down to the lowest ground along the walls so no gap shows on a slope
      let low = 0; b.poly.forEach((p, k) => { const q = b.poly[(k + 1) % b.poly.length]; for (let t = 0; t < 1; t += 0.25) low = Math.min(low, groundH(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) - base); });
      prism(b.poly, low - 0.8, plinthH, 0x7a5040, 'laterite');
      const body = prism(b.poly, plinthH, bodyTop, wall, b.roof === 'gabled_metal' ? 'metal' : 'plaster'); body.userData.building = b.id; body.userData.block = blockId; pickables.push(body);
      for (let f = 1; f < lv; f++) {                              // floor bands / sunshade lines
        const band = prism(b.poly, plinthH + f * fh - 0.25, plinthH + f * fh + 0.1, wall.clone().offsetHSL(0, -0.05, 0.12), 'plaster');
        band.scale.set(1.004, 1.004, 1);
      }
      // windows along long walls
      const ccw = area2(b.poly) > 0;
      for (let i = 0; i < b.poly.length; i++) {
        const [x1, y1] = b.poly[i], [x2, y2] = b.poly[(i + 1) % b.poly.length];
        const len = Math.hypot(x2 - x1, y2 - y1); if (len < 4 || b.levels <= 1) continue;
        const ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = ccw ? uy : -uy, ny = ccw ? -ux : ux;
        const n = Math.max(1, Math.floor((len - 1.5) / 3.6));
        for (let f = 0; f < lv; f++) for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n * len;
          winSpots.push({ x: x1 + ux * t + nx * 0.06, y: y1 + uy * t + ny * 0.06, z: base + plinthH + f * fh + fh * 0.5, nx, ny });
        }
      }
      // roof
      const parts = roofParts[b.id];
      if (parts && !isFlat) {
        parts.forEach((r, i) => { const convex = r.poly.length <= 6; hipRoof(r.poly, r.base, r.h, terracotta(r.color, bk), convex ? 0.45 : 0.82, i === 0 ? 0.9 : 0.4); });
        // cover any part of the footprint not under a roof part with a low slab
        prism(b.poly, bodyTop - 0.05, bodyTop, wall.clone().offsetHSL(0, 0, -0.06), 'concrete');
      } else if (!isFlat) {
        const metal = b.roof === 'gabled_metal' || b.roof === 'sloped';
        // tiles at about 27 degrees (Mangalore tile roofs), sheet roofs flatter; AB-III's roof is low under its panels
        footprintRoof(b.poly, bodyTop - 0.05, metal ? 0.22 : 0.5, metal ? new T.Color(0x8f9691) : terracotta(b.roofColor, bk), 0.6, Number.isFinite(b.roofRise) ? b.roofRise : 6);
      } else {
        const par = prism(b.poly, H, H + 0.9, wall.clone().offsetHSL(0, 0, 0.08), 'plaster'); par.scale.set(1.01, 1.01, 1);
        if (parts) parts.forEach((r) => (r.hip
          ? hipRoof(r.poly, r.base, r.h, terracotta(r.color), r.shrink || 0.45, 0.4)
          : prism(r.poly, r.base, r.h, r.color === '#852b1b' ? terracotta(r.color) : new T.Color(r.color))));
      }
      if (b.id === 'bldg-chapel') {
        const [cx, cy] = centroid(b.poly);
        const tower = prism([[cx - 2, cy - 2], [cx + 2, cy - 2], [cx + 2, cy + 2], [cx - 2, cy + 2]], 0, H + 12, 0xf6f4ee);
        tower.userData.building = b.id;
        const cross = new T.Group(), cm = new T.MeshLambertMaterial({ color: 0xf6f4ee });
        cross.add(new T.Mesh(new T.BoxGeometry(0.5, 5, 0.5), cm), new T.Mesh(new T.BoxGeometry(3, 0.5, 0.5), cm).translateY(0.9));
        cross.position.copy(V(cx, cy, H + 14.5)); target.add(cross);
      }
      if (b.id === 'bldg-main-gate') {
        // the four tall sage pylons at the highway entrance
        // four tall pylons across the road, with a beam and name board over the entrance
        const G = b.gate || { at: centroid(b.poly), dir: [1, 0] }, [ux, uy] = G.dir, nx = -uy, ny = ux, gm = mat(0xa39f7c, 'plaster');
        [-7.4, -5.6, 5.6, 7.4].forEach((d) => { const pyl = new T.Mesh(new T.BoxGeometry(0.9, 9, 0.9), gm); pyl.position.copy(V(G.at[0] + nx * d, G.at[1] + ny * d, 4.5)); pyl.rotation.y = Math.atan2(uy, ux); group.add(pyl); });
        const beam = new T.Mesh(new T.BoxGeometry(0.8, 1.1, 15.6), gm); beam.position.copy(V(G.at[0], G.at[1], 8.6)); beam.rotation.y = Math.atan2(uy, ux); group.add(beam);
      }
      const top = isFlat ? H + 1 : H + 3;
      const labelAt = b.id === 'bldg-main-gate' && b.gate ? b.gate.at : centroid(b.poly);
      if (!b.link) labels.push({ id: b.id, name: b.name, short: b.short, cat: b.cat, x: labelAt[0], y: labelAt[1], z: base + top + (b.id === 'bldg-chapel' ? 14 : 2) });
      target = group;
    });
    // ---- rooftop solar arrays (traced from aerial imagery) ----
    (D.solar || []).forEach((s) => {
      const host = D.buildings.find((b) => b.id === s.b);
      target = padGroup(host && Number.isFinite(host.base) ? host.base : 0);
      const sz = s.b === 'bldg-admin' && TER ? ADMIN.terrace + 0.45 : s.z;
      prism(s.poly, sz - 0.25, sz - 0.05, 0x9aa0a6, 'metal');          // mounting frame
      const panel = prism(s.poly, sz - 0.05, sz + 0.08, 0x8fa3c8, 'solar');
      panel.userData.solar = s.b;
      target = group;
    });
    // instanced windows: dark glass with a light frame and a sunshade lip above, like the real blocks
    if (winSpots.length) {
      const glass = new T.InstancedMesh(new T.BoxGeometry(1.6, 1.4, 0.1), new T.MeshStandardMaterial({ color: 0x4d5d68, roughness: 0.12, metalness: 0.6 }), winSpots.length);
      const shade = new T.InstancedMesh(new T.BoxGeometry(2.0, 0.18, 0.7), mat(0xcfccb8, 'concrete'), winSpots.length);
      const dm = new T.Object3D();
      winSpots.forEach((s, i) => {
        const p = V(s.x, s.y, s.z); dm.position.copy(p); dm.lookAt(p.clone().add(new T.Vector3(s.nx, 0, -s.ny))); dm.updateMatrix(); glass.setMatrixAt(i, dm.matrix);
        dm.position.copy(V(s.x + s.nx * 0.3, s.y + s.ny * 0.3, s.z + 0.95)); dm.updateMatrix(); shade.setMatrixAt(i, dm.matrix);
      });
      group.add(glass, shade);
    }

    // ---- trees: broadleaf canopy (mango, teak, rain trees) and coconut palms ----
    // A crown is a few lumpy, smooth-shaded leaf clusters, darker underneath (self-shadow), so it reads as foliage, not a gem.
    const hash = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return v - Math.floor(v); };
    function crownGeometry(seed, simple) {
      const lobes = simple ? [[0, 0, 0, 1], [0.35, 0.25, -0.3, 0.62]] : seed % 3 === 0 ? [[0, 0, 0, 1], [0.6, -0.2, 0.2, 0.62], [-0.5, -0.1, -0.35, 0.66], [0.1, 0.35, -0.5, 0.55], [-0.2, -0.25, 0.6, 0.5]]
        : seed % 3 === 1 ? [[0, 0, 0, 0.9], [0.7, 0.05, 0.1, 0.7], [-0.7, 0, -0.1, 0.72], [0, 0.2, 0.7, 0.6]]
        : [[0, 0, 0, 1], [0.55, -0.12, 0.25, 0.72], [-0.45, -0.05, -0.4, 0.7]];
      const parts = lobes.map(([lx, ly, lz, lr], li) => {
        const g = new T.IcosahedronGeometry(lr, LOW ? 0 : li <= 1 && !simple ? 1 : li === 0 ? 1 : 0); const p = g.attributes.position, n = g.attributes.normal;
        const col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const k = 1 + (hash(Math.round(x * 50) + seed, Math.round(y * 50) + li, Math.round(z * 50)) - 0.5) * 0.45;   // same jitter for shared corners
          const nx = x / lr, ny = y / lr, nz = z / lr;
          p.setXYZ(i, lx + x * k, (ly + y * k) * 0.8, lz + z * k);
          n.setXYZ(i, nx, ny, nz);
          const sh = 0.32 + 0.68 * Math.pow(ny * 0.5 + 0.5, 1.4);   // deep shade inside and under the crown                // darker under the crown
          const sp = 0.72 + hash(Math.round(x * 50), Math.round(z * 50) + li, seed + 3) * 0.42;   // leaf clumps catching light / in shadow
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = sh * sp;
        }
        g.setAttribute('color', new T.BufferAttribute(col, 3));
        return g;
      });
      return mergeGeos(parts);
    }
    const greens = [0x2f3d24, 0x3a4827, 0x46522c, 0x283521, 0x4e5530, 0x585a34, 0x354428, 0x4a4a2e, 0x3e4a33].map((c) => new T.Color(c));   // dull, dusty tropical greens with a few olive / tired crowns
    // keep the Admin entrance clear: nothing grows on the statue's island or through the porch (photographs)
    {
      const adm = D.buildings.find((q) => q.id === 'bldg-admin'), mon = D.grounds.find((g) => g.type === 'architectural_monument');
      if (adm && TER) {
        const F = adminFront(adm), S = mon ? statuePos(mon) : null;
        const clear = (x, y) => { const dx = x - F.mid[0], dy = y - F.mid[1], sN = dx * F.nx + dy * F.ny, o = dx * F.ux + dy * F.uy;
          if (sN > -1 && sN < F.depth + 2 && Math.abs(o) < F.len / 2 + 2) return false;
          if (S && Math.hypot(x - S.sx, y - S.sy) < S.R + 1) return false; return true; };
        D.trees = D.trees.filter((t) => clear(t[0], t[1]));
      }
    }
    {   // nothing grows through the Lassi Corner, the cafe or its seating court
      const zones = ['bldg-canteen', 'bldg-cafe'].map((id) => D.buildings.find((q) => q.id === id)).filter(Boolean).flatMap((q) => [{ P: q.poly, m: 4.5 }, q.court ? { P: q.court, m: 1.5 } : null]).filter(Boolean);
      const inside = (x, y) => zones.some(({ P, m }) => { const O = P[1], eu = [P[2][0] - O[0], P[2][1] - O[1]], ev = [P[0][0] - O[0], P[0][1] - O[1]];
        const Lu = Math.hypot(eu[0], eu[1]), Lv = Math.hypot(ev[0], ev[1]), dx = x - O[0], dy = y - O[1], a = (dx * eu[0] + dy * eu[1]) / Lu, c = (dx * ev[0] + dy * ev[1]) / Lv;
        return a > -m && a < Lu + m && c > -m && c < Lv + m; });
      D.trees = D.trees.filter((t) => !inside(t[0], t[1])); D.palms = (D.palms || []).filter((t) => !inside(t[0], t[1]));
    }
    if (LOW) D.trees = D.trees.filter((t, i) => i % 2 === 0);   // half the trees, each a little bigger (below)
    if (D.trees.length) {
      const variants = [crownGeometry(1), crownGeometry(6), crownGeometry(8), crownGeometry(2, true)];
      const leafMat = LOW ? new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }) : new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: false });
      const barkMat = mat(0x4c3b2f, 'concrete');
      variants.forEach((crownGeo, vi) => {
        const list = vi === 3 ? D.trees.filter((t) => t[4]) : D.trees.filter((t, i) => !t[4] && i % 3 === vi); if (!list.length) return;
        const crowns = new T.InstancedMesh(crownGeo, leafMat, list.length);
        const trunks = new T.InstancedMesh(new T.CylinderGeometry(0.16, 0.3, 1, LOW ? 5 : 7, 1, LOW), barkMat, list.length);
        const dm = new T.Object3D(), c = new T.Color();
        list.forEach(([x, y, s, k], i) => {
          const j = hash(x, y, 3), sz = s * (0.7 + hash(y, x, 11) * 0.7), r = (LOW ? 4.0 : 3.3) * sz, h = 3.2 * sz * (0.8 + hash(x, 13, y) * 0.5);
          dm.position.copy(VG(x, y, h + r * 0.55)); dm.rotation.set(0, j * 6.28, 0); dm.scale.set(r * (0.9 + j * 0.25), r * (0.85 + hash(y, x, 5) * 0.3), r * (0.9 + hash(x, 2, y) * 0.25)); dm.updateMatrix(); crowns.setMatrixAt(i, dm.matrix);
          c.copy(greens[(k + Math.floor(j * 9)) % 9]).offsetHSL((j - 0.5) * 0.04, (hash(y, 1, x) - 0.5) * 0.12, (hash(x, y, 9) - 0.5) * 0.08); crowns.setColorAt(i, c);
          dm.position.copy(VG(x, y, h / 2 + 0.3)); dm.rotation.set(0, 0, 0); dm.scale.set(sz, h + 0.6, sz); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
        });
        crowns.userData.tree = true; trunks.userData.tree = true; group.add(trunks, crowns);
      });
    }
    if (D.palms.length) {
      // a coconut palm crown: long arching fronds, each a curved strip of leaflets
      const fronds = [];
      for (let k = 0; k < 13; k++) {
        const pos = [], seg = 8, len = 4.4 + (k % 3) * 0.5, droop = 1.1 + (k % 2) * 0.5;
        const pt = (t) => [0, Math.sin(t * Math.PI * 0.55) * 1.3 - t * t * droop, t * len];
        for (let i = 0; i < seg; i++) {
          const t0 = i / seg, t1 = (i + 1) / seg, w0 = 0.9 * Math.sin(Math.PI * Math.min(1, t0 + 0.08)), w1 = 0.9 * Math.sin(Math.PI * Math.min(1, t1 + 0.08));
          const [x0, y0, z0] = pt(t0), [x1, y1, z1] = pt(t1);
          // two leaflet blades, slightly V-shaped
          pos.push(x0, y0, z0, x0 + w0, y0 - 0.25, z0 + 0.2, x1, y1, z1);
          pos.push(x0, y0, z0, x1, y1, z1, x0 - w0, y0 - 0.25, z0 + 0.2);
          pos.push(x1, y1, z1, x0 + w0, y0 - 0.25, z0 + 0.2, x1 + w1, y1 - 0.25, z1 + 0.2);
          pos.push(x1, y1, z1, x1 - w1, y1 - 0.25, z1 + 0.2, x0 - w0, y0 - 0.25, z0 + 0.2);
        }
        const f = new T.BufferGeometry(); f.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); f.computeVertexNormals();
        f.rotateY(k / 13 * Math.PI * 2 + (k % 2) * 0.2);
        const n = f.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const v = 0.75 + 0.25 * hash(k, i % 6, 2); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
        f.setAttribute('color', new T.BufferAttribute(col, 3));
        fronds.push(f);
      }
      const crownGeo = mergeGeos(fronds);
      const crowns = new T.InstancedMesh(crownGeo, new T.MeshStandardMaterial({ color: 0x5e6a36, vertexColors: true, side: T.DoubleSide, roughness: 0.8 }), D.palms.length);
      const trunkGeo = new T.CylinderGeometry(0.17, 0.27, 1, 8, 6); trunkGeo.translate(0, 0.5, 0);
      { const p = trunkGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 2.4) * 0.06 * y); } trunkGeo.computeVertexNormals(); }
      const trunks = new T.InstancedMesh(trunkGeo, mat(0x7d7262, 'laterite'), D.palms.length);
      const dm = new T.Object3D();
      D.palms.forEach(([x, y, s], i) => {
        const h = 9 * s * (0.85 + hash(x, y, 4) * 0.35);
        const lean = (hash(y, x, 6) - 0.5) * 0.12;
        dm.position.copy(VG(x, y, 0)); dm.rotation.set(lean, hash(x, y, 1) * 6.28, 0); dm.scale.set(s, h, s); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
        const top = new T.Vector3(0, h, 0).applyEuler(new T.Euler(lean, hash(x, y, 1) * 6.28, 0));
        dm.position.copy(VG(x, y, 0).add(top)); dm.rotation.set(0, (x + y) % 6.28, 0); dm.scale.set(s, s, s); dm.updateMatrix(); crowns.setMatrixAt(i, dm.matrix);
      });
      crowns.userData.tree = true; trunks.userData.tree = true; group.add(trunks, crowns);
    }

    // ---- sky: a soft gradient dome, hazy near the horizon like a humid coastal afternoon ----
    const skyGeo = new T.SphereGeometry(1700, 32, 16);
    const sky = new T.Mesh(skyGeo, new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new T.Color(0x75b8e9) }, mid: { value: new T.Color(0xb4dcf3) }, bottom: { value: new T.Color(0xe8f3f8) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*1.6,0.0,1.0), 0.8)) : bottom; c = mix(bottom, c, smoothstep(-0.02, 0.12, h)); gl_FragColor = vec4(c,1.0); }',
    }));
    sky.position.copy(V(ccx, ccy, 0)); sky.renderOrder = -10; sky.userData.sky = true; sky.frustumCulled = false; group.add(sky);

    // ---- light: warm low sun from the south-west, soft shadows rendered once ----
    const key = new T.DirectionalLight(0xffe9cf, 2.0);   // warm tropical sun (graded against campus photographs)
    const mid = V(ccx, ccy, 0);
    key.position.copy(mid.clone().add(new T.Vector3(-160, 260, 180))); key.target.position.copy(mid);
    key.castShadow = true; key.shadow.mapSize.set(LOW ? 2048 : 4096, LOW ? 2048 : 4096); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.6;
    const sc = key.shadow.camera, half = R * 0.75; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 20; sc.far = 900;
    group.add(key, key.target);
    group.userData.key = key;
    group.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && !o.userData.sky) { o.receiveShadow = true; o.castShadow = !o.userData.ground; } });

    // height of the ground surface at a point (lawns, courts and plazas are laid in thin raised layers)
    const inP = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const groundZ = (x, y) => {
      let z = H(x, y) + 0.06;
      D.grounds.forEach((g2) => { if (/amphitheatre|monument/.test(g2.type) || (TER && !LEVEL_G.test(g2.type))) return; if (inP(x, y, g2.poly)) z = Math.max(z, (Number.isFinite(g2.base) ? g2.base : H(x, y)) + (TER ? 0.05 + (order[g2.type] ?? 1) * 0.04 : 0.12 + (order[g2.type] ?? 1) * 0.22)); });
      return z;
    };
    // ground level of a building's pad (used to sit a block's floor plan on its own ground)
    const baseOf = (osmId) => { const b = D.buildings.find((x) => x.id === osmId); return b && Number.isFinite(b.base) ? b.base : 0; };
    return { group, labels, pickables, center: [ccx, ccy], radius: R, sky, groundZ, heightAt: H, baseOf, statue: (() => { const g = D.grounds.find((q) => q.type === 'architectural_monument'); return g ? statuePos(g) : null; })() };
  }

  window.Outdoor = { build };
})();
