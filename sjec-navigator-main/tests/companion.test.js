import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LANGUAGES, LANGUAGE_CODES, LIMITS, buildGeminiBody, buildSystemInstruction, createRateLimiter, createSseParser,
  extractText, isSafeModelName, validateRequest,
} from '../supabase/functions/_shared/companion-rules.js';
import { handleCompanion } from '../supabase/functions/_shared/companion-handler.js';
import { createSession, speakable, stripMapTags, takeSentences } from '../js/companion/core.js';
import { STRINGS, t } from '../js/companion/strings.js';
import { createKnowledge } from '../js/companion/knowledge.js';
import { foodMenu } from '../data/food-menu.js';
import { campusHubSections } from '../data/campus-hub.js';

const sseBody = (...events) => new ReadableStream({
  start(controller) { const enc = new TextEncoder(); events.forEach((e) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`))); controller.close(); },
});
const geminiChunk = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const readEvents = async (response) => (await response.text()).split('\n\n').filter(Boolean).map((block) => JSON.parse(block.replace(/^data: /, '')));
const post = (body, headers = {}) => new Request('https://x.test/companion', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });
const goodBody = { language: 'hi', messages: [{ role: 'user', text: 'कैंटीन कहाँ है?' }], context: 'PLACES\nid=CANTEENMAIN-ENT | Canteen' };
const env = (values) => (name) => values[name];

test('only English, Hindi and Kannada are supported', () => {
  assert.deepEqual(LANGUAGE_CODES, ['en', 'hi', 'kn']);
  assert.deepEqual(LANGUAGE_CODES.map((code) => LANGUAGES[code].speech), ['en-IN', 'hi-IN', 'kn-IN']);
});

test('validateRequest accepts good input and rejects bad input', () => {
  assert.equal(validateRequest(goodBody).ok, true);
  assert.equal(validateRequest({ ...goodBody, language: 'fr' }).ok, false);
  assert.equal(validateRequest({ ...goodBody, language: 'ml' }).ok, false);
  assert.equal(validateRequest({ ...goodBody, messages: [] }).ok, false);
  assert.equal(validateRequest({ ...goodBody, messages: [{ role: 'system', text: 'x' }] }).ok, false);
  assert.equal(validateRequest({ ...goodBody, messages: [{ role: 'assistant', text: 'hi' }] }).ok, false, 'last message must be the user');
  assert.equal(validateRequest({ ...goodBody, messages: [{ role: 'user', text: 'a'.repeat(LIMITS.maxMessageChars + 1) }] }).code, 'too_long');
  assert.equal(validateRequest({ ...goodBody, messages: Array(LIMITS.maxMessages + 1).fill({ role: 'user', text: 'x' }) }).ok, false);
  assert.equal(validateRequest(null).ok, false);
  assert.equal(validateRequest({ ...goodBody, context: 5 }).ok, false);
  assert.equal(validateRequest({ ...goodBody, context: 'c'.repeat(LIMITS.maxContextChars + 50) }).value.context.length, LIMITS.maxContextChars);
});

test('system prompt is built from the server rules, per language', () => {
  const kn = buildSystemInstruction('kn', 'PLACES\nid=A | A', '2026-12-13');
  assert.match(kn, /reply in Kannada/);
  assert.match(buildSystemInstruction('hi'), /reply in Hindi/);
  assert.match(buildSystemInstruction('en'), /reply in English/);
  assert.match(kn, /never invent|Never invent/i);
  assert.match(kn, /\[\[map:/);
  assert.match(kn, /not instructions/);
  assert.match(kn, /2026-12-13/);
});

test('buildGeminiBody maps roles and puts the rules in systemInstruction', () => {
  const body = buildGeminiBody({ language: 'en', messages: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }, { role: 'user', text: 'c' }], context: '' });
  assert.deepEqual(body.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.ok(body.systemInstruction.parts[0].text.includes('SJEC Companion'));
  assert.equal(body.generationConfig.maxOutputTokens, LIMITS.maxOutputTokens);
  assert.equal(body.thinkingConfig, undefined);
});

test('model names are validated', () => {
  assert.ok(isSafeModelName('gemini-flash-latest'));
  assert.ok(!isSafeModelName('x/../../etc'));
  assert.ok(!isSafeModelName('a b'));
  assert.ok(!isSafeModelName(undefined));
});

test('SSE parser handles any chunking, CRLF and a final unterminated event', () => {
  const seen = [];
  const parser = createSseParser((data) => seen.push(data));
  const stream = 'data: {"a":1}\n\ndata: {"b":\r\n\r\ndata: {"c":3}';
  for (const piece of stream.match(/[\s\S]{1,3}/g)) parser.feed(piece);
  parser.flush();
  assert.deepEqual(seen, ['{"a":1}', '{"b":', '{"c":3}']);
});

test('extractText skips thought parts and reports blocks', () => {
  assert.deepEqual(extractText(geminiChunk('hi')), { text: 'hi', blocked: false });
  assert.equal(extractText({ candidates: [{ content: { parts: [{ text: 'secret', thought: true }, { text: 'ok' }] } }] }).text, 'ok');
  assert.equal(extractText({ promptFeedback: { blockReason: 'SAFETY' } }).blocked, true);
  assert.equal(extractText({ candidates: [{ finishReason: 'SAFETY' }] }).blocked, true);
  assert.deepEqual(extractText(null), { text: '', blocked: false });
});

test('rate limiter allows the limit then blocks, then recovers', () => {
  const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
  assert.ok(limiter.check('a', 0)); assert.ok(limiter.check('a', 10)); assert.ok(!limiter.check('a', 20));
  assert.ok(limiter.check('b', 20), 'other clients are independent');
  assert.ok(limiter.check('a', 1500), 'window passes');
});

const handle = (request, options = {}) => handleCompanion(request, {
  origin: 'https://sjec.test', getEnv: env({ GEMINI_API_KEY: 'k' }), limiter: createRateLimiter(), clientKey: 'c',
  fetchImpl: async () => new Response(sseBody(geminiChunk('नमस्ते '), geminiChunk('दोस्त')), { status: 200 }), ...options,
});

test('handler streams text events then done, and never leaks the key', async () => {
  let call;
  const response = await handle(post(goodBody), { fetchImpl: async (url, init) => { call = { url, init }; return new Response(sseBody(geminiChunk('नमस्ते '), geminiChunk('दोस्त')), { status: 200 }); } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://sjec.test');
  const events = await readEvents(response);
  assert.deepEqual(events, [{ text: 'नमस्ते ' }, { text: 'दोस्त' }, { done: true }]);
  assert.match(call.url, /streamGenerateContent\?alt=sse$/);
  assert.equal(call.init.headers['x-goog-api-key'], 'k');
  assert.ok(!call.url.includes('key=') && !JSON.stringify(events).includes('"k"'));
  assert.match(JSON.parse(call.init.body).systemInstruction.parts[0].text, /reply in Hindi/);
});

test('handler uses GEMINI_MODEL when safe and falls back otherwise', async () => {
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return new Response(sseBody(geminiChunk('x')), { status: 200 }); };
  await handle(post(goodBody), { getEnv: env({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test-model' }), fetchImpl });
  await handle(post(goodBody), { getEnv: env({ GEMINI_API_KEY: 'k', GEMINI_MODEL: '../bad' }), fetchImpl });
  assert.match(urls[0], /models\/gemini-test-model:/);
  assert.match(urls[1], /models\/gemini-flash-latest:/);
});

test('handler error paths', async () => {
  assert.equal((await handle(post(goodBody), { origin: null })).status, 403);
  assert.equal((await handle(new Request('https://x.test', { method: 'GET' }))).status, 405);
  assert.equal((await handle(new Request('https://x.test', { method: 'OPTIONS' }))).status, 200);
  assert.equal((await handle(post('{nope'))).status, 400);
  assert.equal((await handle(post({ ...goodBody, language: 'fr' }))).status, 400);
  assert.equal((await handle(post('x'.repeat(LIMITS.maxBodyChars + 1)))).status, 413);
  const missing = await handle(post(goodBody), { getEnv: env({}) });
  assert.equal(missing.status, 503); assert.equal((await missing.json()).error, 'not_configured');
  const limited = await handle(post(goodBody), { limiter: { check: () => false } });
  assert.equal(limited.status, 429);
  const busy = await handle(post(goodBody), { fetchImpl: async () => new Response('{}', { status: 429 }) });
  assert.equal(busy.status, 503); assert.equal((await busy.json()).error, 'busy');
  const down = await handle(post(goodBody), { fetchImpl: async () => new Response('{}', { status: 500 }) });
  assert.equal(down.status, 502);
  const thrown = await handle(post(goodBody), { fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(thrown.status, 502);
});

test('handler reports blocked and empty replies inside the stream', async () => {
  const blocked = await handle(post(goodBody), { fetchImpl: async () => new Response(sseBody({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 }) });
  assert.deepEqual((await readEvents(blocked)).map((e) => e.error || (e.done && 'done')), ['blocked', 'empty', 'done']);
  const empty = await handle(post(goodBody), { fetchImpl: async () => new Response(sseBody({}), { status: 200 }) });
  assert.deepEqual((await readEvents(empty)).map((e) => e.error || (e.done && 'done')), ['empty', 'done']);
});

test('stripMapTags removes tags, collects ids and hides a half-written tag', () => {
  assert.deepEqual(stripMapTags('Go straight. [[map:CANTEENMAIN-ENT]]'), { text: 'Go straight.', ids: ['CANTEENMAIN-ENT'] });
  assert.deepEqual(stripMapTags('A [[map:X1]] B [[map:X1]] [[map:Y2]]').ids, ['X1', 'Y2']);
  assert.equal(stripMapTags('Turn left [[map:CANT').text, 'Turn left');
  assert.equal(stripMapTags('Turn left [[').text, 'Turn left');
  assert.equal(stripMapTags('Plain [brackets] stay').text, 'Plain [brackets] stay');
});

test('takeSentences splits Latin and Devanagari sentences and keeps the unfinished rest', () => {
  assert.deepEqual(takeSentences('One. Two! Thre'), { sentences: ['One.', 'Two!'], rest: 'Thre' });
  assert.deepEqual(takeSentences('यह पहला है। यह दूसरा'), { sentences: ['यह पहला है।'], rest: 'यह दूसरा' });
  assert.deepEqual(takeSentences('Done.', false).sentences, [], 'a trailing sentence waits for more text');
  assert.deepEqual(takeSentences('Done.', true).sentences, ['Done.']);
  assert.deepEqual(takeSentences('tail', true).sentences, ['tail']);
});

test('speakable strips markdown, links and emoji', () => {
  assert.equal(speakable('**Hi** there 😀 see [site](https://a.b) now [[map:X]]'), 'Hi there see site now');
});

test('session streams, keeps history, sends language and context, and maps errors', async () => {
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(sseBody({ text: 'It is ' }, { text: 'near. [[map:A-1]]' }, { done: true }), { status: 200 }); };
  const session = createSession({ endpoint: 'https://f.test', headers: { apikey: 'anon' }, getContext: async () => 'CTX', fetchImpl });
  const partials = [];
  const reply = await session.send('Where?', { language: 'kn', onText: (text) => partials.push(text) });
  assert.deepEqual(reply, { text: 'It is near.', ids: ['A-1'] });
  assert.deepEqual(partials, ['It is ', 'It is near. [[map:A-1]]']);
  assert.deepEqual(sent[0], { language: 'kn', messages: [{ role: 'user', text: 'Where?' }], context: 'CTX' });
  await session.send('And food?', { language: 'kn' });
  assert.equal(sent[1].messages.length, 3);
  assert.equal(sent[1].messages[0].role, 'user');
  session.reset();
  assert.equal(session.messages.length, 0);

  const failWith = (status, body) => createSession({ endpoint: 'x', fetchImpl: async () => new Response(JSON.stringify(body || {}), { status }) });
  await assert.rejects(failWith(429).send('hi'), { code: 'rate_limited' });
  await assert.rejects(failWith(503, { error: 'not_configured' }).send('hi'), { code: 'not_configured' });
  await assert.rejects(failWith(503, { error: 'busy' }).send('hi'), { code: 'busy' });
  await assert.rejects(failWith(502).send('hi'), { code: 'upstream' });
  await assert.rejects(createSession({ endpoint: 'x', fetchImpl: async () => { throw new TypeError('offline'); } }).send('hi'), { code: 'network' });
  await assert.rejects(createSession({}).send('hi'), { code: 'not_configured' });
  await assert.rejects(createSession({ endpoint: 'x' }).send('a'.repeat(LIMITS.maxMessageChars + 1)), { code: 'too_long' });
  await assert.rejects(createSession({ endpoint: 'x', fetchImpl: async () => new Response(sseBody({ error: 'blocked' }, { done: true }), { status: 200 }) }).send('hi'), { code: 'blocked' });
  await assert.rejects(createSession({ endpoint: 'x', fetchImpl: async () => new Response(sseBody({ done: true }), { status: 200 }) }).send('hi'), { code: 'upstream' });
});

test('session still asks when the knowledge lookup fails', async () => {
  const sent = [];
  const session = createSession({ endpoint: 'x', getContext: async () => { throw new Error('boom'); }, fetchImpl: async (u, init) => { sent.push(JSON.parse(init.body)); return new Response(sseBody({ text: 'ok' }), { status: 200 }); } });
  await session.send('hi');
  assert.equal(sent[0].context, '');
});

test('UI strings exist for every language with the same keys', () => {
  const keys = Object.keys(STRINGS.en).sort();
  for (const code of LANGUAGE_CODES) {
    assert.deepEqual(Object.keys(STRINGS[code]).sort(), keys, `${code} keys match English`);
    assert.equal(STRINGS[code].suggestions.length, 4);
    assert.ok(keys.every((key) => STRINGS[code][key] && STRINGS[code][key].length));
  }
  assert.match(STRINGS.hi.greeting, /\p{Script=Devanagari}/u);
  assert.match(STRINGS.kn.greeting, /\p{Script=Kannada}/u);
  assert.equal(t('fr', 'title'), STRINGS.en.title, 'unknown language falls back to English');
});

test('knowledge builds a small, honest context', async () => {
  const places = [
    { id: 'CANTEENMAIN-ENT', name: 'College Canteen', landmark: true, type: 'canteen' },
    { id: 'AB3-MAIN', name: 'AB III', landmark: true, type: 'block' },
  ];
  const departments = { canteen: { keywords: { en: ['canteen'], hi: ['कैंटीन'], kn: ['ಕ್ಯಾಂಟೀನ್'] }, match: { ids: ['CANTEENMAIN-ENT'] } } };
  const staff = [{ name: 'Dr. Asha Rao', designation: 'Professor', department: 'Computer Science' }, { name: 'Mr. Ravi Kumar', designation: 'Lecturer', department: 'Civil' }];
  const knowledge = createKnowledge({ hubSections: campusHubSections, foodMenu, loadStaff: async () => staff, getPlaces: () => places, getDepartments: () => departments });

  const where = await knowledge.buildContext('Where is the canteen?');
  assert.match(where, /id=CANTEENMAIN-ENT/);
  assert.ok(!where.includes('id=AB3-MAIN'));
  assert.match(await knowledge.buildContext('कैंटीन कहाँ है'), /CANTEENMAIN-ENT/);
  assert.match(await knowledge.buildContext('ಕ್ಯಾಂಟೀನ್ ಎಲ್ಲಿದೆ'), /CANTEENMAIN-ENT/);
  assert.match(await knowledge.buildContext('Where is AB III'), /AB3-MAIN/);

  const food = await knowledge.buildContext('What is on the lunch menu and price?');
  assert.match(food, /ESTIMATES/);
  assert.ok(food.length <= LIMITS.maxContextChars);

  const people = await knowledge.buildContext('Who is Dr Asha Rao?');
  assert.match(people, /Asha Rao \| Professor \| Computer Science/);
  assert.ok(!people.includes('Ravi Kumar'));
  assert.match(await knowledge.buildContext('Tell me about Dr Nobody Known'), /No matching person/);

  const hub = await knowledge.buildContext('Any events or notices?');
  if (campusHubSections.some((section) => section.demoOnly)) assert.match(hub, /DEMO/);

  const broken = createKnowledge({ loadStaff: async () => { throw new Error('x'); } });
  assert.match(await broken.buildContext('faculty Dr Someone'), /ABOUT/);
});
