/*
 * Pure logic for the Faculty & Staff finder: grouping, searching and location lookup. No DOM here, so it is unit-tested.
 */
import { departmentSpots, officeSpots, roleSpots, personSpots } from '../../data/staff-locations.js';

const LEADER = /\b(dean|hod|head of|registrar|coe\b|controller|principal|director|chief administrative)\b/i;
const FLOORS = { G: 'Ground floor', 1: '1st floor', 2: '2nd floor', 3: '3rd floor', 4: '4th floor', 5: '5th floor', 6: '6th floor', 7: '7th floor' };

// Blocks number their floors differently (the Administrative Block's code 1 is its Upper Ground Floor), so the block's own
// names from the campus map win when the block is known.
export const floorName = (code, block = '') => {
  const own = ((globalThis.BUILDING && globalThis.BUILDING.blocks) || []).find((b) => b.id === block)?.floorNames?.[code];
  return own ? own.charAt(0) + own.slice(1).toLowerCase() : FLOORS[code] || (code ? `Floor ${code}` : '');
};

export const slug = (text) => String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function initials(name) {
  const words = String(name || '').replace(/\b(dr|mr|mrs|ms|prof|sri|smt|rev|fr)\b\.?/gi, '').trim().split(/\s+/).filter(Boolean);
  return ((words[0] || '?')[0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

const OFFICE_ALIASES = [
  [/principal/i, "Principal's Office"], [/director/i, "Director's Office"], [/account/i, 'Accounts'],
  [/admission/i, 'Admissions'], [/examination|coe/i, 'Examination & CoE'], [/hr\b|human/i, 'HR'],
  [/placement/i, 'Placement'], [/transport|bus|driver/i, 'Transport'], [/idea lab/i, 'Idea Lab'],
  [/media|studio|graphic/i, 'Media & Studio'], [/dispensary|medical/i, 'Dispensary'],
  [/administration|administrative|chief administrative/i, 'Administration'],
];

/** The office or section a non-teaching person belongs to, taken from their designation. */
export function officeOf(record) {
  const text = `${record.designation || ''}`;
  for (const [pattern, label] of OFFICE_ALIASES) if (pattern.test(text)) return label;
  if (/programmer|system administrator/i.test(text)) return 'IT';
  if (/lab/i.test(text)) return 'Labs';
  return 'Other support';
}

/** Post groups people can be filtered by. One person can hold several ("Professor & HOD" is both). */
export const POST_ORDER = ['Dean', 'Head of Department', 'Registrar & CoE', 'Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer', 'Lab staff', 'Programmer & IT', 'Office & clerical', 'Drivers & transport', 'Other'];
export function postsOf(designation) {
  const text = String(designation || '');
  const found = [];
  if (/\bdean\b/i.test(text)) found.push('Dean');
  if (/\bhod\b|head of (the )?[a-z ]*dept|head of humanities/i.test(text)) found.push('Head of Department');
  if (/registrar|\bcoe\b|\bdcoe\b|controller of exam/i.test(text)) found.push('Registrar & CoE');
  if (/associate\s*professor/i.test(text)) found.push('Associate Professor');
  else if (/assistant\s*professor/i.test(text)) found.push('Assistant Professor');
  else if (/\bprofessor\b/i.test(text)) found.push('Professor');
  if (/lecturer|adjunct faculty/i.test(text)) found.push('Lecturer');
  if (/\blab\b|technician|foreman/i.test(text) && !/professor/i.test(text)) found.push('Lab staff');
  if (/programmer|system admin/i.test(text)) found.push('Programmer & IT');
  if (/clerk|administrative assistant|secretary|accountant|superintendent|administrative officer|accounts officer|in-charge|dept secretary|graphic designer|sound engineer|medical officer/i.test(text) && !/professor/i.test(text)) found.push('Office & clerical');
  if (/driver|attender|transport/i.test(text) && !/professor/i.test(text)) found.push('Drivers & transport');
  return found.length ? found : ['Other'];
}

/** The same person can be listed under several departments (one HOD can head three). Merge them into one entry. */
function mergePeople(records) {
  const byKey = new Map();
  for (const record of records) {
    const key = `${slug(record.name)}|${slug(record.designation)}`;
    const found = byKey.get(key);
    if (!found) byKey.set(key, { ...record, departmentList: [record.department] });
    else if (!found.departmentList.includes(record.department)) found.departmentList.push(record.department);
  }
  return [...byKey.values()];
}

export function prepare(records) {
  const seen = new Map();
  return mergePeople(records).map((record) => {
    let id = slug(`${record.name}-${record.department}`);
    const count = seen.get(id) || 0; seen.set(id, count + 1);
    if (count) id += `-${count + 1}`;
    const teaching = record.category === 'teaching';
    const leader = LEADER.test(record.designation || '');
    const office = teaching ? '' : officeOf(record);
    const postList = postsOf(record.designation);
    return {
      ...record, id, teaching, leader, office, postList, initials: initials(record.name),
      text: `${record.name} ${record.designation} ${record.departmentList.join(' ')} ${office} ${postList.join(' ')}`.toLowerCase(),
    };
  });
}

/** Tokens must all appear (any order), so "maths hod" and "hod maths" both work. */
export function search(people, { query = '', scope = 'all', department = '', office = '', post = '' } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = people.filter((person) => {
    if (scope === 'teaching' && !person.teaching) return false;
    if (scope === 'support' && person.teaching) return false;
    if (scope === 'leaders' && !person.leader) return false;
    if (department && !person.departmentList.includes(department)) return false;
    if (office && person.office !== office) return false;
    if (post && !person.postList.includes(post)) return false;
    return words.every((word) => person.text.includes(word));
  });
  const rank = (person) => {
    const name = person.name.toLowerCase();
    let score = 0;
    for (const word of words) { if (name.startsWith(word) || name.includes(` ${word}`)) score -= 3; else if (name.includes(word)) score -= 2; }
    return score + (person.leader ? -0.5 : 0);
  };
  return found.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function departments(people) {
  const map = new Map();
  people.filter((p) => p.teaching).forEach((p) => p.departmentList.forEach((name) => map.set(name, (map.get(name) || 0) + 1)));
  return [...map].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Posts that exist in the directory, with how many people hold each, in a fixed sensible order. */
export function posts(people) {
  const map = new Map();
  people.forEach((p) => p.postList.forEach((name) => map.set(name, (map.get(name) || 0) + 1)));
  return POST_ORDER.filter((name) => map.has(name)).map((name) => ({ name, count: map.get(name) }));
}

export function offices(people) {
  const map = new Map();
  people.filter((p) => !p.teaching).forEach((p) => map.set(p.office, (map.get(p.office) || 0) + 1));
  const order = ["Principal's Office", "Director's Office", 'Administration', 'Accounts', 'Admissions', 'Examination & CoE', 'HR', 'Placement', 'Idea Lab', 'Media & Studio', 'Dispensary', 'Transport', 'Labs', 'IT', 'Other support'];
  const rank = (name) => { const i = order.indexOf(name); return i < 0 ? order.length : i; };
  return [...map].map(([name, count]) => ({ name, count })).sort((a, b) => rank(a.name) - rank(b.name));
}

/**
 * Where a person can be found. Returns { spots: [...], level }. Each spot is
 * { place, label, basis, note, placeInfo: { name, block, floor, floorLabel } } and only includes places that
 * really exist on the map (`lookup(id)` returns the map place or null).
 */
export function locate(person, lookup) {
  const raw = [];
  let level = 'none';
  if (personSpots[person.name]) { raw.push(...personSpots[person.name].map((s) => ({ basis: 'Added by the college', ...s, label: s.label || '' }))); level = 'person'; }
  if (!raw.length) {
    const role = roleSpots.find((rule) => rule.match.test(person.designation || ''));
    if (role) { raw.push(...role.spots); level = 'role'; }
  }
  if (!raw.length && person.teaching) {
    const isHod = /\bhod\b|head of [a-z ]*dept/i.test(person.designation);
    const isDean = /\bdean\b/i.test(person.designation);
    for (const name of person.departmentList) {
      const dept = departmentSpots[name];
      if (!dept) continue;
      raw.push(...((isDean && dept.dean) || (isHod && dept.head) || dept.staff));
    }
    if (raw.length) level = 'department';
  }
  if (!raw.length && !person.teaching) {
    const office = officeSpots.find((rule) => rule.match.test(person.designation || ''));
    if (office) { raw.push(...office.spots); level = 'office'; }
  }
  const spots = [];
  const used = new Set();
  for (const item of raw) {
    const place = lookup(item.place);
    if (!place || used.has(item.place)) continue;
    used.add(item.place);
    const label = item.label || place.name;
    spots.push({ ...item, label, placeInfo: { name: place.name, block: place.block || '', floor: place.floor || '', floorLabel: place.floor ? floorName(place.floor, place.block) : '' } });
  }
  return { spots, level: spots.length ? level : 'none' };
}
