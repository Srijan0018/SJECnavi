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
  const solarRoofs = campus.roofs.filter((item) => item.b === building.id);

  assert.ok(building);
  assert.ok(solarRoofs.length > 0);
  solarRoofs.forEach((roof) => {
    assert.ok(Math.abs(roof.base - building.h) <= 0.25, 'solar roof must start at the building roofline');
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
