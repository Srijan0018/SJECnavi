import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBlocks } from '../js/companion/markdown.js';
import { speakable } from '../js/companion/core.js';

test('answers are split into paragraphs and lists', () => {
  const blocks = parseBlocks('The library is open.\n\n- **Mon-Fri:** 8 am\n- **Sat:** 9 am\n\n1. First\n2. Second');
  assert.deepEqual(blocks.map((b) => b.type), ['p', 'list', 'list']);
  assert.equal(blocks[1].items.length, 2);
  assert.equal(blocks[1].ordered, false);
  assert.equal(blocks[2].ordered, true);
});

test('speech drops list marks and bold markers', () => {
  assert.equal(speakable('Open.\n- **Mon:** 8 am\n- Sat: 9 am'), 'Open. Mon: 8 am Sat: 9 am');
});
