/*
 * The Companion's "brain" before any model is involved:
 *
 *   question ──► scope gate ──► small talk (fixed reply, no model call); rule-tampering is refused
 *                    │
 *                    └─ in scope ──► search the college knowledge base ──► numbered records [S1]…[S6]
 *                                                                           │
 *   the model only phrases an answer from those records; it is told to say "not published" when they do not
 *   contain the answer, and the records it used are shown to the student as sources.
 *
 * plan() is pure apart from loading the staff list once, so the whole decision is unit-testable.
 */
import { createIndex, isContentToken, normalise, stem } from './retriever.js';
import { LOCAL_REPLIES, assessScope } from './scope.js';
import { buildDocs } from './kb.js';
import { prepare } from '../faculty/directory.js';
import { LIMITS } from '../../supabase/functions/_shared/companion-rules.js';

const MAX_DOCS = 6;
const MAX_DOC_CHARS = 900;
const FOLLOW_UP_WORDS = 3;

export function createBrain({
  facts = [], gaps = [], foodMenu = [], hub = {},
  loadStaff = async () => [],
  getPlaces = () => [], getBlockName = () => '', lookupPlace = () => null,
} = {}) {
  let people = null;
  let peoplePromise = null;
  let cache = { key: '', index: null, docs: [] };

  const staff = () => (peoplePromise ||= Promise.resolve().then(loadStaff)
    .then((records) => { people = prepare(Array.isArray(records) ? records : []); return people; })
    .catch(() => { people = []; return people; }));

  async function ensureIndex() {
    await staff();
    const places = getPlaces() || [];
    const key = `${places.length}:${people.length}`;
    if (cache.key !== key) {
      const docs = buildDocs({ facts, gaps, places, blockName: getBlockName, people, lookupPlace, foodMenu, hub });
      cache = { key, docs, index: createIndex(docs) };
    }
    return cache;
  }

  const contentCount = (text) => (normalise(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter((w) => isContentToken(stem(w))).length;

  /**
   * @param {{ question: string, history?: {role:string,text:string}[], language?: string }} input
   * @returns {Promise<{action:'answer', context:string, docs:object[], scope:object} | {action:'local', kind:string, text:string, scope:object}>}
   */
  async function plan({ question, history = [], language = 'en' }) {
    const { index, docs } = await ensureIndex();
    const text = String(question || '').trim();
    const lastUser = [...history].reverse().find((m) => m.role === 'user');
    const own = index.search(text, { limit: MAX_DOCS });
    const scope = assessScope(text, own, { hasHistory: Boolean(lastUser) });

    if (scope.decision === 'smalltalk') {
      const replies = LOCAL_REPLIES[language] || LOCAL_REPLIES.en;
      return { action: 'local', kind: scope.kind, text: replies[scope.kind], scope, suggestions: scope.kind !== 'thanks' };
    }
    if (scope.decision === 'refuse') {
      const replies = LOCAL_REPLIES[language] || LOCAL_REPLIES.en;
      return { action: 'local', kind: 'refuse', text: replies.refuse, scope, suggestions: true };
    }

    // A short follow-up ("and its price?") borrows the words of the previous question.
    const followUp = Boolean(lastUser) && contentCount(text) <= FOLLOW_UP_WORDS && scope.reason !== 'retrieval';
    const found = followUp ? index.search(`${lastUser.text} ${text}`, { limit: MAX_DOCS }) : own;
    let picked = found.hits.map((hit) => hit.doc);
    if (!picked.length) picked = docs.filter((d) => d.id === 'fact:contact' || d.id === 'fact:about');

    const blocks = [];
    let used = 0;
    const chosen = [];
    for (const doc of picked.slice(0, MAX_DOCS)) {
      const full = doc.note ? `${doc.text} ${doc.note}` : doc.text;   // `note` helps the answer but is not searched
      const body = full.length > MAX_DOC_CHARS ? `${full.slice(0, MAX_DOC_CHARS)}…` : full;
      const block = `[S${chosen.length + 1}] ${doc.title} (source: ${doc.source?.label || 'SJEC'})\n${body}`;
      if (used + block.length > LIMITS.maxContextChars - 200) break;
      used += block.length;
      blocks.push(block);
      chosen.push(doc);
    }
    const noMatch = !found.hits.length;
    const context = `RECORDS${noMatch ? ' (no college record matches this message: use the conversation so far; if it is unclear, ask one short question; if it needs a college fact you do not have, say so and point to the office)' : ''}\n${blocks.join('\n\n')}`;
    return { action: 'answer', context, docs: chosen, scope, matched: !noMatch, refuseText: (LOCAL_REPLIES[language] || LOCAL_REPLIES.en).refuse };
  }

  /** Answer straight from the best record when the AI service is unavailable. English only; records are in English. */
  function offlineAnswer(planned) {
    const top = planned.docs?.[0];
    if (!top || planned.matched === false) return null;
    // Laid out like an AI answer: the title, then one bullet per sentence.
    const sentences = top.text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((x) => x.trim()).filter((x) => x && !/^Map id /.test(x));   // map ids are for the model, not the reader
    const body = sentences.length > 1 ? sentences.map((x) => `- ${x}`).join('\n') : sentences[0] || top.text;
    return { text: `**${top.title}**\n\n${body}`, docs: [top] };
  }

  return { plan, offlineAnswer, ready: ensureIndex, get size() { return cache.docs.length; } };
}
