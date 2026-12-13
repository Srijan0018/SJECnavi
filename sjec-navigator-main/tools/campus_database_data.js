// Builds the rows for the campus database from the data files this project already ships.
// Pure functions: no file is written here. tools/build_campus_database_seed.js turns the result into SQL and
// tests/database.test.js checks it against the schema, so a bad foreign key is caught before it reaches Postgres.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as hub from '../data/campus-hub.js';
import * as where from '../data/staff-locations.js';
import { prepare, slug } from '../js/faculty/directory.js';

const root = resolve(import.meta.dirname, '..');

/** Runs a browser-style data file (`window.X = {...}`) and returns window. */
function loadWindowFile(relative) {
  const window = {};
  new Function('window', readFileSync(resolve(root, relative), 'utf8'))(window);
  return window;
}

const digest = (value) => createHash('sha256').update(value).digest('hex').slice(0, 12);
const round2 = (n) => (n == null ? null : Math.round(n * 100) / 100);

const PLACE_TYPE_LABELS = {
  office: 'Office or cabin',
  lab: 'Laboratory',
  classroom: 'Classroom',
  toilet: 'Restroom',
  lobby: 'Lobby or entrance',
  utility: 'Service room',
  hall: 'Hall',
  library: 'Library',
  gate: 'Gate',
  outdoor: 'Outdoor area',
};

const BASIS = {
  'Building plan (unverified)': 'building_plan',
  'Campus map': 'campus_map',
  'Added by the college': 'published_by_college',
};

export function buildCampusDataset() {
  const warnings = [];
  const campus = loadWindowFile('data/sjec_campus.js').BUILDING;
  const outdoor = loadWindowFile('data/sjec_outdoor.js').SJEC_OUTDOOR;
  const directory = JSON.parse(readFileSync(resolve(root, 'data/staff-directory.json'), 'utf8'));
  const retrievedAt = directory.retrieved_at;

  // ── buildings, floors, places ──
  const outdoorById = new Map(outdoor.buildings.map((b) => [b.id, b]));
  const buildings = campus.blocks.map((block) => ({
    id: block.id,
    name: block.name,
    short_name: block.short || block.name,
    category: outdoorById.get(block.osm)?.cat || 'utility',
    is_indoor: Boolean(block.indoor),
  }));
  buildings.push({ id: 'CAMPUS', name: 'Campus grounds', short_name: 'Campus', category: 'outdoor', is_indoor: false });
  const buildingIds = new Set(buildings.map((b) => b.id));

  const allRooms = campus.floors.flatMap((floor) => floor.rooms.map((room) => ({ ...room, floorCode: floor.code })));
  const floorLabel = new Map(campus.floors.map((f) => [f.code, f.label]));

  const floors = [];
  const floorSeen = new Set();
  const addFloor = (buildingId, code, name, levelNo) => {
    const id = `${buildingId}-${code}`;
    if (floorSeen.has(id)) return;
    floorSeen.add(id);
    floors.push({ id, building_id: buildingId, code, name, level_no: levelNo });
  };
  for (const block of campus.blocks) {
    let level = 0;
    for (const code of block.floors || []) {
      addFloor(block.id, code, block.floorNames?.[code] || `${floorLabel.get(code) || code} Floor`, level++);
    }
  }
  addFloor('CAMPUS', 'G', 'Ground Floor', 0);
  // Any room whose floor the block did not list still needs a floor row.
  for (const room of allRooms) {
    const buildingId = room.block && buildingIds.has(room.block) ? room.block : 'CAMPUS';
    if (!floorSeen.has(`${buildingId}-${room.floorCode}`)) {
      const next = floors.filter((f) => f.building_id === buildingId).length;
      addFloor(buildingId, room.floorCode, `${floorLabel.get(room.floorCode) || room.floorCode} Floor`, next);
    }
  }

  const places = allRooms.map((room) => {
    const buildingId = room.block && buildingIds.has(room.block) ? room.block : 'CAMPUS';
    return {
      id: room.id,
      building_id: buildingId,
      floor_id: `${buildingId}-${room.floorCode}`,
      name: room.name,
      type_code: room.type,
      is_landmark: Boolean(room.landmark),
      needs_verification: Boolean(room.verify),
      door_x: round2(room.door?.[0]),
      door_y: round2(room.door?.[1]),
      width_m: round2(room.rect?.[2]),
      depth_m: round2(room.rect?.[3]),
    };
  });
  const place_types = [...new Set(places.map((p) => p.type_code))].sort().map((code) => ({
    code,
    label: PLACE_TYPE_LABELS[code] || code,
  }));
  const connectors = campus.connectors.map((c) => ({
    id: `${c.block}-${c.id}`,
    building_id: c.block,
    code: c.id,
    name: c.name,
    kind: c.kind,
    cost_per_floor: c.costPerFloor == null ? null : round2(c.costPerFloor),
  }));
  const placeIds = new Set(places.map((p) => p.id));

  // ── people ──
  const people = prepare(directory.records);
  const departmentKind = new Map();
  for (const record of directory.records) {
    const academic = record.category === 'teaching' || departmentKind.get(record.department) === 'academic';
    departmentKind.set(record.department, academic ? 'academic' : 'support');
  }
  const departments = [...departmentKind].map(([name, kind]) => ({ id: slug(name), name, kind }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const departmentId = new Map(departments.map((d) => [d.name, d.id]));

  const designations = [...new Set(people.map((p) => p.designation))].sort()
    .map((title) => ({ id: `des-${digest(title)}`, title }));
  const offices = [...new Set(people.filter((p) => !p.teaching).map((p) => p.office))].sort()
    .map((name) => ({ id: slug(name), name }));

  const staff = people.map((p) => ({
    id: `stf-${digest(`${p.name}|${p.designation}`)}`,
    name: p.name,
    designation_id: `des-${digest(p.designation)}`,
    office_id: p.teaching ? null : slug(p.office),
    category: p.teaching ? 'teaching' : 'support',
    profile_url: p.profile_url || null,
    source_url: p.source_url,
    retrieved_at: retrievedAt,
    active: true,
  }));
  const staff_departments = people.flatMap((p, i) => p.departmentList.map((name) => ({
    staff_id: staff[i].id,
    department_id: departmentId.get(name),
  })));

  // ── where staff can be found (same rules the Faculty Finder uses) ──
  const wantPlace = (spot) => {
    if (placeIds.has(spot.place)) return true;
    warnings.push(`unknown place ${spot.place}`);
    return false;
  };
  const rowOf = (spot) => ({
    place_id: spot.place,
    label: spot.label || '',
    basis: BASIS[spot.basis] || 'building_plan',
    note: spot.note || '',
  });

  const department_places = [];
  for (const [name, entry] of Object.entries(where.departmentSpots)) {
    if (!departmentId.has(name)) { warnings.push(`unknown department ${name}`); continue; }
    for (const role of ['head', 'dean', 'staff']) {
      for (const spot of entry[role] || []) {
        if (wantPlace(spot)) department_places.push({ department_id: departmentId.get(name), role, ...rowOf(spot) });
      }
    }
  }
  const office_places = [];
  for (const office of offices) {
    const rule = where.officeSpots.find((r) => r.match.test(office.name));
    for (const spot of rule?.spots || []) {
      if (wantPlace(spot)) office_places.push({ office_id: office.id, ...rowOf(spot) });
    }
  }
  const staff_places = [];
  staff.forEach((row, i) => {
    const person = people[i];
    const spots = [
      ...(where.personSpots[person.name] || []).map((s) => ({ basis: 'Added by the college', ...s })),
      ...(where.roleSpots.find((r) => r.match.test(person.designation))?.spots || []),
    ];
    const seen = new Set();
    for (const spot of spots) {
      if (seen.has(spot.place) || !wantPlace(spot)) continue;
      seen.add(spot.place);
      staff_places.push({ staff_id: row.id, ...rowOf(spot) });
    }
  });

  // ── hub ──
  const fests = hub.fests.map((f) => ({
    id: `tiara-${f.year}`,
    name: f.name,
    edition_year: f.year,
    theme: f.theme || null,
    date_label: f.dateLabel,
    venue: f.venue || null,
  }));
  const fest_highlights = hub.fests.flatMap((f) => f.highlights.map((body, i) => ({
    fest_id: `tiara-${f.year}`, position: i + 1, body,
  })));
  const fest_links = hub.fests.flatMap((f) => (f.links || []).map((l, i) => ({
    fest_id: `tiara-${f.year}`, position: i + 1, label: l.label, url: l.url,
  })));
  const festYears = new Set(hub.fests.map((f) => f.year));
  const events = hub.pastEvents.map((e) => ({
    id: slug(new URL(e.url).pathname.split('/').filter(Boolean).pop() || e.title).slice(0, 80),
    title: e.title,
    category: e.tag,
    event_date: e.date,
    description: e.description || '',
    image_url: e.image || null,
    source_url: e.url,
    fest_id: null,
  }));
  const videos = hub.videos.map((v) => {
    const year = /tiara\W*(?:’|')?\s*(\d{2,4})/i.exec(v.title)?.[1];
    const full = year && (year.length === 2 ? 2000 + Number(year) : Number(year));
    return {
      youtube_id: v.videoId,
      title: v.title,
      note: v.note || '',
      fest_id: festYears.has(full) ? `tiara-${full}` : null,
    };
  });
  const notices = hub.news.map((n) => ({
    id: slug(n.title).slice(0, 80),
    title: n.title,
    published_label: n.date,
    summary: n.summary || '',
    source_url: n.url,
  }));
  const external_links = [
    ...hub.channels.map((c) => ({ id: `channel-${slug(c.label)}`, kind: 'channel', label: c.label, note: c.note || '', url: c.url })),
    ...hub.services.map((s) => ({ id: `service-${slug(s.title)}`, kind: 'service', label: s.title, note: s.note || '', url: s.url })),
  ];

  // Outlets that live in a mapped building (see supabase/seed.sql for the outlets themselves).
  const outlet_buildings = [
    { outlet_id: 'outlet-1', building_id: 'CANTEENMAIN' },
    { outlet_id: 'outlet-2', building_id: 'CANTEEN' },
  ];

  return {
    warnings,
    retrievedAt,
    tables: {
      departments, designations, offices, staff, staff_departments,
      buildings, floors, place_types, places, connectors,
      department_places, office_places, staff_places,
      fests, fest_highlights, fest_links, events, videos, notices, external_links,
    },
    outlet_buildings,
  };
}

/** Insert order that satisfies every foreign key. */
export const TABLE_ORDER = [
  ['departments', ['id']], ['designations', ['id']], ['offices', ['id']],
  ['staff', ['id']], ['staff_departments', ['staff_id', 'department_id']],
  ['buildings', ['id']], ['floors', ['id']], ['place_types', ['code']], ['places', ['id']], ['connectors', ['id']],
  ['department_places', ['department_id', 'role', 'place_id']], ['office_places', ['office_id', 'place_id']],
  ['staff_places', ['staff_id', 'place_id']],
  ['fests', ['id']], ['fest_highlights', ['fest_id', 'position']], ['fest_links', ['fest_id', 'position']],
  ['events', ['id']], ['videos', ['youtube_id']], ['notices', ['id']], ['external_links', ['id']],
];

const quote = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return `'${String(v).replaceAll("'", "''")}'`;
};

/** The text of supabase/seed_campus.sql for a dataset. */
export function renderSeedSql({ tables, outlet_buildings, retrievedAt }) {
  const chunks = [`-- Generated by tools/build_campus_database_seed.js. Do not edit by hand; re-run: npm run build:campus-seed
-- Sources: sjec.ac.in staff pages (copied ${retrievedAt}), data/sjec_campus.js (map plans), data/campus-hub.js, data/staff-locations.js.
-- Safe to run more than once. Needs supabase/seed.sql (food outlets) to have run first.
`];
  for (const [name, keys] of TABLE_ORDER) {
    const rows = tables[name];
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    const update = cols.filter((c) => !keys.includes(c));
    const values = rows.map((r) => `  (${cols.map((c) => quote(r[c])).join(', ')})`).join(',\n');
    const conflict = update.length
      ? `do update set ${update.map((c) => `${c} = excluded.${c}`).join(', ')}`
      : 'do nothing';
    chunks.push(`insert into public.${name} (${cols.join(', ')}) values\n${values}\non conflict (${keys.join(', ')}) ${conflict};\n`);
  }
  for (const row of outlet_buildings) {
    chunks.push(`update public.food_outlets set building_id = ${quote(row.building_id)} where id = ${quote(row.outlet_id)};`);
  }
  return `${chunks.join('\n')}\n`;
}
