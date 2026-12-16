import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../data/block3.js', import.meta.url), 'utf8'), context);
vm.runInContext(readFileSync(new URL('../js/graph.js', import.meta.url), 'utf8'), context);
const block = context.window.BLOCK3;
const NavGraph = context.window.NavGraph;
const floorByCode = new Map(block.floors.map((floor) => [floor.code, floor]));
const campusContext = { window: {} };
vm.createContext(campusContext);
vm.runInContext(readFileSync(new URL('../data/sjec_campus.js', import.meta.url), 'utf8'), campusContext);

test('Academic Block III plans contain distinct floor-specific rooms', () => {
  assert.deepEqual(Array.from(floorByCode.keys()), ['G', '1', '2', '3', '4', '5', '6', '7']);

  const expectedRooms = {
    '1': ['Maths HOD', 'Maths Staff Room', 'Faculty Amenities', 'Lab', '3106'],
    '2': ['Physics HOD & Staff Room', 'Physics Faculty Cabin', 'Integrated Lab', 'Maths Lab', 'Mathematics Faculty Cabin'],
    '3': ['Mechanical HOD', 'CAED Lab'],
    '4': ['CS Faculty Cabins', 'Integrated Lab'],
    '5': ['HOD Cabin', 'Faculty Cabin', 'Lab 1', 'Lab 2', 'Laboratory'],
    '6': ['ICBS HOD Office', 'ICBS Faculty Cabin', 'Faculty Cabin', 'DBA Lab', 'Artificial Intelligence Lab'],
    '7': ['MBA Dean', 'Meeting Room', 'HR Faculty Room', 'Research Lab', 'Computer Lab', 'Spoorthi Hall'],
  };
  Object.entries(expectedRooms).forEach(([code, names]) => {
    const rooms = floorByCode.get(code).rooms;
    names.forEach((name) => assert.ok(rooms.some((room) => room.name === name), `floor ${code} includes ${name}`));
  });
});

test('upper-floor room numbers are unique, as given, and survive the campus build', () => {
  const given = { 1: 7, 2: 6, 3: 8, 4: 5, 5: 6, 6: 9, 7: 6 };   // highest number running without a gap
  Object.entries(given).forEach(([code, last]) => {
    const rooms = campusContext.window.BUILDING.floors.find((floor) => floor.code === code).rooms.filter((room) => room.block === 'AB3');
    const numbers = rooms.flatMap((room) => [room.name, room.no || ''].join(' ').match(/\b3\d{3}\b/g) || []);
    assert.equal(new Set(numbers).size, numbers.length, `floor ${code} repeats a number`);
    for (let n = 1; n <= last; n++) assert.ok(numbers.includes(`3${code}0${n}`), `3${code}0${n} exists`);
    const planned = floorByCode.get(code).rooms.flatMap((room) => [room.name, room.no || ''].join(' ').match(/\b3\d{3}\b/g) || []);
    assert.equal(numbers.length, planned.length, `floor ${code} shows no made-up numbers`);
    assert.ok(rooms.every((room) => !/Provisional/.test(room.name)));
  });
});

test('classrooms, integrated labs, faculty cabins and water points are furnished', () => {
  vm.runInContext(readFileSync(new URL('../js/room-models.js', import.meta.url), 'utf8'), campusContext);
  const models = campusContext.window.RoomModels;
  const rooms = campusContext.window.BUILDING.floors.flatMap((floor) => floor.rooms).filter((room) => room.block === 'AB3');
  rooms.filter((room) => !['toilet', 'lobby'].includes(room.type)).forEach((room) => assert.ok(models.has(room), `${room.id} ${room.name} has a model`));
  rooms.filter((room) => room.type === 'classroom').forEach((room) => assert.equal(room.look, 'classroom'));
  rooms.filter((room) => room.name === 'Integrated Lab').forEach((room) => assert.equal(room.look, 'computers'));
  rooms.filter((room) => /Faculty Cabin/.test(room.name)).forEach((room) => assert.equal(room.look, 'cabins'));
  assert.equal(rooms.filter((room) => room.look === 'water').length, 8, 'one machine on each floor');
});

test('a room with two doors is entered by the nearer one', () => {
  const graph = NavGraph.build(block);
  assert.equal(NavGraph.route(graph, '5-LOBBY', '5-E1').path.at(-1).id, '5-E1#door');
  assert.equal(NavGraph.route(graph, '5-BT', '5-E1').path.at(-1).id, '5-E1#door2');
  assert.equal(NavGraph.route(graph, '5-E1', '5-BT').path.at(-1).id, '5-BT#door');
});

test('every floor has drinking water and both washrooms, in the right places', () => {
  campusContext.window.BUILDING.floors.forEach((floor) => {
    const rooms = floor.rooms.filter((room) => room.block === 'AB3');
    const get = (name) => { const room = rooms.find((item) => item.name === name); assert.ok(room && room.label, `${name} on ${floor.code}`); return room; };
    const water = get('Drinking Water').door;
    assert.ok(water[0] > 20.09 && water[0] < 25 && water[1] > 33.7, 'in the corridor just before the north-west stairs');
    assert.ok(get('Ladies Washroom').rect[1] >= 33.7, 'after the faculty rooms');
    const lastRoom = Math.max(...rooms.filter((room) => /-C\d$/.test(room.id)).map((room) => room.rect[0] + room.rect[2]));
    assert.ok(get('Boys Washroom').rect[0] >= lastRoom - 0.01, 'after the last south-side room');
  });
});

test('Academic Block III rooms have unique ids, valid doors, and connected routes', () => {
  const graph = NavGraph.build(block);

  block.floors.forEach((floor) => {
    const ids = new Set();
    floor.rooms.forEach((room) => {
      assert.equal(ids.has(room.id), false, `${floor.code} has a unique id for ${room.name}`);
      ids.add(room.id);

      const [x, y, width, height] = room.rect;
      assert.ok(width > 0 && height > 0, `${room.name} has positive room dimensions`);
      assert.ok(room.door[0] >= x && room.door[0] <= x + width, `${room.name} door is within its room width`);
      assert.ok(room.door[1] >= y && room.door[1] <= y + height, `${room.name} door is within its room height`);
      assert.ok(graph.adj.get(`${room.id}#door`).length >= 2, `${room.name} door connects inside and to a corridor`);
    });
  });

  assert.equal(NavGraph.route(graph, 'STA@G', '7-SPORTS')?.path.at(-1)?.id, '7-SPORTS#door');
});

test('the ground floor follows the fire-escape plan and the door boards', () => {
  const building = campusContext.window.BUILDING;
  const rooms = building.floors.find((floor) => floor.code === 'G').rooms.filter((room) => room.block === 'AB3');
  const byName = (name) => { const room = rooms.find((item) => item.name === name); assert.ok(room, `${name} is on the ground floor`); return room; };
  assert.equal(byName('Prerana Hall').no, '3012');
  assert.equal(byName('Applied Engineering (AECAL)').no, '3003');
  // only numbers read from a door or the plan may appear on this floor
  assert.equal(rooms.filter((room) => room.no || /^3\d{3}$/.test(room.name)).length, 2);
  // south side of the corridor, walking away from the lobby
  const x = ['Melodium & Jam Room', 'Student Lounge', 'Applied Engineering (AECAL)', 'Chemistry HOD & Staff Room', 'Chemistry Research Center'].map((name) => byName(name).rect[0]);
  assert.ok(x.every((value, i) => i === 0 || value > x[i - 1]));
  // Army Wing first, then Naval & Air, then the ladies' washroom
  assert.ok(byName('NCC Army Wing').rect[1] < byName('NCC Naval & Air Wing').rect[1] && byName('NCC Naval & Air Wing').rect[1] < byName('Ladies Washroom').rect[1]);
  // no stairs on this floor where the plan shows the passage to AB-II, and that passage is the way there
  assert.equal(building.connectors.find((item) => item.id === 'STB').floors.includes('G'), false);
  vm.runInContext(readFileSync(new URL('../js/graph.js', import.meta.url), 'utf8'), campusContext);
  const Graph = campusContext.window.NavGraph, graph = Graph.build(building);
  const route = Graph.route(graph, 'G-NE', 'AB2-ENT');
  assert.ok(route && route.path.some((node) => node.id === 'G:17.70,40.21'), 'AB-III to AB-II goes through the passage');
  const fromGate = Graph.route(graph, 'G-MAINGATE', 'G-W1');
  assert.ok(fromGate.distance < 330 && !fromGate.path.some((node) => node.id === 'G:17.70,40.21'), 'from the gate you still use the main entrance');
  rooms.forEach((room) => assert.ok(Graph.route(graph, 'G-LOBBY', room.id) || room.id === 'G-LOBBY', `${room.name} can be reached`));

  vm.runInContext(readFileSync(new URL('../js/room-models.js', import.meta.url), 'utf8'), campusContext);
  rooms.filter((room) => room.look).forEach((room) => assert.ok(campusContext.window.RoomModels.has(room), `${room.name} has a 3D model`));
});
