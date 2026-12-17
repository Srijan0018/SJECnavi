import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
['data/sjec_campus.js', 'js/graph.js', 'js/room-models.js'].forEach((file) => vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), context));
const { BUILDING, NavGraph, RoomModels } = context.window;
const graph = NavGraph.build(BUILDING);
const rooms = (code) => BUILDING.floors.find((floor) => floor.code === code).rooms.filter((room) => room.block === 'AB2');
const numbers = (code) => rooms(code).flatMap((room) => `${room.name} ${room.no || ''}`.match(/\b2[0-9]\d\d\b/g) || []).sort();

test('Block II rooms are numbered 20xx (mezzanine) to 24xx by floor, without repeats', () => {
  const expected = { 1: ['20', 6], 2: ['21', 6], 3: ['22', 9], 4: ['23', 7], 5: ['24', 7] };
  Object.entries(expected).forEach(([code, [prefix, count]]) => {
    assert.equal(numbers(code).join(), Array.from({ length: count }, (_, i) => `${prefix}0${i + 1}`).join(), `floor ${code}`);
  });
  assert.equal(rooms('5').find((room) => room.no === '2401').name, 'Faculty Cabins');   // read off the door
});

test('Block II classrooms, labs, cabins, library and auditorium are furnished and reachable', () => {
  BUILDING.floors.forEach(({ code }) => rooms(code).forEach((room) => {
    if (['classroom', 'lab', 'library', 'hall'].includes(room.type)) assert.ok(RoomModels.has(room), `${room.id} ${room.name}`);
    assert.ok(NavGraph.route(graph, 'G-MAINGATE', room.id), `${room.id} can be reached`);
    const [x, y, w, d] = room.rect, [dx, dy] = room.door;
    assert.ok(dx >= x - 0.11 && dx <= x + w + 0.11 && dy >= y - 0.11 && dy <= y + d + 0.11, `${room.id} door is on the room`);
  }));
});

test('furnished Block II rooms do not overlap each other', () => {
  BUILDING.floors.forEach(({ code }) => {
    const list = rooms(code).filter((room) => !['lobby'].includes(room.type));
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
      const w = Math.min(a.rect[0] + a.rect[2], b.rect[0] + b.rect[2]) - Math.max(a.rect[0], b.rect[0]), d = Math.min(a.rect[1] + a.rect[3], b.rect[1] + b.rect[3]) - Math.max(a.rect[1], b.rect[1]);
      assert.ok(w < 0.5 || d < 0.5, `${code}: ${a.name} and ${b.name}`);
    }));
  });
});

test('the 6th floor of Block III leads straight onto the 4th of Block II, and the 7th to the Kalam Auditorium', () => {
  const direct = (from, to) => {
    const route = NavGraph.route(graph, from, to);
    assert.ok(route.path.some((node) => node.kind === 'bridge'), `${from} to ${to} uses the passage`);
    assert.ok(!route.path.some((node) => ['stairs', 'lift'].includes(node.kind) && node.floor !== from[0]), 'no change of level');
    return NavGraph.directions(graph, route, BUILDING);
  };
  const steps = direct('6-C1', 'AB2-5-02');
  assert.ok(steps.some((step) => /passage into AB-II.*fourth floor/.test(step.text)), steps.map((step) => step.text).join(' | '));
  direct('7-C1', 'AB2-6-01');
  // every trip between the blocks crosses at most one passage: they are level and must never act as stairs
  const indoor = BUILDING.floors.flatMap((floor) => floor.rooms).filter((room) => /^AB[23]$/.test(room.block));
  indoor.filter((room) => room.block === 'AB3').forEach((a) => indoor.filter((room) => room.block === 'AB2').forEach((b) => {
    const kinds = NavGraph.route(graph, a.id, b.id).path.filter((node) => node.kind === 'bridge').length;
    assert.ok(kinds === 0 || kinds === 2, `${a.id} to ${b.id}`);
  }));
  const back = NavGraph.route(graph, 'AB2-5-03', '6-C1');
  assert.ok(back.path.some((node) => node.kind === 'bridge'));
  assert.equal(rooms('6').find((room) => room.look === 'auditorium').name, 'Kalam Auditorium');
});
