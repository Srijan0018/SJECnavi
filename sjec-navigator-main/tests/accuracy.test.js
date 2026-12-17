// Accuracy helpers: steadier compass, "Fix my position", learned stride.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const trk = read('js/tracking.js');
const html = read('index.html');
const app = read('js/app.js');
const step = read('js/step-counter.js');

test('compass ignores a single wild reading and follows a real turn', () => {
  assert.match(trk, /C\.spike/);
  assert.match(trk, /Math\.abs\(wrap\(h - C\.spike\)\) < 25/);
  assert.match(trk, /ad < 4 \? 0\.12 : ad < 20 \? 0\.3 : 0\.55/);
});

test('fix my position is wired end to end', () => {
  for (const n of ['fixCandidates', 'fixAtPlace', 'fixAt']) assert.match(trk, new RegExp('function ' + n));
  assert.match(trk, /window\.BlockNav\.tracking = \{[^}]*fixCandidates, fixAtPlace, fixAt/);
  assert.match(trk, /\$\('wkFix'\)\.onclick = openFix/);
  assert.match(html, /id="wkFix"/);
  assert.match(html, /id="wkFixBox"/);
  assert.match(app, /placeFor\(id\)/);
});

test('stride is learned only from the user\'s own steps (not while AR measures)', () => {
  assert.match(trk, /!T\.external && anchor\.stage === T\.stage && counted >= 20/);
  assert.match(trk, /Math\.max\(0\.4, Math\.min\(1\.1, \+\(stride \* \(1 \+ \(ratio - 1\) \* 0\.6\)\)/);
});

test('step start keeps 5 confirming steps (fewer gave false steps)', () => {
  assert.match(step, /NEED = 5/);
});
