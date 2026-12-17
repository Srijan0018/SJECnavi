// Leftovers on the map that lead nowhere, taken off as the team asked:
//  - the paved strip along the south side of Academic Block III (OSM "plaza-ab3-entrance"): a long, narrow patch that joins no road
//  - the short orange footway south of Student Square (OSM way 1538919042): its visible end stops in the grass
// Edits the generated data file in place and is safe to run again. Run it after tools/build_sjec_outdoor.py:
//   node tools/trim_map_extras.js
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '..', 'data/sjec_outdoor.js');
const text = readFileSync(file, 'utf8');
const start = text.indexOf('window.SJEC_OUTDOOR = ') + 'window.SJEC_OUTDOOR = '.length, end = text.lastIndexOf('}') + 1;
const data = JSON.parse(text.slice(start, end));

data.grounds = data.grounds.filter((g) => g.id !== 'plaza-ab3-entrance');
data.roads = data.roads.filter((r) => String(r.osm) !== '1538919042');

writeFileSync(file, text.slice(0, start) + JSON.stringify(data) + text.slice(end));
console.log(JSON.stringify({ grounds: data.grounds.length, roads: data.roads.length }));
