// Guards for mistakes that were visible on the map screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const load = (file) => { const window = {}; new Function('window', read(file))(window); return window; };
const campus = load('data/sjec_campus.js').BUILDING;
const block3 = load('data/block3.js').BLOCK3;
const ids = new Set(campus.floors.flatMap((floor) => floor.rooms.map((room) => room.id)));

test('every quick destination is a place on the map', () => {
  const wanted = [...read('index.html').matchAll(/data-destination="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(wanted.length >= 6);
  assert.deepEqual(wanted.filter((id) => !ids.has(id)), []);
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
