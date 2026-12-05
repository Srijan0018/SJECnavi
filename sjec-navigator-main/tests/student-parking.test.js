import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../js/graph.js', import.meta.url), 'utf8'), context);
vm.runInContext(readFileSync(new URL('../data/sjec_campus.js', import.meta.url), 'utf8'), context);

test('Student Parking is a selectable destination connected to campus paths', () => {
  const building = context.window.BUILDING;
  const parking = building.floors.find((floor) => floor.code === 'G').rooms.find((room) => room.id === 'G-STUDENT-PARKING');

  assert.ok(parking);
  assert.equal(parking.name, 'Student Parking');
  assert.equal(parking.type, 'outdoor');

  const graph = context.window.NavGraph.build(building);
  const route = context.window.NavGraph.route(graph, 'G-MAINGATE', parking.id);

  assert.ok(route, 'the campus path network should reach Student Parking');
  assert.equal(route.path.at(-1).id, `${parking.id}#door`);
  assert.equal(route.path.at(-1).x, parking.door[0]);
  assert.equal(route.path.at(-1).y, parking.door[1]);
});
