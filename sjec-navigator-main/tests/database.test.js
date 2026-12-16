// Checks the campus database seed against the migration without needing a Postgres server:
// every row has the columns its table declares, keys are unique, every foreign key resolves, and enum checks hold.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { buildCampusDataset, renderSeedSql, TABLE_ORDER } from '../tools/campus_database_data.js';

const root = resolve(import.meta.dirname, '..');
const migrationsDir = resolve(root, 'supabase/migrations');
const migrationSql = readdirSync(migrationsDir).sort()
  .map((f) => readFileSync(resolve(migrationsDir, f), 'utf8')).join('\n');
const dataset = buildCampusDataset();
const { tables } = dataset;

/** table name -> { columns, checks } read from the `create table` statements. */
function parseTables(sql) {
  const found = {};
  const re = /create table if not exists public\.(\w+) \(\n([\s\S]*?)\n\);/g;
  let m;
  while ((m = re.exec(sql))) {
    const body = m[2];
    const columns = body.split('\n')
      .map((line) => /^ {2}([a-z_]+) /.exec(line)?.[1])
      .filter((c) => c && !['primary', 'unique', 'foreign', 'check', 'constraint'].includes(c));
    const checks = [...body.matchAll(/(\w+) text not null\s+check \(\s*\1 in \(([^)]*)\)\s*\)/g)]
      .map((c) => ({ column: c[1], allowed: [...c[2].matchAll(/'([^']*)'/g)].map((x) => x[1]) }));
    found[m[1]] = { columns, checks };
  }
  return found;
}
const schema = parseTables(migrationSql);

// [table, column(s), parent table, parent column(s)]
const FOREIGN_KEYS = [
  ['staff', ['designation_id'], 'designations', ['id']],
  ['staff', ['office_id'], 'offices', ['id']],
  ['staff_departments', ['staff_id'], 'staff', ['id']],
  ['staff_departments', ['department_id'], 'departments', ['id']],
  ['floors', ['building_id'], 'buildings', ['id']],
  ['places', ['floor_id', 'building_id'], 'floors', ['id', 'building_id']],
  ['places', ['type_code'], 'place_types', ['code']],
  ['connectors', ['building_id'], 'buildings', ['id']],
  ['department_places', ['department_id'], 'departments', ['id']],
  ['department_places', ['place_id'], 'places', ['id']],
  ['office_places', ['office_id'], 'offices', ['id']],
  ['office_places', ['place_id'], 'places', ['id']],
  ['staff_places', ['staff_id'], 'staff', ['id']],
  ['staff_places', ['place_id'], 'places', ['id']],
  ['fest_highlights', ['fest_id'], 'fests', ['id']],
  ['fest_links', ['fest_id'], 'fests', ['id']],
  ['events', ['fest_id'], 'fests', ['id']],
  ['videos', ['fest_id'], 'fests', ['id']],
];

const keyOf = (row, cols) => cols.map((c) => row[c]).join('\u0000');

test('the dataset builds without warnings', () => {
  assert.deepEqual(dataset.warnings, []);
});

test('seed rows only use columns the migration declares', () => {
  for (const [name] of TABLE_ORDER) {
    assert.ok(schema[name], `table ${name} is missing from the migration`);
    for (const row of tables[name]) {
      for (const column of Object.keys(row)) {
        assert.ok(schema[name].columns.includes(column), `${name}.${column} is not in the migration`);
      }
    }
  }
});

test('primary keys are unique and never null', () => {
  for (const [name, keys] of TABLE_ORDER) {
    const seen = new Set();
    for (const row of tables[name]) {
      for (const key of keys) assert.ok(row[key] !== null && row[key] !== undefined && row[key] !== '', `${name}.${key} is empty`);
      const id = keyOf(row, keys);
      assert.ok(!seen.has(id), `${name}: duplicate key ${id}`);
      seen.add(id);
    }
  }
});

test('unique constraints that are not primary keys hold', () => {
  const unique = (table, cols) => {
    const seen = new Set();
    for (const row of tables[table]) {
      const id = keyOf(row, cols);
      assert.ok(!seen.has(id), `${table}: duplicate ${cols.join('+')} = ${id}`);
      seen.add(id);
    }
  };
  unique('departments', ['name']);
  unique('designations', ['title']);
  unique('offices', ['name']);
  unique('staff', ['name', 'designation_id']);
  unique('floors', ['building_id', 'code']);
  unique('floors', ['building_id', 'level_no']);
  unique('fests', ['edition_year']);
  unique('events', ['source_url']);
});

test('every foreign key points at a real row', () => {
  for (const [table, cols, parent, parentCols] of FOREIGN_KEYS) {
    const parents = new Set(tables[parent].map((row) => keyOf(row, parentCols)));
    for (const row of tables[table]) {
      if (cols.every((c) => row[c] === null)) continue; // nullable foreign key
      assert.ok(parents.has(keyOf(row, cols)), `${table}(${cols}) = ${keyOf(row, cols)} has no row in ${parent}`);
    }
  }
});

test('enum-style CHECK constraints hold for the seed', () => {
  let checked = 0;
  for (const [name] of TABLE_ORDER) {
    for (const { column, allowed } of schema[name].checks) {
      for (const row of tables[name]) {
        if (column in row) {
          assert.ok(allowed.includes(row[column]), `${name}.${column} = ${row[column]} is not one of ${allowed}`);
          checked += 1;
        }
      }
    }
  }
  assert.ok(checked > 300, 'the CHECK parser should have found constraints');
  for (const name of ['departments', 'staff', 'buildings', 'connectors']) assert.ok(schema[name].checks.length, `${name} checks were not parsed`);
});

test('food outlets are linked to mapped buildings', () => {
  const buildings = new Set(tables.buildings.map((b) => b.id));
  assert.equal(dataset.outlet_buildings.length, 2);
  for (const { building_id } of dataset.outlet_buildings) assert.ok(buildings.has(building_id));
});

test('data matches what the app knows', () => {
<<<<<<< Updated upstream
  assert.equal(tables.places.length, 287);
=======
  assert.equal(tables.places.length, 277);
>>>>>>> Stashed changes
  assert.ok(tables.staff.length >= 290, 'staff merged by name and designation');
  // The staff directory lists 373 rows; a person under several departments must still be one staff row.
  assert.equal(tables.staff_departments.length, 373);
  const harivinod = tables.staff.find((s) => /Harivinod/.test(s.name));
  assert.ok(tables.staff_departments.filter((r) => r.staff_id === harivinod.id).length >= 2);
  assert.ok(tables.department_places.length > 0 && tables.office_places.length > 0);
  assert.ok(tables.places.every((p) => (p.door_x === null) === (p.door_y === null)));
});

test('supabase/seed_campus.sql is up to date (run: npm run build:campus-seed)', () => {
  const onDisk = readFileSync(resolve(root, 'supabase/seed_campus.sql'), 'utf8');
  assert.equal(onDisk, renderSeedSql(dataset));
});

test('the migration declares the objects the docs and demo queries rely on', () => {
  for (const name of ['v_staff_directory', 'v_place_details', 'v_events', 'v_menu', 'v_daily_sales', 'v_top_items', 'v_department_headcount']) {
    assert.ok(migrationSql.includes(`public.${name}`), `view ${name}`);
  }
  for (const name of ['search_staff', 'find_staff_places', 'nearest_places', 'create_order_with_items']) {
    assert.ok(migrationSql.includes(`function public.${name}`), `function ${name}`);
  }
  for (const name of ['orders_guard_status', 'orders_set_updated_at', 'menu_items_log_price']) {
    assert.ok(migrationSql.includes(`create trigger ${name}`), `trigger ${name}`);
  }
});
