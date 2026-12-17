/* Building navigator – 3D view + UI. Map data: data/hospital.js or data/block3.js, routing: js/graph.js
   Works for any building in the block3.js format; branding, colours and floor names come from the data file. */
(function () {
  const B = window.BUILDING || window.BLOCK3, NG = window.NavGraph;
  const BR = B.brand || {};
  const g = NG.build(B);
  const H = B.FLOOR_HEIGHT;
  const $ = (id) => document.getElementById(id);
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  // ---------- branding from the data file ----------
  if (BR.title) {
    document.title = BR.title;
    const eb = document.querySelector('.panel-head .eyebrow'), h1 = document.querySelector('.panel-head h1');
    if (eb) eb.textContent = BR.eyebrow || ''; if (h1) h1.textContent = BR.title;
  }

  // ---------- places / search ----------
  const places = g.places.filter((p) => !/^(L\d)@/.test(p.id) || true);
  const byId = new Map(places.map((p) => [p.id, p]));
  let urlAlias = () => null;
  const urlId = (id) => (urlAlias(id)) || id.replace('@', '-at-');
  const slug = (s) => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/\bentrance\b/, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const aliasOf = {}, byAlias = {};
  B.floors.forEach((F) => F.rooms.forEach((r) => { [r.name, r.no].forEach((n) => { if (/^\d[0-9UM]\d{2}$/.test(n || '') && !byAlias[n.toLowerCase()]) byAlias[n.toLowerCase()] = r.id; }); if (!r.landmark) return; const s = slug(r.name); if (s && !byAlias[s]) { byAlias[s] = r.id; aliasOf[r.id] = s; } }));
  [['bank', 'PNB-ENT'], ['atm', 'CANARA-ENT'], ['ab-iii', 'G-LOBBY'], ['ab3', 'G-LOBBY'], ['amphitheatre', 'G-JOSARENA'], ['josarena', 'G-JOSARENA'], ['gate', 'G-MAINGATE'], ['ground', 'G-GROUND'], ['statue', 'G-STATUE']].forEach(([s, id]) => { if (!byAlias[s]) byAlias[s] = id; });
  urlAlias = (id) => aliasOf[id] || null;
  // QR codes printed from the first version of the site: the place id in the code -> the room with that door number today,
  // or else the room now at that door. Never reuse or drop an id that has been printed; add a line here instead.
  const PRINTED_QR = {
    "G-HW": "G-W1", "G-HE": "G-E1", "1-HW": "1-W1", "1-HE": "1-E1", "2-LIB": "2-E1", "2-CCC": "2-C3",
    "3-HW": "3-W1", "3-HE": "3-E1", "4-HW": "4-W1B", "4-HE": "4-E1", "4-T1": "4-C1", "4-T2": "4-C2",
    "4-T3": "4-C3", "4-T4": "4-C4", "4-T5": "4-C5", "4-T6": "4-C5", "5-HW": "5-W1", "5-HE": "5-E1",
    "5-T1": "5-C1", "5-T2": "5-C2", "5-T3": "5-C3", "5-T4": "5-C4", "5-T5": "5-C5", "5-T6": "5-C6",
    "6-HW": "6-W1", "6-CISCO": "6-E1", "6-IOT": "6-E2", "6-T1": "6-C1", "6-T2": "6-C2", "6-T3": "6-C3",
    "6-T4": "6-C4", "6-T5": "6-C5", "6-T6": "6-C6", "7-NW": "7-MEETING", "7-NE": "7-HR", "7-HW": "7-RESEARCH",
    "7-HE": "7-SPORTS", "7-T1": "7-C1", "7-T2": "7-C4", "7-T3": "7-C5", "7-T4": "7-C6", "7-T5": "7-RESEARCH",
    "7-T6": "7-COMPUTER", "STB-at-G": "G-EXIT-AB2", "food-court": "CANTEENMAIN-ENT", "stationery": "CANTEENMAIN-IN2"
  };
  const fromUrlId = (s) => byAlias[String(s).toLowerCase()] || byAlias[slug(String(s))] || PRINTED_QR[s] || s.replace('-at-', '@');
  const curFocus = () => { try { return state.focusBlock; } catch (e) { return null; } };
  const blkOf = (id) => id && B.blocks && B.blocks.find((b) => b.id === id);
  const floorLabel = (c, bid) => { const bk = blkOf(bid || curFocus()); return (bk && bk.floorNames && bk.floorNames[c]) || (B.floorNames && B.floorNames[c]) || (c === 'G' ? 'Ground floor' : `Floor ${c}`); };
  const floorShort = (c, bid) => { const bk = blkOf(bid || curFocus()); return (bk && bk.floorShort && bk.floorShort[c]) || (B.floorShort && B.floorShort[c]) || (c === 'G' ? 'G' : 'F' + c); };
  const floorRail = (c) => { const bk = blkOf(curFocus()); return (bk && bk.floorShort && bk.floorShort[c]) || c; };
  const floorWord = (c, bid) => { const bk = blkOf(bid); return (bk && bk.floorNames && bk.floorNames[c] && bk.floorNames[c].replace(/ Floor$/, '')) || (B.floorNames && B.floorNames[c]) || (c === 'G' ? 'Ground' : 'Floor ' + c); };
  const typeColor = {
    classroom: 0x8fb3d9, lab: 0x6cc4a1, hall: 0xb39ddb, office: 0xf2c879, library: 0xe39b7b,
    toilet: 0xb8c2cc, lobby: 0xd9dee4, stairs: 0x55606e, lift: 0x2f3a48,
  };
  const typeName = { classroom: 'Classroom', lab: 'Lab', hall: 'Hall', office: 'Office', library: 'Library', toilet: 'Toilet', stairs: 'Stairs', lift: 'Lift' };
  Object.entries(B.types || {}).forEach(([k, v]) => { typeColor[k] = v.color; typeName[k] = v.name; });
  // extra search words: department names + keywords in every language (typing "ಔಷಧ" or "heart" finds the room)
  const deptWords = (ids) => (ids || []).map((d) => { const D = B.departments && B.departments[d]; if (!D) return ''; return Object.values(D.names).join(' ') + ' ' + Object.values(D.keywords).map((a) => a.join(' ')).join(' '); }).join(' ');

  function search(q) {
    q = q.trim().toLowerCase();
    if (!q && B.blocks) {
      // nothing typed yet: offer every building and outdoor place on campus
      return places.filter((p) => p.landmark && !p.id.includes('~') && !p.id.includes('@') && !(state.from && state.from.id === p.id))
        .sort((x, y) => (x.block ? 0 : 1) - (y.block ? 0 : 1) || x.name.localeCompare(y.name));
    }
    const words = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const p of places) {
      if (p.id.includes('~')) continue;
      const hay = (p.hay || (p.hay = `${p.name} ${p.alt || ''} ${p.no} ${floorLabel(p.floor, p.block || '-')} ${p.floor} ${typeName[p.type] || ''} ${p.block ? blockShort(p.block) : ''} ${deptWords(p.dept)}`.toLowerCase()));
      if (words.every((w) => hay.includes(w) || (w === p.floor.toLowerCase()))) {
        let s = 0;
        if (p.no && p.no.toLowerCase() === q) s -= 100;
        if (p.name.toLowerCase().startsWith(q)) s -= 10;
        if (p.landmark) s += 2;
        scored.push([s + p.fi * 0.01, p]);
      }
    }
    return scored.sort((a, b) => a[0] - b[0]).slice(0, 40).map((x) => x[1]);
  }
  const blockShort = (id) => { const b = (B.blocks || []).find((x) => x.id === id); return b ? b.short : ''; };
  const display = (p) => `${p.no ? p.no + ' · ' : ''}${p.name} · ${p.block ? blockShort(p.block) + ' · ' : ''}${floorWord(p.floor, p.block)}`;

  // ---------- state ----------
  // Walking pace used for every time estimate (route summary and Live View), and the step length the
  // person set in the walking card (js/tracking.js keeps it in localStorage) for the step estimate.
  const WALK_SPEED = 1.2;   // m/s
  const savedStride = () => { try { const v = JSON.parse(localStorage.getItem('nav.stride')); return v >= 0.4 && v <= 1.1 ? v : 0.7; } catch (e) { return 0.7; } };
  const state = { from: null, to: null, floor: 'G', all: false, outside: true, res: null, steps: [], activeStep: -1, focusBlock: null, focusPoint: null, autoStart: true };
  const blockById = (id) => (B.blocks || []).find((b) => b.id === id);
  function showIndoorStart(place, node) {
    if (!B.blocks || !place || !node) return false;
    const blockId = place.block || (node.ref && node.ref.block) || (node.zone && node.zone !== 'walkway' ? node.zone : null);
    const block = blockById(blockId);
    if (!block || !block.indoor) return false;
    state.floor = node.floor;
    state.all = false;
    state.outside = false;
    state.focusBlock = block.id;
    state.focusPoint = [node.x, node.y];
    return true;
  }
  function spansCampusRoute() {
    if (!B.blocks || !state.res) return false;
    const zones = new Set();
    let hasWalkway = false;
    state.res.path.forEach((n) => {
      const zone = n.zone || (n.ref && n.ref.block);
      if (zone) zones.add(zone);
      if (n.zone === 'walkway') hasWalkway = true;
    });
    return hasWalkway || zones.size > 1;
  }

  // ---------- three.js scene ----------
  const mapEl = $('map'), labelsEl = $('labels');
  // Phones have very dense screens but small GPUs: cap the resolution there and skip multisampling (the main cost
  // of "hanging" maps). Desktops keep full sharpness.
  const COARSE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
  const BASE_PR = Math.min(COARSE ? 1.5 : 2, window.devicePixelRatio || 1);
  const renderer = new THREE.WebGLRenderer({
    antialias: !matchMedia('(prefers-reduced-motion: reduce)').matches && !(COARSE && (window.devicePixelRatio || 1) >= 2),
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(BASE_PR);
  mapEl.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  const FRONT_MIN_POLAR = Math.PI * 0.06, FRONT_MAX_POLAR = Math.PI * 0.48, TOP_POLAR = 0.0001;
  let cameraViewMode = 'front';
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  // Like a normal map: one finger / left mouse drags the map across the campus, pinch / wheel zooms, two fingers
  // twisting or right mouse turns it. (The old setup used one finger to spin the view around a fixed point.)
  controls.screenSpacePanning = false;          // slide over the ground, not up into the sky
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };   // as before: drag to spin, right-drag (or Shift+drag) to slide
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };   // one finger spins, two fingers pinch-zoom + slide   // twisting two fingers turns the map (below)
  controls.zoomSpeed = 1.3; controls.panSpeed = 1.2; controls.rotateSpeed = 0.7;
  controls.enableZoom = false;   // zooming is done below, towards the point you are pointing at
  controls.minPolarAngle = FRONT_MIN_POLAR; controls.maxPolarAngle = FRONT_MAX_POLAR; controls.minDistance = 8; controls.maxDistance = Math.max(260, ((B.view && B.view.allDist) || 0) * 1.9);
  if (window.SJEC_OUTDOOR && (!B.blocks || B.outdoorScene)) controls.maxDistance = 900;   // room to see the whole campus
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.85); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-40, 80, 60); scene.add(sun);

  // building coords (x east, y north) -> three (X, Y up, Z south)
  const CX = (B.center || [28.75, 20])[0], CY = (B.center || [28.75, 20])[1];
  // the whole SJEC campus around the block (single-building pages only)
  const OD = (window.SJEC_OUTDOOR && window.Outdoor && (!B.blocks || B.outdoorScene)) ? window.SJEC_OUTDOOR : null;
  const CAMPUS_OD = !!(OD && B.blocks);   // whole-campus navigation drawn over the real campus
  let OUT = null;
  function removeOutdoorSky() {
    if (!OUT || !OUT.sky) return;
    const sky = OUT.sky;
    if (sky.parent) sky.parent.remove(sky);
    sky.geometry.dispose();
    (Array.isArray(sky.material) ? sky.material : [sky.material]).forEach((material) => material.dispose());
    OUT.sky = null;
  }
  const gap = () => (state.all ? H * 2.4 : H);
  const V = (x, y, fi, up = 0) => new THREE.Vector3(x - CX, fi * gap() + up, -(y - CY));

  const floorGroups = [];
  const mats = []; // [{mat, base, fi, kind}]
  function mat(color, opacity, fi, kind, block) {
    const m = new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: opacity > 0.9 });
    mats.push({ m, base: opacity, fi, kind, block: block === undefined ? '*' : block }); return m;
  }
  function lineMat(color, fi, block) {
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    mats.push({ m, base: 0.9, fi, kind: 'line', block: block === undefined ? '*' : block }); return m;
  }

  function buildFloors() {
    // blocks drawn with detailed cutaway interiors (block.interior in the data) while the rest keep the block view
    const INT = !B.blocks || B.interior !== false ? null : new Set(B.blocks.filter((bk) => bk.indoor && bk.interior).map((bk) => bk.id));
    const inInt = (o) => !!(INT && INT.size && INT.has(o.block));
    const ink = new THREE.Color(css('--ink') || '#17233a');
    const slabColor = new THREE.Color(document.documentElement.dataset.theme === 'dark' || matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light' ? 0x223047 : 0xffffff);
    B.floors.forEach((F, fi) => {
      const grp = new THREE.Group(); grp.userData.fi = fi; floorGroups.push(grp); scene.add(grp);
      // slab: one per building outline on this floor (campus) or the single outline
      const outlines = B.blocks ? B.blocks.filter((bk) => bk.floors.indexOf(F.code) >= 0).map((bk) => [(bk.floorOutlines && bk.floorOutlines[F.code]) || bk.outline, bk.id]) : [[B.outline, undefined]];
      outlines.forEach(([ol, bid]) => {
        const shape = new THREE.Shape(ol.map(([x, y]) => new THREE.Vector2(x - CX, y - CY)));
        const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false }), mat(B.blocks && window.Interior && (B.interior !== false || (INT && INT.has(bid))) ? 0xe8dfd1 : slabColor, 1, fi, 'slab', bid));
        slab.rotation.x = -Math.PI / 2; slab.position.y = -0.25; grp.add(slab);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), lineMat(ink, fi, bid));
        edge.rotation.x = -Math.PI / 2; edge.position.y = -0.25; grp.add(edge);
      });
      // campus: covered walkways on the ground floor
      if (B.walkways && F.code === 'G') {
        B.walkways.forEach(([a, b]) => {
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) return;
          const path = new THREE.Mesh(new THREE.BoxGeometry(L + 3, 0.12, 3.2), mat(0xcfd6dc, 0.95, fi, 'room', null));
          path.position.set((a[0] + b[0]) / 2 - CX, -0.06, -((a[1] + b[1]) / 2 - CY));
          path.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); grp.add(path);
        });
      }
      // detailed cutaway interiors and provisional furnishings for campus data
      if (window.Interior && B.blocks && B.interior !== false) {
        window.Interior.buildFloor({
          B, F, fi, grp, mat, CX, CY, typeColor,
          registerMaterial: (m, floor, kind, block) => { mats.push({ m, base: 1, fi: floor, kind, block }); },
        });
        return;
      }
      if (window.Interior && INT && INT.size) {
        window.Interior.buildFloor({
          B: Object.assign({}, B, { connectors: B.connectors.filter(inInt) }), F: Object.assign({}, F, { rooms: F.rooms.filter(inInt) }), fi, grp, mat, CX, CY, typeColor,
          registerMaterial: (m, floor, kind, block) => { mats.push({ m, base: 1, fi: floor, kind, block }); },
        });
      }
      // rooms modelled from photos of the real building (js/room-models.js)
      const RM = B.blocks && window.RoomModels;
      if (RM) {
        F.rooms.forEach((rm) => { if (!rm.look) rm.look = RM.lookFor(rm) || undefined; });   // AB-I, AB-II and Admin: furnished by room type
        const ctx = { fi, grp, mat, CX, CY, H, registerMaterial: (m, base, floor, kind, block) => { mats.push({ m, base, fi: floor, kind, block }); } };
        (F.finish || []).forEach((item) => RM.drawFinish(item, ctx));
        F.rooms.filter((rm) => RM.has(rm) && !inInt(rm)).forEach((rm) => RM.drawRoom(rm, ctx));
      }
      // rooms as low blocks
      const flat = new Set(B.flatTypes || ['lobby']);
      const blocks = F.rooms.filter((rm) => (!RM || !RM.has(rm)) && !inInt(rm)).map((rm) => ({ rects: [rm.rect, ...(rm.extra || [])], type: rm.type, id: rm.id, block: B.blocks ? (rm.block || '-') : undefined }))
        .concat(B.connectors.filter((c) => (!c.floors || c.floors.indexOf(F.code) >= 0) && !inInt(c)).map((c) => ({ rects: [c.rect], type: c.kind, id: `${c.id}@${F.code}`, block: B.blocks ? (c.block || '-') : undefined })));
      blocks.forEach((b) => {
        b.rects.forEach(([x, y, w, h]) => {
          const hgt = flat.has(b.type) ? 0.05 : b.type === 'stairs' || b.type === 'lift' ? 1.6 : 1.1;
          const geo = new THREE.BoxGeometry(w - 0.3, hgt, h - 0.3);
          const mesh = new THREE.Mesh(geo, mat(typeColor[b.type] || 0xcccccc, flat.has(b.type) ? 0.6 : 0.82, fi, 'room', b.block));
          mesh.position.set(x + w / 2 - CX, hgt / 2, -(y + h / 2 - CY));
          mesh.userData.placeId = b.id; grp.add(mesh);
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(ink, fi, b.block));
          e.position.copy(mesh.position); grp.add(e);
        });
      });
    });
  }
  buildFloors();

  // ---------- outside view: the block as it looks from the road ----------
  // SJEC academic blocks: khaki-olive walls, cream floor bands, dark glass (some red curtains),
  // a curved entrance canopy with the block's name board.
  const SJEC = Object.assign({ wall: 0xb4ac83, band: 0xd8d1ad, roof: 0x9d9671, glass: 0x34444c, curtain: 0x8e3a3a, frame: 0xe7e1c6, sign: 0x9fd3d8, signBack: 0x174f56, ground: 0xb7bfa9 }, BR.colors || {});
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const shell = new THREE.Group(); shell.visible = false; scene.add(shell);
  function signTexture(lines, w, h, bg, fg) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = h * 0.05; x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      x.font = `${ln.weight || 800} ${ln.size}px Archivo, "Helvetica Neue", Arial, sans-serif`;
      x.fillText(ln.text, w / 2, h * ln.y);
    });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  // campus: an aerial "model" of the hospital - lawns, trees, roads, roundabout, parking, gate and the buildings
  function buildCampusShell() {
    const P = (x, y, z) => new THREE.Vector3(x - CX, z, -(y - CY));
    const M = {};
    const lam = (c) => (M[c] = M[c] || new THREE.MeshLambertMaterial({ color: c }));
    const box = (w, h, d, color, x, y, z, rotY = 0, matOverride) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matOverride || lam(color));
      m.position.copy(P(x, y, z)); m.rotation.y = rotY; shell.add(m); return m;
    };
    const flat = (x0, y0, x1, y1, color, z = 0.02) => { const m = box(x1 - x0, 0.06, y1 - y0, color, (x0 + x1) / 2, (y0 + y1) / 2, z); m.userData.ground = true; return m; };
    const ASPH = 0xb9bec4, WALK = 0xdcd4c6, GRASS = 0xb7cf9f, HEDGE = 0x86ad70, LINE = 0xffffff, PLATE = 0xe7e4dd;
    const gi = Math.max(0, B.floors.findIndex((f) => f.code === 'G'));
    const gate = B.floors[gi].rooms.find((r) => r.type === 'gate');
    const GX = gate ? gate.rect[0] + gate.rect[2] / 2 : CX, GY = gate ? gate.rect[1] + gate.rect[3] : 0;
    const mainB = B.blocks.find((b) => b.redCross) || B.blocks[B.blocks.length - 1];
    const [mx0, my0, mw] = mainB.rect;
    const RX = mx0 + mw / 2, RY = (GY + my0) / 2 + 2;   // roundabout between the gate and the main entrance

    // ground: lawn + main road outside the gate
    const roadY = GY - 16;
    let px0 = 1e9, px1 = -1e9, py1 = -1e9;
    B.blocks.forEach((bk) => { px0 = Math.min(px0, bk.rect[0]); px1 = Math.max(px1, bk.rect[0] + bk.rect[2]); py1 = Math.max(py1, bk.rect[1] + bk.rect[3]); });
    const PL = { x0: px0 - 48, x1: px1 + 48, y0: roadY - 16, y1: py1 + 40 };
    {
      // rounded base plate, like an architect's presentation model on a table
      const r = 8, w = PL.x1 - PL.x0, h = PL.y1 - PL.y0, sh = new THREE.Shape();
      sh.moveTo(r, 0); sh.lineTo(w - r, 0); sh.quadraticCurveTo(w, 0, w, r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
      sh.lineTo(r, h); sh.quadraticCurveTo(0, h, 0, h - r); sh.lineTo(0, r); sh.quadraticCurveTo(0, 0, r, 0);
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 2.2, bevelEnabled: true, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 2 }), lam(PLATE));
      plate.rotation.x = -Math.PI / 2; plate.position.set(PL.x0 - CX, -3.1, -(PL.y0 - CY)); plate.userData.ground = true; shell.add(plate);
    }
    flat(PL.x0 + 2, roadY - 5, PL.x1 - 2, roadY + 5, ASPH, -0.22);
    for (let x = PL.x0 + 6; x < PL.x1 - 6; x += 8) flat(x, roadY - 0.15, x + 4, roadY + 0.15, LINE, -0.17);
    flat(PL.x0 + 2, roadY + 5, PL.x1 - 2, roadY + 8, WALK, -0.21); flat(PL.x0 + 2, roadY - 8, PL.x1 - 2, roadY - 5, WALK, -0.21);

    // campus bounds (all blocks + outdoor places), boundary hedge with the gate opening
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    B.floors.forEach((F) => F.rooms.forEach((rm) => { const [x, y, w, h] = rm.rect; bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x + w); by1 = Math.max(by1, y + h); }));
    bx0 -= 16; bx1 += 16; by1 += 14; by0 = GY - 4;
    flat(bx0, by0, bx1, by1, GRASS, -0.24);
    const hedge = (x0, y0, x1, y1) => box(Math.max(0.8, x1 - x0), 0.9, Math.max(0.8, y1 - y0), HEDGE, (x0 + x1) / 2, (y0 + y1) / 2, 0.15);
    // low hedges around the campus
    hedge(bx0, by0, GX - 9, by0 + 0.8); hedge(GX + 9, by0, bx1, by0 + 0.8); hedge(bx0, by1 - 0.8, bx1, by1); hedge(bx0, by0, bx0 + 0.8, by1); hedge(bx1 - 0.8, by0, bx1, by1);

    // internal roads: gate -> roundabout -> main entrance, ring road, branches
    flat(GX - 5, by0, GX + 5, RY - 10, ASPH);
    flat(RX - 9, RY + 9, RX + 9, my0 - 0.5, ASPH);
    flat(bx0 + 3, RY - 3, RX - 10, RY + 3, ASPH); flat(RX + 10, RY - 3, bx1 - 3, RY + 3, ASPH);
    flat(bx0 + 3, RY - 3, bx0 + 9, by1 - 3, ASPH); flat(bx1 - 9, RY - 3, bx1 - 3, by1 - 3, ASPH); flat(bx0 + 3, by1 - 9, bx1 - 3, by1 - 3, ASPH);
    for (let y = by0 + 2; y < RY - 12; y += 6) flat(GX - 0.12, y, GX + 0.12, y + 3, LINE, 0.06);
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.5, 12, 48), lam(ASPH)); ring.rotation.x = -Math.PI / 2; ring.position.copy(P(RX, RY, 0.05)); shell.add(ring);
    const garden = new THREE.Mesh(new THREE.CircleGeometry(7.5, 40), lam(0xb5cf9c)); garden.rotation.x = -Math.PI / 2; garden.position.copy(P(RX, RY, 0.07)); shell.add(garden);
    // zebra crossings where the walkways cross the roads
    (B.walkways || []).forEach(([a, b]) => {
      const horiz = Math.abs(a[1] - b[1]) < 0.01;
      if (horiz && a[1] > by0 && a[1] < RY - 10 && Math.min(a[0], b[0]) < GX && Math.max(a[0], b[0]) > GX) for (let k = -4; k <= 4; k += 1.2) flat(GX + k - 0.3, a[1] - 1.5, GX + k + 0.3, a[1] + 1.5, LINE, 0.07);
    });

    // trees (instanced): avoid buildings, roads, parking and paths
    const keepOut = [];
    B.blocks.forEach((bk) => { const [x, y, w, h] = bk.rect; keepOut.push([x - 4, y - 4, x + w + 4, y + h + 4]); });
    B.floors[gi].rooms.filter((r) => !r.block).forEach((r) => { const [x, y, w, h] = r.rect; keepOut.push([x - 3, y - 3, x + w + 3, y + h + 3]); });
    keepOut.push([GX - 8, by0 - 2, GX + 8, RY], [RX - 14, RY - 14, RX + 14, my0], [bx0 + 1, RY - 5, bx1 - 1, RY + 5], [bx0 + 1, RY - 5, bx0 + 11, by1], [bx1 - 11, RY - 5, bx1, by1], [bx0, by1 - 11, bx1, by1 + 1]);
    (B.walkways || []).forEach(([a, b]) => keepOut.push([Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3]));
    const blocked = (x, y) => keepOut.some(([a, b2, c, d]) => x > a && x < c && y > b2 && y < d) || (y > roadY - 9 && y < roadY + 9);
    let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const spots = [];
    for (let x = PL.x0 + 5; x < PL.x1 - 5; x += 8) for (let y = PL.y0 + 5; y < PL.y1 - 5; y += 8) {
      const px = x + (rnd() - 0.5) * 5, py = y + (rnd() - 0.5) * 5;
      const inside = px > bx0 && px < bx1 && py > by0 && py < by1;
      if (blocked(px, py)) continue;
      if (inside ? rnd() < 0.16 : rnd() < 0.3) spots.push([px, py, 0.75 + rnd() * 0.5]);
    }
    for (let x = PL.x0 + 6; x < PL.x1 - 6; x += 10) { spots.push([x, roadY + 11, 0.9]); spots.push([x + 5, roadY - 11, 0.9]); }
    const trunkG = new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6), crownG = new THREE.IcosahedronGeometry(1.9, 0);
    const trunks = new THREE.InstancedMesh(trunkG, lam(0xa58d72), spots.length);
    const crownsA = new THREE.InstancedMesh(crownG, lam(0x93b97b), spots.length), crownsB = new THREE.InstancedMesh(crownG, lam(0x7ba868), spots.length);
    const dm = new THREE.Object3D(); let na = 0, nb = 0;
    spots.forEach(([x, y, k], i) => {
      dm.position.copy(P(x, y, 1.1 * k)); dm.scale.set(k, k, k); dm.rotation.set(0, 0, 0); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
      dm.position.copy(P(x, y, 3.4 * k)); dm.scale.set(k, k * 0.9, k); dm.updateMatrix();
      if (i % 3) crownsA.setMatrixAt(na++, dm.matrix); else crownsB.setMatrixAt(nb++, dm.matrix);
    });
    crownsA.count = na; crownsB.count = nb; shell.add(trunks, crownsA, crownsB);
    // flowers in the roundabout + shrubs
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 6, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }), 70);
    const fc = [0xe0559a, 0xd94a3d, 0xf2c14e, 0xffffff], col = new THREE.Color();
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2, r = i % 2 ? 5.6 : 3.4;
      dm.position.copy(P(RX + Math.cos(a) * r, RY + Math.sin(a) * r, 0.4)); dm.scale.set(1, 1, 1); dm.updateMatrix(); fl.setMatrixAt(i, dm.matrix); fl.setColorAt(i, col.set(fc[i % 4]));
    }
    shell.add(fl);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4, 10), lam(0x7ba868)); cone.position.copy(P(RX, RY, 2)); shell.add(cone);

    // buildings
    const winGlass = lam(0x7fa3b8), WALLC = 0xf1efea, BANDC = 0xd9d6ce;
    B.blocks.forEach((bk) => {
      const [x0, y0, w, d] = bk.rect;
      const above = bk.floors.filter((c) => B.floors.findIndex((f) => f.code === c) >= gi).length;
      const TOP = above * H;
      box(w, TOP, d, WALLC, x0 + w / 2, y0 + d / 2, TOP / 2).userData.block = bk.id;
      // window ribbons on every floor, split by white piers
      for (let f = 0; f < above; f++) {
        const z = f * H + 1.9;
        [[x0 + w / 2, y0 - 0.06, w - 1.2, 0.12], [x0 + w / 2, y0 + d + 0.06, w - 1.2, 0.12], [x0 - 0.06, y0 + d / 2, 0.12, d - 1.2], [x0 + w + 0.06, y0 + d / 2, 0.12, d - 1.2]].forEach(([cx, cy, ww, dd]) => box(ww, 1.5, dd, 0, cx, cy, z, 0, winGlass));
        box(w + 0.3, 0.35, d + 0.3, BANDC, x0 + w / 2, y0 + d / 2, (f + 1) * H - 0.15);
      }
      for (let px = x0 + 4; px < x0 + w - 1; px += 4) { box(0.5, TOP, 0.4, WALLC, px, y0 - 0.12, TOP / 2); box(0.5, TOP, 0.4, WALLC, px, y0 + d + 0.12, TOP / 2); }
      for (let py = y0 + 4; py < y0 + d - 1; py += 4) { box(0.4, TOP, 0.5, WALLC, x0 - 0.12, py, TOP / 2); box(0.4, TOP, 0.5, WALLC, x0 + w + 0.12, py, TOP / 2); }
      // roof: parapet + rooftop units
      box(w - 0.6, 0.3, d - 0.6, 0xc9cbcc, x0 + w / 2, y0 + d / 2, TOP + 0.15);
      box(w, 0.9, 0.35, WALLC, x0 + w / 2, y0 + 0.17, TOP + 0.45); box(w, 0.9, 0.35, WALLC, x0 + w / 2, y0 + d - 0.17, TOP + 0.45);
      box(0.35, 0.9, d, WALLC, x0 + 0.17, y0 + d / 2, TOP + 0.45); box(0.35, 0.9, d, WALLC, x0 + w - 0.17, y0 + d / 2, TOP + 0.45);
      box(Math.min(10, w * 0.25), 2.4, Math.min(7, d * 0.3), 0xe6e6e3, x0 + w * 0.3, y0 + d * 0.62, TOP + 1.2);
      box(Math.min(6, w * 0.15), 1.6, Math.min(5, d * 0.22), 0xd2d4d5, x0 + w * 0.72, y0 + d * 0.4, TOP + 0.8);
      // entrance: glass atrium + canopy (and the red EMERGENCY sign on the main block)
      const ent = bk.entrance;
      if (ent === 'south') {
        const aw = Math.min(18, w * 0.25);
        box(aw, TOP + 1.2, 2.2, 0, x0 + w / 2, y0 - 0.9, (TOP + 1.2) / 2, 0, lam(0x86b3c8));
        for (let k = -aw / 2; k <= aw / 2 + 0.01; k += aw / 6) box(0.18, TOP + 1.2, 2.3, WALLC, x0 + w / 2 + k, y0 - 0.9, (TOP + 1.2) / 2);
        for (let f = 1; f <= above; f++) box(aw, 0.2, 2.3, WALLC, x0 + w / 2, y0 - 0.9, f * H);
        box(aw + 6, 0.5, 6, WALLC, x0 + w / 2, y0 - 3, 4.2);
        [-1, 1].forEach((sgn) => box(0.5, 4.2, 0.5, WALLC, x0 + w / 2 + sgn * (aw / 2 + 2.5), y0 - 5.6, 2.1));
        if (bk.redCross) {
          const tex = signTexture([{ text: '✚  EMERGENCY', size: 92, y: 0.56 }], 1024, 180, '#d32f2f', '#ffffff');
          const sw = aw + 2;
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 180 / 1024), new THREE.MeshBasicMaterial({ map: tex }));
          sign.position.copy(P(x0 + w / 2, y0 - 6.05, 5.2)); shell.add(sign);
        }
      } else {
        const cx = ent === 'east' ? x0 + w + 2.2 : x0 - 2.2, cy = y0 + d / 2;
        box(3.2, TOP * 0.6, 10, 0, ent === 'east' ? x0 + w + 0.6 : x0 - 0.6, cy, TOP * 0.3, 0, lam(0x6f9db4));
        box(4.4, 0.4, 11, WALLC, cx, cy, 3.6);
      }
    });
    // covered walkways between the blocks (glass roof on slim posts); the gate path is the road
    (B.walkways || []).forEach(([a, b]) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) return;
      const vertical = Math.abs(a[0] - b[0]) < 0.01;
      if (vertical) return;
      const rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
      box(L, 0.22, 4, 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 3.6, rot, new THREE.MeshLambertMaterial({ color: 0xcfe3ec, transparent: true, opacity: 0.85 }));
      box(L, 0.1, 3.2, WALK, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05, rot);
      for (let i = 0, n = Math.floor(L / 5); i <= n; i++) {
        const t = n ? i / n : 0.5, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
        [-1.8, 1.8].forEach((o) => box(0.2, 3.6, 0.2, 0xb0bec5, px - Math.sin(rot) * o, py + Math.cos(rot) * o, 1.8));
      }
    });
    // footpath beside the entrance road
    flat(GX + 6, by0, GX + 9, RY - 10, WALK, 0.04); flat(GX - 9, by0, GX - 6, RY - 10, WALK, 0.04);

    // outdoor places: parking with cars, ambulance bay, gate with a glass canopy (shadows set up at the end)
    const carCols = [0xffffff, 0xc0c4c8, 0x2f3c4a, 0xb33a3a, 0x8aa1b5, 0xe8e8e8];
    B.floors[gi].rooms.filter((r) => !r.block).forEach((r) => {
      const [x, y, w, d] = r.rect;
      if (r.type === 'gate') {
        box(1.4, 6, 1.4, 0xe8e2d6, x + 0.7, y + d, 3); box(1.4, 6, 1.4, 0xe8e2d6, x + w - 0.7, y + d, 3);
        box(w + 6, 0.5, 6, 0, x + w / 2, y + d - 1, 6.2, 0, new THREE.MeshLambertMaterial({ color: 0xcfe3ec, transparent: true, opacity: 0.9 }));
        box(w + 6.4, 0.25, 6.4, WALLC, x + w / 2, y + d - 1, 6.55);
        [-1, 1].forEach((sgn) => { box(1.6, 2.4, 1.6, 0xd9d4c8, x + w / 2 + sgn * 3.5, y + d - 1, 1.2); });
        flat(x + w / 2 - 5, y + d - 4, x + w / 2 + 5, y + d + 2, ASPH, 0.03);
      } else if (r.dept && r.dept.indexOf('parking') >= 0) {
        flat(x, y, x + w, y + d, ASPH, 0.03);
        const cols = Math.floor(w / 2.8);
        for (let i = 0; i <= cols; i++) { flat(x + i * 2.8 - 0.06, y + 0.4, x + i * 2.8 + 0.06, y + 4.6, LINE, 0.07); flat(x + i * 2.8 - 0.06, y + d - 4.6, x + i * 2.8 + 0.06, y + d - 0.4, LINE, 0.07); }
        for (let i = 0; i < cols; i++) [[y + 2.5, i % 3 !== 1], [y + d - 2.5, i % 4 !== 2]].forEach(([cy, show]) => {
          if (!show) return;
          const cx = x + i * 2.8 + 1.4, c = carCols[(i * 7 + Math.round(cy)) % carCols.length];
          box(1.8, 0.8, 4, c, cx, cy, 0.55); box(1.6, 0.6, 2, 0x26323c, cx, cy, 1.2);
        });
      } else {
        flat(x, y, x + w, y + d, 0xb8bec3, 0.03);
        box(2.2, 2.3, 5.6, 0xffffff, x + w / 2, y + d / 2, 1.4); box(2.25, 0.35, 5.65, 0xd32f2f, x + w / 2, y + d / 2, 1.3);
      }
    });
    // soft shadows, rendered once (the model doesn't move)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    const key = new THREE.DirectionalLight(0xfff6ea, 0.75); shell.userData.key = key;
    key.position.set(-70, 140, 90); key.target.position.set(0, 0, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.4;
    const sc = key.shadow.camera; sc.left = -150; sc.right = 150; sc.top = 130; sc.bottom = -130; sc.near = 10; sc.far = 400;
    shell.add(key, key.target);
    shell.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.receiveShadow = true; o.castShadow = !o.userData.ground; } });
    renderer.shadowMap.needsUpdate = true;
  }

  function buildShell() {
    if (B.blocks && !OD) return buildCampusShell();
    if (CAMPUS_OD) {
      const blockOf = {}; B.blocks.forEach((bk) => { if (bk.osm) blockOf[bk.osm] = bk.id; });
      OUT = window.Outdoor.build(OD, { CX, CY, drawHost: true, blockOf });
      shell.add(OUT.group);
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
      scene.userData.fog = new THREE.Fog(new THREE.Color(0xdbeaf5), 300, 1350);
      // image-based light from the sky dome: soft, directional fill and faint reflections on glass, like real daylight
      let pm = null, ground = null;
      try {
        pm = new THREE.PMREMGenerator(renderer);
        const es = new THREE.Scene();
        es.add(OUT.sky);
        ground = new THREE.Mesh(new THREE.CircleGeometry(1600, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5c5a40 }));
        ground.position.y = -2; es.add(ground);
        scene.userData.env = pm.fromScene(es, 0.04).texture;
      } catch (e) {
        console.error('Unable to build the outdoor environment light.', e);
        scene.userData.env = null;
      } finally {
        if (ground) {
          if (ground.parent) ground.parent.remove(ground);
          ground.geometry.dispose(); ground.material.dispose();
        }
        if (pm) pm.dispose();
        removeOutdoorSky();
      }
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const N = B.floors.length, TOP = N * H;
    const outline = B.outline.map(([x, y]) => new THREE.Vector2(x - CX, y - CY));
    const shape = new THREE.Shape(outline);
    const prism = (depth, color, y0, scale = 1) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color }));
      m.rotation.x = -Math.PI / 2; m.position.y = y0; m.scale.set(scale, scale, 1); shell.add(m); return m;
    };
    // ground
    if (!OD) {
      const ground = new THREE.Mesh(new THREE.CircleGeometry(95, 56), new THREE.MeshLambertMaterial({ color: SJEC.ground }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.3; shell.add(ground);
    }
    // walls, floor bands, roof
    prism(TOP, SJEC.wall, 0);
    for (let f = 1; f <= N; f++) prism(0.45, SJEC.band, f * H - 0.45, 1.006);
    prism(0.9, SJEC.roof, TOP, 0.996);
    // windows on every wall longer than 3 m
    let area = 0;
    for (let i = 0; i < B.outline.length; i++) { const [x1, y1] = B.outline[i], [x2, y2] = B.outline[(i + 1) % B.outline.length]; area += x1 * y2 - x2 * y1; }
    const ccw = area > 0, spots = [];
    for (let i = 0; i < B.outline.length; i++) {
      const [x1, y1] = B.outline[i], [x2, y2] = B.outline[(i + 1) % B.outline.length];
      const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) continue;
      const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      const nx = ccw ? uy : -uy, ny = ccw ? -ux : ux; // outward normal
      const n = Math.max(1, Math.floor((L - 1) / 3.4));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n * L;
        spots.push({ x: x1 + ux * t + nx * 0.08, y: y1 + uy * t + ny * 0.08, nx, ny });
      }
    }
    const count = spots.length * N;
    const winGeo = new THREE.BoxGeometry(1.7, 1.6, 0.12), frameGeo = new THREE.BoxGeometry(2.0, 1.9, 0.08);
    const wins = new THREE.InstancedMesh(winGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), count);
    const frames = new THREE.InstancedMesh(frameGeo, new THREE.MeshLambertMaterial({ color: SJEC.frame }), count);
    const dummy = new THREE.Object3D(), glass = new THREE.Color(SJEC.glass), curtain = new THREE.Color(SJEC.curtain);
    let k = 0, seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let f = 0; f < N; f++) {
      spots.forEach((sp) => {
        const pos = new THREE.Vector3(sp.x - CX, f * H + 1.9, -(sp.y - CY));
        dummy.position.copy(pos); dummy.lookAt(pos.clone().add(new THREE.Vector3(sp.nx, 0, -sp.ny))); dummy.updateMatrix();
        frames.setMatrixAt(k, dummy.matrix);
        dummy.position.add(new THREE.Vector3(sp.nx * 0.05, 0, -sp.ny * 0.05)); dummy.updateMatrix();
        wins.setMatrixAt(k, dummy.matrix);
        wins.setColorAt(k, rnd() < 0.18 ? curtain : glass);
        k++;
      });
    }
    shell.add(frames, wins);
    // entrance canopy on the lobby side (west), like the real block
    const lobbyY = 14.8 - CY;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.7, 40, 1, false, Math.PI, Math.PI), new THREE.MeshLambertMaterial({ color: SJEC.band }));
    canopy.position.set(0 - CX, 3.6, -lobbyY); shell.add(canopy);
    [-3.2, 3.2].forEach((dz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 3.6, 16), new THREE.MeshLambertMaterial({ color: SJEC.band }));
      col.position.set(-3.8 - CX, 1.8, -lobbyY + dz); shell.add(col);
    });
    const smallSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshBasicMaterial({ map: signTexture([{ text: BR.canopy || 'ACADEMIC BLOCK III', size: 64, y: 0.55 }], 768, 140, hex(SJEC.sign), '#ffffff') }));
    smallSign.position.set(-5.25 - CX, 3.6, -lobbyY); smallSign.rotation.y = -Math.PI / 2; shell.add(smallSign);
    // name board on the roof above the entrance (west) side, facing the visitor
    const board = new THREE.Group();
    const boardTex = signTexture([
      { text: BR.signTop || 'SJEC', size: 120, y: 0.36 },
      { text: BR.signBottom || 'ACADEMIC BLOCK 3', size: 96, y: 0.72, weight: 700 },
    ], 1024, 300, BR.colors ? hex(SJEC.sign) : '#1f6f78', '#ffffff');
    const face = new THREE.Mesh(new THREE.PlaneGeometry(20, 5.9), new THREE.MeshBasicMaterial({ map: boardTex }));
    face.position.z = 0.16; board.add(face);
    const back = new THREE.Mesh(new THREE.BoxGeometry(20.4, 6.2, 0.3), new THREE.MeshLambertMaterial({ color: SJEC.signBack }));
    board.add(back);
    [-7, 7].forEach((dx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 0.4), new THREE.MeshLambertMaterial({ color: 0x55605f })); leg.position.set(dx, -4, -0.2); board.add(leg); });
    board.scale.set(0.8, 0.8, 0.8); board.rotation.y = -Math.PI / 2;
    board.position.set(4 - CX, TOP + 4.6, -(11 - CY)); shell.add(board);
    if (BR.redCross) {
      // hospital red cross on the west wall, above the entrance
      const cross = new THREE.Group(), red = new THREE.MeshBasicMaterial({ color: 0xd32f2f });
      cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 1.6), red), new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 5), red));
      cross.position.set(-0.35 - CX, TOP - 4, -(15.5 - CY)); shell.add(cross);
    }
    shell.children.forEach((o) => { o.userData.host = true; });
    if (OD) {
      // the rest of the campus, built from OpenStreetMap footprints, lined up with this block
      OUT = window.Outdoor.build(OD, { CX, CY });
      shell.add(OUT.group);
      removeOutdoorSky();
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
      shell.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.userData.host) { o.castShadow = true; o.receiveShadow = true; } });
      scene.userData.fog = new THREE.Fog(new THREE.Color(css('--paper') || '#eef1f3'), 520, 1300);
      renderer.shadowMap.needsUpdate = true;
    }
  }
  buildShell();

  // route objects
  const routeGroup = new THREE.Group(); scene.add(routeGroup);
  let routeArrows = [];
  let routeTrimActive = false, routeTrimCursor = null, routeTrimDirection = 1;
  let liveUserMarker = false;

  function clearRoute() {
    while (routeGroup.children.length) {
      const c = routeGroup.children[routeGroup.children.length - 1];
      routeGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
      else if (c.material) c.material.dispose();
    }
    routeArrows = [];
    routeGroup.userData.curve = null;
  }

  function drawRoute() {
    clearRoute();
    floorGroups.forEach((grp, fi) => { grp.position.y = fi * gap(); });
    if (!state.res || (state.outside && !CAMPUS_OD)) return;
    const big = state.outside && CAMPUS_OD ? (state.focusPoint ? 2.2 : 4.2) : 1;   // thicker line when seen from far above
    const routePath = state.res.path;
    const fullP = routePath.filter((n, i, a) => i === 0 || Math.hypot(n.x - a[i - 1].x, n.y - a[i - 1].y) > 0.01 || n.fi !== a[i - 1].fi);
    const visiblePath = routeTrimActive && routeTrimCursor && routeTrimCursor.path === routePath
      ? (routeTrimDirection === -1 ? NG.previousPath(routePath, routeTrimCursor) : NG.remainingPath(routePath, routeTrimCursor))
      : routePath;
    const P = visiblePath.filter((n, i, a) => i === 0 || Math.hypot(n.x - a[i - 1].x, n.y - a[i - 1].y) > 0.01 || n.fi !== a[i - 1].fi);
    const routeColor = new THREE.Color(0x29a8ff);
    const groundRoute = CAMPUS_OD && state.outside;   // outdoors the route is painted on the ground, like a path, not a pipe in the air
    const pts = P.map((n) => V(n.x, n.y, n.fi, groundRoute ? 0.32 : 0.9));
    const inside = CAMPUS_OD && !state.outside && !state.all && state.focusBlock;
    if (groundRoute) {
      const w = state.focusPoint ? 1.9 : 3.6, flat = [];
      for (let i = 1; i < pts.length; i++) if (pts[i - 1].distanceTo(pts[i]) > 0.01) flat.push([pts[i - 1], pts[i]]);
      const strip = (yUp, opts) => {
        const pos = [];
        flat.forEach(([a, b]) => {
          const d = new THREE.Vector3().subVectors(b, a); d.y = 0; d.normalize();
          const nx = -d.z * w / 2, nz = d.x * w / 2;
          const A1 = [a.x + nx, a.y + yUp, a.z + nz], A2 = [a.x - nx, a.y + yUp, a.z - nz], B1 = [b.x + nx, b.y + yUp, b.z + nz], B2 = [b.x - nx, b.y + yUp, b.z - nz];
          pos.push(...A1, ...B1, ...A2, ...A2, ...B1, ...B2);
          for (let k = 0; k < 12; k++) {   // round joint
            const t0 = k / 12 * Math.PI * 2, t1 = (k + 1) / 12 * Math.PI * 2;
            pos.push(b.x, b.y + yUp, b.z, b.x + Math.cos(t1) * w / 2, b.y + yUp, b.z + Math.sin(t1) * w / 2, b.x + Math.cos(t0) * w / 2, b.y + yUp, b.z + Math.sin(t0) * w / 2);
          }
        });
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const m = new THREE.MeshBasicMaterial(Object.assign({ color: routeColor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }, opts));
        const mesh = new THREE.Mesh(geo, m); routeGroup.add(mesh); return mesh;
      };
      strip(0, { transparent: true, opacity: 0.92, depthWrite: false }).renderOrder = 4;            // on the ground, hidden behind trees and buildings like a real path
    }
    const inBlk = (n) => (n.zone && n.zone === state.focusBlock) || (n.ref && n.ref.block === state.focusBlock);
    // outdoors: the route is painted on the ground like a path marking (it follows lawns, courts and plazas),
    // hidden where trees and buildings stand in front of it, with a faint see-through copy so it is never lost
    if (state.outside && CAMPUS_OD && OUT && OUT.groundZ) {
      const W = state.focusPoint ? 1.8 : 4.5;
      const flat = [];
      P.forEach((n, i) => {
        if (n.floor !== 'G') return;
        const prev = flat[flat.length - 1];
        if (prev && prev.brk !== (i - 1)) flat.push(null);   // a gap where the route went upstairs
        if (prev) {
          const L = Math.hypot(n.x - prev.x, n.y - prev.y), k = Math.max(1, Math.ceil(L / 2));
          for (let s = 1; s < k; s++) { const x = prev.x + (n.x - prev.x) * s / k, y = prev.y + (n.y - prev.y) * s / k; flat.push({ x, y, brk: i - 1 }); }
        }
        flat.push({ x: n.x, y: n.y, brk: i });
      });
      const runs = []; let run = [];
      flat.forEach((p) => { if (!p) { if (run.length > 1) runs.push(run); run = []; } else run.push(p); });
      if (run.length > 1) runs.push(run);
      const mkMat = (op, depth) => new THREE.MeshBasicMaterial({ color: routeColor, transparent: op < 1, opacity: op, depthTest: depth, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const solid = mkMat(0.95, true);
      runs.forEach((R) => {
        const pos = [], idx = [];
        R.forEach((p, i) => {
          const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)];
          let dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
          const nx = -dy * W / 2, ny = dx * W / 2, z = OUT.groundZ(p.x, p.y) + 0.12;
          pos.push(p.x + nx - CX, z, -(p.y + ny - CY), p.x - nx - CX, z, -(p.y - ny - CY));
          if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
        });
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
        const m2 = new THREE.Mesh(geo, solid); m2.renderOrder = 5; routeGroup.add(m2);
        // round joints at the bends
        R.forEach((p, i) => { if (i === 0 || i === R.length - 1) return; const u = R[i - 1], v = R[i + 1], c = ((p.x - u.x) * (v.x - p.x) + (p.y - u.y) * (v.y - p.y)) / ((Math.hypot(p.x - u.x, p.y - u.y) * Math.hypot(v.x - p.x, v.y - p.y)) || 1); if (c > 0.97) return; const d = new THREE.Mesh(new THREE.CircleGeometry(W / 2, 16).rotateX(-Math.PI / 2), solid); d.position.set(p.x - CX, OUT.groundZ(p.x, p.y) + 0.12, -(p.y - CY)); d.renderOrder = 5; routeGroup.add(d); });
      });
    }
    // per-segment tubes, coloured faint when off the focused floor
    for (let i = 1; i < pts.length; i++) {
      if (state.outside && CAMPUS_OD && OUT && OUT.groundZ && P[i - 1].floor === 'G' && P[i].floor === 'G') continue;   // painted on the ground above
      let a = pts[i - 1], b = pts[i];
      if (a.distanceTo(b) < 0.01) continue;
      const fiA = P[i - 1].fi, fiB = P[i].fi;
      const onFocus = state.all || (fiA === fidx(state.floor) && fiB === fiA) || (fiA !== fiB && (fiA === fidx(state.floor) || fiB === fidx(state.floor)));
      if (!onFocus && fiA === fiB) continue; // other floors' walking legs would clutter this floor
      if (!onFocus && fiA !== fiB) continue; // a lift or stair ride between two other floors floats in the air over the building
      if (fiA !== fiB && !state.all && B.blocks) {
        // Looking at one floor, a lift or staircase leg is only a short stub that points up or down; the full-height
        // pipe would run down the outside of the building and over its walls to the ground.
        const len = a.distanceTo(b), keep = 2.5;
        if (len > keep) { if (fiA === fidx(state.floor)) b = a.clone().lerp(b, keep / len); else a = b.clone().lerp(a, keep / len); }
      }
      if (inside && !inBlk(P[i - 1]) && !inBlk(P[i])) continue;   // the outdoor walk belongs to the campus view, not the floor plan
      if (groundRoute && P[i - 1].floor === 'G' && P[i].floor === 'G') continue;   // already painted on the ground
      const geo = new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, (onFocus ? 0.38 : 0.2) * big, 8, false);
      const m = new THREE.MeshBasicMaterial({ color: routeColor, transparent: !onFocus, opacity: onFocus ? 1 : 0.35, depthTest: onFocus && big === 1 });   // outdoors the route shows through trees
      const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 5; routeGroup.add(mesh);
      // joints
      const j = new THREE.Mesh(new THREE.SphereGeometry((onFocus ? 0.38 : 0.2) * big, 10, 8), m); j.position.copy(b); routeGroup.add(j);
    }
    // moving chevrons along the route
    const single = B.blocks && !state.all && !state.outside, f0 = fidx(state.floor);
    let cpts = pts;
    if (single) {
      // longest stretch of the route on the floor being shown
      let best = [], run = [];
      P.forEach((n, i) => { if (n.fi === f0 && (!inside || inBlk(n))) run.push(pts[i]); else { if (run.length > best.length) best = run; run = []; } });
      if (run.length > best.length) best = run;
      cpts = best.length >= 2 ? best : [];
    }
    const pathSegments = [];
    let total = 0;
    for (let i = 1; i < cpts.length; i++) {
      const a = cpts[i - 1], b = cpts[i], length = a.distanceTo(b);
      if (length <= 0.01) continue;
      pathSegments.push({ a, b, start: total, length, end: total + length });
      total += length;
    }
    const segmentAt = (distance) => {
      let low = 0, high = pathSegments.length - 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (distance <= pathSegments[mid].end) high = mid;
        else low = mid + 1;
      }
      return pathSegments[low];
    };
    const curve = {
      getLength: () => total,
      getPointAt(u, target) {
        if (!pathSegments.length) return target.set(0, 0, 0);
        const distance = Math.min(total, Math.max(0, u * total));
        const segment = segmentAt(distance);
        return target.copy(segment.a).lerp(segment.b, (distance - segment.start) / segment.length);
      },
      getTangentAt(u, target) {
        if (!pathSegments.length) return target.set(0, 0, 0);
        const segment = segmentAt(Math.min(total, Math.max(0, u * total)));
        return target.copy(segment.b).sub(segment.a).normalize();
      },
    };
    if (B.blocks) {
      // Static directional arrows keep the remaining route legible without a moving green preview dot.
      const count = total < 0.5 ? 0 : Math.max(2, Math.round(total / 18));
      const arrowGeo = new THREE.ConeGeometry(0.55, 1.4, 12); arrowGeo.rotateX(Math.PI / 2);
      const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });   // depth-tested: an arrow behind a wall or a tree is hidden, never drawn over it
      for (let k = 0; k < count; k++) {
        const arrow = new THREE.Mesh(arrowGeo, arrowMat);
        arrow.renderOrder = 7;
        arrow.userData = { u: (k + 1) / (count + 1), directional: true };
        routeGroup.add(arrow); routeArrows.push(arrow);
      }
    } else {
      const count = total < 0.5 ? 0 : Math.max(4, Math.round(total / 6));
      const arrowGeo = new THREE.ConeGeometry(0.55, 1.4, 12); arrowGeo.rotateX(Math.PI / 2);
      const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (let k = 0; k < count; k++) {
        const a = new THREE.Mesh(arrowGeo, arrowMat); a.renderOrder = 6; a.userData.u = k / count; routeGroup.add(a); routeArrows.push(a);
      }
    }
    routeGroup.userData.curve = curve;
    // pins
    const pin = (n, color) => {
      const grp = new THREE.Group();
      const k = B.blocks ? 0.6 : 1; // smaller pins in the detailed campus view
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.1 * k, 20, 14), new THREE.MeshLambertMaterial({ color }));
      ball.position.y = 3.2 * k + 0.6; grp.add(ball);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.15 * k, 3 * k + 0.6, 8), new THREE.MeshLambertMaterial({ color }));
      stick.position.y = (3 * k + 0.6) / 2; grp.add(stick);
      grp.position.copy(V(n.x, n.y, n.fi, 0)); routeGroup.add(grp);
    };
    if (!liveUserMarker && (!single || fullP[0].fi === f0)) pin(fullP[0], new THREE.Color(B.blocks ? 0x1aa260 : (css('--here') || '#d98a00')));
    if (!single || fullP[fullP.length - 1].fi === f0) pin(fullP[fullP.length - 1], new THREE.Color(0xe53935));
  }

  const fidx = (code) => B.floors.findIndex((f) => f.code === code);
  const roomById = new Map(); B.floors.forEach((F) => F.rooms.forEach((rm) => roomById.set(rm.id, rm)));

  const DETAIL = new Set(['furn', 'glass', 'paint', 'iline']);
  function applyFloorVisibility() {
    const f = fidx(state.floor);
    const campusRoute = spansCampusRoute();
    shell.visible = state.outside || (campusRoute && !CAMPUS_OD) || !!CAMPUS_OD;
    shell.traverse((obj) => {
      if (!obj.material) return;
      if (CAMPUS_OD) {
        // indoors: keep the ground and roads so the floor plan sits on the campus; buildings and trees step aside
        obj.visible = !!(state.outside || obj.userData.ground);
        if (!state.outside) return;
      }
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((material) => {
        if (material.userData && material.userData.cliniFlowBaseOpacity === undefined) {
          material.userData.cliniFlowBaseOpacity = material.opacity === undefined ? 1 : material.opacity;
        }
        const baseOpacity = material.userData ? material.userData.cliniFlowBaseOpacity : 1;
        const opacity = state.outside ? baseOpacity : (campusRoute && !CAMPUS_OD) ? baseOpacity * 0.2 : 0;
        material.transparent = opacity < 1;
        material.opacity = opacity;
        material.needsUpdate = true;
      });
    });
    $('outsideHint').hidden = !state.outside;
    const fbk = B.blocks && !state.outside ? state.focusBlock : null;
    mats.forEach(({ m, base, fi, kind, block }) => {
      let o;
      if (state.outside) o = 0;
      else if (fbk && block !== '*' && block !== fbk) o = 0;      // only the block you asked for
      else if (state.all && !DETAIL.has(kind)) o = base * (kind === 'line' ? 0.5 : 0.55);
      else if (DETAIL.has(kind)) o = (fi === f && !state.all) ? base : 0;   // furniture, glass, paint: focused floor only
      else if (fi === f) o = base;
      else if (fi < f) o = B.blocks ? 0 : (kind === 'line' ? 0.12 : base * 0.08);
      else o = 0;
      // an opaque slab must render in the opaque pass, or it paints over the rooms sitting on it
      const solid = o > 0.999;
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true; }
      m.opacity = o; m.visible = o > 0.001; m.depthWrite = solid || (kind === 'room' && o > 0.5);
    });
  }

  // ---------- camera ----------
  const camGoal = { target: new THREE.Vector3(), pos: null, t: 1 };
  let cameraTransitionMode = null, frontViewDistance = null;
  function setCameraControlMode(mode, transitioning = false) {
    if (transitioning) {
      controls.minPolarAngle = TOP_POLAR;
      controls.maxPolarAngle = Math.PI - TOP_POLAR;
      controls.enableRotate = true;
    } else if (mode === 'top') {
      controls.minPolarAngle = TOP_POLAR;
      controls.maxPolarAngle = TOP_POLAR;
      controls.enableRotate = false;
    } else {
      controls.minPolarAngle = FRONT_MIN_POLAR;
      controls.maxPolarAngle = FRONT_MAX_POLAR;
      controls.enableRotate = true;
    }
  }
  function topViewPosition(target, height) {
    return target.clone().add(new THREE.Vector3(0, height, Math.max(0.05, height * TOP_POLAR)));
  }
  function transitionCamera(target, pos, animate = true) {
    if (!animate) {
      controls.target.copy(target);
      camera.position.copy(pos);
      camGoal.t = 1;
      cameraTransitionMode = null;
      setCameraControlMode(cameraViewMode);
      return;
    }
    camGoal.fromT = controls.target.clone();
    camGoal.fromP = camera.position.clone();
    camGoal.target = target;
    camGoal.pos = pos;
    camGoal.t = 0;
    cameraTransitionMode = cameraViewMode;
    setCameraControlMode(cameraViewMode, true);
  }
  function frameCamera(target, pos, animate = true) {
    if (headingUpActive && !ROTATE_MAP_WITH_WALKER && cameraViewMode === 'front') {
      // while you navigate, moving to another floor, building or the open campus changes what is in view but not
      // the direction the person is looking from, so the map does not turn by itself
      const cur = camera.position.clone().sub(controls.target), off = pos.clone().sub(target), h = Math.hypot(off.x, off.z);
      if (Math.hypot(cur.x, cur.z) > 0.01 && h > 0.01) {
        const yaw = Math.atan2(cur.x, cur.z);
        pos = target.clone().add(new THREE.Vector3(Math.sin(yaw) * h, off.y, Math.cos(yaw) * h));
      }
    }
    const distance = target.distanceTo(pos);
    if (cameraViewMode === 'top') {
      frontViewDistance = distance;
      transitionCamera(target, topViewPosition(target, Math.max(50, distance * 1.25)), animate);
    } else {
      frontViewDistance = distance;
      transitionCamera(target, pos, animate);
    }
  }
  function frame(animate = true) {
    const f = fidx(state.floor);
    const tY = state.all ? (B.floors.length - 1) * gap() / 2 : f * gap();
    let target = new THREE.Vector3(0, tY, 0);
    const narrow = mapEl.clientWidth < 600;
    const VW = B.view || {};
    if (state.outside && OD && state.focusPoint && follow) {
      // Only lock onto the start point after navigation begins.
      target = new THREE.Vector3(state.focusPoint[0] - CX, 0, -(state.focusPoint[1] - CY));
      const pos = target.clone().add(new THREE.Vector3(-0.2, 0.6, 1).normalize().multiplyScalar(narrow ? 100 : 80));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside && CAMPUS_OD && state.res && state.res.path.length > 1) {
      // fit the whole trip, gate to building, in view
      const P = state.res.path, xs = P.map((n) => n.x), ys = P.map((n) => n.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      target = new THREE.Vector3((x0 + x1) / 2 - CX, 0, -((y0 + y1) / 2 - CY));
      const ext = Math.max(x1 - x0, (y1 - y0) * (narrow ? 1.6 : 1.25), 60);
      const od = narrow ? [-0.2, 0.65, 1] : [-0.45, 0.75, 1];
      const pos = target.clone().add(new THREE.Vector3(od[0], od[1], od[2]).normalize().multiplyScalar(ext * (narrow ? 2.0 : 1.45) + 70));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside && B.blocks && state.focusBlock && blockById(state.focusBlock) && blockById(state.focusBlock).rect) {
      // one block seen from outside: the whole building, all floors, from the entrance side
      const fbk = blockById(state.focusBlock), [bx, by, bw, bd] = fbk.rect;
      target = new THREE.Vector3(bx + bw / 2 - CX, Math.min(14, fbk.floors.length * 2.2), -(by + bd / 2 - CY));
      const dd = (Math.max(bw, bd) * 1.5 + 34) * (narrow ? 1.5 : 1);
      const pos = target.clone().add(new THREE.Vector3(0, 0.5, 1).normalize().multiplyScalar(dd));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside && OD && CAMPUS_OD) {
      const [ox, oy] = narrow ? [OUT.center[0] - 55, OUT.center[1] - 45] : [OUT.center[0] - 20, OUT.center[1] - 40];
      target = new THREE.Vector3(ox - CX, 0, -(oy - CY));
      const od = [-0.35, 0.65, 1];
      const pos = target.clone().add(new THREE.Vector3(od[0], od[1], od[2]).normalize().multiplyScalar(narrow ? 640 : 460));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside && B.blocks) {
      // campus: from above the main gate, looking north over all blocks
      target = new THREE.Vector3(0, 6, 0);
      const od = narrow ? [-0.35, 0.65, 1] : (VW.outsideDir || [0.45, 0.65, 1]);
      const pos = target.clone().add(new THREE.Vector3(od[0], od[1], od[2]).normalize().multiplyScalar((VW.outsideDist || 170) * (narrow ? 2.35 : 1)));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside && OD) {
      // like the drone photos: high above the south-west, looking over the whole campus
      const [ox, oy] = narrow ? [OUT.center[0] - 55, OUT.center[1] - 45] : [OUT.center[0] - 20, OUT.center[1] - 40];
      target = new THREE.Vector3(ox - CX, 0, -(oy - CY));
      const od = narrow ? [-0.35, 0.65, 1] : [-0.55, 0.85, 1];
      const pos = target.clone().add(new THREE.Vector3(od[0], od[1], od[2]).normalize().multiplyScalar(narrow ? 640 : 460));
      frameCamera(target, pos, animate); return;
    }
    if (state.outside) {
      // from the entrance side (west): the block stands tall, with the canopy and name board facing you
      target = new THREE.Vector3(-2, B.floors.length * H * 0.5, 0);
      const pos = target.clone().add(new THREE.Vector3(-1, 0.3, 0.22).normalize().multiplyScalar(Math.max(115, 34 / (Math.tan(21 * Math.PI / 180) * Math.max(0.3, camera.aspect)))));
      frameCamera(target, pos, animate); return;
    }
    let dist = state.all ? (VW.allDist || 150) : narrow ? (VW.distNarrow || 105) : (VW.dist || 80);
    let dir = new THREE.Vector3(0, 0.55, 1).normalize();
    const fb = state.focusBlock && blockById(state.focusBlock);
    if (state.focusPoint && !state.all) {
      // close-up, like an architect's cut-away model of that part of the floor
      target = new THREE.Vector3(state.focusPoint[0] - CX, tY, -(state.focusPoint[1] - CY));
      dist = narrow ? 92 : 54;
      dir = new THREE.Vector3(0, 0.55, 1).normalize();
    } else if (fb) {
      // zoom into one block, seen at an angle like an architect's model
      const [bx, by, bw, bd] = fb.rect;
      target = new THREE.Vector3(bx + bw / 2 - CX, tY, -(by + bd / 2 - CY));
      dist = (Math.max(bw, bd) * (state.all ? 1.6 : 1.3) + 16) * (narrow ? 1.55 : 1);
      dir = new THREE.Vector3(0, state.all ? 0.65 : 0.55, 1).normalize();
    }
    const pos = target.clone().add(dir.multiplyScalar(dist));
    frameCamera(target, pos, animate);
  }

  function frameCampusPreview() {
    const blocks = B.blocks.filter((bk) => bk.indoor && Array.isArray(bk.rect));
    if (!blocks.length) return;
    const x0 = Math.min(...blocks.map((bk) => bk.rect[0]));
    const y0 = Math.min(...blocks.map((bk) => bk.rect[1]));
    const x1 = Math.max(...blocks.map((bk) => bk.rect[0] + bk.rect[2]));
    const y1 = Math.max(...blocks.map((bk) => bk.rect[1] + bk.rect[3]));
    const target = new THREE.Vector3((x0 + x1) / 2 - CX, 0, -((y0 + y1) / 2 - CY));
    const direction = new THREE.Vector3(-0.35, 0.62, 1).normalize();
    const distance = mapEl.clientWidth < 600 ? 195 : 185;

    state.floor = 'G';
    state.all = false;
    state.outside = true;
    state.focusBlock = null;
    state.focusPoint = null;
    cameraViewMode = 'front';
    updateCameraViewButtons();
    frameCamera(target, target.clone().add(direction.multiplyScalar(distance)));
    requestRender();
  }

  // ---------- labels ----------
  let labelNodes = [];
  const placedLabelBounds = [];
  function addLabelNode(node, position) {
    labelNodes.push({
      ...node,
      position,
      projected: new THREE.Vector3(),
      bounds: { l: 0, r: 0, t: 0, b: 0 },
    });
  }
  function buildLabels() {
    labelsEl.innerHTML = '';
    labelNodes = [];
    if (state.outside && CAMPUS_OD) {
      const goBlock = (bk) => {
        if (bk.indoor) { state.focusBlock = bk.id; state.focusPoint = null; state.outside = false; state.all = false; state.floor = 'G'; refreshView(true); return; }
        const ent = byId.get(`${bk.id}-ENT`); if (ent) showPlaceCard(ent, bk);
      };
      const pills = [];
      B.blocks.forEach((bk) => {
        const L = OUT.labels.find((l) => l.id === bk.osm);
        const x = L ? L.x : bk.rect[0] + bk.rect[2] / 2, y = L ? L.y : bk.rect[1] + bk.rect[3] / 2, z = L ? L.z : 10;
        const minor = /RESIDENCE|SUBSTATION|DEPOT|PARKINGPAVILION|SCHOLARS/.test(bk.id);
        pills.push({ html: bk.indoor ? `<b style="background:#0f8b8d;box-shadow:0 0 0 1px #0f8b8d">${bk.badge || ''}</b>${bk.name}` : bk.short, x, y, z: bk.indoor ? z + 2 : z, bk, prio: bk.indoor ? 100 : minor ? 1 : 10, small: minor });
      });
      B.floors[0].rooms.filter((r) => !r.block || r.pill).forEach((r) => {
        const parking = r.id === 'G-STUDENT-PARKING', statue = r.id === 'G-STATUE' && OUT.statue;   // the tag goes where the statue is drawn
        pills.push({
          html: parking ? '<b>P</b>Parking' : r.pill || r.name,
          x: statue ? statue.sx : r.rect[0] + r.rect[2] / 2,
          y: statue ? statue.sy : r.rect[1] + r.rect[3] / 2,
          z: r.id === 'G-JOSARENA' ? 5 : statue ? 4 : r.pill ? (r.pillZ || 6.5) : 1.5,
          small: !parking,
          prio: parking ? 20 : 2,
          room: r.id,
        });
      });
      pills.forEach((pl) => {
        const d = document.createElement('div');
        d.className = 'lbl pill' + (pl.small ? ' small' : '') + (pl.bk && pl.bk.indoor ? ' blockpill' : ' tappill');
        d.innerHTML = pl.html;
        d.onclick = (e) => { e.stopPropagation(); if (pl.bk) goBlock(pl.bk); else if (pl.room) { const p = byId.get(pl.room); if (p) showPlaceCard(p); } };
        labelsEl.appendChild(d);
        addLabelNode({ el: d, prio: pl.prio, must: pl.prio >= 100 }, new THREE.Vector3(pl.x - CX, pl.z, -(pl.y - CY)));
      });
      labelNodes.sort((p, q) => q.prio - p.prio);
      labelNodes.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
      return;
    }
    if (state.outside && B.blocks) {
      const gi0 = Math.max(0, B.floors.findIndex((f) => f.code === 'G'));
      const pills = B.blocks.map((bk) => {
        const above = bk.floors.filter((c) => B.floors.findIndex((f) => f.code === c) >= gi0).length;
        const bc = { A: '#d64545', B: '#1e6fd9', C: '#0f8b8d' }[bk.badge] || '#0d4f8b';
        return { html: `<b style="background:${bc};box-shadow:0 0 0 1px ${bc}">${bk.badge || ''}</b>${bk.name}`, x: bk.rect[0] + bk.rect[2] / 2, y: bk.rect[1] + bk.rect[3] / 2, z: above * H + 6, block: bk.id };
      });
      B.floors[gi0].rooms.filter((r) => !r.block).forEach((r) => pills.push({ html: r.type === 'gate' ? 'Main Entrance' : r.name, x: r.rect[0] + r.rect[2] / 2, y: r.type === 'gate' ? r.rect[1] - 3 : r.rect[1] + r.rect[3] / 2, z: r.type === 'gate' ? 0 : 3, small: r.type !== 'gate', id: r.id }));
      pills.forEach((pl) => {
        const d = document.createElement('div');
        d.className = 'lbl pill' + (pl.small ? ' small' : '') + (pl.block ? ' blockpill' : '');
        d.innerHTML = pl.html;
        if (pl.block) d.onclick = (e) => { e.stopPropagation(); state.focusBlock = pl.block; state.focusPoint = null; state.outside = false; state.all = false; state.floor = 'G'; refreshView(true); };
        labelsEl.appendChild(d);
        addLabelNode({ el: d, prio: pl.block ? 100 : 1, must: !!pl.block }, new THREE.Vector3(pl.x - CX, pl.z, -(pl.y - CY)));
      });
      labelNodes.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
      return;
    }
    if (state.outside && OD) {
      const MAIN = { 'bldg-ab1': 1, 'bldg-ab2': 1, 'bldg-ab4': 1, 'bldg-admin': 1, 'bldg-chapel': 1, 'bldg-gents-hostel': 1, 'bldg-girls-hostel': 1, 'bldg-mech-complex': 1, 'bldg-canteen': 1, 'bldg-main-gate': 1, 'bldg-guesthouse': 0, 'bldg-bethania': 0, 'bldg-mech-workshop': 0, 'bldg-civil-south': 0 };
      const nice = { 'bldg-main-gate': 'Main Gate', 'bldg-gents-hostel': 'Boys Hostel', 'bldg-girls-hostel': 'Girls Hostel', 'bldg-mech-complex': 'Mechanical Dept', 'bldg-canteen': 'Canteen', 'bldg-chapel': 'St Pio Chapel', 'bldg-admin': 'Admin Block', 'bldg-ab4': 'AB-IV (Civil)', 'bldg-ab1': 'AB-I', 'bldg-ab2': 'AB-II', 'bldg-guesthouse': 'Guest House', 'bldg-bethania': 'Bethania', 'bldg-mech-workshop': 'Workshops', 'bldg-civil-south': 'Civil Labs' };
      const pills = [{ html: '<b style="background:#0f8b8d;box-shadow:0 0 0 1px #0f8b8d">III</b>Academic Block III', x: 28.75, y: 20, z: B.floors.length * H + 8, host: true }];
      OUT.labels.filter((l) => l.id in MAIN).forEach((l) => pills.push({ html: nice[l.id] || l.short, x: l.x, y: l.y, z: l.z, small: !MAIN[l.id] }));
      const mid = (poly) => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);
      const g = OD.grounds.find((x) => x.type === 'football_pitch'); if (g) { const c = mid(g.poly); pills.push({ html: 'Sports Ground', x: c[0], y: c[1], z: 1, small: true }); }
      if (OD.amphi) pills.push({ html: 'Josarena Amphitheatre', x: OD.amphi.x, y: OD.amphi.y, z: 5, small: true });
      pills.forEach((pl) => {
        const d = document.createElement('div');
        d.className = 'lbl pill' + (pl.small ? ' small' : '') + (pl.host ? ' blockpill' : '');
        d.innerHTML = pl.html;
        if (pl.host) d.onclick = (e) => { e.stopPropagation(); state.outside = false; state.all = false; refreshView(true); };
        labelsEl.appendChild(d);
        addLabelNode({ el: d, prio: pl.host ? 100 : pl.small ? 1 : 10, must: !!pl.host }, new THREE.Vector3(pl.x - CX, pl.z, -(pl.y - CY)));
      });
      labelNodes.sort((p, q) => q.prio - p.prio);
      labelNodes.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
      return;
    }
    if (state.outside) return;
    const f = fidx(state.floor);
    const fl = B.floors[f];
    const show = state.all ? [] : fl.rooms.filter((rm) => !B.blocks || ((rm.type !== 'toilet' || rm.label) && rm.type !== 'staff' && (!state.focusBlock || rm.block === state.focusBlock))).map((rm) => ({ id: rm.id, name: rm.name, no: rm.no, x: rm.rect[0] + rm.rect[2] / 2, y: rm.labelY || rm.rect[1] + rm.rect[3] / 2, fi: f }));
    if (!state.all) B.connectors.filter((c) => c.kind === 'stairs' && (!c.floors || c.floors.indexOf(fl.code) >= 0) && !/Fire Exit/.test(c.name) && (!B.blocks || !state.focusBlock || c.block === state.focusBlock)).forEach((c) => show.push({ id: `${c.id}@${fl.code}`, name: c.name.replace(' Staircase', ' stairs'), x: c.rect[0] + c.rect[2] / 2, y: c.rect[1] + c.rect[3] / 2, fi: f }));
    // the lift doors themselves, where the lift front is modelled
    if (!state.all && (fl.finish || []).some((x) => x.kind === 'lifts' && x.block === state.focusBlock)) B.connectors.filter((c) => c.kind === 'lift' && c.block === state.focusBlock).forEach((c) => show.push({ id: `${c.id}@${fl.code}`, name: c.name, x: c.door[0] - 0.1, y: c.door[1], fi: f, up: 2.95 }));
    if (state.all && state.res) {
      const P = state.res.path; [P[0], P[P.length - 1]].forEach((n) => show.push({ id: n.ref && n.ref.id ? (n.kind === 'room' || n.kind === 'door' ? n.ref.id : n.id) : n.id, name: n.ref ? n.ref.name : '', x: n.x, y: n.y, fi: n.fi }));
    }
    show.forEach((s) => {
      const d = document.createElement('div');
      d.className = 'lbl';
      const fromId = state.from && state.from.id, toId = state.to && state.to.id;
      if (s.id === toId) d.classList.add('hit');
      if (s.id === fromId) d.classList.add('src');
      const ic = s.icon || (s.id && byId.get(s.id) && window.Interior ? window.Interior.iconFor(roomById.get(s.id) || {}) : '');
      d.textContent = (ic ? ic + ' ' : '') + s.name;
      if (s.no) { const sm = document.createElement('small'); sm.textContent = s.no; d.appendChild(sm); }
      const rm = roomById.get(s.id);
      if (rm && rm.target) {
        // A bridge/waypoint sign: its 3D hitbox can sit far from where the text floats at an oblique
        // angle, so make the text itself tappable too, going straight to the real room it names.
        d.classList.add('tapsign');
        d.onclick = (e) => { e.stopPropagation(); const p = byId.get(s.id); if (p) selectPlace(p); };
      }
      labelsEl.appendChild(d);
      const prio = (s.id === toId ? 1e6 : 0) + (s.id === fromId ? 5e5 : 0) + (rm ? (rm.label ? 60 : 0) + rm.rect[2] * rm.rect[3] : 10);
      addLabelNode({ el: d, prio, must: s.id === toId || s.id === fromId }, V(s.x, s.y, s.fi, s.up || (s.id && s.id.includes('LOBBY') ? 0.4 : 1.4)));
    });
    labelNodes.sort((a, b) => b.prio - a.prio);
    labelNodes.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
  }
  // Screen areas covered by the map's own controls; name tags keep out of them. Re-read twice a second, not every frame.
  let uiRects = [], uiRectsAt = -1e9;
  function controlRects() {
    const now = performance.now();
    if (now - uiRectsAt < 500) return uiRects;
    uiRectsAt = now;
    const o = mapEl.getBoundingClientRect();
    uiRects = [...mapEl.querySelectorAll('.rail, .topbar > *, .blockbar, .camera-controls, .legend, .outside-hint, .walkchip')]
      .map((el) => ({ rail: el.classList.contains('rail'), b: el.getBoundingClientRect() })).filter((x) => x.b.width > 0)
      .map(({ rail, b }) => ({ rail, l: b.left - o.left, r: b.right - o.left, t: b.top - o.top, b: b.bottom - o.top }));
    return uiRects;
  }
  // Is a building standing between the camera and this point? (its own building does not count)
  const solids = !CAMPUS_OD || !OD ? [] : OD.buildings.map((b) => ({ P: b.poly, top: (b.base || 0) + b.h + 1 }));
  solids.forEach((s) => { const xs = s.P.map((p) => p[0]), ys = s.P.map((p) => p[1]); s.x0 = Math.min(...xs); s.x1 = Math.max(...xs); s.y0 = Math.min(...ys); s.y1 = Math.max(...ys); });
  function behindBuilding(pos) {
    const ax = camera.position.x + CX, ay = CY - camera.position.z, az = camera.position.y, dx = pos.x + CX - ax, dy = CY - pos.z - ay, dz = pos.y - az;
    return solids.some(({ P, top, x0, x1, y0, y1 }) => {
      if (Math.max(ax, ax + dx) < x0 || Math.min(ax, ax + dx) > x1 || Math.max(ay, ay + dy) < y0 || Math.min(ay, ay + dy) > y1) return false;
      const cuts = []; let own = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [px, py] = P[j], ex = P[i][0] - px, ey = P[i][1] - py;
        if ((P[i][1] > ay + dy) !== (py > ay + dy) && ax + dx < (px - P[i][0]) * (ay + dy - P[i][1]) / (py - P[i][1]) + P[i][0]) own = !own;
        const det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue;
        const t = ((px - ax) * ey - (py - ay) * ex) / det, u = ((px - ax) * dy - (py - ay) * dx) / det;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
      }
      return !own && cuts.some((t) => az + dz * t < top);
    });
  }
  function placeLabels() {
    const w = mapEl.clientWidth, h = mapEl.clientHeight, ui = controlRects();
    const userX = liveUserMarker && youPos ? youPos.x - CX : null;
    const userZ = liveUserMarker && youPos ? -(youPos.y - CY) : null;
    let placedCount = 0;
    for (let i = 0; i < labelNodes.length; i++) {
      const n = labelNodes[i], el = n.el;
      const p = n.projected.copy(n.position).project(camera);
      let vis = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      if (vis && userX !== null && Math.hypot(n.position.x - userX, n.position.z - userZ) < 8) vis = false;
      // a name tag must not show through a full-height wall and look like it belongs to that wall
      if (vis && !n.must && !state.all && !state.outside && window.RoomModels && window.RoomModels.hides(fidx(state.floor), camera.position, n.position)) vis = false;
      if (vis && state.outside && solids.length && behindBuilding(n.position)) vis = false;
      let sx = (p.x + 1) / 2 * w, sy = (1 - p.y) / 2 * h;
      if (vis) {
        for (const q of ui) {
          if (sx - n.w / 2 >= q.r || sx + n.w / 2 <= q.l || sy - n.h / 2 >= q.b || sy + n.h / 2 <= q.t) continue;
          if (n.must && q.rail) sx = q.l - n.w / 2 - 6;      // start and destination move beside the floor selector
          else if (!n.must) { vis = false; break; }
        }
      }
      if (vis && (B.blocks || (OD && state.outside))) {
        const r = n.bounds;
        r.l = sx - n.w / 2 - 3; r.r = sx + n.w / 2 + 3;
        r.t = sy - n.h / 2 - 2; r.b = sy + n.h / 2 + 2;
        if (!n.must) {
          for (let j = 0; j < placedCount; j++) {
            const q = placedLabelBounds[j];
            if (r.l < q.r && r.r > q.l && r.t < q.b && r.b > q.t) { vis = false; break; }
          }
        }
        if (vis && n.must && state.outside) {      // block tags always show, so a crowded one moves up instead of covering another
          for (let tries = 0; tries < 5; tries++) {
            const q = placedLabelBounds.slice(0, placedCount).find((o) => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t);
            if (!q) break;
            const up = r.b - q.t + 1; sy -= up; r.t -= up; r.b -= up;
          }
        }
        if (vis) placedLabelBounds[placedCount++] = r;
      }
      el.hidden = !vis;
      if (vis) { el.style.left = `${sx}px`; el.style.top = `${sy}px`; }
    }
  }

  // ---------- floor rail ----------
  function buildRail() {
    const rail = $('rail'); rail.innerHTML = '';
    const onRoute = new Set(state.res ? state.res.path.map((n) => n.floor) : []);
    const home = document.createElement('button');
    home.title = 'Re-centre the map'; home.setAttribute('aria-label', 'Re-centre the map');
    home.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><circle cx="8" cy="8" r="4.5" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><path d="M8 0.5v3M8 12.5v3M0.5 8h3M12.5 8h3" stroke="currentColor" stroke-width="1.6"/></svg>';
    home.onclick = () => { state.focusBlock = null; state.focusPoint = null; refreshView(true); };
    rail.appendChild(home);
    const out = document.createElement('button');
    out.title = 'Outside view of the block'; out.setAttribute('aria-label', 'Outside view of the block');
    out.className = state.outside ? 'on' : '';
    out.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M2 14.5h12M3.5 14.5V4l4.5-2.5L12.5 4v10.5" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M6 6.5h1.3M8.7 6.5H10M6 9h1.3M8.7 9H10M7 14.5v-2.5h2v2.5" stroke="currentColor" stroke-width="1.4"/></svg>';
    out.onclick = () => { state.outside = true; state.focusPoint = null; refreshView(true); };
    rail.appendChild(out);
    const sep0 = document.createElement('div'); sep0.className = 'sep'; rail.appendChild(sep0);
    const all = document.createElement('button');
    all.textContent = 'All'; all.title = 'Show all floors'; all.className = state.all && !state.outside ? 'on' : '';
    all.onclick = () => { state.all = state.outside ? true : !state.all; state.outside = false; state.focusPoint = null; refreshView(true); };
    rail.appendChild(all);
    const sep = document.createElement('div'); sep.className = 'sep'; rail.appendChild(sep);
    const fbn = state.focusBlock && blockById(state.focusBlock);
    const availableFloors = fbn ? B.floors.filter((F) => fbn.floors.includes(F.code)) : B.floors;
    [...availableFloors].reverse().forEach((F) => {
      const b = document.createElement('button');
      b.textContent = floorRail(F.code); b.title = floorLabel(F.code);
      b.className = (!state.all && !state.outside && F.code === state.floor ? 'on ' : '') + (onRoute.has(F.code) ? 'onroute' : '');
      b.onclick = () => { state.focusPoint = null; state.all = false; state.outside = false; state.floor = F.code; refreshView(true); };
      rail.appendChild(b);
    });
    if (renderer.shadowMap.enabled && state.outside) renderer.shadowMap.needsUpdate = true;
    if (B.blocks) { hemi.intensity = state.outside ? 0.58 : 0.85; sun.intensity = state.outside ? 0.08 : 0.55; }
    if (OD) { hemi.intensity = state.outside ? 0.55 : 0.85; sun.intensity = state.outside ? 0.12 : 0.55; scene.fog = state.outside || CAMPUS_OD ? scene.userData.fog : null; }
    if (CAMPUS_OD) {
      // outdoors: filmic tone mapping, blue sky light from above and warm bounce from the laterite ground
      // indoors the floor plan sits on the same daylight campus ground, so keep the same light, a touch brighter
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = state.outside ? 1.02 : 1.15;
      // colour grade, matched to photographs of the campus: strong warm sun with real shade, muted walls, rich greens
      renderer.domElement.style.filter = state.outside ? 'saturate(1.12) contrast(1.06)' : '';
      // the campus has real terrain: indoors, lower the outdoor ground so the focused block's own ground sits at floor 0
      if (OUT && OUT.baseOf) {
        const fb = !state.outside && state.focusBlock ? (B.blocks || []).find((bk) => bk.id === state.focusBlock) : null;
        OUT.group.position.y = fb && fb.osm ? -OUT.baseOf(fb.osm) : 0;
      }
      scene.environment = scene.userData.env || null;
      sun.intensity = state.outside ? 0.2 : 0.55;
      hemi.color.set(state.outside ? 0xcfe3f4 : 0xffffff); hemi.groundColor.set(state.outside ? 0x6f7a55 : 0x8899aa); hemi.intensity = state.outside ? 0.5 : 0.8;
      if (OUT && OUT.group.userData.key) OUT.group.userData.key.intensity = state.outside ? 2.0 : 1.2;
    }
    mapEl.classList.toggle('is-outside', !!(state.outside && B.blocks));
    $('floorcap').textContent = state.outside ? (fbn ? fbn.name + ' · whole building' : (BR.caption || 'SJEC Academic Block 3')) : (fbn ? fbn.short + ' · ' : '') + (state.all ? 'All floors' : floorLabel(state.floor));
    buildBlockBar();
    // short screens: the list scrolls, so bring the current floor into view
    const current = rail.querySelector('.on');
    if (current) rail.scrollTop = current.offsetTop - (rail.clientHeight - current.offsetHeight) / 2;
  }

  function refreshView(animate) {
    updateCampusMarkerDepth();
    applyFloorVisibility(); drawRoute(); buildLabels(); buildRail(); frame(animate);
    requestRender();
  }

  // ---------- campus: block switcher (Campus / Main / OPD / Admin) ----------
  function buildBlockBar() {
    if (!B.blocks) return;
    let bar = $('blockbar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'blockbar'; bar.className = 'blockbar'; $('map').appendChild(bar); }
    bar.innerHTML = '';
    const mk = (label, id) => {
      const b = document.createElement('button');
      b.textContent = label; b.className = id ? (state.focusBlock === id ? 'on' : '') : (!state.focusBlock ? 'on' : '');   // Campus = every building from outside; a block = that whole building from outside
      b.onclick = () => {
        if (id && (follow || state.wasFollowing)) { state.wasFollowing = true; state.browsing = true; follow = false; }
        else if (!id && state.wasFollowing) { state.browsing = false; state.wasFollowing = false; follow = true; if (youPos) { window.BlockNav.focusFloor(youPos.floor, true); return; } }
        state.focusBlock = id; state.focusPoint = null; state.outside = true; state.all = false;   // always the outside view: the whole campus, or the whole building (pick a floor on the right to go inside)
        const bk = id && blockById(id); if (bk && bk.floors.indexOf(state.floor) < 0) state.floor = 'G';
        refreshView(true);
      };
      bar.appendChild(b);
    };
    mk('Campus', null);
    const TAB_ORDER = ['ADMIN', 'AB1', 'AB2', 'AB3'];   // Campus, Admin, AB-I, AB-II, AB-III (any other block after these)
    const tabs = B.blocks.filter((bk) => bk.indoor !== false), rank = (bk) => { const i = TAB_ORDER.indexOf(bk.id); return i < 0 ? TAB_ORDER.length : i; };
    tabs.map((bk, i) => [bk, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).forEach(([bk]) => mk(bk.short.replace(' Block', ''), bk.id));
  }

  // ---------- campus: directory of every department by block and floor ----------
  function openDirectory() {
    let sh = $('dirSheet');
    if (!sh) {
      sh = document.createElement('div'); sh.id = 'dirSheet'; sh.className = 'sheet';
      sh.innerHTML = '<div class="sheet-card" role="dialog" aria-labelledby="dirTitle"><div class="sheet-head"><h2 id="dirTitle">Campus directory</h2><button class="btn" id="dirClose">Close</button></div><input id="dirFilter" class="dir-filter" type="search" placeholder="Filter departments…" aria-label="Filter departments"><div id="dirBody" class="dir-body"></div></div>';
      document.body.appendChild(sh);
      $('dirClose').onclick = () => { sh.hidden = true; };
      sh.onclick = (e) => { if (e.target === sh) sh.hidden = true; };
      $('dirFilter').oninput = () => fillDir($('dirFilter').value);
    }
    sh.hidden = false; $('dirFilter').value = ''; fillDir('');
  }
  function fillDir(q) {
    q = q.trim().toLowerCase();
    const body = $('dirBody'); body.innerHTML = '';
    const sections = (B.blocks || []).map((bk) => ({ title: bk.name, id: bk.id, floors: bk.floors.slice().reverse() }));
    sections.push({ title: 'Outdoors', id: null, floors: ['G'] });
    sections.forEach((sec) => {
      const wrap = document.createElement('section'); wrap.className = 'dir-block';
      let any = false;
      const h = document.createElement('h3'); h.textContent = sec.title; wrap.appendChild(h);
      sec.floors.forEach((code) => {
        const F = B.floors.find((f) => f.code === code); if (!F) return;
        const seen = new Set();
        const rooms = F.rooms.filter((rm) => (sec.id ? rm.block === sec.id : !rm.block) && rm.type !== 'toilet' && rm.type !== 'staff' && !seen.has(rm.name) && seen.add(rm.name))
          .filter((rm) => !q || `${rm.name} ${deptWords(rm.dept)}`.toLowerCase().includes(q));
        if (!rooms.length) return;
        any = true;
        const row = document.createElement('div'); row.className = 'dir-floor';
        row.innerHTML = `<span class="dir-fl">${floorLabel(code, sec.id || '-')}</span>`;
        const chips = document.createElement('div'); chips.className = 'dir-chips';
        rooms.forEach((rm) => {
          const c = document.createElement('button'); c.type = 'button';
          const ic = window.Interior ? window.Interior.iconFor(rm) : '';
          c.textContent = (ic ? ic + ' ' : '') + rm.name;
          c.onclick = () => { $('dirSheet').hidden = true; const p = byId.get(rm.id); if (p) { toBox.set(p); compute(); if (isPhone()) openDrawer(false); } };
          chips.appendChild(c);
        });
        row.appendChild(chips); wrap.appendChild(row);
      });
      if (any) body.appendChild(wrap);
    });
  }
  if (B.blocks) {
    const db = document.createElement('button'); db.className = 'btn'; db.id = 'dirBtn'; db.textContent = 'Directory';
    db.onclick = openDirectory;
    $('qrBtn').parentNode.insertBefore(db, $('qrBtn'));
  }

  // ---------- legend ----------
  if (B.blocks && window.Interior && B.interior !== false) $('legend').hidden = true;
  $('legend').innerHTML = (B.legend || ['classroom', 'lab', 'hall', 'office', 'library', 'toilet', 'stairs', 'lift'])
    .map((t) => `<span><i style="background:#${typeColor[t].toString(16).padStart(6, '0')}"></i>${typeName[t]}</span>`).join('');

  // ---------- routing UI ----------
  const icons = {
    start: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="4" fill="currentColor"/></svg>',
    end: '<svg viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
    walk: '<svg viewBox="0 0 16 16"><path d="M8 13V3M4 7l4-4 4 4" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    left: '<svg viewBox="0 0 16 16"><path d="M11 14V8a2 2 0 00-2-2H3M6 3L3 6l3 3" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    right: '<svg viewBox="0 0 16 16"><path d="M5 14V8a2 2 0 012-2h6M10 3l3 3-3 3" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    back: '<svg viewBox="0 0 16 16"><path d="M5 14V6a3 3 0 016 0v2M8 6l3 3 3-3" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    stairs: '<svg viewBox="0 0 16 16"><path d="M2 14h3v-3h3V8h3V5h3V2" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    lift: '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="10" height="12" rx="1" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M6 7l2-2 2 2M6 9l2 2 2-2" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>',
  };

  function compute(options = {}) {
    if (B.blocks && state.autoStart && state.to && state.to.block) {
      const lob = byId.get(`${state.to.block}G-LOBBY`);
      if (lob && (!state.from || state.from.block !== state.to.block)) fromBox.set(lob);
    }
    routeTrimActive = false; routeTrimCursor = null; routeTrimDirection = 1;
    state.res = null; state.steps = []; state.activeStep = -1;
    if (state.from && state.to && state.from.id !== state.to.id) {
      const opts = { avoidStairs: $('noStairs').checked, avoidLifts: $('noLifts').checked };
      state.res = NG.route(g, state.from.id, state.to.id, opts);
      if (state.res) state.steps = NG.directions(g, state.res, B);
    }
    renderSteps();
    if (state.res) {
      const floors = new Set(state.res.path.map((n) => n.floor));
      const startNode = state.res.path[0];
      state.floor = startNode.floor;
      state.outside = false;
      state.all = floors.size > 1; // show the whole trip first; tap a step to zoom to its floor
      const indoorStart = showIndoorStart(state.from, startNode);
      if (B.blocks && !indoorStart) {
        // Cross-building trips stay in a campus context so both buildings and the connecting walkway remain visible.
        const end = state.res.path[state.res.path.length - 1];
        const bridged = state.res.path.some((n) => n.kind === 'bridge') && !state.res.path.some((n) => n.zone === 'walkway');
        if (CAMPUS_OD && bridged) {   // indoors all the way, through the passage between two blocks: begin on the first floor of the trip
          state.outside = false; state.all = false; state.floor = startNode.floor;
          state.focusBlock = (startNode.ref && startNode.ref.block) || startNode.zone || null; state.focusPoint = [startNode.x, startNode.y];
        } else if (CAMPUS_OD && spansCampusRoute()) {
          state.outside = true; state.all = false; state.focusBlock = null; state.focusPoint = null;
        } else if (spansCampusRoute()) {
          state.all = true;
          state.focusBlock = null;
          state.focusPoint = null;
        } else {
          state.all = false;
          state.floor = end.floor;
          state.focusBlock = (end.ref && end.ref.block) || (end.zone && end.zone !== 'walkway' ? end.zone : null);
          state.focusPoint = [end.x, end.y];
        }
      }
    } else if (state.from) {
      const startNode = g.nodes.get(state.from.id);
      if (!showIndoorStart(state.from, startNode)) {
        state.floor = state.from.floor || (startNode && startNode.floor) || state.floor;
        if (B.blocks) {
          state.all = false;
          state.outside = true;
          state.focusBlock = null;
          state.focusPoint = startNode ? [startNode.x, startNode.y] : null;
        }
      }
    } else if (state.to) state.floor = state.to.floor;
    refreshView(true);
    if (options.updateUrl !== false) writeUrl();
    routeListeners.forEach((cb) => { try { cb(state.res, state.steps); } catch (e) { console.error(e); } });
  }
  const routeListeners = [];

  // "You're at Boys Hostel. Where to?" One short line; the second box and the map do the choosing.
  function showWhereTo() {
    const el = $('empty'); el.innerHTML = '';
    const h = document.createElement('div'); h.className = 'whereto-h';
    h.innerHTML = '<b></b><span>Where do you want to go? Type a room in the second box, or tap a building on the map.</span>';
    h.firstChild.textContent = `You're at ${state.from.name.replace(/ entrance$/, '')}.`;
    el.appendChild(h);
  }

  // The floor badge of a step, in the words of its own block (AB-II's code "4" is its third floor).
  function stepFloor(s) {
    const at = s.at || {}, ref = at.ref || {};
    const bk = blkOf((at.zone && at.zone !== 'walkway' && at.zone) || ref.block);
    return (bk && bk.floorShort && bk.floorShort[s.floor]) || s.floor;
  }
  // Why there is no route: the two boxes match, the stairs/lift options rule it out, or the place is not linked to the paths.
  function noRouteText() {
    if (state.from.id === state.to.id) return 'You are already there.';
    if (NG.route(g, state.from.id, state.to.id, {})) return `There is no route with "${$('noStairs').checked ? 'Avoid stairs' : 'Avoid lifts'}" on. Untick it and try again.`;
    const alone = (p) => !NG.route(g, p.id, B.defaults && B.defaults.from !== p.id ? B.defaults.from : 'G-GROUND', {});
    const p = alone(state.to) ? state.to : state.from, bk = blkOf(p.block);
    return `${p.name} is not linked to the campus paths yet, so directions to it are not available. ${bk ? `Choose the ${bk.short} entrance instead and ask there.` : 'Choose a nearby building instead.'}`;
  }

  function renderSteps() {
    const ol = $('steps'); ol.innerHTML = '';
    $('empty').hidden = !!state.res;
    $('summary').hidden = !state.res;
    $('cancelRoute').hidden = !(state.from && state.to);
    if (state.from && state.to && !state.res) {
      $('empty').hidden = false;
      $('empty').textContent = noRouteText();
    } else if (!state.res && state.from && !state.to && B.blocks) {
      showWhereTo();
    } else if (!state.res) {
      $('empty').textContent = B.blocks ? 'Pick where you are and where you want to go, or tap a building on the map. Scanning a QR code at any building fills in the first box for you.' : "Pick where you are and where you want to go. Scanning a room's QR code fills in the first box for you.";
    }
    if (!state.res) return;
    const walk = NG.levelWalk(state.res);   // metres walked along floors; the lift or stairs "cost" is not walking
    const P = state.res.path;
    let floorsMoved = 0, usedLift = null, usedStairs = null;
    for (let i = 1; i < P.length; i++) if (P[i].floor !== P[i - 1].floor) { floorsMoved++; if (P[i].kind === 'lift') usedLift = P[i].ref.name; else if (P[i].kind !== 'entry') usedStairs = P[i].ref.name; }
    const secs = walk / 1.2 + (usedLift ? 40 + floorsMoved * 4 : 0) + (usedStairs ? floorsMoved * 15 : 0);
    $('sumMetres').textContent = `${Math.round(walk)} m`;
    const stepsEst = Math.max(1, Math.round(walk / savedStride()));   // walked metres / the step length set in the walking card
    const via = usedLift ? `via ${usedLift}` : usedStairs ? `via the ${usedStairs}` : P.some((n) => n.kind === 'bridge') ? 'via the passage between the blocks' : 'same floor';
    const offMap = NG.unmappedWalk ? NG.unmappedWalk(state.res) : 0;
    const mapNote = B.outdoorScene
      ? (offMap >= 1 ? ` · ${Math.round(offMap)} m of this route is not on the map` : ' · paths from OpenStreetMap; entrances not surveyed')
      : '';
    $('sumMeta').textContent = `about ${Math.max(1, Math.round(secs / 60))} min · about ${stepsEst} steps · ${via}${mapNote}`;
    state.steps.forEach((s, i) => {
      const li = document.createElement('li');
      li.dataset.icon = s.icon; li.tabIndex = 0;
      li.innerHTML = `<span class="ico">${icons[s.icon] || icons.walk}</span><span class="stxt"></span><span class="sfl">${stepFloor(s)}</span>`;
      li.querySelector('.stxt').textContent = s.text;
      const go = () => { state.activeStep = i; [...ol.children].forEach((c, k) => c.classList.toggle('active', k === i)); state.all = false; state.outside = false; state.floor = s.floor;
        if (B.blocks && s.at) { const z = (s.at.zone && s.at.zone !== 'walkway') ? s.at.zone : (s.at.ref && s.at.ref.block); state.focusBlock = z || null; state.focusPoint = [s.at.x, s.at.y];
          const zb = z && blockById(z); if (CAMPUS_OD && s.floor === 'G' && (!zb || !zb.indoor)) state.outside = true; }
        refreshView(true); };
      li.onclick = go; li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      ol.appendChild(li);
    });
  }

  function combo(inputId, listId, key) {
    const input = $(inputId), list = $(listId);
    let items = [], sel = 0;
    const show = () => {
      items = search(input.value);
      list.innerHTML = '';
      if (!items.length) { list.innerHTML = '<div class="empty" style="padding:8px">No match. Try a room name, lab or floor.</div>'; }
      items.forEach((p, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('aria-selected', i === sel ? 'true' : 'false');
        b.innerHTML = `<span class="fl">${floorShort(p.floor, p.block || '-')}</span><span></span>`;
        b.lastChild.textContent = (p.no ? p.no + ' · ' : '') + p.name;
        b.onmousedown = (e) => { e.preventDefault(); pick(p); };
        list.appendChild(b);
      });
      list.hidden = false;
    };
    const pick = (p) => { state[key] = p; if (key === 'from') state.autoStart = false; input.value = display(p); list.hidden = true; input.blur(); compute(); };
    input.addEventListener('focus', () => { input.select(); sel = 0; show(); });
    input.addEventListener('input', () => { sel = 0; show(); });
    input.addEventListener('blur', () => { setTimeout(() => { list.hidden = true; if (state[key]) input.value = display(state[key]); }, 120); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); show(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); show(); e.preventDefault(); }
      else if (e.key === 'Enter' && items[sel]) { pick(items[sel]); e.preventDefault(); }
      else if (e.key === 'Escape') { list.hidden = true; input.blur(); }
    });
    return { set: (p) => { state[key] = p; input.value = p ? display(p) : ''; } };
  }
  const fromBox = combo('from', 'from-s', 'from');
  const toBox = combo('to', 'to-s', 'to');
  $('swap').onclick = () => { const f = state.from, t = state.to; state.autoStart = false; fromBox.set(t); toBox.set(f); compute(); };
  function clearNavigation(returnHome) {
    const tracking = window.BlockNav && window.BlockNav.tracking;
    if (tracking && tracking.state.on) tracking.stop();
    state.autoStart = returnHome;
    fromBox.set(null);
    toBox.set(null);
    if (returnHome) {
      state.floor = 'G';
      state.all = false;
      state.outside = true;
      state.focusBlock = null;
      state.focusPoint = null;
    }
    const url = new URL(location.href);
    url.searchParams.delete('from');
    url.searchParams.delete('to');
    if (/^#(?:from-|to-)/.test(url.hash)) url.hash = '';
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
    compute({ updateUrl: false });
  }
  function cancelNavigation() { clearNavigation(false); }
  $('cancelRoute').onclick = () => clearNavigation(false);
  $('homeBtn').onclick = () => clearNavigation(true);
  $('noStairs').onchange = () => { if ($('noStairs').checked) $('noLifts').checked = false; compute(); };
  $('noLifts').onchange = () => { if ($('noLifts').checked) $('noStairs').checked = false; compute(); };

  // ---------- URL: ?from=6-T1&to=6-IOT  or  #from-6-T1 ----------
  function readUrl() {
    let from = null, to = null;
    try {
      const q = new URLSearchParams(location.search);
      from = q.get('from'); to = q.get('to');
    } catch (e) { /* ignore */ }
    const h = (location.hash || '').slice(1);
    if (h.startsWith('from-')) from = h.slice(5);
    else if (h.startsWith('to-')) to = h.slice(3);
    return { from: from && byId.get(fromUrlId(from)), to: to && byId.get(fromUrlId(to)) };
  }
  function writeUrl() {
    try {
      if (!/^https?:$/.test(location.protocol) || /claude\.ai|claudeusercontent/.test(location.host)) return;
      const q = new URLSearchParams();
      if (state.from) q.set('from', urlId(state.from.id));
      if (state.to) q.set('to', urlId(state.to.id));
      history.replaceState(history.state, '', `${location.pathname}?${q}`);
    } catch (e) { /* ignore */ }
  }
  window.addEventListener('hashchange', () => { const u = readUrl(); if (u.from) fromBox.set(u.from); if (u.to) toBox.set(u.to); compute(); });

  // ---------- place card: a building without floors or an outdoor place (hostels, guest house, amphitheatre...) ----------
  let cardPlace = null;
  function qrUrl(p) { const base = ($('qrBase') && $('qrBase').value.trim()) || defaultBase; return `${base}${base.includes('?') ? '&' : '?'}from=${encodeURIComponent(urlId(p.id))}`; }
  function showPlaceCard(p, bk) {
    cardPlace = p;
    const room = !bk && p.block && blockById(p.block) && blockById(p.block).indoor && !p.landmark;
    const nm = bk ? (bk.short || bk.name) : room ? `${p.no ? p.no + ' · ' : ''}${/^\d[0-9UM]\d{2}$/.test(p.name) ? 'Room ' + p.name : p.name}` : p.name.replace(/ entrance$/, '');
    $('pcName').textContent = nm;
    $('pcSub').textContent = room ? `${blockById(p.block).name} · ${floorLabel(p.floor, p.block)}` : bk && bk.name && bk.name !== nm ? bk.name : (bk ? 'Building' : 'Outdoor place') + ' on campus';
    const q = $('pcQr'); q.innerHTML = '<div class="code"></div><span>Scan at this place to start directions from here.<br><code></code></span>';
    q.querySelector('code').textContent = `?from=${urlId(p.id)}`;
    if (window.QRCode) new QRCode(q.querySelector('.code'), { text: qrUrl(p), width: 184, height: 184, correctLevel: QRCode.CorrectLevel.M });
    $('placeCard').hidden = false;
  }
  function selectPlace(p) {
    // A bridge waypoint sign (e.g. "To Kalam Auditorium (AB-II)") just names the real room on the far
    // side; opening it should jump to and show that room itself, not a card for the sign.
    const sign = p;
    if (p.target) p = byId.get(p.target) || p;
    if (sign.target && p !== sign && B.blocks) {
      // Jump the view to the real room's own block & floor, so opening the sign actually shows that
      // place — its own 3D model, same as when you browse to it directly — not just a text card.
      state.focusBlock = p.block || state.focusBlock;
      state.focusPoint = null; state.outside = false; state.all = false;
      if (p.floor) state.floor = p.floor;
      refreshView(true);
    }
    if (B.blocks && CAMPUS_OD) { showPlaceCard(p); return; }   // tap a room: choose "Go here" or "I'm here"
    if (!state.from) fromBox.set(p); else toBox.set(p);
    compute();
  }
  const hideCard = () => { $('placeCard').hidden = true; cardPlace = null; };
  $('pcClose').onclick = hideCard;
  $('pcTo').onclick = () => { if (cardPlace) { toBox.set(cardPlace); hideCard(); compute(); showPanel(true); } };
  $('pcFrom').onclick = () => { if (cardPlace) { state.autoStart = false; fromBox.set(cardPlace); hideCard(); compute(); showPanel(true); } };
  $('pcPrint').onclick = () => { if (!cardPlace) return; const id = cardPlace.id; hideCard(); $('sheet').hidden = false; renderQR(id); setTimeout(() => window.print(), 400); };

  // ---------- QR sheet ----------
  const qrFloor = $('qrFloor');
  if (B.blocks) {
    const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; qrFloor.appendChild(o); };
    add('campus', 'Campus: hostels, guest house, amphitheatre, gate & every building');
    B.blocks.filter((bk) => bk.indoor).forEach((bk) => bk.floors.forEach((c) => add(`${bk.id}|${c}`, `${bk.short} · ${floorLabel(c, bk.id)}`)));
  } else B.floors.forEach((F) => { const o = document.createElement('option'); o.value = F.code; o.textContent = floorLabel(F.code); qrFloor.appendChild(o); });
  const defaultBase = (() => {
    try {
      if (/^https?:$/.test(location.protocol) && !/claude\.ai|claudeusercontent/.test(location.host)) return location.origin + location.pathname;
    } catch (e) { /* ignore */ }
    return BR.qrBase || 'https://athithijain21.github.io/HospiNavi/';
  })();
  $('qrBase').value = defaultBase;
  function renderQR(onlyId) {
    const grid = $('qrGrid'); grid.innerHTML = '';
    const base = $('qrBase').value.trim() || defaultBase;
    const v = qrFloor.value, [vb, vc] = v.split('|');
    const pick = !B.blocks ? (p) => p.floor === v
      : v === 'campus' ? (p) => p.landmark && p.floor === 'G' && !p.id.includes('@')
      : (p) => p.floor === vc && p.block === vb;
    places.filter((p) => (typeof onlyId === 'string' ? p.id === onlyId : pick(p)) && !p.id.includes('~')).sort((x, y) => v === 'campus' ? (x.block ? 0 : 1) - (y.block ? 0 : 1) || x.name.localeCompare(y.name) : 0).forEach((p) => {
      const url = `${base}${base.includes('?') ? '&' : '?'}from=${encodeURIComponent(urlId(p.id))}`;
      const card = document.createElement('div'); card.className = 'qr';
      card.innerHTML = '<div class="code"></div><b></b><span></span>';
      card.querySelector('b').textContent = `${p.no ? p.no + ' · ' : ''}${p.name}${B.blocks && p.block && (!p.landmark || !p.name.includes(blockShort(p.block))) ? ' · ' + blockShort(p.block) : ''}`;
      card.querySelector('span').textContent = `from=${urlId(p.id)}`;
      grid.appendChild(card);
      if (window.QRCode) new QRCode(card.querySelector('.code'), { text: url, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
      else card.querySelector('.code').textContent = url;
    });
  }
  $('qrBtn').onclick = () => {
    qrFloor.value = !B.blocks ? state.floor : (state.outside || !state.focusBlock) ? 'campus' : `${state.focusBlock}|${state.floor}`;
    if (!qrFloor.value) qrFloor.value = B.blocks ? 'campus' : B.floors[0].code;
    $('sheet').hidden = false; renderQR();
  };
  $('sheetClose').onclick = () => { $('sheet').hidden = true; };
  $('qrPrint').onclick = () => window.print();
  $('sheet').onclick = (e) => { if (e.target.id === 'sheet') $('sheet').hidden = true; };
  qrFloor.onchange = () => renderQR(); $('qrBase').onchange = () => renderQR();

  const unverified = places.filter((p) => p.verify && !p.id.includes('@') && !p.id.includes('~')).length;
  const nRooms = places.filter((p) => !p.id.includes('~') && !p.landmark).length;
  $('dataNote').textContent = B.blocks ? `${nRooms} rooms · ${B.blocks.length} blocks · ${B.floors.length} floor levels` : `${nRooms} rooms on ${B.floors.length} floors · ${unverified} names to confirm`;

  // ---------- tap a room on the map to set destination ----------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    panelAfterTap(tapMap(e));
  });
  // Opens the building or room under the tap; returns whether there was one.
  function tapMap(e) {
    if (state.outside && CAMPUS_OD) {
      const r0 = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r0.left) / r0.width) * 2 - 1, -((e.clientY - r0.top) / r0.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(OUT.pickables, false)[0];
      const bk = hit && B.blocks.find((b) => b.id === hit.object.userData.block);
      if (bk) {
        if (bk.indoor) { state.focusBlock = bk.id; state.focusPoint = null; state.outside = false; state.all = false; state.floor = 'G'; refreshView(true); }
        else { const ent = byId.get(`${bk.id}-ENT`); if (ent) showPlaceCard(ent, bk); }
      }
      return !!bk;
    }
    if (state.outside && OD) {
      const r0 = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r0.left) / r0.width) * 2 - 1, -((e.clientY - r0.top) / r0.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(shell.children.filter((o) => o.userData.host), false)[0];
      if (hit) { state.outside = false; state.all = false; refreshView(true); }
      return !!hit;
    }
    if (state.outside) {
      if (B.blocks) {
        const r0 = renderer.domElement.getBoundingClientRect();
        mouse.set(((e.clientX - r0.left) / r0.width) * 2 - 1, -((e.clientY - r0.top) / r0.height) * 2 + 1);
        ray.setFromCamera(mouse, camera);
        const h0 = ray.intersectObjects(shell.children.filter((o) => o.userData.block), false)[0];
        if (h0) { state.focusBlock = h0.object.userData.block; state.focusPoint = null; state.floor = 'G'; state.all = false; }
      }
      state.outside = false;
      if (!state.focusBlock) state.all = !!(state.res && new Set(state.res.path.map((n) => n.floor)).size > 1);
      refreshView(true); return true;
    }
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const f = fidx(state.floor);
    const targets = state.all ? floorGroups.flatMap((gp) => gp.children) : floorGroups[f].children;
    const hit = ray.intersectObjects(targets, true).find(({ object }) => {
      if (!object.material || !object.material.visible) return false;
      let owner = object;
      while (owner && !owner.userData.placeId) owner = owner.parent;
      return !!owner;
    });
    if (!hit) return false;
    let owner = hit.object;
    while (owner && !owner.userData.placeId) owner = owner.parent;
    const p = owner && byId.get(owner.userData.placeId);
    if (!p) return false;
    selectPlace(p);
    return true;
  }

  // ---------- phone: directions panel slides in from the left ----------
  const panel = $('panel'), backdrop = $('backdrop');
  const isPhone = () => matchMedia('(max-width: 900px), (max-height: 500px)').matches;   // same query as css/devices.css
  const appEl = panel.closest('.app');
  let closedByTap = false;   // phone: the drawer was closed by tapping the map, so the next tap on empty map reopens it
  let openedByTap = -1e4;    // when a tap on the map last opened it
  // Laptop and large tablet: the panel stands beside the map; hiding it gives the map the whole screen.
  function showPanel(show) {
    // laptop and tablet (761px+): the panel is a fixed column and never hides; only phones use the bottom sheet
    appEl.classList.toggle('panel-off', !show && matchMedia('(max-width: 760px)').matches);
    if (!isPhone()) $('drawerBtn').setAttribute('aria-expanded', show ? 'true' : 'false');
  }
  // Any tap on the map hides the panel. A tap on empty map brings it back; a tap on a building or room only opens that.
  function panelAfterTap(opened) {
    const tracking = window.BlockNav && window.BlockNav.tracking;
    if (!isPhone()) { if (!appEl.classList.contains('panel-off')) showPanel(false); else if (!opened) showPanel(true); }
    else if (closedByTap && !opened && !(tracking && tracking.state.on)) { openDrawer(true); openedByTap = performance.now(); }
  }
  function openDrawer(open) {
    closedByTap = false;
    panel.classList.toggle('open', open); backdrop.hidden = !open;
    $('drawerBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  $('drawerBtn').onclick = () => { if (isPhone()) openDrawer(!panel.classList.contains('open')); else showPanel(true); };
  $('drawerClose').onclick = () => openDrawer(false);
  backdrop.onclick = () => { if (performance.now() - openedByTap < 500) return; openDrawer(false); closedByTap = true; };   // the tap that opened it also clicks here
  $('steps').addEventListener('click', () => { if (isPhone()) setTimeout(() => openDrawer(false), 150); });

  // ---------- "you are here" marker for live tracking ----------
  const gpsDot = new THREE.Group(); gpsDot.visible = false; scene.add(gpsDot);
  {
    const blue = 0x1a73e8;
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), new THREE.MeshBasicMaterial({ color: blue, depthTest: false })); core.renderOrder = 12; gpsDot.add(core);
    const rim = new THREE.Mesh(new THREE.SphereGeometry(1.35, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); rim.renderOrder = 11; gpsDot.add(rim);
    const accR = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.16, depthTest: false, side: THREE.DoubleSide }));
    accR.rotation.x = -Math.PI / 2; accR.renderOrder = 10; gpsDot.add(accR); gpsDot.userData.acc = accR;
  }
  let gpsFix = null;   // { x, y, acc, near } in map metres
  let gpsMarkerMoving = false, gpsMarkerStarted = 0;
  const gpsMarkerFrom = new THREE.Vector3(), gpsMarkerTarget = new THREE.Vector3();
  function clearGpsFix() {
    gpsFix = null;
    gpsMarkerMoving = false;
    gpsDot.visible = false;
    requestRender();
  }
  const you = new THREE.Group(); you.visible = false; scene.add(you);
  function updateCampusMarkerDepth() {
    const depthTest = !!(CAMPUS_OD && state.outside);
    [gpsDot, you].forEach((group) => group.traverse((object) => {
      if (!object.material) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (material.depthTest !== depthTest) {
          material.depthTest = depthTest;
          material.needsUpdate = true;
        }
      });
    }));
  }
  const indicatorGroups = Object.fromEntries(['arrow', 'male', 'female'].map((type) => {
    const group = new THREE.Group();
    group.name = `navigation-indicator-${type}`;
    group.visible = type === 'arrow';
    you.add(group);
    return [type, group];
  }));
  const indicatorPreferenceKey = 'sjec.navigationIndicator';
  let preferredIndicator = 'arrow', selectedIndicator = 'arrow';
  try {
    const savedIndicator = localStorage.getItem(indicatorPreferenceKey);
    if (savedIndicator === 'male' || savedIndicator === 'female' || savedIndicator === 'arrow') preferredIndicator = savedIndicator;
    if (savedIndicator === 'arrow' || indicatorGroups[savedIndicator]?.children.length) selectedIndicator = savedIndicator;
  } catch (e) { /* private mode */ }
  let draftIndicator = selectedIndicator, indicatorReturnFocus = null;
  const indicatorSheet = $('indicatorSheet');
  const indicatorChoices = [...indicatorSheet.querySelectorAll('[data-indicator-choice]')];
  const indicatorHelp = $('indicatorHelp');
  const indicatorImages = Object.fromEntries(['male', 'female'].map((type) => [
    type,
    indicatorChoices.find((button) => button.dataset.indicatorChoice === type).querySelector('img'),
  ]));
  const indicatorStatus = { male: 'loading', female: 'loading' };
  const indicatorSprites = {};
  const indicatorTextureLoader = new THREE.TextureLoader();
  const isIndicatorAvailable = (type) => type === 'arrow' || indicatorStatus[type] === 'loaded';
  function loadCharacterIndicator(type) {
    const image = indicatorImages[type];
    const source = image.currentSrc || image.src;
    indicatorTextureLoader.load(source, (texture) => {
      const { width, height } = texture.image;
      if (!width || !height) {
        indicatorStatus[type] = 'error';
        console.error(`The ${type} navigation image has no usable dimensions: ${source}`);
        updateIndicatorPicker();
        return;
      }
      const height3d = 4;
      const characterMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.02,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      characterMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.uWalk = { value: 0 };
        shader.uniforms.uPhase = { value: 0 };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWalk;\nuniform float uPhase;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float armBand = smoothstep(0.43, 0.56, uv.y) * (1.0 - smoothstep(0.76, 0.88, uv.y));
            float leftArm = (1.0 - smoothstep(0.12, 0.39, uv.x)) * armBand;
            float rightArm = smoothstep(0.61, 0.88, uv.x) * armBand;
            float legBand = smoothstep(0.04, 0.14, uv.y) * (1.0 - smoothstep(0.40, 0.52, uv.y));
            float leftLeg = (1.0 - smoothstep(0.43, 0.61, uv.x)) * legBand;
            float rightLeg = smoothstep(0.43, 0.61, uv.x) * legBand;
            float stride = sin(uPhase);
            transformed.x += uWalk * (leftArm - rightArm) * stride * 0.11;
            transformed.x += uWalk * (leftLeg - rightLeg) * stride * 0.09;
            transformed.y += uWalk * (leftLeg * max(0.0, stride) + rightLeg * max(0.0, -stride)) * 0.06;
            transformed.y += uWalk * sin(uPhase * 2.0) * 0.025 * smoothstep(0.43, 0.72, uv.y);`);
        characterMaterial.userData.walkUniforms = shader.uniforms;
      };
      characterMaterial.customProgramCacheKey = () => 'navigation-character-gait-v1';
      const character = new THREE.Mesh(
        new THREE.PlaneGeometry(height3d * width / height, height3d, 16, 32),
        characterMaterial
      );
      character.position.y = height3d / 2;
      character.rotation.y = Math.PI;
      character.renderOrder = 1002;
      indicatorGroups[type].add(character);
      indicatorSprites[type] = character;
      updateCampusMarkerDepth();
      indicatorStatus[type] = 'loaded';
      updateIndicatorPicker();
      if (preferredIndicator === type) setNavigationIndicator(type);
    }, undefined, (error) => {
      indicatorStatus[type] = 'error';
      console.error(`Unable to load the ${type} navigation image from ${source}`, error);
      updateIndicatorPicker();
    });
  }
  function updateIndicatorPicker() {
    indicatorChoices.forEach((button) => {
      const type = button.dataset.indicatorChoice;
      const available = isIndicatorAvailable(type);
      button.disabled = !available;
      button.setAttribute('aria-disabled', available ? 'false' : 'true');
      button.setAttribute('aria-pressed', type === draftIndicator ? 'true' : 'false');
    });
    const failed = Object.entries(indicatorStatus).filter(([, status]) => status === 'error').map(([type]) => type);
    const loading = Object.values(indicatorStatus).some((status) => status === 'loading');
    indicatorHelp.textContent = failed.length
      ? `Could not load the ${failed.join(' and ')} character image${failed.length > 1 ? 's' : ''}. Check assets/characters.`
      : loading
        ? 'Loading character icons...'
        : 'Choose the indicator to use during navigation.';
  }
  function setNavigationIndicator(type) {
    if (!isIndicatorAvailable(type)) return false;
    selectedIndicator = preferredIndicator = type;
    Object.entries(indicatorGroups).forEach(([name, group]) => { group.visible = name === type; });
    try { localStorage.setItem(indicatorPreferenceKey, type); } catch (e) { /* private mode */ }
    requestRender();
    return true;
  }
  function openIndicatorPicker(event) {
    indicatorReturnFocus = event.currentTarget;
    draftIndicator = selectedIndicator;
    updateIndicatorPicker();
    indicatorSheet.hidden = false;
    $('indicatorArrow').focus();
  }
  function closeIndicatorPicker() {
    indicatorSheet.hidden = true;
    if (indicatorReturnFocus) indicatorReturnFocus.focus();
  }
  indicatorChoices.forEach((button) => button.addEventListener('click', () => {
    if (button.disabled) return;
    draftIndicator = button.dataset.indicatorChoice;
    updateIndicatorPicker();
  }));
  $('indicatorOpen').addEventListener('click', openIndicatorPicker);
  $('wcIndicatorOpen').addEventListener('click', openIndicatorPicker);
  $('indicatorClose').addEventListener('click', closeIndicatorPicker);
  $('indicatorCancel').addEventListener('click', closeIndicatorPicker);
  $('indicatorApply').addEventListener('click', () => {
    setNavigationIndicator(draftIndicator);
    closeIndicatorPicker();
  });
  indicatorSheet.addEventListener('click', (event) => {
    if (event.target === indicatorSheet) closeIndicatorPicker();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !indicatorSheet.hidden) closeIndicatorPicker();
  });
  updateIndicatorPicker();
  loadCharacterIndicator('male');
  loadCharacterIndicator('female');
  const arrowShape = (scale) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.62 * scale);
    shape.bezierCurveTo(0.13 * scale, 1.62 * scale, 0.2 * scale, 1.51 * scale, 0.28 * scale, 1.34 * scale);
    shape.lineTo(1.52 * scale, -1.12 * scale);
    shape.bezierCurveTo(1.68 * scale, -1.43 * scale, 1.43 * scale, -1.58 * scale, 1.14 * scale, -1.46 * scale);
    shape.lineTo(0.2 * scale, -1.04 * scale);
    shape.bezierCurveTo(0.07 * scale, -0.98 * scale, -0.07 * scale, -0.98 * scale, -0.2 * scale, -1.04 * scale);
    shape.lineTo(-1.14 * scale, -1.46 * scale);
    shape.bezierCurveTo(-1.43 * scale, -1.58 * scale, -1.68 * scale, -1.43 * scale, -1.52 * scale, -1.12 * scale);
    shape.lineTo(-0.28 * scale, 1.34 * scale);
    shape.bezierCurveTo(-0.2 * scale, 1.51 * scale, -0.13 * scale, 1.62 * scale, 0, 1.62 * scale);
    shape.closePath();
    return shape;
  };
  const borderGeo = new THREE.ExtrudeGeometry(arrowShape(1), { depth: 0.18, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.025, bevelThickness: 0.035, curveSegments: 12 });
  borderGeo.rotateX(-Math.PI / 2);
  const bodyGeo = new THREE.ExtrudeGeometry(arrowShape(0.92), { depth: 0.12, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.02, bevelThickness: 0.025, curveSegments: 12 });
  bodyGeo.rotateX(-Math.PI / 2); bodyGeo.translate(0, 0.15, 0);
  const youOutline = new THREE.Mesh(borderGeo, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.42, metalness: 0.02, emissive: 0x080000, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  youOutline.renderOrder = 1000; indicatorGroups.arrow.add(youOutline);
  const youArrow = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0xff0808, emissive: 0x350000, emissiveIntensity: 0.25, roughness: 0.38, metalness: 0.02, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  youArrow.renderOrder = 1001; indicatorGroups.arrow.add(youArrow);
  let youPos = null, follow = false, youHeadingTarget = null, youMarkerInitialized = false, characterWalking = false;
  let headingUpActive = false, headingCameraYaw = null;
  // The camera follows you while you navigate but keeps the direction the person set; it does not swing round
  // with every turn of the walker. (Set to true to turn the map so that "up" is the way you face.)
  const ROTATE_MAP_WITH_WALKER = false;
  let lastFrontYaw = null;   // the direction the person was looking from, kept for when the view is switched back
  const cameraViewButtons = {
    front: $('cameraFront'),
    top: $('cameraTop'),
  };
  function updateCameraViewButtons() {
    Object.entries(cameraViewButtons).forEach(([mode, button]) => {
      button.classList.toggle('on', mode === cameraViewMode);
      button.setAttribute('aria-pressed', mode === cameraViewMode ? 'true' : 'false');
    });
  }

  function updateNavigationVisual(pos, navigation) {
    const trackingActive = !!(pos && navigation && navigation.active);
    characterWalking = !!(pos && navigation && navigation.walking);
    if (ROTATE_MAP_WITH_WALKER && trackingActive && !headingUpActive && cameraViewMode !== 'front') setCameraView('front');   // only the turning map needs the tilted view
    if (!trackingActive || !headingUpActive) headingCameraYaw = null;
    headingUpActive = trackingActive;
    let redrawRoute = liveUserMarker !== !!pos;
    liveUserMarker = !!pos;
    if (!pos) {
      youHeadingTarget = null;
      youMarkerInitialized = false;
      redrawRoute = redrawRoute || routeTrimActive;
      routeTrimActive = false;
      routeTrimCursor = null;
      routeTrimDirection = 1;
    } else {
      youHeadingTarget = null;
    }
    if (pos && state.res) {
      const cursor = NG.projectPath(state.res.path, pos, {
        segmentIndex: navigation && navigation.segmentIndex,
        distance: navigation && navigation.distance,
        maxOffset: 4,
      });
      if (cursor) {
        const a = state.res.path[cursor.index], b = state.res.path[cursor.index + 1];
        const direction = navigation && navigation.direction === -1 ? -1 : 1;
        const dx = (b.x - a.x) * direction, dy = (b.y - a.y) * direction;
        youHeadingTarget = Math.atan2(-dx, dy);
        if (navigation && navigation.active) {
          cursor.path = state.res.path;
          const directionChanged = routeTrimDirection !== direction;
          const movedAhead = routeTrimCursor && (direction === 1
            ? cursor.progress - routeTrimCursor.progress >= 0.5
            : routeTrimCursor.progress - cursor.progress >= 0.5);
          redrawRoute = !routeTrimCursor || routeTrimCursor.path !== cursor.path || directionChanged || routeTrimCursor.index !== cursor.index || movedAhead;
          routeTrimActive = true;
          if (redrawRoute) routeTrimCursor = cursor;
          routeTrimDirection = direction;
        } else if (routeTrimActive) {
          routeTrimActive = false;
          routeTrimCursor = null;
          routeTrimDirection = 1;
          redrawRoute = true;
        }
      }
    }
    if (redrawRoute) drawRoute();
    requestRender();
  }

  // ---------- live position hook (for step tracking / AR later) ----------
  // window.BlockNav.setStart('6-T1') or .setPosition({floor:'6', x: 20, y: 11.6})
  window.BlockNav = {
    walkSpeed: WALK_SPEED,
    graph: g, data: B, scene, places, byId, floorLabel,
    geoToLocal: (la, lo) => (B.geo ? geoToLocal(la, lo) : null),
    demoPlacement: () => { try { return !!localStorage.getItem(ANCHOR_KEY); } catch (e) { return false; } },
    getState() { return { from: state.from, to: state.to, floor: state.floor }; },
    placeFor(id) { return byId.get(fromUrlId(id)); },
    setStart(id) { const p = byId.get(fromUrlId(id)); if (p) { state.autoStart = false; fromBox.set(p); compute(); } },
    setDestination(id) { const p = byId.get(fromUrlId(id)); if (p) { toBox.set(p); compute(); } },
    setPosition({ floor, x, y, maxDistance = Infinity }) {
      let best = null;
      g.nodes.forEach((n) => { if (n.floor === floor && n.kind === 'corridor') { const d = Math.hypot(n.x - x, n.y - y); if (!best || d < best.d) best = { d, n }; } });
      if (!best || best.d > maxDistance) return false;
      const p = { id: best.n.id, floor, fi: best.n.fi, name: 'Your position', no: '', type: 'here', landmark: true };
      byId.set(p.id, p); best.n.ref = best.n.ref || { name: 'your position' };
      state.autoStart = false; fromBox.set(p); compute(); return true;
    },
    // used by js/tracking.js
    closeDrawer() { if (isPhone()) openDrawer(false); },
    cancelNavigation,
    setCameraView,
    showCampusPreview: frameCampusPreview,
    getRoute() { return { res: state.res, steps: state.steps, from: state.from, to: state.to }; },
    onRoute(cb) { routeListeners.push(cb); },
    showYou(pos, navigation) {
      youPos = pos; you.visible = !!pos;
      updateNavigationVisual(pos, navigation);
    },   // pos = {fi, x, y} in metres, or null
    // jump the camera to a map point (x east, y north in metres) at a given distance, looking from the south-west
    flyTo(x, y, dist = 60, polar = 1.0, azimuth = 0.6) { const t = new THREE.Vector3(x - CX, 0, -(y - CY)); const h = Math.cos(polar) * dist, r = Math.sin(polar) * dist; transitionCamera(t, new THREE.Vector3(t.x + Math.sin(azimuth) * r, h, t.z + Math.cos(azimuth) * r), false); requestRender(); },
    cameraState() { return { target: controls.target.toArray(), distance: camera.position.distanceTo(controls.target), polar: controls.getPolarAngle(), azimuth: controls.getAzimuthalAngle(), pixelRatio: currentPR }; },
    setFollow(on) { follow = !!on; if (!on) { state.browsing = false; state.wasFollowing = false; } },
    focusFloor(code, zoomIn) {
      if (state.browsing) return;   // the walker is looking at another block: leave the view alone
      if (!state.all && !state.outside && state.floor === code && !zoomIn && !(CAMPUS_OD && code === 'G')) return;
      if (state.outside && CAMPUS_OD && code === 'G' && !zoomIn && state.focusPoint && youPos && Math.hypot(state.focusPoint[0] - youPos.x, state.focusPoint[1] - youPos.y) < 25) return;
      state.all = false; state.outside = false; state.floor = code;
      if (CAMPUS_OD && youPos && code === 'G') {
        // which block you are in comes from the route itself (the corridor you are walking), not the map outline
        const zb = youPos.zone !== undefined ? (youPos.zone && B.blocks.find((b) => b.id === youPos.zone && b.indoor)) : undefined;
        const ib = zb !== undefined ? zb : B.blocks.find((b) => b.indoor && youPos.x >= b.rect[0] - 1 && youPos.x <= b.rect[0] + b.rect[2] + 1 && youPos.y >= b.rect[1] - 1 && youPos.y <= b.rect[1] + b.rect[3] + 1);
        if (!ib) { state.outside = true; state.focusBlock = null; state.focusPoint = [youPos.x, youPos.y]; refreshView(true); return; }
      }
      if (B.blocks && youPos) {
        const bk = (youPos.zone && B.blocks.find((b) => b.id === youPos.zone)) || B.blocks.find((b) => youPos.x >= b.rect[0] - 1 && youPos.x <= b.rect[0] + b.rect[2] + 1 && youPos.y >= b.rect[1] - 1 && youPos.y <= b.rect[1] + b.rect[3] + 1);
        if (bk) state.focusBlock = bk.id;
        state.focusPoint = [youPos.x, youPos.y];
        refreshView(true); return;
      }
      refreshView(true);
      if (zoomIn) { camGoal.pos = camGoal.target.clone().add(new THREE.Vector3(0, 0.55, 1).normalize().multiplyScalar(mapEl.clientWidth < 600 ? 70 : 60)); }
    },
    highlightStep(i, scroll = true) {
      const ol = $('steps'); state.activeStep = i;
      [...ol.children].forEach((c, k) => c.classList.toggle('active', k === i));
      // scroll only the directions panel: scrollIntoView would also scroll the whole page and shift the map up
      const li = ol.children[i], box = li && li.closest('.panel');
      if (li && box && scroll) {
        const r = li.getBoundingClientRect(), b = box.getBoundingClientRect(), top = b.top + 72;   // 72: the bar that stays at the top
        if (r.top < top) box.scrollBy({ top: r.top - top, behavior: 'smooth' });
        else if (r.bottom > b.bottom) box.scrollBy({ top: r.bottom - b.bottom, behavior: 'smooth' });
      }
      if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
    },
  };

  // ---------- render loop ----------
  // Phone: the bottom sheet covers the lower part of the map. Shifting the view centre up by half of it puts the centre of
  // what you can see on the camera's target, so a route or a building is framed in the free area, not behind the sheet.
  // (Live View keeps the true centre so the overlay lines up with the camera picture.)
  function sheetShift() {
    if (!matchMedia('(max-width: 760px)').matches || appEl.classList.contains('live-on')) return 0;
    const v = parseFloat(getComputedStyle(appEl).getPropertyValue('--sheet-h')) || 0;
    return Math.round(Math.min(v, mapEl.clientHeight * 0.4) / 2);
  }
  function resize() {
    const w = mapEl.clientWidth, h = mapEl.clientHeight, shift = sheetShift();
    renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h);
    if (shift > 0) camera.setViewOffset(w, h, 0, shift, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    requestRender();
  }
  new ResizeObserver(resize).observe(mapEl);
  window.addEventListener('sheetchange', resize);
  new MutationObserver(resize).observe(appEl, { attributes: true, attributeFilter: ['class'] });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now();
  let renderRaf = 0, renderPending = false, renderDirty = true;
  const clampBefore = new THREE.Vector3();
  const clampDelta = new THREE.Vector3();
  const routePoint = new THREE.Vector3();
  const routeTangent = new THREE.Vector3();
  const routeLookTarget = new THREE.Vector3();
  const youPosition = new THREE.Vector3();
  const followDelta = new THREE.Vector3();
  const headingCameraOffset = new THREE.Vector3();


  function updateHeadingUpCamera(dt) {
    if (!ROTATE_MAP_WITH_WALKER) return false;
    if (!headingUpActive || !you.visible || cameraViewMode !== 'front' || camGoal.t < 1) return false;
    const target = controls.target;
    const offset = headingCameraOffset.copy(camera.position).sub(target);
    const horizontalDistance = Math.hypot(offset.x, offset.z);
    if (horizontalDistance < 0.01) return false;
    if (headingCameraYaw === null) headingCameraYaw = Math.atan2(offset.x, offset.z);
    const targetYaw = you.rotation.y;
    const delta = Math.atan2(
      Math.sin(targetYaw - headingCameraYaw),
      Math.cos(targetYaw - headingCameraYaw)
    );
    headingCameraYaw += delta * (reduce ? 1 : 1 - Math.exp(-dt * 8));
    camera.position.set(
      target.x + Math.sin(headingCameraYaw) * horizontalDistance,
      target.y + offset.y,
      target.z + Math.cos(headingCameraYaw) * horizontalDistance
    );
    camera.lookAt(target);
    return Math.abs(delta) > 0.003;
  }

  function routeBearing() {
    if (you.visible) return you.rotation.y;
    const path = state.res && state.res.path;
    if (path) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        if (a.floor === b.floor && Math.hypot(b.x - a.x, b.y - a.y) > 0.01) return Math.atan2(-(b.x - a.x), b.y - a.y);
      }
    }
    const offset = camera.position.clone().sub(controls.target);
    return Math.atan2(offset.x, offset.z);
  }

  function setCameraView(mode) {
    if (!Object.prototype.hasOwnProperty.call(cameraViewButtons, mode) || mode === cameraViewMode) return;
    if (cameraViewMode === 'front') {
      frontViewDistance = camera.position.distanceTo(controls.target);
      const away = camera.position.clone().sub(controls.target);
      if (Math.hypot(away.x, away.z) > 0.01) lastFrontYaw = Math.atan2(away.x, away.z);
    }
    cameraViewMode = mode;
    updateCameraViewButtons();
    if (headingUpActive && you.visible) {
      follow = true;
      state.browsing = false;
      state.wasFollowing = false;
    }
    const target = headingUpActive && you.visible ? you.position.clone() : controls.target.clone();
    if (mode === 'top') {
      const height = Math.max(50, (frontViewDistance || camera.position.distanceTo(controls.target)) * 1.25);
      transitionCamera(target, topViewPosition(target, height));
      headingCameraYaw = null;
    } else {
      const distance = Math.max(30, frontViewDistance || camera.position.distanceTo(controls.target));
      const height = distance * 0.45;
      const horizontalDistance = Math.sqrt(distance * distance - height * height);
      const yaw = ROTATE_MAP_WITH_WALKER && headingUpActive && you.visible ? you.rotation.y
        : lastFrontYaw !== null && headingUpActive ? lastFrontYaw : routeBearing();
      const pos = target.clone().add(new THREE.Vector3(
        Math.sin(yaw) * horizontalDistance,
        height,
        Math.cos(yaw) * horizontalDistance
      ));
      headingCameraYaw = ROTATE_MAP_WITH_WALKER && headingUpActive && you.visible ? yaw : null;
      transitionCamera(target, pos);
    }
    requestRender();
    requestRender();
  }

  function requestRender() {
    renderDirty = true;
    if (!renderPending) {
      renderPending = true;
      renderRaf = requestAnimationFrame(tick);
    }
  }
  controls.addEventListener('change', requestRender);
  // Grabbing the map cancels any camera animation (it used to fight the finger), and while it is moving the
  // resolution drops on phones so every frame is quick; it sharpens again 250 ms after you let go.
  // Zoom towards whatever you point at (cursor, or the middle of your two fingers), like Google Maps, so you can
  // dive straight into Student Square instead of zooming into the middle and dragging across the campus.
  const zoomRay = new THREE.Raycaster(), zoomPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), zoomHit = new THREE.Vector3(), zoomNdc = new THREE.Vector2();
  function zoomAt(clientX, clientY, factor) {
    if (!isFinite(factor) || factor <= 0) return;
    if (camGoal.t < 1) { camGoal.t = 1; cameraTransitionMode = null; setCameraControlMode(cameraViewMode); }
    const rect = renderer.domElement.getBoundingClientRect();
    zoomNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    zoomRay.setFromCamera(zoomNdc, camera);
    zoomPlane.constant = -controls.target.y;
    const d = camera.position.distanceTo(controls.target);
    const k = Math.max(controls.minDistance, Math.min(controls.maxDistance, d * factor)) / d;
    if (Math.abs(k - 1) < 1e-4) return;
    const hit = zoomRay.ray.intersectPlane(zoomPlane, zoomHit);
    const anchor = hit && hit.distanceTo(camera.position) < controls.maxDistance * 3 ? hit : controls.target;
    camera.position.sub(anchor).multiplyScalar(k).add(anchor);
    controls.target.sub(anchor).multiplyScalar(k).add(anchor);
    requestRender();
  }
  renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    zoomAt(e.clientX, e.clientY, Math.exp(Math.max(-120, Math.min(120, e.deltaY * unit)) * 0.0016 * controls.zoomSpeed));
  }, { passive: false });
  renderer.domElement.addEventListener('dblclick', (e) => zoomAt(e.clientX, e.clientY, 0.45));

  // Two fingers: pinch zooms at the point between them, twisting turns the map; a double tap zooms in there.
  (() => {
    const fingers = new Map();
    let lastAngle = null, lastDist = null, tap = null;
    const el = renderer.domElement;
    const pair = () => { const [a, b] = [...fingers.values()]; return { angle: Math.atan2(b.y - a.y, b.x - a.x), dist: Math.hypot(b.x - a.x, b.y - a.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
      if (fingers.size === 2) { const q = pair(); lastAngle = q.angle; lastDist = q.dist; } else { lastAngle = lastDist = null; }
    });
    el.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX; f.y = e.clientY;
      if (fingers.size !== 2 || lastAngle === null) return;
      const q = pair();
      if (lastDist > 0 && q.dist > 0) zoomAt(q.x, q.y, lastDist / q.dist);
      lastDist = q.dist;
      let d = q.angle - lastAngle; d = Math.atan2(Math.sin(d), Math.cos(d)); lastAngle = q.angle;
      if (cameraViewMode !== 'top' && Math.abs(d) > 0.002) {
        const offset = camera.position.clone().sub(controls.target), c = Math.cos(-d), sn = Math.sin(-d);
        camera.position.set(controls.target.x + offset.x * c - offset.z * sn, camera.position.y, controls.target.z + offset.x * sn + offset.z * c);
        requestRender();
      }
    });
    const up = (e) => {
      const f = fingers.get(e.pointerId);
      if (f && fingers.size === 1 && e.type === 'pointerup' && Math.hypot(f.x - f.x0, f.y - f.y0) < 12 && performance.now() - f.t0 < 300) {
        const now = performance.now();
        if (tap && now - tap.t < 320 && Math.hypot(tap.x - f.x, tap.y - f.y) < 30) { zoomAt(f.x, f.y, 0.45); tap = null; }
        else tap = { t: now, x: f.x, y: f.y };
      }
      fingers.delete(e.pointerId); lastAngle = lastDist = null;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  })();
  let sharpTimer = 0, currentPR = BASE_PR;
  function setRenderScale(pr) {
    if (pr === currentPR) return;
    currentPR = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(mapEl.clientWidth, mapEl.clientHeight, false);
    renderer.render(scene, camera);
  }
  controls.addEventListener('start', () => {
    clearTimeout(sharpTimer);
    if (camGoal.t < 1) { camGoal.t = 1; cameraTransitionMode = null; setCameraControlMode(cameraViewMode); }
    if (COARSE && BASE_PR > 1) setRenderScale(1);
  });
  controls.addEventListener('end', () => {
    clearTimeout(sharpTimer);
    if (COARSE && BASE_PR > 1) sharpTimer = setTimeout(() => { setRenderScale(BASE_PR); requestRender(); }, 250);
  });
  Object.entries(cameraViewButtons).forEach(([mode, button]) => button.addEventListener('click', () => setCameraView(mode)));

  function tick(now) {
    renderRaf = 0;
    renderPending = false;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (camGoal.t < 1) {
      camGoal.t = reduce ? 1 : Math.min(1, camGoal.t + dt * 1.8);
      const e = 1 - Math.pow(1 - camGoal.t, 3);
      controls.target.lerpVectors(camGoal.fromT, camGoal.target, e);
      camera.position.lerpVectors(camGoal.fromP, camGoal.pos, e);
    }
    if (camGoal.t >= 1 && cameraTransitionMode) {
      setCameraControlMode(cameraTransitionMode);
      cameraTransitionMode = null;
    }
    // keep the building in view: the camera can't be panned away from the block
    if (camGoal.t >= 1) {
      const t = controls.target, before = clampBefore.copy(t);
      const top = (B.floors.length - 1) * gap();
      const PAN = (B.view && B.view.pan) || [32, 24];
      if (OD && OD.bounds) {
        // outdoors: keep the target over the campus
        const [bx0, by0, bx1, by1] = OD.bounds;
        t.x = Math.max(bx0 - CX, Math.min(bx1 - CX, t.x));
        t.z = Math.max(-(by1 - CY), Math.min(-(by0 - CY), t.z));
      } else {
        t.x = Math.max(-PAN[0], Math.min(PAN[0], t.x));
        t.z = Math.max(-PAN[1], Math.min(PAN[1], t.z));
      }
      t.y = Math.max(-2, Math.min(top + 2, t.y));
      camera.position.add(clampDelta.copy(t).sub(before));
    }
    controls.update();
    const curve = routeGroup.userData.curve;
    if (curve && routeArrows.length) {
      const curveLength = curve.getLength();
      routeArrows.forEach((a) => {
        if (a.userData.walker) {
          a.visible = !you.visible;                       // live tracking replaces the preview
          a.userData.halo.scale.setScalar(1 + 0.25 * Math.sin(now / 250));
          // walk at about 3 m/s, pause 1 s at the destination, then start again
          a.userData.t = (a.userData.t || 0) + dt;
          const dur = Math.max(2, curveLength / 3);
          a.userData.u = Math.min(1, (a.userData.t % (dur + 1)) / dur);
        } else if (!a.userData.directional && !reduce) a.userData.u = (a.userData.u + dt * 6 / Math.max(1, curveLength)) % 1;
        // rounding can push u just past the end of the path, where three.js returns null
        const u = Math.min(0.999, Math.max(0, a.userData.u));
        const p = curve.getPointAt(u, routePoint);
        if (!p) return;
        const t = curve.getTangentAt(u, routeTangent);
        a.position.copy(p);
        if (t) a.lookAt(routeLookTarget.copy(p).add(t));
        // outdoors the arrows ride on the ground (the route itself is painted on it), so buildings and trees can hide them
        if (state.outside && CAMPUS_OD && OUT && OUT.groundZ && a.userData.directional) a.position.y = OUT.groundZ(p.x + CX, CY - p.z) + 0.6;
      });
    }
    // GPS blue dot: outside view and ground floor, near the campus
    if (gpsFix && !you.visible && (state.outside || state.floor === 'G') && gpsFix.near) {
      gpsDot.visible = true;
      const giG = fidx('G');
      gpsMarkerTarget.set(gpsFix.x - CX, state.outside ? (OUT && OUT.groundZ ? OUT.groundZ(gpsFix.x, gpsFix.y) : 0) + 1.2 : giG * gap() + 0.8, -(gpsFix.y - CY));
      if (gpsMarkerMoving) {
        const progress = Math.min(1, (now - gpsMarkerStarted) / 320);
        const eased = progress * progress * (3 - 2 * progress);
        gpsDot.position.lerpVectors(gpsMarkerFrom, gpsMarkerTarget, eased);
        if (progress >= 1) {
          gpsMarkerMoving = false;
          gpsDot.position.copy(gpsMarkerTarget);
          renderDirty = true;
        }
      } else gpsDot.position.copy(gpsMarkerTarget);
      const r = Math.max(3, Math.min(40, gpsFix.acc));
      gpsDot.userData.acc.scale.set(r, r, r);
    } else {
      gpsDot.visible = false;
      gpsMarkerMoving = false;
    }
    let youAnimating = false;
    if (youPos) {
      const groundY = CAMPUS_OD && state.outside && OUT && OUT.groundZ ? OUT.groundZ(youPos.x, youPos.y) : youPos.fi * gap();
      const p = youPosition.set(youPos.x - CX, groundY, -(youPos.y - CY));
      if (!youMarkerInitialized) {
        you.position.copy(p);
        if (youHeadingTarget !== null) you.rotation.y = youHeadingTarget;
        youMarkerInitialized = true;
      } else {
        you.position.lerp(p, 1 - Math.exp(-dt * 10));
        youAnimating = you.position.distanceTo(p) > 0.025;
        if (youHeadingTarget !== null) {
          const angle = Math.atan2(Math.sin(youHeadingTarget - you.rotation.y), Math.cos(youHeadingTarget - you.rotation.y));
          you.rotation.y += angle * (1 - Math.exp(-dt * 9));
          youAnimating = youAnimating || Math.abs(angle) > 0.003;
        }
      }
      const markerScale = Math.max(0.85, Math.min(1.8, camera.position.distanceTo(controls.target) / 110));
      you.scale.setScalar(markerScale);
      const character = indicatorSprites[selectedIndicator];
      if (character) {
        const uniforms = character.material.userData.walkUniforms;
        if (uniforms) {
          const targetWalk = characterWalking && !reduce ? 1 : 0;
          uniforms.uWalk.value += (targetWalk - uniforms.uWalk.value) * (1 - Math.exp(-dt * 8));
          uniforms.uPhase.value = now * 0.007;
          youAnimating = youAnimating || uniforms.uWalk.value > 0.01;
        }
      }
      if (follow && camGoal.t >= 1) {
        const d = followDelta.set(p.x - controls.target.x, 0, p.z - controls.target.z).multiplyScalar(Math.min(1, dt * 3));
        controls.target.add(d); camera.position.add(d);
      }
    }
    const headingCameraAnimating = updateHeadingUpCamera(dt);
    const routeAnimating = !reduce && routeArrows.some((a) => a.userData.walker || !a.userData.directional);
    const animated = camGoal.t < 1 || routeAnimating || youAnimating || headingCameraAnimating || (gpsDot.visible && gpsMarkerMoving);
    if (renderDirty || animated) {
      renderer.render(scene, camera);
      placeLabels();
      renderDirty = false;
    }
    if (animated || renderPending) {
      if (!renderPending) {
        renderPending = true;
        renderRaf = requestAnimationFrame(tick);
      }
    } else {
      renderRaf = 0;
    }
  }

  // ---------- campus: find the start point from the phone's location (like Google Maps) ----------
  const GEO = B.geo;
  const ANCHOR_KEY = 'cliniflow.gateAnchor';
  if (/[?&]realgps=1\b/.test(location.search)) { try { localStorage.removeItem(ANCHOR_KEY); } catch (e) { /* ignore */ } }
  function anchor() {
    try { const a = JSON.parse(localStorage.getItem(ANCHOR_KEY) || 'null'); if (a && isFinite(a.lat) && isFinite(a.lng)) return Object.assign({}, GEO, a); } catch (e) { /* ignore */ }
    return GEO;
  }
  // phone GPS -> map metres (x east, y north), using the Main Gate as the reference point
  function geoToLocal(lat, lng) {
    const A = anchor();
    const east = (lng - A.lng) * 111320 * Math.cos(A.lat * Math.PI / 180), north = (lat - A.lat) * 110540;
    const r = (A.rotation || 0) * Math.PI / 180;
    return { x: A.x + east * Math.cos(r) - north * Math.sin(r), y: A.y + east * Math.sin(r) + north * Math.cos(r), dist: Math.hypot(east, north) };
  }
  // campus bounds (all blocks + outdoor places), to decide "inside the hospital" or "far away"
  const BOUNDS = (() => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    B.floors.forEach((F) => F.rooms.forEach((rm) => { const [x, y, w2, h2] = rm.rect; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w2); y1 = Math.max(y1, y + h2); }));
    return { x0: x0 - 25, y0: y0 - 25, x1: x1 + 25, y1: y1 + 25 };
  })();
  const fmtDist = (dm) => (dm >= 1000 ? (dm / 1000).toFixed(dm >= 10000 ? 0 : 1) + ' km' : Math.round(dm) + ' m');
  function note(html) { const n = $('locateNote'); if (n) { n.innerHTML = html; n.hidden = !html; } }
  const compass = (dx, dy) => ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'][((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  // entrances people can walk in from outside: the gate, parking, ambulance bay and each block's ground-floor lobby
  const ENTRANCES = (() => {
    const G0 = B.floors.find((f) => f.code === 'G');
    return G0 ? G0.rooms.filter((r) => !r.block || r.type === 'lobby').map((r) => ({ id: r.id, name: r.name, x: r.door[0], y: r.door[1] })) : [];
  })();
  let locating = false, watchId = null, lastAuto = null, lastAutoT = 0;
  function trackingOn() { const t = window.BlockNav && window.BlockNav.tracking; return !!(t && t.state && t.state.on); }
  function useFix(pos, first, previewOnly) {
    const { latitude: la, longitude: lo, accuracy } = pos.coords;
    const L = geoToLocal(la, lo);
    const inside = L.x >= BOUNDS.x0 && L.x <= BOUNDS.x1 && L.y >= BOUNDS.y0 && L.y <= BOUNDS.y1;
    const near = inside || (L.x > BOUNDS.x0 - 120 && L.x < BOUNDS.x1 + 120 && L.y > BOUNDS.y0 - 120 && L.y < BOUNDS.y1 + 120);
    gpsFix = near ? { x: L.x, y: L.y, acc: accuracy, near } : null;
    if (gpsFix) {
      const giG = fidx('G');
      gpsMarkerTarget.set(L.x - CX, state.outside ? (OUT && OUT.groundZ ? OUT.groundZ(L.x, L.y) : 0) + 1.2 : giG * gap() + 0.8, -(L.y - CY));
      if (gpsDot.visible) {
        gpsMarkerFrom.copy(gpsDot.position);
        gpsMarkerMoving = gpsMarkerFrom.distanceToSquared(gpsMarkerTarget) > 0.01;
        gpsMarkerStarted = performance.now();
      } else gpsMarkerMoving = false;
    } else {
      gpsMarkerMoving = false;
      gpsDot.visible = false;
    }
    requestRender();
    if (previewOnly) return;   // still improving: show the dot and its honest accuracy ring, but do not set the route start yet
    const fromIsGps = !state.from || state.from.type === 'here' || (state.from.id === (B.defaults || {}).from && first);
    if (inside) {
      // keep the start on the blue dot while you walk (unless you picked another start, or Start walking is on)
      const moved = !lastAuto || Math.hypot(L.x - lastAuto.x, L.y - lastAuto.y) > 8;
      const apply = () => { window.BlockNav.setPosition({ floor: 'G', x: L.x, y: L.y }); lastAuto = { x: L.x, y: L.y }; lastAutoT = Date.now(); };
      if (!trackingOn() && (first || (fromIsGps && moved))) {
        clearTimeout(useFix.pending);
        const wait = first ? 0 : Math.max(0, 4000 - (Date.now() - lastAutoT));   // at most one re-route every 4 s
        if (wait === 0) apply(); else useFix.pending = setTimeout(() => { if (!trackingOn()) apply(); }, wait);
      }
      if (first) {
        note(`📍 You're here (±${Math.round(accuracy)} m) — the blue dot follows you. Upstairs? Scan the QR code on the nearest door to set your floor.${accuracy <= 30 ? ' <button type="button" class="linkish" id="calibGate">Standing at the Main Gate but the dot is elsewhere? Calibrate</button>' : ''}`);
        const c = $('calibGate');
        if (c) c.onclick = () => {
          try { localStorage.setItem(ANCHOR_KEY, JSON.stringify({ lat: la, lng: lo })); } catch (e) { /* ignore */ }
          lastAuto = null; useFix(pos, true);
          note('📍 Calibrated: this phone now treats where you stand as the Main Gate (accuracy ±' + Math.round(accuracy) + ' m). Reload with ?realgps=1 to undo.');
        };
      }
      return;
    }
    if (!first) return;
    const cxm = (BOUNDS.x0 + BOUNDS.x1) / 2, cym = (BOUNDS.y0 + BOUNDS.y1) / 2;
    const away = Math.hypot(L.x - cxm, L.y - cym);
    if (away < 3000 && ENTRANCES.length) {
      // nearby: start from the closest way in, not always the Main Gate
      let best = ENTRANCES[0], bd = 1e12;
      ENTRANCES.forEach((e) => { const dd = Math.hypot(e.x - L.x, e.y - L.y); if (dd < bd) { bd = dd; best = e; } });
      const p = byId.get(best.id); if (p) { state.autoStart = false; fromBox.set(p); compute(); }
      note(`📍 You're ${fmtDist(bd)} ${compass(L.x - cxm, L.y - cym)} of the campus. Routes start at the nearest entrance: <b>${best.name}</b>. <button type="button" class="linkish" id="setGateHere">Demo only: place the campus around me</button>`);
    } else {
      state.autoStart = false; fromBox.set(byId.get((B.defaults || {}).from)); compute();
      note(`You're ${fmtDist(L.dist)} from the campus, so routes start at the Main Gate. <button type="button" class="linkish" id="setGateHere">Demo only: place the campus around me</button>`);
    }
    const g = $('setGateHere');
    if (g) g.onclick = () => {
      try { localStorage.setItem(ANCHOR_KEY, JSON.stringify({ lat: la, lng: lo })); } catch (e) { /* ignore */ }
      lastAuto = null;
      useFix(pos, true);
      note('📍 Demo placement on: the campus is placed so you stand at its Main Gate (this phone only). GPS positions no longer match the real campus; reload with ?realgps=1 to undo.');
    };
  }
  function locateMe(auto) {
    const btn = $('locateBtn');
    if (!GEO) return;
    if (!navigator.geolocation || !window.isSecureContext) { note('Location needs the https site and a phone with GPS. Scan a door QR code or pick your start.'); return; }
    if (locating) return;
    locating = true; if (btn) btn.classList.add('busy');
    if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    // A phone's first location is often a rough one from Wi-Fi or mobile towers (hundreds of metres off, which is how
    // you could end up "at the ground" while standing at the gate). So we keep listening until the GPS itself is
    // accurate, show how accurate it is, and only then place you.
    const GOOD = 30, ACCEPT = 80, GIVE_UP = 40000;
    note('📍 Finding your location… step into the open for a better signal.');
    let best = null, settled = false, wid = null;
    const keepFollowing = () => {
      if (watchId !== null) { navigator.geolocation.clearWatch(watchId); }
      watchId = wid;   // the same watch keeps running as the live "follow me" watch
    };
    const settle = (approximate) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      locating = false; if (btn) btn.classList.remove('busy');
      lastAuto = null;
      useFix(best, true);
      if (approximate) note(`📍 Approximate location (±${Math.round(best.coords.accuracy)} m) — GPS is still weak here. The blue dot will sharpen as the signal improves.`);
      keepFollowing();
    };
    const fail = (err) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      navigator.geolocation.clearWatch(wid);
      locating = false; if (btn) btn.classList.remove('busy');
      clearGpsFix();
      note(err && err.code === 1
        ? 'Location is blocked. Tap the 🔒 next to the address → Permissions → Location → Allow, then tap 📍.'
        : 'Couldn\'t get an accurate GPS fix (common indoors or under cover). Step into the open and tap 📍, or scan the QR code on the nearest door.');
    };
    const onPos = (pos) => {
      if (settled) { if (pos.coords.accuracy <= 40) useFix(pos, false); return; }
      if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
      const acc = Math.round(best.coords.accuracy);
      if (best.coords.accuracy <= GOOD) { settle(false); return; }
      useFix(best, true, true);   // dot + accuracy ring only
      note(`📍 Improving GPS… currently ±${acc} m. Waiting for under ${GOOD} m so you are not placed in the wrong spot.`);
    };
    wid = navigator.geolocation.watchPosition(onPos, (err) => {
      if (err.code === 1 || !best) { if (settled) { clearGpsFix(); note(err.code === 1 ? 'Location permission was revoked. Allow location access and try again.' : 'GPS updates are temporarily unavailable.'); } else fail(err); }
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    const timer = setTimeout(() => { if (best && best.coords.accuracy <= ACCEPT) settle(true); else fail(); }, GIVE_UP);
  }
  if (GEO) {
    const field = $('from').parentNode;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'locateBtn'; b.className = 'locate-btn';
    b.title = 'Use my location'; b.setAttribute('aria-label', 'Use my location');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3" stroke="currentColor" stroke-width="2"/></svg>';
    b.onclick = () => locateMe(false);
    field.style.position = 'relative'; field.appendChild(b);
    const n = document.createElement('div'); n.id = 'locateNote'; n.className = 'locate-note'; n.hidden = true;
    field.parentNode.parentNode.insertBefore(n, field.parentNode.nextSibling);
  }

  // ---------- start ----------
  resize();
  const u = readUrl();
  const DEF = B.defaults || { from: 'G-LOBBY', to: '6-IOT' };
  if (u.from) state.autoStart = false;
  fromBox.set(u.from || byId.get(DEF.from));
  toBox.set(u.to || (u.from ? null : byId.get(DEF.to)));
  compute();
  refreshView(false);
  // like Google Maps: try to find where you are (only if no start came from a QR code / link)
  if (GEO && !u.from) setTimeout(() => locateMe(true), 700);
  requestRender();
})();
