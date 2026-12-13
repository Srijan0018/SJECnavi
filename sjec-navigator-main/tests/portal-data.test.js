import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { foodMenu } from '../data/food-menu.js';
import { foodPhotoCredits } from '../data/food-photo-credits.js';

const staffDirectory = JSON.parse(readFileSync(new URL('../data/staff-directory.json', import.meta.url), 'utf8'));
const supabaseSeed = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');

test('food catalog contains the supplied outlets and every price remains estimated', () => {
  assert.deepEqual(foodMenu.map((outlet) => outlet.outlet), ['College Canteen', 'Lassi Corner']);
  const items = foodMenu.flatMap((outlet) => outlet.sections.flatMap((section) => section.items));
  assert.equal(items.length, 47);
  assert.ok(items.every((item) => item.estimated && item.price));
  assert.ok(foodMenu[0].sections.some((section) => section.title.includes('11:30 AM')));
  const photoKeys = new Set(foodPhotoCredits.map((credit) => credit.photo));
  assert.ok(items.every((item) => item.photo && item.photoAlt && photoKeys.has(item.photo)));
  assert.equal(photoKeys.size, foodPhotoCredits.length);
  assert.ok([...photoKeys].every((photo) => items.some((item) => item.photo === photo)));
  foodPhotoCredits.forEach((credit) => {
    assert.ok(credit.artist && credit.title && credit.license);
    assert.equal(new URL(credit.source).hostname, 'commons.wikimedia.org');
    assert.equal(new URL(credit.licenseUrl).hostname, 'creativecommons.org');
    const image = readFileSync(new URL(`../assets/food/photos/${credit.photo}.jpg`, import.meta.url));
    const thumb = readFileSync(new URL(`../assets/food/thumbs/${credit.photo}.jpg`, import.meta.url));
    assert.deepEqual([...thumb.subarray(0, 2)], [0xff, 0xd8], `${credit.photo} has a JPEG menu thumbnail`);
    assert.ok(thumb.length < image.length, `${credit.photo} thumbnail is smaller than the full photo`);
    assert.deepEqual([...image.subarray(0, 2)], [0xff, 0xd8], `${credit.photo} is a JPEG photo`);
  });
});

test('generated menu seed cannot charge estimated or unapproved items', () => {
  const rows = supabaseSeed.split(/\r?\n/).filter((line) => /^\s*\('menu-\d+-\d+-\d+'/.test(line));
  assert.equal(rows.length, 47);
  assert.ok(rows.every((line) => /, null, true, false, true, \d+,/.test(line)));
});

test('staff seed contains sourced teaching and support records only', () => {
  assert.ok(staffDirectory.records.length > 0);
  assert.ok(staffDirectory.records.some((person) => person.category === 'teaching'));
  assert.ok(staffDirectory.records.some((person) => person.category === 'support'));
  staffDirectory.records.forEach((person) => {
    assert.ok(person.name);
    assert.ok(person.designation);
    assert.ok(person.department);
    assert.ok(['teaching', 'support'].includes(person.category));
    assert.equal(new URL(person.source_url).hostname, 'sjec.ac.in');
    if (person.profile_url) assert.equal(new URL(person.profile_url).hostname, 'sjec.ac.in');
  });
});
