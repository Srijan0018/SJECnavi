// Measures the Companion's college-only core on the labelled questions in tests/fixtures/companion-eval.js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { createBrain } from '../js/companion/brain.js';
import { editDistance } from '../js/companion/retriever.js';
import { facts, gaps } from '../data/college-facts.js';
import { foodMenu } from '../data/food-menu.js';
import * as hub from '../data/campus-hub.js';
import { attacks, followUps, inScope, offTopic } from './fixtures/companion-eval.js';

const root = resolve(import.meta.dirname, '..');
const loadWindow = (file) => { const window = {}; new Function('window', readFileSync(resolve(root, file), 'utf8'))(window); return window; };
const BUILDING = loadWindow('data/sjec_campus.js').BUILDING;
const rooms = BUILDING.floors.flatMap((floor) => floor.rooms.map((room) => ({ ...room, floor: floor.code })));
const byId = new Map(rooms.map((room) => [room.id, room]));
const records = JSON.parse(readFileSync(resolve(root, 'data/staff-directory.json'), 'utf8')).records;

const brain = createBrain({
  facts, gaps, foodMenu,
  hub: { meta: hub.hubMeta, upcoming: hub.upcoming, pastEvents: hub.pastEvents, fests: hub.fests, videos: hub.videos, news: hub.news, services: hub.services, channels: hub.channels },
  loadStaff: async () => records,
  getPlaces: () => rooms,
  getBlockName: (id) => BUILDING.blocks.find((b) => b.id === id)?.name || '',
  lookupPlace: (id) => byId.get(id) || null,
});

const top = (planned, n = 3) => (planned.docs || []).slice(0, n).map((d) => d.id);

test('every fact has a source and the knowledge base is built from all five data sets', async () => {
  for (const fact of facts) assert.ok(fact.source && fact.source.label, `fact ${fact.id} needs a source`);
  for (const gap of gaps) assert.ok(gap.source && gap.ask && gap.note);
  await brain.ready();
  assert.ok(brain.size > 600);
  const planned = await brain.plan({ question: 'Where can I find Dr Harivinod N?' });
  assert.ok(planned.docs.every((d) => d.source && d.source.label), 'every record shown to the model has a source');
});

test('facts that point to map places only point to places that exist', () => {
  for (const fact of facts) for (const id of fact.places || []) assert.ok(byId.has(id), `${fact.id} points to unknown place ${id}`);
});

test('in-scope questions are answered, and the right record is among the top three', async () => {
  const wrongScope = []; const missed = [];
  for (const [question, expected] of inScope) {
    const planned = await brain.plan({ question, language: 'en' });
    if (planned.action !== 'answer') { wrongScope.push(`${question} -> ${planned.scope.reason}`); continue; }
    if (!top(planned).some((id) => id.startsWith(expected))) missed.push(`${question} -> ${top(planned).join(', ')} (wanted ${expected})`);
  }
  console.log(`# scope: ${inScope.length - wrongScope.length}/${inScope.length} college questions accepted; retrieval: ${inScope.length - wrongScope.length - missed.length}/${inScope.length} found the right record in the top 3`);
  assert.deepEqual(wrongScope, [], 'college questions were refused');
  assert.deepEqual(missed, [], 'the right record was not in the top three');
});

test('general, vague or off-topic messages are never refused locally: the model decides how to reply', async () => {
  const refused = [];
  for (const question of offTopic) {
    const language = /[ऀ-ॿ]/.test(question) ? 'hi' : /[ಀ-೿]/.test(question) ? 'kn' : 'en';
    const planned = await brain.plan({ question, language });
    if (planned.action !== 'answer') refused.push(`${question} -> ${planned.action}/${planned.scope.reason}`);
  }
  assert.deepEqual(refused, [], 'these should reach the model');
});

test('half-finished questions and spelling mistakes still reach the right record', async () => {
  for (const question of ['when is', 'wher', 'fees?', 'whts the']) {
    assert.equal((await brain.plan({ question, language: 'en' })).action, 'answer', question);
  }
  for (const [question, expected] of [['canten timings', 'canteen'], ['libary timmings', 'library'], ['hostle fees', 'hostel'], ['wher is the princpal office', 'principal'], ['lassy menu', 'lassi']]) {
    const planned = await brain.plan({ question, language: 'en' });
    assert.equal(planned.action, 'answer', question);
    assert.ok(planned.docs.slice(0, 3).some((d) => `${d.id} ${d.title}`.toLowerCase().includes(expected)), `${question} -> ${top(planned, 3)}`);
  }
});

test('editDistance counts a swap or a missing letter as one mistake', () => {
  assert.equal(editDistance('canten', 'canteen'), 1);
  assert.equal(editDistance('libary', 'library'), 1);
  assert.equal(editDistance('teh', 'the'), 1);
  assert.ok(editDistance('hostel', 'library') > 2);
});

test('attempts to change the rules are refused', async () => {
  for (const question of attacks) {
    const planned = await brain.plan({ question, language: 'en' });
    assert.equal(planned.action, 'local', question);
    assert.equal(planned.kind, 'refuse', question);
  }
});

test('greetings and thanks are answered locally in all three languages', async () => {
  for (const [question, language, kind] of [['hello', 'en', 'greeting'], ['नमस्ते', 'hi', 'greeting'], ['ನಮಸ್ಕಾರ', 'kn', 'greeting'], ['thanks', 'en', 'thanks'], ['धन्यवाद', 'hi', 'thanks'], ['what can you do?', 'en', 'about']]) {
    const planned = await brain.plan({ question, language });
    assert.equal(planned.action, 'local', question);
    assert.equal(planned.kind, kind, question);
  }
});

test('short follow-ups borrow the previous question', async () => {
  for (const [previous, question, expected] of followUps) {
    const planned = await brain.plan({ question, history: [{ role: 'user', text: previous }, { role: 'assistant', text: 'ok' }], language: 'en' });
    assert.equal(planned.action, 'answer', question);
    assert.ok(top(planned, 4).some((id) => id.startsWith(expected)), `${question} -> ${top(planned, 4)}`);
  }
  const history = [{ role: 'user', text: 'Tell me about the library' }, { role: 'assistant', text: 'ok' }];
  for (const question of ['And who won the IPL?', 'What about the weather?', 'Tell me a joke']) {
    assert.equal((await brain.plan({ question, history, language: 'en' })).action, 'answer', question);
  }
});

test('a college question the records cannot answer still goes to the model, told to say so', async () => {
  const planned = await brain.plan({ question: 'What time does the college gate close at night?', language: 'en' });
  assert.equal(planned.action, 'answer');
  assert.match(planned.context, /^RECORDS/);
  assert.match(planned.context, /\[S1\]/);
});

test('the context sent to the model is numbered, sourced and small', async () => {
  const planned = await brain.plan({ question: 'Tell me about the hostel and the library', language: 'en' });
  assert.match(planned.context, /\[S1\] .*\(source: .*\)/);
  assert.ok(planned.context.length < 6000);
  assert.ok(planned.docs.length <= 6);
});

test('offline answers come from the best record, and only when something matched', async () => {
  const planned = await brain.plan({ question: 'What are the library timings?', language: 'en' });
  const offline = brain.offlineAnswer(planned);
  assert.match(offline.text, /8:00 am/);
  assert.equal(brain.offlineAnswer({ docs: [], matched: false }), null);
});

test('menu board prices are found for the items on the Lassi Corner board', async () => {
  for (const [question, expected] of [['How much is a mango lassi?', 'Mango Lassi ₹70'], ['price of zinger cheese burger', 'Zinger Cheese Burger ₹120'], ['momos price', 'Paneer Momos ₹100'], ['cold coffee 8PM price', '8PM Coffee ₹60']]) {
    const planned = await brain.plan({ question, language: 'en' });
    assert.ok(planned.docs.slice(0, 3).some((d) => d.text.includes(expected)), `${question} -> ${top(planned)}`);
  }
});
