import assert from 'node:assert/strict';
import test from 'node:test';
import { campusHubSections, hubMeta, upcoming, pastEvents, fests, videos, channels, news, services } from '../data/campus-hub.js';

const ALLOWED = new Set(['sjec.ac.in', 'www.tiarasjec.com', 'newskarnataka.com', 'catholictime.com', 'www.youtube.com', 'www.instagram.com', 'sites.google.com']);
const urls = [
  ...upcoming.map((e) => e.url), ...pastEvents.map((e) => e.url), ...fests.flatMap((f) => f.links.map((l) => l.url)),
  ...videos.map((v) => v.url), ...channels.map((c) => c.url), ...news.map((n) => n.url), ...services.map((s) => s.url),
];

test('every hub item links to a real public source over https', () => {
  assert.ok(urls.length > 20);
  urls.forEach((url) => {
    const parsed = new URL(url);
    assert.equal(parsed.protocol, 'https:', url);
    assert.ok(ALLOWED.has(parsed.hostname), `${parsed.hostname} is not an approved source`);
  });
});

test('events are sorted by date and filed as past or upcoming relative to the date they were checked', () => {
  assert.ok(upcoming.every((e) => e.date > hubMeta.checkedOn), 'upcoming events must be after the check date');
  assert.ok(pastEvents.every((e) => e.date <= hubMeta.checkedOn), 'past events must not be in the future');
  const dates = pastEvents.map((e) => e.date);
  assert.deepEqual([...dates].sort().reverse(), dates);
  pastEvents.forEach((e) => assert.ok(e.title && e.dateLabel && e.url));
});

test('fest archive is newest first and every highlight is attributed to a source link', () => {
  assert.deepEqual(fests.map((f) => f.year), [...fests.map((f) => f.year)].sort((a, b) => b - a));
  fests.forEach((f) => { assert.ok(f.highlights.length && f.links.length, f.name); });
});

test('videos point at real YouTube watch pages that match their id', () => {
  videos.forEach((v) => assert.equal(new URL(v.url).searchParams.get('v'), v.videoId));
});

test('there is no demo content in the hub, and the companion still gets plain sections', () => {
  assert.ok(campusHubSections.length >= 4);
  assert.ok(campusHubSections.every((s) => s.items.length > 0 && !s.demoOnly));
  assert.ok(campusHubSections.every((s) => s.items.every((i) => i.title)));
});
