import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../data/block3.js', import.meta.url), 'utf8'), context);
vm.runInContext(readFileSync(new URL('../js/interior-floor.js', import.meta.url), 'utf8'), context);
const interior = context.window.Interior;
const adminPlans = JSON.parse(readFileSync(new URL('../tools/sjec_plans.json', import.meta.url), 'utf8')).ADMIN;
const adminGround = adminPlans.floors.find((floor) => floor.code === 'G');
const adminRooms = adminGround.rooms;
const classroom = context.window.BLOCK3.floors.find((floor) => floor.code === 'G').rooms.find((room) => room.id === 'G-C1');
classroom.block = 'AB3';

function assertPlanFits(room) {
  const plan = interior.planRoom(room);
  assert.ok(plan, `${room.name || room.id} should have a supported provisional layout`);
  const { span, depthSpan, doorU } = plan.layout;
  plan.items.forEach((item) => {
    assert.ok(item.u - item.along / 2 >= -0.001, `${room.name || room.id} item crosses the left room boundary`);
    assert.ok(item.u + item.along / 2 <= span + 0.001, `${room.name || room.id} item crosses the right room boundary`);
    assert.ok(item.v - item.across / 2 >= -0.001, `${room.name || room.id} item crosses the front room boundary`);
    assert.ok(item.v + item.across / 2 <= depthSpan + 0.001, `${room.name || room.id} item crosses the back room boundary`);
    if (item.y > 2.1) return;
    const overlapsDoorApproach = item.u - item.along / 2 < doorU + 0.52
      && item.u + item.along / 2 > doorU - 0.52
      && item.v + item.across / 2 > depthSpan - 1.25;
    assert.equal(overlapsDoorApproach, false, `${room.name || room.id} item blocks the door approach`);
  });
  return plan;
}

test('provisional classroom furnishings preserve room bounds and its door approach', () => {
  const plan = assertPlanFits(classroom);
  assert.equal(plan.roomId, 'G-C1');
  assert.equal(plan.category, 'classroom');
  assert.equal(plan.provisional, true);
  assert.ok(plan.items.some((item) => item.material === 'boardGreen'));
  assert.ok(plan.items.some((item) => item.material === 'screenGlow'));
  assert.ok(plan.items.some((item) => item.material === 'desk'));
  assert.ok(plan.items.some((item) => item.material === 'upholstery'));
  assert.ok(plan.items.some((item) => item.material.startsWith('sphere-')));
});

test('Admin Block offices and dining have appropriate provisional furnishings', () => {
  const office = adminRooms.find((room) => room.name === 'Office 6');
  const officePlan = assertPlanFits(office);
  assert.ok(officePlan.items.some((item) => item.material === 'desk'), 'office includes a desk');
  assert.ok(officePlan.items.some((item) => item.material === 'screenGlow'), 'office includes a lit display');
  assert.ok(officePlan.items.some((item) => item.material.startsWith('sphere-')), 'office includes a plant');
  assert.ok(officePlan.items.filter((item) => item.material === 'metal').length >= 4, 'desk includes supporting legs');

  const dining = adminRooms.find((room) => room.name === 'Dining');
  const diningPlan = assertPlanFits(dining);
  assert.ok(diningPlan.items.filter((item) => item.material === 'desk').length >= 2, 'dining has multiple tables');
  assert.ok(diningPlan.items.filter((item) => item.material === 'seat').length >= 4, 'dining includes seats');

  const seminar = adminRooms.find((room) => room.name === 'Prerana Hall');
  const seminarPlan = assertPlanFits(seminar);
  assert.ok(seminarPlan.items.filter((item) => item.material === 'seat').length >= 4);
  assert.ok(seminarPlan.items.some((item) => item.material === 'screenGlow'));
});

test('all supported Admin LG room templates fit their plans and leave the entry approach clear', () => {
  adminRooms.filter((room) => ['classroom', 'office', 'staff', 'hall', 'lab', 'library', 'toilet', 'utility'].includes(room.type))
    .forEach((room) => assertPlanFits(room));
});

test('computer labs and libraries receive recognizable equipment and reading details', () => {
  const lab = assertPlanFits({
    id: 'TEST-LAB',
    block: 'AB2',
    name: 'Computer Lab',
    type: 'lab',
    rect: [0, 0, 9, 8],
    door: [0, 0],
  });
  assert.ok(lab.items.some((item) => item.material === 'screenGlow'));
  assert.ok(lab.items.some((item) => item.material === 'keyboard'));

  const library = assertPlanFits({
    id: 'TEST-LIBRARY',
    block: 'AB2',
    name: 'Library',
    type: 'library',
    rect: [0, 0, 12, 9],
    door: [0, 0],
  });
  assert.ok(library.items.some((item) => item.material === 'bookBlue'));
  assert.ok(library.items.some((item) => item.material === 'shelf'));
});
