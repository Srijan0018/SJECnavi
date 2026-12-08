import assert from 'node:assert/strict';
import test from 'node:test';
import { campusHubSections } from '../data/campus-hub.js';

test('Campus Hub has sample data for every tab', () => {
  assert.deepEqual(
    campusHubSections.map((section) => section.key),
    ['events', 'notices', 'lost', 'opportunities', 'timetable']
  );
  assert.ok(campusHubSections.every((section) => section.items.length > 0));
  assert.ok(campusHubSections.every((section) =>
    section.items.every((item) => item.title && item.description)
  ));
});

test('Campus Hub links public facts to official SJEC sources and marks fabricated data', () => {
  campusHubSections.flatMap((section) => section.items).forEach((item) => {
    if (!item.sourceUrl) return;
    const source = new URL(item.sourceUrl);
    assert.equal(source.protocol, 'https:');
    assert.ok(['sjec.ac.in', 'sites.google.com'].includes(source.hostname));
  });

  ['lost', 'timetable'].forEach((key) => {
    const section = campusHubSections.find((item) => item.key === key);
    assert.equal(section.demoOnly, true);
  });
});
