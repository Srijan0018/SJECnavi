/*
 * Builds the "campus context" that grounds the companion's answers. Only facts that already exist in this
 * project's data are included (places on the map, food menu, campus hub, staff snapshot), picked by the
 * question so the request stays small. Nothing here is invented, and demo/estimated data is labelled.
 */
import { LIMITS } from '../../supabase/functions/_shared/companion-rules.js';

const tokens = (text) => String(text || '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const STOP = new Set(['the', 'is', 'are', 'was', 'where', 'what', 'who', 'how', 'when', 'which', 'of', 'in', 'to', 'a', 'an', 'and', 'for', 'me', 'my', 'i', 'at', 'on', 'do', 'does', 'can', 'you', 'tell', 'about', 'find', 'there', 'any', 'sir', 'madam', 'dr', 'mr', 'mrs', 'ms']);

// Words that mean "food / menu / price", "events / notices", "faculty" in the three supported languages.
const FOOD_WORDS = ['food', 'menu', 'eat', 'lunch', 'breakfast', 'snack', 'canteen', 'lassi', 'shake', 'coffee', 'tea', 'juice', 'biryani', 'meals', 'price', 'cost', 'veg', 'खाना', 'खाने', 'मेन्यू', 'मेनू', 'लस्सी', 'चाय', 'कॉफी', 'नाश्ता', 'कीमत', 'दाम', 'भोजन', 'ಊಟ', 'ತಿಂಡಿ', 'ಮೆನು', 'ಲಸ್ಸಿ', 'ಕಾಫಿ', 'ಚಹಾ', 'ಬೆಲೆ', 'ಕ್ಯಾಂಟೀನ್'];
const HUB_WORDS = ['event', 'events', 'fest', 'happening', 'notice', 'notices', 'news', 'announcement', 'workshop', 'conclave', 'hostel', 'timetable', 'lost', 'opportunity', 'internship', 'इवेंट', 'कार्यक्रम', 'नोटिस', 'सूचना', 'खबर', 'हो रहा', 'ಕಾರ್ಯಕ್ರಮ', 'ಸೂಚನೆ', 'ಸುದ್ದಿ', 'ನಡೆಯ'];
const STAFF_WORDS = ['faculty', 'professor', 'teacher', 'staff', 'hod', 'head', 'lecturer', 'cabin', 'department', 'doctor', 'फैकल्टी', 'प्रोफेसर', 'शिक्षक', 'अध्यापक', 'विभाग', 'ಅಧ್ಯಾಪಕ', 'ಪ್ರಾಧ್ಯಾಪಕ', 'ಶಿಕ್ಷಕ', 'ವಿಭಾಗ'];

const hasAny = (lower, words) => words.some((word) => lower.includes(word));

function placeLines(query, { getPlaces, getDepartments }) {
  const lower = query.toLowerCase();
  const places = getPlaces() || [];
  const departments = getDepartments() || {};
  const found = new Map();
  const add = (place) => { if (place && place.id && !found.has(place.id)) found.set(place.id, place); };

  for (const [, dept] of Object.entries(departments)) {
    const words = Object.values(dept.keywords || {}).flat();
    if (!words.some((word) => word && lower.includes(String(word).toLowerCase()))) continue;
    const match = dept.match || {};
    for (const place of places) {
      const generic = !place.id.includes('~') && !place.id.includes('@');
      const hit = (match.ids && match.ids.includes(place.id))
        || (match.type && place.type === match.type && generic)
        || (match.name && match.name.test && match.name.test(place.name || ''));
      if (hit) add(place);
    }
  }
  // Also match place names that appear in the question verbatim (e.g. "AB-III", "Bethania").
  const queryTokens = new Set(tokens(query).filter((token) => token.length > 2 && !STOP.has(token)));
  for (const place of places) {
    if (!place.landmark || place.id.includes('~') || place.id.includes('@')) continue;
    const nameTokens = tokens(place.name).filter((token) => token.length > 2 && !STOP.has(token));
    if (nameTokens.length && nameTokens.every((token) => queryTokens.has(token))) add(place);
  }
  return [...found.values()].slice(0, 6).map((place) => `id=${place.id} | ${place.name || place.id}`);
}

function foodLines(foodMenu) {
  const lines = ['FOOD (all prices are ESTIMATES, not confirmed; online ordering is not live)'];
  for (const outlet of foodMenu) {
    lines.push(`Outlet: ${outlet.outlet}`);
    for (const section of outlet.sections) {
      lines.push(` ${section.title}: ${section.items.map((item) => `${item.name} ${item.price}`).join('; ')}`);
    }
  }
  return lines;
}

function hubLines(hubSections) {
  const lines = ['CAMPUS HUB'];
  for (const section of hubSections) {
    lines.push(` ${section.title}${section.demoOnly ? ' (DEMO sample content, not real listings)' : ''}:`);
    for (const item of section.items) lines.push(`  - ${item.title}${item.date ? ` [${item.date}]` : ''}: ${item.description}`);
  }
  return lines;
}

function staffLines(query, records) {
  const queryTokens = [...new Set(tokens(query).filter((token) => token.length > 2 && !STOP.has(token)))];
  if (!queryTokens.length) return [];
  const scored = [];
  for (const record of records) {
    const name = String(record.name || '').toLowerCase();
    const rest = `${record.designation || ''} ${record.department || ''}`.toLowerCase();
    let nameHits = 0; let restHits = 0;
    for (const token of queryTokens) { if (name.includes(token)) nameHits += 1; else if (rest.includes(token)) restHits += 1; }
    if (nameHits >= 1 || restHits >= 2) scored.push({ record, score: nameHits * 3 + restHits });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map(({ record }) => `${record.name} | ${record.designation || 'role not listed'} | ${record.department || 'department not listed'}`);
}

export function createKnowledge({ hubSections = [], foodMenu = [], loadStaff = async () => [], getPlaces = () => [], getDepartments = () => ({}) } = {}) {
  let staffPromise = null;
  const staff = () => (staffPromise ||= Promise.resolve().then(loadStaff).then((records) => (Array.isArray(records) ? records : [])).catch(() => []));

  return {
    async buildContext(query) {
      const lower = String(query || '').toLowerCase();
      const parts = ['ABOUT\nSt Joseph Engineering College (SJEC), Vamanjoor, Mangaluru. Official website: sjec.ac.in.'];

      const places = placeLines(query, { getPlaces, getDepartments });
      if (places.length) parts.push(`PLACES (these exist on the campus map; use the id in a [[map:ID]] tag)\n${places.join('\n')}`);

      const foodAsked = hasAny(lower, FOOD_WORDS) || tokens(query).some((token) => token.length > 3 && foodMenu.some((o) => o.sections.some((s) => s.items.some((i) => i.name.toLowerCase().includes(token)))));
      if (foodAsked) parts.push(foodLines(foodMenu).join('\n'));

      if (hasAny(lower, HUB_WORDS)) parts.push(hubLines(hubSections).join('\n'));

      const people = hasAny(lower, STAFF_WORDS) || /\b(dr|mr|mrs|ms|prof)\b\.?\s/i.test(query) || /\p{Lu}[\p{L}]+\s+\p{Lu}[\p{L}]+/u.test(query);
      const records = people ? staffLines(query, await staff()) : [];
      if (records.length) parts.push(`STAFF (from a dated snapshot of the SJEC website; no room numbers or phone numbers are known)\n${records.join('\n')}`);
      else if (people) parts.push('STAFF\nNo matching person was found in the staff snapshot. Suggest the Faculty screen in the app or the college office.');

      return parts.join('\n\n').slice(0, LIMITS.maxContextChars);
    },
  };
}
