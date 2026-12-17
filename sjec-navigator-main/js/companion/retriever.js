/*
 * Search over the college knowledge base. No network, no model: BM25 ranking with
 *   - Unicode tokenising (English, Hindi, Kannada),
 *   - light English stemming, and building-name normalising (AB 3, AB-3, AB-III all become "abiii"),
 *   - a concept table that maps Hindi and Kannada words (and English synonyms) to the English words the records use.
 * It also reports how well the question is covered by the best records, which the scope gate uses to decide
 * whether a question is about the college at all.
 */

const ROMAN = { 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv' };

export function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\bab[\s\-]*(iii|ii|iv|i|[1-4])\b/g, (_, n) => `ab${ROMAN[n] || n}`)
    .replace(/[’']s\b/g, '');
}

export const STOP_WORDS = new Set([
  // English
  'the', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'by', 'with', 'about', 'as', 'it', 'its', 'this', 'that', 'these', 'those',
  'what', 'where', 'who', 'whom', 'whose', 'which', 'when', 'why', 'how', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may', 'me', 'my', 'mine', 'i', 'we', 'our', 'you', 'your', 'he', 'she', 'they', 'them', 'his', 'her',
  'tell', 'show', 'give', 'find', 'know', 'want', 'need', 'please', 'any', 'there', 'here', 'some', 'get', 'go', 'going', 'let', 'also', 'much', 'many', 'sir', 'madam', 'dr', 'mr', 'mrs', 'ms', 'prof',
  // Hindi
  'है', 'हैं', 'था', 'थे', 'का', 'की', 'के', 'में', 'को', 'से', 'पर', 'और', 'या', 'क्या', 'कहाँ', 'कहां', 'कौन', 'कब', 'कैसे', 'कितना', 'कितनी', 'कितने', 'मुझे', 'मेरा', 'मेरी', 'बताओ', 'बताइए', 'बताएं', 'बताएँ', 'कृपया', 'यह', 'वह', 'ये', 'वो', 'हो', 'रहा', 'रही', 'रहे', 'कुछ', 'लिए', 'सकता', 'सकती',
  // Kannada
  'ಎಲ್ಲಿ', 'ಏನು', 'ಯಾರು', 'ಯಾವಾಗ', 'ಹೇಗೆ', 'ಎಷ್ಟು', 'ಇದೆ', 'ಇದೆಯೇ', 'ಮತ್ತು', 'ನನಗೆ', 'ನನ್ನ', 'ಬಗ್ಗೆ', 'ಹೇಳಿ', 'ದಯವಿಟ್ಟು', 'ಈ', 'ಆ', 'ಅದು', 'ಇದು', 'ಯಾವ', 'ಇರುವ', 'ಇವೆ', 'ಬೇಕು', 'ಇಲ್ಲಿ', 'ಅಲ್ಲಿ',
]);

export function stem(token) {
  if (!/^[a-z]+$/.test(token) || token.length < 4) return token;
  if (token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/.test(token)) return token.slice(0, -2);
  if (token.endsWith('ss')) return token;
  if (token.endsWith('s')) return token.slice(0, -1);
  return token;
}

export function tokenize(text) {
  return (normalise(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []).map(stem);
}

/** Everyday words that appear in many records but never show a question is about the college. */
const GENERIC_WORDS = new Set(['time', 'times', 'today', 'tomorrow', 'yesterday', 'now', 'day', 'days', 'new', 'latest']);

export const isContentToken = (token) => !STOP_WORDS.has(token) && (token.length > 1 || /\p{N}/u.test(token));

/**
 * Concepts: what people say (any language) -> the English words the records use.
 * `say` words match exactly, or as a prefix for Hindi/Kannada (which add endings to words).
 */
const CONCEPTS = [
  { say: ['library', 'books', 'librarian', 'लाइब्रेरी', 'पुस्तकालय', 'ग्रंथालय', 'किताबें', 'ಗ್ರಂಥಾಲಯ', 'ಲೈಬ್ರರಿ', 'ಪುಸ್ತಕ'], add: ['library'] },
  { say: ['hostel', 'dorm', 'warden', 'हॉस्टल', 'होस्टल', 'छात्रावास', 'ಹಾಸ್ಟೆಲ್', 'ವಸತಿ', 'ನಿಲಯ'], add: ['hostel'] },
  { say: ['fee', 'fees', 'tuition', 'फीस', 'शुल्क', 'ಶುಲ್ಕ', 'ಫೀಸ್'], add: ['fee'] },
  { say: ['exam', 'exams', 'examination', 'परीक्षा', 'ಪರೀಕ್ಷೆ'], add: ['exam', 'examination'] },
  { say: ['admission', 'admissions', 'apply', 'join', 'प्रवेश', 'दाखिला', 'ಪ್ರವೇಶ', 'ಅರ್ಜಿ'], add: ['admission'] },
  { say: ['placement', 'placements', 'recruiter', 'recruiters', 'job', 'jobs', 'package', 'प्लेसमेंट', 'नौकरी', 'ಪ್ಲೇಸ್', 'ಉದ್ಯೋಗ'], add: ['placement'] },
  { say: ['bus', 'buses', 'transport', 'route', 'बस', 'परिवहन', 'ಬಸ್', 'ಸಾರಿಗೆ'], add: ['bus', 'transport', 'route'] },
  { say: ['canteen', 'cafeteria', 'कैंटीन', 'ಕ್ಯಾಂಟೀನ್', 'ಕ್ಯಾಂಟಿನ್'], add: ['canteen'] },
  { say: ['food', 'menu', 'eat', 'lunch', 'breakfast', 'snack', 'snacks', 'hungry', 'खाना', 'भोजन', 'नाश्ता', 'मेन्यू', 'मेनू', 'ಊಟ', 'ತಿಂಡಿ', 'ಮೆನು'], add: ['menu', 'food'], weak: true },
  { say: ['price', 'cost', 'rate', 'कीमत', 'दाम', 'ಬೆಲೆ'], add: ['price'], weak: true },
  { say: ['lassi', 'लस्सी', 'ಲಸ್ಸಿ'], add: ['lassi'] },
  { say: ['coffee', 'tea', 'chai', 'juice', 'shake', 'कॉफी', 'चाय', 'ಕಾಫಿ', 'ಚಹಾ'], add: ['menu'], weak: true },
  { say: ['faculty', 'professor', 'teacher', 'lecturer', 'staff', 'फैकल्टी', 'प्रोफेसर', 'शिक्षक', 'अध्यापक', 'ಅಧ್ಯಾಪಕ', 'ಪ್ರಾಧ್ಯಾಪಕ', 'ಶಿಕ್ಷಕ'], add: ['faculty', 'professor', 'staff'] },
  { say: ['hod', 'head', 'एचओडी', 'ಎಚ್‌ಒಡಿ'], add: ['hod'] },
  { say: ['dean', 'डीन', 'ಡೀನ್'], add: ['dean'] },
  { say: ['principal', 'प्राचार्य', 'प्रिंसिपल', 'ಪ್ರಾಂಶುಪಾಲ'], add: ['principal'] },
  { say: ['director', 'निदेशक', 'डायरेक्टर', 'ನಿರ್ದೇಶಕ'], add: ['director'] },
  { say: ['department', 'departments', 'branch', 'branches', 'विभाग', 'शाखा', 'ವಿಭಾಗ', 'ಇಲಾಖೆ', 'ಶಾಖೆ'], add: ['department'] },
  { say: ['course', 'courses', 'programme', 'programmes', 'program', 'programs', 'degree', 'कोर्स', 'पाठ्यक्रम', 'ಕೋರ್ಸ್'], add: ['programme', 'course'], weak: true },
  { say: ['contact', 'phone', 'call', 'number', 'email', 'mail', 'address', 'संपर्क', 'फोन', 'नंबर', 'पता', 'ಸಂಪರ್ಕ', 'ಫೋನ್', 'ವಿಳಾಸ', 'ಸಂಖ್ಯೆ'], add: ['contact', 'phone', 'email', 'address'], weak: true },
  { say: ['event', 'events', 'fest', 'festival', 'happening', 'program', 'workshop', 'conclave', 'इवेंट', 'कार्यक्रम', 'ಕಾರ್ಯಕ್ರಮ'], add: ['event'], weak: true },
  { say: ['tiara', 'तियारा', 'ಟಿಯಾರಾ'], add: ['tiara'] },
  { say: ['notice', 'notices', 'news', 'announcement', 'announcements', 'नोटिस', 'सूचना', 'खबर', 'ಸೂಚನೆ', 'ಸುದ್ದಿ'], add: ['notice', 'announcement'] },
  { say: ['video', 'videos', 'youtube', 'वीडियो', 'ವೀಡಿಯೊ', 'ವಿಡಿಯೋ'], add: ['video'], weak: true },
  { say: ['timing', 'timings', 'time', 'hours', 'open', 'close', 'opening', 'closing', 'समय', 'खुलता', 'ಸಮಯ', 'ತೆರೆ'], add: ['hour', 'timing', 'open'], weak: true },
  { say: ['dispensary', 'doctor', 'medical', 'clinic', 'nurse', 'health', 'sick', 'hospital', 'डॉक्टर', 'दवाखाना', 'ಡಾಕ್ಟರ್', 'ಆರೋಗ್ಯ', 'ಆಸ್ಪತ್ರೆ'], add: ['dispensary', 'doctor'] },
  { say: ['sports', 'ground', 'cricket', 'basketball', 'खेल', 'मैदान', 'ಕ್ರೀಡೆ', 'ಮೈದಾನ'], add: ['sports', 'ground'], weak: true },
  { say: ['parking', 'park', 'पार्किंग', 'ಪಾರ್ಕಿಂಗ್'], add: ['parking'], weak: true },
  { say: ['gate', 'entrance', 'गेट', 'ಗೇಟ್', 'ಪ್ರವೇಶದ್ವಾರ'], add: ['gate', 'entrance'], weak: true },
  { say: ['restroom', 'toilet', 'washroom', 'bathroom', 'शौचालय', 'वॉशरूम', 'ಶೌಚಾಲಯ', 'ವಾಶ್‌ರೂಮ್'], add: ['restroom', 'toilet'], weak: true },
  { say: ['lab', 'labs', 'laboratory', 'लैब', 'प्रयोगशाला', 'ಲ್ಯಾಬ್', 'ಪ್ರಯೋಗಾಲಯ'], add: ['laboratory', 'lab'], weak: true },
  { say: ['classroom', 'class', 'room', 'कक्षा', 'क्लास', 'ತರಗತಿ', 'ಕ್ಲಾಸ್'], add: ['classroom'], weak: true },
  { say: ['accounts', 'account', 'cashier', 'अकाउंट्स', 'ಅಕೌಂಟ್ಸ್'], add: ['accounts'] },
  { say: ['office', 'ऑफिस', 'कार्यालय', 'ಕಚೇರಿ', 'ಆಫೀಸ್'], add: ['office'], weak: true },
  { say: ['bank', 'atm', 'pnb', 'canara', 'बैंक', 'ಬ್ಯಾಂಕ್'], add: ['bank', 'atm'], weak: true },
  { say: ['chapel', 'church', 'चैपल', 'ಚಾಪೆಲ್'], add: ['chapel'] },
  { say: ['wifi', 'internet', 'वाईफाई', 'ವೈಫೈ'], add: ['wifi'], weak: true },
  { say: ['scholarship', 'scholarships', 'छात्रवृत्ति', 'ವಿದ್ಯಾರ್ಥಿವೇತನ'], add: ['scholarship'] },
  { say: ['cse', 'computer', 'कंप्यूटर', 'ಕಂಪ್ಯೂಟರ್'], add: ['computer'] },
  { say: ['mechanical', 'mech', 'यांत्रिक', 'ಮೆಕ್ಯಾನಿಕಲ್'], add: ['mechanical'] },
  { say: ['civil', 'सिविल', 'ಸಿವಿಲ್'], add: ['civil'] },
  { say: ['maths', 'math', 'mathematics', 'गणित', 'ಗಣಿತ'], add: ['mathematics'] },
  { say: ['physics', 'भौतिकी', 'ಭೌತಶಾಸ್ತ್ರ'], add: ['physics'] },
  { say: ['chemistry', 'रसायन', 'ರಸಾಯನ'], add: ['chemistry'] },
  { say: ['mba', 'एमबीए', 'ಎಂಬಿಎ'], add: ['mba'] },
  { say: ['mca', 'एमसीए', 'ಎಂಸಿಎ'], add: ['mca'] },
  { say: ['ncc', 'nss', 'club', 'clubs', 'क्लब', 'ಕ್ಲಬ್'], add: ['club'] },
  { say: ['map', 'direction', 'directions', 'route', 'navigate', 'नक्शा', 'ಮ್ಯಾಪ್', 'ನಕ್ಷೆ'], add: ['map'], weak: true },
  { say: ['upcoming', 'coming', 'soon', 'next', 'tomorrow', 'अगला', 'आने', 'ಮುಂಬರುವ', 'ಮುಂದಿನ'], add: ['upcoming', 'event'], weak: true },
  { say: ['campus', 'college', 'sjec', 'कैंपस', 'कॉलेज', 'ಕ್ಯಾಂಪಸ್', 'ಕಾಲೇಜು'], add: ['campus'], weak: true },
];

const SAY_INDEX = new Map();
CONCEPTS.forEach((concept, index) => {
  for (const word of concept.say) {
    const key = normalise(word);
    if (!SAY_INDEX.has(key)) SAY_INDEX.set(key, []);
    SAY_INDEX.get(key).push(index);
  }
});
const INDIC_PREFIXES = [...SAY_INDEX.keys()].filter((key) => /[^\u0000-ɏ]/.test(key) && key.length >= 3);

/** Concepts a word refers to that are specific to a college (not generic words like "time" or "phone"). */
export function isCollegeTopicWord(word) {
  return conceptsFor(word).some((index) => !CONCEPTS[index].weak);
}

/** Concepts a (raw, unstemmed) word refers to. */
export function conceptsFor(word) {
  const key = normalise(word);
  const found = new Set(SAY_INDEX.get(key) || SAY_INDEX.get(stem(key)) || []);
  if (!found.size && /[^\u0000-ɏ]/.test(key)) {
    for (const prefix of INDIC_PREFIXES) if (key.startsWith(prefix)) SAY_INDEX.get(prefix).forEach((i) => found.add(i));
  }
  return [...found];
}

/** Edit distance with swaps counted as one mistake ("teh" -> "the"); gives up early once it is over `max`. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v; if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

const K1 = 1.2;
const B = 0.75;

export function createIndex(docs) {
  const entries = docs.map((doc) => {
    // Title words count three times and tags twice, so "library" finds the library record before a passing mention.
    const tokens = [
      ...tokenize(doc.title), ...tokenize(doc.title), ...tokenize(doc.title),
      ...tokenize(doc.tags || ''), ...tokenize(doc.tags || ''),
      ...tokenize(doc.text),
    ];
    const counts = new Map();
    for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
    return { doc, counts, length: tokens.length };
  });
  const df = new Map();
  for (const entry of entries) for (const token of entry.counts.keys()) df.set(token, (df.get(token) || 0) + 1);
  const avgLength = entries.reduce((sum, e) => sum + e.length, 0) / Math.max(entries.length, 1);
  const N = entries.length;
  const idf = (token) => Math.log(1 + (N - (df.get(token) || 0) + 0.5) / ((df.get(token) || 0) + 0.5));

  // Words people may misspell: everything the records say, plus the everyday words in the concept table.
  let vocab = null;
  const closest = (word) => {
    if (!/^[a-z]{4,}$/.test(word) || df.has(stem(word)) || SAY_INDEX.has(word)) return null;
    vocab ||= [...new Set([...df.keys(), ...SAY_INDEX.keys()].filter((t) => /^[a-z]{4,}$/.test(t) && !STOP_WORDS.has(t)))];
    const max = word.length <= 5 ? 1 : 2;
    let best = null;
    for (const cand of vocab) {
      const d = editDistance(word, cand, max);
      if (d > max) continue;
      const pop = df.get(stem(cand)) || (SAY_INDEX.has(cand) ? 5 : 0);
      if (!best || d < best.d || (d === best.d && pop > best.pop)) best = { cand, d, pop };
    }
    return best ? best.cand : null;
  };

  /**
   * @returns {{ hits: {doc, score}[], coverage: number, strongest: number, terms: string[], matchedTerms: string[], concepts: number }}
   */
  function search(query, { limit = 6 } = {}) {
    const rawWords = (normalise(query).match(/[\p{L}\p{M}\p{N}]+/gu) || []);
    const content = rawWords.filter((word) => isContentToken(stem(word)));
    // every content word has alternatives: itself plus the English words of any concept it refers to
    // `alts` rank records (the word, plus every English word of the concepts it refers to). `firm` is what counts
    // as the question being covered: the word itself and college-specific concepts, so a generic word such as
    // "times" or "tomorrow" cannot make a question look like it is about the college.
    const alternatives = content.map((word) => {
      const alts = new Set([stem(word)]);
      const firm = new Set(GENERIC_WORDS.has(word) ? [] : [stem(word)]);
      const fixed = closest(word);   // "canten" -> "canteen", "libary" -> "library"
      if (fixed) { alts.add(stem(fixed)); firm.add(stem(fixed)); }
      for (const index of conceptsFor(fixed || word)) {
        CONCEPTS[index].add.forEach((add) => { alts.add(stem(add)); if (!CONCEPTS[index].weak) firm.add(stem(add)); });
      }
      return { word, alts: [...alts], firm: [...firm] };
    });
    const scores = new Map();
    for (const { alts } of alternatives) {
      for (const token of alts) {
        const weight = idf(token);
        if (!df.has(token)) continue;
        for (const entry of entries) {
          const tf = entry.counts.get(token);
          if (!tf) continue;
          const norm = tf * (K1 + 1) / (tf + K1 * (1 - B + B * (entry.length / avgLength)));
          scores.set(entry.doc, (scores.get(entry.doc) || 0) + weight * norm * (alts[0] === token ? 1 : 0.7));
        }
      }
    }
    const hits = [...scores.entries()].map(([doc, score]) => ({ doc, score })).sort((a, b) => b.score - a.score).slice(0, limit);
    // how much of the question do the best three records explain?
    const top = hits.slice(0, 3).map((hit) => entries[docs.indexOf(hit.doc)]);
    const matched = alternatives.filter(({ firm }) => top.some((entry) => firm.some((token) => entry.counts.has(token))));
    // Bare numbers help rank records but never count as covering the question ("25 times 48" is not about the college).
    const worded = alternatives.filter(({ word }) => !/^\p{N}+$/u.test(word));
    const wordedMatched = matched.filter(({ word }) => !/^\p{N}+$/u.test(word));
    return {
      hits,
      coverage: worded.length ? wordedMatched.length / worded.length : 0,
      strongest: hits.length ? hits[0].score : 0,
      terms: alternatives.map((a) => a.word),
      matchedTerms: matched.map((a) => a.word),
      concepts: alternatives.filter((a) => conceptsFor(a.word).length).length,
    };
  }

  return { search, size: docs.length };
}
