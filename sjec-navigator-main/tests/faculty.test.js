import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { departmentSpots, officeSpots, personSpots } from '../data/staff-locations.js';
import { departments, initials, locate, offices, officeOf, prepare, search } from '../js/faculty/directory.js';

const records = JSON.parse(readFileSync(new URL('../data/staff-directory.json', import.meta.url), 'utf8')).records;
const people = prepare(records);
const MAP = new Set(['G-C4', '2-NE', '1-NW', '1-NE', '2-E2', '2-NW', '3-NW', '3-NE', 'MECHCOMPLEX-ENT', 'AB4-ENT', 'CIVILSOUTH-ENT', '6-NW', '6-NE', '7-DEAN', '7-C2', '7-C3', 'ADMIN-ENT', 'ADMIN-1-10', 'ADMIN-1-07']);
const lookup = (id) => (MAP.has(id) ? { name: id, block: 'AB3', floor: '1' } : null);

test('every staff record is prepared with a unique id and sensible groups', () => {
  assert.ok(people.length <= records.length && people.length > records.length * 0.7);
  assert.equal(people.filter((p) => /Harivinod/.test(p.name)).length, 1, 'one HOD listed under three departments is one person');
  assert.ok(people.find((p) => /Harivinod/.test(p.name)).departmentList.length >= 2);
  assert.equal(new Set(people.map((p) => p.id)).size, people.length);
  assert.ok(people.every((p) => p.initials && p.text));
  assert.equal(initials('Dr. Anisha Prima Rodrigues'), 'AR');
  assert.equal(initials('Mr Bhaskar'), 'B');
});

test('search needs every word, in any order, and ranks name matches first', () => {
  assert.ok(search(people, { query: 'accounts' }).length >= 3);
  const a = search(people, { query: 'dean mba' }).map((p) => p.name);
  const b = search(people, { query: 'mba dean' }).map((p) => p.name);
  assert.deepEqual(a, b);
  assert.ok(a.length > 0);
  const first = search(people, { query: 'harivinod' })[0];
  assert.match(first.name, /Harivinod/);
  assert.equal(search(people, { query: 'zzzzqqq' }).length, 0);
  assert.ok(search(people, { scope: 'teaching' }).every((p) => p.teaching));
  assert.ok(search(people, { scope: 'support' }).every((p) => !p.teaching));
  assert.ok(search(people, { scope: 'leaders' }).length >= 10);
});

test('offices and departments cover every person', () => {
  assert.equal(offices(people).reduce((n, o) => n + o.count, 0), people.filter((p) => !p.teaching).length);
  assert.equal(departments(people).reduce((n, d) => n + d.count, 0), people.filter((p) => p.teaching).reduce((n, p) => n + p.departmentList.length, 0));
  assert.equal(officeOf({ designation: 'Jr Assistant Clerk - Accounts Department' }), 'Accounts');
  assert.equal(officeOf({ designation: 'Secretary - Principal\'s Office' }), "Principal's Office");
  assert.equal(officeOf({ designation: 'Driver - Transport' }), 'Transport');
});

test('locations only point at places that exist on the map', () => {
  const everyId = [...Object.values(departmentSpots).flatMap((d) => [...d.head, ...d.staff]), ...officeSpots.flatMap((o) => o.spots)].map((s) => s.place);
  everyId.forEach((id) => assert.ok(MAP.has(id), `${id} is not in the test map`));
  const noMap = locate(people.find((p) => p.department === 'Mathematics'), () => null);
  assert.equal(noMap.level, 'none');
  assert.deepEqual(noMap.spots, []);
});

test('department and office spots are found, labelled with their basis and never invented', () => {
  const maths = locate(people.find((p) => p.department === 'Mathematics' && !/HOD/i.test(p.designation)), lookup);
  const dean = people.find((p) => /Dean - Academic Affairs/.test(p.designation));
  assert.ok(!locate(dean, lookup).spots.some((s) => s.place === '3-NW'), 'a Dean is not put in the Mechanical HOD room');
  const mbaDean = people.find((p) => p.name === 'Dr Prakash Pinto');
  assert.equal(locate(mbaDean, lookup).spots[0].place, '7-DEAN');
  assert.equal(maths.level, 'department');
  assert.ok(maths.spots.length >= 1);
  assert.ok(maths.spots.every((s) => s.basis));
  const hod = people.find((p) => p.department === 'Mathematics' && /HOD/i.test(p.designation));
  if (hod) assert.equal(locate(hod, lookup).spots[0].place, '1-NW');
  const accounts = locate(people.find((p) => /Accounts/.test(p.designation)), lookup);
  assert.equal(accounts.level, 'office');
  assert.equal(accounts.spots[0].place, 'ADMIN-ENT');
  const driver = locate(people.find((p) => /Driver/.test(p.designation)), lookup);
  assert.equal(driver.level, 'none');
  const unknownDept = locate(people.find((p) => p.department === 'Chemistry'), lookup);
  assert.equal(unknownDept.level, 'none');
  const dispensary = locate(people.find((p) => /Medical Officer/.test(p.designation)), lookup);
  assert.equal(dispensary.level, 'none', 'a "Medical Officer" is not an office clerk');
  assert.deepEqual(personSpots, {}, 'no per-person cabins are claimed until the college supplies them');
});

test('a per-person cabin overrides the department guess', () => {
  const person = people[0];
  personSpots[person.name] = [{ place: '6-NW', note: 'Cabin 6.01' }];
  try {
    const found = locate(person, lookup);
    assert.equal(found.level, 'person');
    assert.equal(found.spots[0].place, '6-NW');
  } finally { delete personSpots[person.name]; }
});

test('people can be filtered by post, alone or with a department', async () => {
  const { prepare, search, posts, postsOf } = await import('../js/faculty/directory.js');
  assert.deepEqual(postsOf('Professor & HOD'), ['Head of Department', 'Professor']);
  assert.deepEqual(postsOf('Associate Professor, HOD'), ['Head of Department', 'Associate Professor']);
  assert.deepEqual(postsOf('Assistant Professor Grade II'), ['Assistant Professor']);
  assert.deepEqual(postsOf('AssistantProfessor'), ['Assistant Professor']);
  assert.deepEqual(postsOf('Professor & Dean - Student Wellfare'), ['Dean', 'Professor']);
  assert.deepEqual(postsOf('Lab Technician - Idea Lab'), ['Lab staff']);
  assert.deepEqual(postsOf('Jr Asst Clerk'), ['Office & clerical']);
  assert.deepEqual(postsOf('Driver cum Attender'), ['Drivers & transport']);
  const people = prepare([
    { name: 'A One', designation: 'Professor & HOD', department: 'Civil', category: 'teaching' },
    { name: 'B Two', designation: 'Assistant Professor', department: 'Civil', category: 'teaching' },
    { name: 'C Three', designation: 'Assistant Professor', department: 'Mechanical', category: 'teaching' },
    { name: 'D Four', designation: 'Lab Instructor', department: 'Civil', category: 'support' },
  ]);
  assert.deepEqual(search(people, { post: 'Head of Department' }).map((p) => p.name), ['A One']);
  assert.deepEqual(search(people, { post: 'Assistant Professor', department: 'Civil' }).map((p) => p.name), ['B Two']);
  assert.deepEqual(posts(people).map((p) => p.name), ['Head of Department', 'Professor', 'Assistant Professor', 'Lab staff']);
});
