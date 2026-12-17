// Guards for mistakes that were visible on the map screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const load = (file) => { const window = {}; new Function('window', read(file))(window); return window; };
const campus = load('data/sjec_campus.js').BUILDING;
const block3 = load('data/block3.js').BLOCK3;
const ids = new Set(campus.floors.flatMap((floor) => floor.rooms.map((room) => room.id)));

test('the panel is kept simple: no quick-destination block and no step-by-step list on screen', () => {
  const html = read('index.html'), panel = read('css/panel.css'), all = html + panel + read('css/devices.css');
  assert.doesNotMatch(all, /quick-nav|quick-items|quickDestinations|data-destination=/, 'quick destinations were removed');
  // the list stays in the page (walking mode reads its progress from it) but is never shown
  assert.match(html, /<ol class="steps" id="steps">/);
  assert.match(panel, /#steps \{ display: none; \}/);
  assert.doesNotMatch(read('js/app.js') + read('js/tracking.js'), /marked in the directions|Check the directions list|Tap your current direction/);
  // before a destination is chosen the panel is one short line, not a list of every building
  assert.doesNotMatch(read('js/app.js'), /whereto-t|Academic & admin blocks/);
});

test('the campus map was rebuilt after Academic Block III changed (run: npm run build:campus-data)', () => {
  for (const connector of block3.connectors) {
    const built = campus.connectors.find((c) => c.id === connector.id);
    assert.equal(built.name, connector.name.replace(/^Main /, 'AB-III Main '));
  }
  const names = new Map(campus.floors.flatMap((floor) => floor.rooms.map((room) => [room.id, room.name])));
  for (const floor of block3.floors) for (const room of floor.rooms) assert.equal(names.get(room.id), room.name);
});

test("staff locations use the block's own floor names", async () => {
  const { floorName } = await import('../js/faculty/directory.js');
  globalThis.BUILDING = campus;
  try {
    assert.equal(floorName('1', 'ADMIN'), 'Upper ground floor');
    assert.equal(floorName('4', 'AB2'), 'Third floor');
    assert.equal(floorName('6', 'AB3'), '6th floor');
  } finally { delete globalThis.BUILDING; }
});

test('QR codes printed from earlier versions still lead to a place', () => {
  const printed = JSON.parse(read('js/app.js').match(/const PRINTED_QR = (\{[\s\S]*?\});/)[1]);
  assert.ok(Object.keys(printed).length >= 46);
  for (const [old, id] of Object.entries(printed)) {
    assert.ok(ids.has(id), `${old} -> ${id}`);
    assert.ok(!ids.has(old), `${old} is a live id again; remove the redirect`);
  }
});

test('the compact-layout query is the same in the styles and the scripts', () => {
  const query = '(max-width: 900px), (max-height: 500px)';
  for (const file of ['css/devices.css', 'index.html', 'js/app.js', 'js/bootstrap.js']) assert.ok(read(file).includes(query), file);
});

test('the home-screen manifest points at files that exist', () => {
  const manifest = JSON.parse(read('data/app/manifest.webmanifest'));
  for (const icon of manifest.icons) assert.ok(fs.existsSync(new URL(`../data/app/${icon.src}`, import.meta.url)), icon.src);
});

test('directions panel: every element the walking card writes to exists in the page', () => {
  const html = read('index.html'), js = read('js/tracking.js');
  const missing = [...new Set([...js.matchAll(/\$\('([A-Za-z]+)'\)/g)].map((m) => m[1]))].filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, []);
  assert.ok(html.indexOf('css/panel.css') > 0 && html.indexOf('css/panel.css') < html.indexOf('css/devices.css'));
});

test('a tap on the map hides the side panel, and an empty tap or the Directions button brings it back', () => {
  const app = read('js/app.js'), css = read('css/devices.css');
  assert.match(app, /panelAfterTap\(tapMap\(e\)\)/);
  assert.match(app, /\$\('drawerBtn'\)\.onclick = .*showPanel\(true\)/);
  assert.match(css, /\.app\.panel-off > \.panel \{ display: none; \}/);
  assert.match(css, /\.app\.panel-off \.drawer-btn \{ display: inline-flex; \}/);
});

test('route arrows and lift legs never draw over a building', () => {
  const app = read('js/app.js');
  // the direction arrows are depth-tested like everything else, and sit on the ground outdoors
  assert.doesNotMatch(app, /arrowMat = new THREE\.MeshBasicMaterial\(\{ color: 0xffffff, depthTest: !\(state\.outside/);
  assert.match(app, /OUT\.groundZ\(p\.x \+ CX, CY - p\.z\) \+ 0\.6/);
  // looking at one floor, a lift or stair leg is a short stub, not a pipe down the outside of the building
  assert.match(app, /keep = 2\.5/);
  assert.match(app, /a lift or stair ride between two other floors floats in the air/);
});

test('the map does not turn by itself while you navigate', () => {
  const app = read('js/app.js');
  assert.match(app, /const ROTATE_MAP_WITH_WALKER = false;/);
  // the camera is not swung round to the walker's heading, nor forced into the tilted view when navigation starts
  assert.match(app, /if \(!ROTATE_MAP_WITH_WALKER\) return false;/);
  assert.match(app, /if \(ROTATE_MAP_WITH_WALKER && trackingActive && !headingUpActive/);
  // moving to another floor, building or the campus keeps the direction the person is looking from
  assert.match(app, /headingUpActive && !ROTATE_MAP_WITH_WALKER && cameraViewMode === 'front'/);
});

test('Campus and block buttons show whole buildings from outside, not one floor', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(src, /state\.focusBlock = id; state\.focusPoint = null; state\.outside = true;/);
  assert.match(src, /\(!state\.focusBlock \? 'on' : ''\)/);
});

test('block buttons are ordered Campus, Admin, AB-I, AB-II, AB-III', () => {
  const src = read('js/app.js');
  assert.match(src, /TAB_ORDER = \['ADMIN', 'AB1', 'AB2', 'AB3'\]/);
});
