// Turns on the detailed cutaway interiors (tiled floors, walls with door openings, furniture by room type and name)
// for the Administrative Block and Academic Block I. Other blocks keep the block view.
// Edits the generated data file in place and is safe to run again. Run from the project root:  node tools/enable_detailed_interiors.js
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const file = resolve(import.meta.dirname, '..', 'data/sjec_campus.js');
const text = readFileSync(file, 'utf8');
const start = text.indexOf('window.BUILDING = ') + 'window.BUILDING = '.length, end = text.lastIndexOf('}') + 1;
const data = JSON.parse(text.slice(start, end));
const ON = ['ADMIN', 'AB1'];
data.blocks.forEach((b) => { if (ON.includes(b.id)) b.interior = true; else delete b.interior; });
writeFileSync(file, text.slice(0, start) + JSON.stringify(data) + text.slice(end));
console.log('detailed interiors on for', data.blocks.filter((b) => b.interior).map((b) => b.id).join(', '));
