import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MODEL,
  LANGUAGES, LANGUAGE_CODES, LIMITS, buildGeminiBody, buildSystemInstruction, createRateLimiter, createSseParser,
  OFF_SCOPE_REPLY, SECTION_LABELS, extractText, hasRecords, isSafeModelName, validateRequest,
} from '../supabase/functions/_shared/companion-rules.js';
import { handleCompanion } from '../supabase/functions/_shared/companion-handler.js';
import { createSession, parseReply, speakable, stripMapTags, takeSentences } from '../js/companion/core.js';
import { STRINGS, t } from '../js/companion/strings.js';
import { LOCAL_REPLIES } from '../js/companion/scope.js';

const sseBody = (...events) => new ReadableStream({
  start(controller) { const enc = new TextEncoder(); events.forEach((e) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`))); controller.close(); },
});
const geminiChunk = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const readEvents = async (response) => (await response.text()).split('\n\n').filter(Boolean).map((block) => JSON.parse(block.replace(/^data: /, '')));
const post = (body, headers = {}) => new Request('https://x.test/companion', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });
const goodBody = { language: 'hi', messages: [{ role: 'user', text: 'कैंटीन कहाँ है?' }], context: 'RECORDS\n[S1] Canteen (source: Campus map)\nCanteen. Map id CANTEENMAIN-ENT.' };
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
  const kn = buildSystemInstruction('kn', 'RECORDS\n[S1] A (source: x)\nA.', '2026-12-13');
  assert.match(kn, /reply in Kannada/i);
  assert.match(buildSystemInstruction('hi'), /reply in Hindi/i);
  assert.match(buildSystemInstruction('en'), /reply in English/i);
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
  assert.match(JSON.parse(call.init.body).systemInstruction.parts[0].text, /reply in Hindi/i);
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
  assert.deepEqual(reply, { text: 'It is near.', ids: ['A-1'], sources: [], unknown: false });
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

test('prompt is forgiving, keeps college facts tied to the records and defines the tags', () => {
  const text = buildSystemInstruction('en', goodBody.context);
  assert.match(text, /spelling mistakes/);
  assert.match(text, /must come from the numbered RECORDS/);
  assert.doesNotMatch(text, /\[\[offtopic\]\]/);
  assert.match(text, /\[\[unknown\]\]/);
  assert.match(text, /\[\[src:/);
  assert.ok(text.includes('[S1] Canteen'));
  assert.ok(!buildSystemInstruction('en', 'just some text').includes('just some text'), 'context without records is dropped');
  assert.ok(hasRecords(goodBody.context) && !hasRecords('') && !hasRecords('PLACES\nid=A'));
});

test('prompt asks for a structured, translated layout in every language and never shows raw ids', () => {
  for (const language of LANGUAGE_CODES) {
    const text = buildSystemInstruction(language, goodBody.context);
    for (const label of Object.values(SECTION_LABELS[language])) assert.ok(text.includes(`**${label}**`), `${language}: ${label}`);
    assert.match(text, /ANSWER LAYOUT/);
    assert.match(text, /Never show map ids/);
  }
});

test('handler still answers when no college records match (general or vague questions)', async () => {
  const sent = [];
  const response = await handle(post({ ...goodBody, context: '' }), { fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(sseBody(geminiChunk('Sure.')), { status: 200 }); } });
  assert.equal(response.status, 200);
  assert.deepEqual(await readEvents(response), [{ text: 'Sure.' }, { done: true }]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].systemInstruction.parts[0].text, /none for this message/);
});

test('server refusal text matches the client scope gate in every language', () => {
  for (const language of LANGUAGE_CODES) assert.equal(OFF_SCOPE_REPLY[language], LOCAL_REPLIES[language].refuse);
});

test('parseReply reads source, unknown and off-topic tags', () => {
  assert.deepEqual(parseReply('Opens at 8. [[src:S1, S3]]'), { text: 'Opens at 8.', ids: [], sources: [1, 3], unknown: false, offtopic: false, unclear: false });
  assert.equal(parseReply('[[unclear]]').unclear, true);
  assert.equal(parseReply('Not published. [[unknown]]').unknown, true);
  assert.equal(parseReply('[[offtopic]]').offtopic, true);
  assert.equal(parseReply('Opens at 8. [[src:S1,').text, 'Opens at 8.');
});

test('session answers locally, with no request, when the plan says so', async () => {
  let called = false;
  const session = createSession({ endpoint: 'x', fetchImpl: async () => { called = true; }, plan: async () => ({ action: 'local', kind: 'refuse', text: 'Only SJEC.', suggestions: true }) });
  const reply = await session.send('Which movie is out today?');
  assert.deepEqual(reply, { text: 'Only SJEC.', ids: [], sources: [], local: true, kind: 'refuse', suggestions: true });
  assert.equal(called, false);
  assert.equal(session.messages.length, 0, 'refused questions are not kept in the conversation');
});

test('session shows only the records the model says it used, and swaps an off-topic verdict for the fixed refusal', async () => {
  const docs = [
    { title: 'Library', kind: 'fact', source: { label: 'sjec.ac.in/central-library', url: 'https://sjec.ac.in/central-library' } },
    { title: 'Hostels', kind: 'fact', source: { label: 'sjec.ac.in/hostels', url: 'https://sjec.ac.in/hostels' } },
  ];
  const plan = async () => ({ action: 'answer', context: 'RECORDS\n[S1] x\n', docs, refuseText: 'Only SJEC.' });
  const reply = await createSession({ endpoint: 'x', plan, fetchImpl: async () => new Response(sseBody({ text: 'Opens at 8. [[src:S1]]' }, { done: true }), { status: 200 }) }).send('library?');
  assert.deepEqual(reply.sources, [{ title: 'Library', label: 'sjec.ac.in/central-library', url: 'https://sjec.ac.in/central-library', kind: 'fact' }]);
  const unknown = await createSession({ endpoint: 'x', plan, fetchImpl: async () => new Response(sseBody({ text: 'Not published. [[src:S2]] [[unknown]]' }, { done: true }), { status: 200 }) }).send('library?');
  assert.deepEqual([unknown.sources, unknown.unknown], [[], true]);
  const off = await createSession({ endpoint: 'x', plan, fetchImpl: async () => new Response(sseBody({ text: '[[offtopic]]' }, { done: true }), { status: 200 }) }).send('library?');
  assert.deepEqual([off.text, off.local, off.kind], ['Only SJEC.', true, 'refuse']);
});

test('session answers from the best record when the AI service is unavailable', async () => {
  const docs = [{ title: 'Library', text: 'Opens at 8.', kind: 'fact', places: ['LIB-1'], source: { label: 'sjec.ac.in/central-library' } }];
  const plan = async () => ({ action: 'answer', context: 'RECORDS\n[S1] x\n', docs, matched: true });
  const offlineAnswer = (planned) => ({ text: `${planned.docs[0].title}: ${planned.docs[0].text}`, docs: planned.docs });
  for (const make of [
    () => createSession({ plan, offlineAnswer }),                                                                   // not configured
    () => createSession({ endpoint: 'x', plan, offlineAnswer, fetchImpl: async () => new Response('{}', { status: 503 }) }),
    () => createSession({ endpoint: 'x', plan, offlineAnswer, fetchImpl: async () => { throw new TypeError('offline'); } }),
  ]) {
    const reply = await make().send('library timings');
    assert.ok(reply.offline, 'marks the answer as offline');
    assert.equal(reply.text, 'Library: Opens at 8.');
    assert.deepEqual(reply.ids, ['LIB-1']);
  }
});

test('handler falls back to another model when the first is gone (404) and reports the status when all fail', async () => {
  const urls = [];
  const gone = async (url) => { urls.push(url); return urls.length === 1 ? new Response('{}', { status: 404 }) : new Response(sseBody(geminiChunk('ok')), { status: 200 }); };
  const ok = await handle(post(goodBody), { getEnv: env({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-old-model' }), fetchImpl: gone });
  assert.equal(ok.status, 200);
  assert.deepEqual(await readEvents(ok), [{ text: 'ok' }, { done: true }]);
  assert.match(urls[0], /models\/gemini-old-model:/); assert.match(urls[1], /models\/gemini-flash-latest:/);
  const dead = await handle(post(goodBody), { fetchImpl: async () => new Response('{}', { status: 404 }) });
  assert.equal(dead.status, 502);
  const body = await dead.json(); assert.equal(body.error, 'upstream'); assert.equal(body.upstreamStatus, 404);
  const badKey = []; 
  const denied = await handle(post(goodBody), { fetchImpl: async (u) => { badKey.push(u); return new Response('{}', { status: 403 }); } });
  assert.equal(denied.status, 502); assert.equal(badKey.length, 1);
});

test('prompt: one layout per kind of question, every fact once, general questions answered professionally', () => {
  const text = buildSystemInstruction('en', goodBody.context);
  assert.match(text, /State every fact exactly once/);
  assert.match(text, /general assistant/);
  assert.match(text, /answer them fully and correctly/);
  assert.match(text, /explanation or general question/);
  assert.doesNotMatch(text, /Politely decline anything that is not about the college/);
});

test('tidyReply removes repeated lines and empty headings but leaves code alone', async () => {
  const { tidyReply } = await import('../js/companion/core.js');
  const raw = 'The **library** is in AB-II.\n\n**Where it is**\n- Ground floor, AB-II\n- Ground floor, AB-II\n- Near the main stairs\n\n**Good to know**\n\n\n\n**Next step**\nTap the map button.\n\n```js\nx = 1\nx = 1\n```';
  const out = tidyReply(raw);
  assert.equal((out.match(/Ground floor, AB-II/g) || []).length, 1);
  assert.doesNotMatch(out, /Good to know/);
  assert.match(out, /\*\*Next step\*\*/);
  assert.equal((out.match(/x = 1/g) || []).length, 2, 'code is untouched');
  assert.doesNotMatch(out, /\n{3,}/);
});
