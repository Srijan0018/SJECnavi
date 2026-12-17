/*
 * The college knowledge base: one flat list of small records, each with a title, a text the model may quote,
 * a source the student can check, and (where it makes sense) the map places it refers to.
 *
 * Everything comes from data this project already holds, so the Companion can only ever know what is
 * written down here:
 *   facts       data/college-facts.js        read from sjec.ac.in, with the page of each fact
 *   places      the campus map               276 rooms and landmarks
 *   people      data/staff-directory.json    300 staff, with where to find them (js/faculty/directory.js)
 *   food        data/food-menu.js            outlets, sections, prices (estimates)
 *   hub         data/campus-hub.js           events, TIARA fests, videos, notices
 */
import { locate, floorName } from '../faculty/directory.js';

const PLACE_TYPE = {
  office: 'office or cabin', lab: 'laboratory', classroom: 'classroom', toilet: 'restroom', lobby: 'lobby or entrance',
  utility: 'service room', hall: 'hall', library: 'library', gate: 'gate', outdoor: 'outdoor area',
};

const doc = (id, kind, title, text, source, extra = {}) => ({ id, kind, title, text, source, tags: '', places: [], ...extra });

export function buildDocs({ facts = [], gaps = [], places = [], blockName = () => '', people = [], lookupPlace = () => null, foodMenu = [], hub = {} } = {}) {
  const docs = [];

  for (const fact of facts) docs.push(doc(`fact:${fact.id}`, 'fact', fact.title, fact.text, fact.source, { tags: fact.tags, places: fact.places || [] }));
  for (const gap of gaps) docs.push(doc(`gap:${gap.id}`, 'gap', 'Not published', `${gap.note} Ask: ${gap.ask}.`, gap.source, { tags: gap.tags }));

  // ── places ──
  // Other named places in the same building, so "where is the canteen" can also say what is inside it.
  const sameBlock = new Map();
  for (const place of places) {
    if (!place || !place.id || place.id.includes('~') || place.id.includes('@') || !place.block || !place.name) continue;
    if (!sameBlock.has(place.block)) sameBlock.set(place.block, []);
    sameBlock.get(place.block).push(place);
  }
  for (const place of places) {
    if (!place || !place.id || place.id.includes('~') || place.id.includes('@')) continue;
    const where = [blockName(place.block) || place.block, place.floor ? floorName(place.floor, place.block) : ''].filter(Boolean).join(', ');
    const type = PLACE_TYPE[place.type] || place.type || 'place';
    const others = [...new Set((sameBlock.get(place.block) || []).filter((o) => o.id !== place.id && o.type !== 'toilet' && o.type !== 'utility').map((o) => o.name))].slice(0, 5);
    docs.push(doc(
      `place:${place.id}`, 'place', place.name || place.id,
      `${place.name || place.id} is a ${type}${where ? ` in ${where}` : ' on the campus grounds'}. Map id ${place.id}.${place.verify ? ' Its position comes from the building plan and has not been checked on site.' : ''}`,
      { label: 'Campus map' }, { places: [place.id], tags: `${type} ${place.block || ''}`, note: others.length ? `Also in this building: ${others.join(', ')}.` : '' },
    ));
  }

  // ── people ──
  const byDepartment = new Map();
  for (const person of people) {
    const found = locate(person, lookupPlace);
    const wherePart = found.spots.length
      ? `Where to find: ${found.spots.map((s) => `${s.label}${s.placeInfo?.block ? ` (${s.placeInfo.block}${s.placeInfo.floorLabel ? `, ${s.placeInfo.floorLabel}` : ''})` : ''}`).join('; ')}. This comes from ${found.level === 'person' ? 'a recorded cabin' : 'the building plans and is not a confirmed cabin'}.`
      : 'Cabin: SJEC does not publish where this person sits. Ask at the department or office.';
    const depts = person.departmentList.join(', ');
    docs.push(doc(
      `staff:${person.id}`, 'staff', person.name,
      `${person.name} is ${person.designation}${depts ? ` in ${depts}` : ''}. ${wherePart}`,
      { label: 'SJEC staff pages (copied 6 Dec 2026)', url: person.profile_url || person.source_url },
      { places: found.spots.map((s) => s.place).slice(0, 2), tags: `${person.office || ''} ${person.teaching ? 'faculty teaching' : 'staff non-teaching office'}` },
    ));
    for (const name of person.departmentList) {
      if (!byDepartment.has(name)) byDepartment.set(name, []);
      byDepartment.get(name).push(person);
    }
  }
  for (const [name, members] of byDepartment) {
    const heads = members.filter((p) => /\bhod\b|head of/i.test(p.designation));
    const deans = members.filter((p) => /\bdean\b/i.test(p.designation));
    const sample = members.slice(0, 12).map((p) => p.name).join(', ');
    const spot = locate(heads[0] || members[0], lookupPlace).spots[0];
    docs.push(doc(
      `dept:${name}`, 'department', `${name} department`,
      `${name} has ${members.length} people listed on the SJEC website.${heads.length ? ` Head of department: ${heads.map((p) => p.name).join(', ')}.` : ''}${deans.length ? ` Dean: ${deans.map((p) => p.name).join(', ')}.` : ''} Some members: ${sample}${members.length > 12 ? ' and others' : ''}.${spot ? ` Department area on the map: ${spot.label} (from the building plans, not a confirmed cabin).` : ''}`,
      { label: 'SJEC staff pages (copied 6 Dec 2026)' }, { places: spot ? [spot.place] : [], tags: 'department hod head faculty' },
    ));
  }

  // ── food ──
  for (const outlet of foodMenu) {
    for (const section of outlet.sections) {
      docs.push(doc(
        `food:${outlet.outlet}:${section.title}`, 'food', `${outlet.outlet}: ${section.title}`,
        `${outlet.outlet}, ${section.title}: ${section.items.map((item) => `${item.name} ${item.price}`).join('; ')}. ${section.onBoard ? 'Prices are as printed on the Lassi Corner menu board.' : 'Prices are estimates and not confirmed by the outlet.'}`,
        { label: section.onBoard ? 'Lassi Corner menu board' : 'App food menu (estimated prices)' }, { tags: `menu food price eat ${outlet.outlet}` },
      ));
    }
  }

  // ── hub ──
  const checked = hub.meta?.checkedOn || '';
  docs.push(doc(
    'hub:upcoming', 'event', 'Upcoming events',
    (hub.upcoming || []).length
      ? `Upcoming: ${hub.upcoming.map((e) => `${e.title} (${e.dateLabel || e.date})`).join('; ')}.`
      : `No upcoming events are listed on sjec.ac.in${checked ? ` (checked ${checked})` : ''}. Recent events and the TIARA archive are in the Campus Hub.`,
    { label: 'sjec.ac.in/events', url: 'https://sjec.ac.in/events' }, { tags: 'upcoming events happening soon next this week कार्यक्रम ಕಾರ್ಯಕ್ರಮ' },
  ));
  for (const event of hub.pastEvents || []) {
    docs.push(doc(`event:${event.url}`, 'event', event.title, `${event.title}. ${event.dateLabel || event.date}. ${event.tag ? `Category: ${event.tag}. ` : ''}${event.description || ''}`, { label: 'sjec.ac.in/events', url: event.url }, { tags: 'event past recent' }));
  }
  for (const fest of hub.fests || []) {
    docs.push(doc(
      `fest:${fest.year}`, 'fest', fest.name,
      `${fest.name}${fest.theme ? `, theme "${fest.theme}"` : ''}, ${fest.dateLabel}${fest.venue ? `, at ${fest.venue}` : ''}. ${(fest.highlights || []).join(' ')}`,
      { label: fest.links?.[0]?.label || 'TIARA', url: fest.links?.[0]?.url }, { tags: 'tiara fest techno cultural' },
    ));
  }
  for (const video of hub.videos || []) docs.push(doc(`video:${video.videoId}`, 'video', video.title, `${video.title}. ${video.note || ''} Watch in the Campus Hub or on the SJEC YouTube channel.`, { label: 'YouTube', url: video.url }, { tags: 'video watch youtube' }));
  for (const notice of hub.news || []) docs.push(doc(`notice:${notice.title}`, 'notice', notice.title, `${notice.title}. ${notice.date}. ${notice.summary || ''}`, { label: 'sjec.ac.in/announcements', url: notice.url }, { tags: 'notice news announcement' }));
  for (const service of [...(hub.services || []), ...(hub.channels || [])]) {
    docs.push(doc(`link:${service.url}`, 'link', service.title || service.label, `${service.title || service.label}: ${service.note || ''}`, { label: service.url.replace('https://', ''), url: service.url }, { tags: 'link website official' }));
  }
  return docs;
}
