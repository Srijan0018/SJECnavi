/*
 * Refines data/sjec_outdoor.js (made by tools/build_sjec_outdoor.py) with:
 *  - roads and footpaths drawn from the current OpenStreetMap ways (tools/sjec/sjec_real_highways.json),
 *    the same ways the navigation uses, so the drawn roads and the routes line up;
 *  - corrections traced from aerial imagery (tools/sjec/traced_esri.json): the canteen building (with the
 *    Punjab National Bank inside), car parks, link blocks between AB-II, AB-III and AB-IV, lab sheds, the
 *    sports ground, the AB-I basketball court, the Josarena amphitheatre and rooftop solar arrays;
 *  - building colours: roofs measured from the aerial image, walls from photos of the campus.
 * Idempotent: safe to run again. Run: npm run build:outdoor-refine (then npm run build:campus-data)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
global.window = global;
eval(fs.readFileSync(path.join(ROOT, 'data', 'block3.js'), 'utf8'));
eval(fs.readFileSync(path.join(ROOT, 'data', 'sjec_outdoor.js'), 'utf8'));
const B3 = window.BLOCK3, OD = window.SJEC_OUTDOOR;
const TR = JSON.parse(fs.readFileSync(path.join(__dirname, 'sjec', 'traced_esri.json'), 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- lon/lat -> campus metres (same transform as the buildings; checked below) ----------
const polygonCentroid = (poly) => { let a = 0, x = 0, y = 0; for (let i = 0; i < poly.length; i++) { const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], c = ax * by - bx * ay; a += c; x += (ax + bx) * c; y += (ay + by) * c; } return [x / (3 * a), y / (3 * a)]; };
const rawBuildings = JSON.parse(fs.readFileSync(path.join(__dirname, 'sjec', 'sjec_real_buildings.json'), 'utf8')).features;
const ring = (g) => (g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0]);
const open = (r) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);
const fit = OD.fit, [lon0, lat0] = fit.origin, KX = 111320 * Math.cos(lat0 * Math.PI / 180), KY = 110540;
const m = ([lon, lat]) => [(lon - lon0) * KX, (lat - lat0) * KY];
const [ox, oy] = fit.osmCentroid || polygonCentroid(open(ring(rawBuildings.find((f) => f.properties.id === 'bldg-ab3').geometry)).map(m));
const [bx, by] = fit.block3Centroid || polygonCentroid(B3.outline);
const ang = fit.rotateDeg * Math.PI / 180, cs = Math.cos(ang), sn = Math.sin(ang);
const L = (ll) => { const [x0, y0] = m(ll), x = x0 - ox, y = y0 - oy; return [r2(x * cs - y * sn + bx), r2(x * sn + y * cs + by)]; };
{
  let worst = 0;
  rawBuildings.forEach((f) => {
    const d = OD.buildings.find((b) => b.id === f.properties.id && b.poly.length === open(ring(f.geometry)).length);
    if (!d || f.properties.id === 'bldg-main-gate') return;
    open(ring(f.geometry)).forEach((p, i) => { const q = L(p); worst = Math.max(worst, Math.hypot(q[0] - d.poly[i][0], q[1] - d.poly[i][1])); });
  });
  if (worst > 0.05) throw new Error(`transform check failed (${worst.toFixed(2)} m)`);
}

// ---------- 1. roads from OpenStreetMap ----------
const WIDTH = { trunk: 9, primary: 8, secondary: 7, tertiary: 7, residential: 6, unclassified: 6, service: 4, living_street: 5, pedestrian: 4, footway: 2.4, path: 2, steps: 2.4, track: 3, cycleway: 2 };
const [X0, Y0, X1, Y1] = OD.bounds, M = 80;
const near = (p) => p[0] > X0 - M && p[0] < X1 + M && p[1] > Y0 - M && p[1] < Y1 + M;
const roads = [];
JSON.parse(fs.readFileSync(path.join(__dirname, 'sjec', 'sjec_real_highways.json'), 'utf8')).features.forEach((f) => {
  const p = f.properties || {};
  if (!f.geometry || f.geometry.type !== 'LineString' || !WIDTH[p.highway]) return;
  const pts = f.geometry.coordinates.map(L);
  let run = [];
  const flush = () => { if (run.length > 1) roads.push({ name: p.name || '', kind: p.highway, ped: ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(p.highway), w: WIDTH[p.highway], pts: run, osm: p.osm_id }); run = []; };
  pts.forEach((q, i) => { if (near(q) || (i > 0 && near(pts[i - 1])) || (i + 1 < pts.length && near(pts[i + 1]))) run.push(q); else flush(); });
  flush();
});
OD.roads = roads;

// ---------- 2. buildings ----------
const ACADEMIC_WALL = '#d8d1a1';   // pale olive-cream walls of the academic blocks (SJEC drone photo)
const WALL = {
  'bldg-ab1': ACADEMIC_WALL, 'bldg-ab2': ACADEMIC_WALL, 'bldg-ab3': ACADEMIC_WALL, 'bldg-ab4': ACADEMIC_WALL,
  'bldg-civil-south': ACADEMIC_WALL, 'bldg-mech-complex': ACADEMIC_WALL, 'bldg-link-ab2-ab4': ACADEMIC_WALL, 'bldg-link-ab2-ab3': ACADEMIC_WALL,
  'bldg-lab-sheds': '#d9d2ad', 'bldg-admin': '#c5c296',               // Administrative Block: sage-olive (college photo)
  'bldg-chapel': '#f2f0e8', 'bldg-bethania': '#ece9df', 'bldg-guesthouse': '#ece9df',
  'bldg-gents-hostel': ACADEMIC_WALL, 'bldg-girls-hostel': ACADEMIC_WALL, 'bldg-canteen': '#ddd5b0', 'bldg-canteen-main': '#ddd5b0',
  'bldg-depot': '#9ea3a3', 'bldg-shed-canteen': '#a4a6a1', 'bldg-mech-workshop': '#a7aba4', 'bldg-substation': '#c9c4b4',
};
const PINK_TILES = '#c9736c';      // faded Mangalore tile / coated sheet roofs (aerial + drone photo)
const roofOf = (id, measured) => {
  if (id === 'bldg-ab2') return PINK_TILES;              // almost the whole roof is solar panels; seen pink at the edges
  const c = measured || PINK_TILES;
  return c;
};
// remove pieces that were placed by hand but are not separate buildings
OD.buildings = OD.buildings.filter((b) => !TR.remove.includes(b.id));
OD.roofs = OD.roofs.filter((r) => !TR.remove.includes(r.b));
TR.buildings.forEach((t) => {
  const poly = t.lonlat.map(L);
  const ex = OD.buildings.find((b) => b.id === t.id);
  if (ex) {
    ex.poly = poly;
    if (t.name) ex.name = t.name;
    if (t.contains) ex.contains = t.contains;
    OD.roofs = OD.roofs.filter((r) => r.b !== t.id);     // the old roof parts no longer fit the traced outline
    if (t.roofMeasured) TR.roofMeasured[t.id] = t.roofMeasured;   // colour measured inside the traced outline
  } else {
    OD.buildings.push({ id: t.id, name: t.name, short: t.short, cat: t.cat, levels: t.levels, h: t.h, roof: t.roof, wall: '#d8d1a1', roofColor: t.roofMeasured, poly, link: t.link || null, traced: true });
  }
});
const lassi = OD.buildings.find((b) => b.id === 'bldg-canteen');
if (lassi) { lassi.name = 'Lassi Corner (Food Court)'; lassi.short = 'Lassi Corner'; }
OD.buildings.forEach((b) => {
  if (WALL[b.id]) b.wall = WALL[b.id];
  b.roofColor = roofOf(b.id, TR.roofMeasured[b.id] || b.roofColor);
});
// AB-II: a flat roof almost entirely under solar panels, about 8 storeys (drone photo)
const ab2 = OD.buildings.find((b) => b.id === 'bldg-ab2');
if (ab2) { ab2.roof = 'flat'; ab2.levels = 8; ab2.h = 30; OD.roofs = OD.roofs.filter((r) => r.b !== 'bldg-ab2'); }
// AB-III: pink hipped roof carrying rows of solar panels (not an all-black roof)
const ab3 = OD.buildings.find((b) => b.id === 'bldg-ab3');
if (ab3) {
  ab3.roof = 'hipped';
  // a low-pitched tile roof: the panel rows sit just above it, as in the aerial image
  OD.roofs.filter((r) => r.b === 'bldg-ab3').forEach((r) => { r.color = TR.roofMeasured['bldg-ab3'] || PINK_TILES; r.base = ab3.h - 0.2; r.h = ab3.h + 1.2; r.name = 'Academic Block III roof'; });
}
// Administrative Block: flat terraces round a square tiled roof with a skylight in the middle (aerial image)
const admin = OD.buildings.find((b) => b.id === 'bldg-admin');
if (admin && TR.adminRoof) {
  admin.roof = 'flat';
  OD.roofs = OD.roofs.filter((r) => r.b !== 'bldg-admin');
  const sq = TR.adminRoof.lonlat.map(L), cx = sq.reduce((a, p) => a + p[0], 0) / 4, cy = sq.reduce((a, p) => a + p[1], 0) / 4;
  OD.roofs.push({ b: 'bldg-admin', name: 'Administrative Block tiled roof', base: admin.h + 0.9, h: admin.h + 3.6, color: TR.adminRoof.color, poly: sq, hip: true, shrink: 0.42 });
  OD.roofs.push({ b: 'bldg-admin', name: 'Administrative Block skylight', base: admin.h + 3.5, h: admin.h + 3.8, color: TR.adminRoof.skylight, poly: sq.map(([x, y]) => [r2(cx + (x - cx) * 0.42), r2(cy + (y - cy) * 0.42)]) });
}
// roof parts from the old data mostly sat beside their buildings (0-60 % overlap): keep only parts that sit
// (almost) entirely on their own building; every other roof is generated from the footprint in js/outdoor.js
{
  const inP = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  OD.roofs = OD.roofs.filter((r) => {
    const b = OD.buildings.find((x) => x.id === r.b); if (!b) return false;
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]); let n = 0, k = 0;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.6) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.6) { if (!inP([x, y], r.poly)) continue; n++; if (inP([x, y], b.poly)) k++; }
    return n > 0 && k / n > 0.95 && r.b !== 'bldg-ab3';
  });
  const ab3b = OD.buildings.find((b) => b.id === 'bldg-ab3'); if (ab3b) { ab3b.roofRise = 1.0; ab3b.roofColor = TR.roofMeasured['bldg-ab3'] || ab3b.roofColor; }
}
OD.roofs.forEach((r) => { if (r.b !== 'bldg-ab3' && r.b !== 'bldg-chapel') { const b = OD.buildings.find((x) => x.id === r.b); if (b && r.color === '#852b1b') r.color = b.roofColor; } });

// ---------- 3. grounds: car parks, sports ground, AB-I court ----------
const dropGround = (g) => /^court-/.test(g.id) || ['plaza-courts', 'ground-running-track', 'ground-football-pitch', 'ground-sports'].includes(g.id) || /^parking-/.test(g.id);
OD.grounds = OD.grounds.filter((g) => !dropGround(g));
OD.marks = [];                                     // old track / pitch / court lines did not match the ground
OD.grounds.push({ id: TR.ground.id, type: 'sports_ground', color: '#c89a72', poly: TR.ground.lonlat.map(L), name: TR.ground.name });
TR.parking.forEach((p) => OD.grounds.push({ id: p.id, type: 'parking', color: '#8a8b86', poly: p.lonlat.map(L), name: p.name }));
OD.grounds.push({ id: 'court-basketball-ab1', type: 'basketball_court', color: '#9aa3a8', poly: TR.basketball.lonlat.map(L), name: 'Basketball court' });

// ---------- 4. Josarena amphitheatre ----------
{
  const A0 = TR.amphitheatre, [sx, sy] = L(A0.stage_lonlat);
  // x, y = stage centre; seats fan out round seatMid and step down into the ground towards the stage
  OD.amphi = { x: sx, y: sy, r: A0.outer_r_m, stageDir: (A0.seat_mid_deg + 180) % 360, span: A0.span_deg, depth: A0.depth_m, sunken: true, traced: true };
}
// volleyball court (fenced court by the sports ground)
if (TR.volleyball) { OD.grounds = OD.grounds.filter((g) => g.id !== 'court-volleyball'); OD.grounds.push({ id: 'court-volleyball', type: 'volleyball_court', color: '#9aa3a8', poly: TR.volleyball.lonlat.map(L), name: TR.volleyball.name, fenced: true }); }

// ---------- 5. rooftop solar ----------
const bH = (id) => { const b = OD.buildings.find((x) => x.id === id); return b ? b.h : 0; };
OD.solar = TR.solar.map((s) => {
  const poly = s.lonlat.map(L);
  let z = bH(s.b) + 1.1;                              // flat roofs: above the 0.9 m parapet
  if (s.b === 'bldg-ab3') z = bH(s.b) + 1.15;          // above the low tiled roof (rise 1 m)
  return { b: s.b, poly, z: r2(z) };
});

// ---------- 5b. terrain (SRTM 1 arc-second via OpenTopoData; about 30 m cells, vertical error a few metres) ----------
// Heights are metres relative to the academic core. Buildings, courts, car parks and the sports ground sit on
// level pads (as built); the amphitheatre bowl is cut into the ground.
{
  const DEM = JSON.parse(fs.readFileSync(path.join(__dirname, 'sjec', 'dem_srtm30.json'), 'utf8'));
  const lats = [...new Set(DEM.points.map((p) => p[0]))].sort((a, b) => a - b), lons = [...new Set(DEM.points.map((p) => p[1]))].sort((a, b) => a - b);
  const R = lats.length, C = lons.length, Z = Array.from({ length: R }, () => new Array(C).fill(0));
  DEM.points.forEach(([la, lo, z]) => { Z[lats.indexOf(la)][lons.indexOf(lo)] = z; });
  // light smoothing (SRTM noise, tree canopy)
  const Zs = Z.map((row, r) => row.map((_, c) => { let s = 0, w = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= R || cc >= C) continue; const k = dr === 0 && dc === 0 ? 4 : dr === 0 || dc === 0 ? 2 : 1; s += Z[rr][cc] * k; w += k; } return s / w; }));
  // local metres -> fractional DEM row/col (affine fit through the grid corners)
  const p00 = L([lons[0], lats[0]]), p01 = L([lons[C - 1], lats[0]]), p10 = L([lons[0], lats[R - 1]]);
  const ex = [(p01[0] - p00[0]) / (C - 1), (p01[1] - p00[1]) / (C - 1)], ey = [(p10[0] - p00[0]) / (R - 1), (p10[1] - p00[1]) / (R - 1)];
  const det = ex[0] * ey[1] - ex[1] * ey[0];
  const demAt = (x, y) => {
    const dx = x - p00[0], dy = y - p00[1];
    let c = (dx * ey[1] - dy * ey[0]) / det, r = (ex[0] * dy - ex[1] * dx) / det;
    c = Math.max(0, Math.min(C - 1.001, c)); r = Math.max(0, Math.min(R - 1.001, r));
    const c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0;
    return Zs[r0][c0] * (1 - fc) * (1 - fr) + Zs[r0][c0 + 1] * fc * (1 - fr) + Zs[r0 + 1][c0] * (1 - fc) * fr + Zs[r0 + 1][c0 + 1] * fc * fr;
  };
  const core = ['bldg-ab1', 'bldg-ab2', 'bldg-ab3', 'bldg-admin'].map((id) => OD.buildings.find((b) => b.id === id)).filter(Boolean);
  const cen = (poly) => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
  const datum = core.reduce((a, b) => a + demAt(...cen(b.poly)), 0) / core.length;
  const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
  const distTo = (pt, poly) => { let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(pt, poly[i], poly[(i + 1) % poly.length])); return d; };
  const meanUnder = (poly) => { const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); let s = 0, n = 0; for (let x = Math.min(...xs); x <= Math.max(...xs); x += 3) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 3) if (inPoly([x, y], poly)) { s += demAt(x, y) - datum; n++; } return n ? s / n : demAt(...cen(poly)) - datum; };
  // pads: buildings, then the flat grounds (car parks, courts, sports ground, plazas)
  const pads = [];
  OD.buildings.forEach((b) => { b.base = r2(meanUnder(b.poly)); pads.push({ poly: b.poly, z: b.base, blend: 7 }); });
  OD.grounds.forEach((g) => { if (/amphitheatre|monument/.test(g.type)) return; g.base = r2(meanUnder(g.poly)); pads.push({ poly: g.poly, z: g.base, blend: /sports_ground/.test(g.type) ? 10 : 5 }); });
  const A2 = OD.amphi;
  if (A2) { A2.rim = r2(demAt(A2.x, A2.y) - datum); A2.base = r2(A2.rim - A2.depth); }
  const STEP = 5, [bx0, by0, bx1, by1] = OD.bounds, PAD = 160;
  const gx0 = Math.floor((bx0 - PAD) / STEP) * STEP, gy0 = Math.floor((by0 - PAD) / STEP) * STEP;
  const nx = Math.ceil((bx1 + PAD - gx0) / STEP) + 1, ny = Math.ceil((by1 + PAD - gy0) / STEP) + 1;
  const zs = new Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = gx0 + i * STEP, y = gy0 + j * STEP;
    let z = demAt(x, y) - datum, wsum = 0, zsum = 0, wmax = 0;
    for (const p of pads) {
      const inside = inPoly([x, y], p.poly), d = inside ? 0 : distTo([x, y], p.poly);
      if (d > p.blend) continue;
      const t = 1 - d / p.blend, w = inside ? 1 : t * t * (3 - 2 * t);
      wsum += w; zsum += w * p.z; wmax = Math.max(wmax, w);
    }
    if (wsum > 0) z = z * (1 - wmax) + (zsum / wsum) * wmax;
    if (A2) {   // the bowl: stage level inside, back to the rim just outside the top terrace
      const d = Math.hypot(x - A2.x, y - A2.y);
      if (d < A2.r + 1) z = A2.base; else if (d < A2.r + 7) { const t = (d - A2.r - 1) / 6; z = A2.base + (z - A2.base) * t * t * (3 - 2 * t); }
    }
    zs[j * nx + i] = Math.round(z * 10);   // decimetres
  }
  OD.terrain = { x0: gx0, y0: gy0, step: STEP, nx, ny, z: zs, datum: Math.round(datum * 10) / 10, source: DEM.source, units: 'decimetres above the academic-core datum' };
}

// ---------- 6. trees: none on roads, car parks, the ground or inside buildings ----------
const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const CELL = 25, grid = new Map(), key = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
OD.roads.forEach((r) => { for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10) + 1; for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const kk = `${Math.floor(x / CELL) + dx},${Math.floor(y / CELL) + dy}`; if (!grid.has(kk)) grid.set(kk, new Set()); grid.get(kk).add(r); } } } });
const clearPolys = OD.grounds.filter((g) => /parking|sports_ground|basketball|plaza/.test(g.type)).map((g) => g.poly).concat(OD.buildings.map((b) => b.poly));
const A = OD.amphi;
const blocked = (x, y) => {
  for (const r of grid.get(key(x, y)) || []) for (let i = 1; i < r.pts.length; i++) if (segD([x, y], r.pts[i - 1], r.pts[i]) < r.w / 2 + 1.2) return true;
  if (clearPolys.some((p) => inside([x, y], p))) return true;
  if (A && Math.hypot(x - A.x, y - A.y) < A.r + 3) return true;
  return false;
};
const before = OD.trees.length + OD.palms.length;
OD.trees = OD.trees.filter((t) => !blocked(t[0], t[1]));
OD.palms = OD.palms.filter((t) => !blocked(t[0], t[1]));
OD.refined = { source: TR.source, date: '2026-12-12', roads: 'OpenStreetMap ways', removedTrees: before - OD.trees.length - OD.palms.length };

const OUT = path.join(ROOT, 'data', 'sjec_outdoor.js');
fs.writeFileSync(OUT, '/* SJEC campus outdoors, generated by tools/build_sjec_outdoor.py from OpenStreetMap data (ODbL),\n   refined by tools/refine_sjec_outdoor.js (OSM roads, aerial-traced corrections, campus colours). Do not edit by hand. */\nwindow.SJEC_OUTDOOR = ' + JSON.stringify(OD) + ';\n');
console.log(`roads ${OD.roads.length}, buildings ${OD.buildings.length}, grounds ${OD.grounds.length}, solar arrays ${OD.solar.length}, trees removed ${OD.refined.removedTrees}`);
