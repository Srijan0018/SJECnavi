import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../data/sjec_outdoor.js', import.meta.url), 'utf8'), context);

function containsOrTouches(polygon, point) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    const dot = (x - xi) * (xj - xi) + (y - yi) * (yj - yi);
    const lengthSquared = (xj - xi) ** 2 + (yj - yi) ** 2;
    if (Math.abs(cross) <= 1e-6 && dot >= -1e-6 && dot <= lengthSquared + 1e-6) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

test('Academic Block III rooftop geometry stays on its footprint and roofline', () => {
  const campus = context.window.SJEC_OUTDOOR;
  const building = campus.buildings.find((item) => item.id === 'bldg-ab3');
  // AB-III's solar rows (traced from aerial imagery) replace the old OSM roof parts, which sat off the walls
  const solarRoofs = (campus.solar || []).filter((item) => item.b === building.id);

  assert.ok(building);
  assert.ok(solarRoofs.length > 0);
  assert.equal(campus.roofs.filter((item) => item.b === building.id).length, 0, 'no detached roof parts left on AB-III');
  solarRoofs.forEach((roof) => {
    assert.ok(roof.z > building.h && roof.z - building.h <= 1.5, 'solar rows must sit just above the roofline');
    roof.poly.forEach((point, index) => {
      const next = roof.poly[(index + 1) % roof.poly.length];
      for (let step = 0; step <= 10; step++) {
        const ratio = step / 10;
        const sample = [
          point[0] + (next[0] - point[0]) * ratio,
          point[1] + (next[1] - point[1]) * ratio,
        ];
        assert.ok(containsOrTouches(building.poly, sample), 'solar roof must remain within the building footprint');
      }
    });
  });
});

test('every roof part sits inside its own building, and buildings sit on the terrain', () => {
  const campus = context.window.SJEC_OUTDOOR;
  const byId = Object.fromEntries(campus.buildings.map((b) => [b.id, b]));
  (campus.roofs || []).forEach((roof) => {
    const b = byId[roof.b];
    assert.ok(b, `roof part ${roof.b} has a building`);
    // every corner on the building or within an eave overhang (0.6 m) of its walls
    const edgeDist = ([x, y]) => Math.min(...b.poly.map((a, i) => {
      const q = b.poly[(i + 1) % b.poly.length], dx = q[0] - a[0], dy = q[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }));
    roof.poly.forEach((p) => assert.ok(containsOrTouches(b.poly, p) || edgeDist(p) <= 0.6, `roof part of ${roof.b} is on its building`));
  });
  const T = campus.terrain;
  assert.ok(T && T.z.length === T.nx * T.ny, 'terrain grid present');
  campus.buildings.forEach((b) => assert.ok(Number.isFinite(b.base), `${b.id} has a ground level`));
  assert.ok(campus.amphi.sunken && campus.amphi.base < campus.amphi.rim, 'amphitheatre is below the surrounding ground');
});
