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
const campusFloor5 = campusContext.window.BUILDING.floors.find((floor) => floor.code === '5');

test('Academic Block III plans contain distinct floor-specific rooms', () => {
  assert.deepEqual(Array.from(floorByCode.keys()), ['G', '1', '2', '3', '4', '5', '6', '7']);

  const expectedRooms = {
    '1': ['Maths HOD', 'Maths Staff Room', 'Faculty Amenities', 'Sophia Chamber', 'Physics Research Center'],
    '2': ['Physics HOD & Staff Room', 'Physics Research Center', 'Physics Lab', 'Maths Lab', 'Mathematics Faculty Cabin'],
    '3': ['Mechanical HOD', 'Computer Aided Manufacturing Lab', 'Project Lab', 'CAD Lab'],
    '4': ['Computer Integrated Manufacturing Lab', 'Mechanical Measurements & Metrology Lab', 'Design Lab', 'Industrial Automation & PLC Lab', 'Heat Transfer Lab'],
    '6': ['ICBS HOD Office', 'Webinar Hall', 'DBA Lab', 'Artificial Intelligence Lab'],
    '7': ['MBA Dean', 'Meeting Room', 'HR Faculty Room', 'Research Lab', 'Computer Lab', 'Sports Hall'],
  };

  Object.entries(expectedRooms).forEach(([code, names]) => {
    const rooms = floorByCode.get(code).rooms;
    names.forEach((name) => assert.ok(rooms.some((room) => room.name === name), `floor ${code} includes ${name}`));
  });
  assert.ok(floorByCode.get('4').rooms.some((room) => room.name === 'Lecture Hall 01'));
  assert.ok(floorByCode.get('6').rooms.filter((room) => room.name.startsWith('Tutorial Room')).length === 6);
  assert.ok(floorByCode.get('7').rooms.some((room) => room.name === 'Faculty Cabin 01'));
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

test('the unpictured fifth-floor labels are explicitly provisional', () => {
  const rooms = floorByCode.get('5').rooms;
  assert.ok(rooms.length > 0);
  assert.ok(rooms.every((room) => room.verify), 'all fifth-floor rooms are marked for confirmation');
  assert.ok(rooms.some((room) => room.name === 'Provisional Laboratory'));
  assert.ok(campusFloor5.rooms.some((room) => room.block === 'AB3' && room.name === 'Provisional Tutorial Room 01'));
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
  assert.ok(byName('NCC Army Wing').rect[1] < byName('NCC Naval & Air Wing').rect[1] && byName('NCC Naval & Air Wing').rect[1] < byName("Girls' Toilet").rect[1]);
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
