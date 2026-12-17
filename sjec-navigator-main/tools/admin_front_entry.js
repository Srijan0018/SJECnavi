// The Administrative Block's main (front) entrance is a level door onto the UPPER GROUND floor: the road and forecourt
// in front of the block are at that floor's level. The Lower Ground floor is one storey below and is entered from the
// Student Square side (door ADMIN-ENT2).
//   - connector ADM-ENT stops being "stairs" (kind 'entry', a step through the door), so step-free routes can use it
//   - the front entrance room ADMIN-ENT belongs to the upper ground floor ("1"), not to the lower ground floor ("G")
//   - the outdoor end of that entry (floor "G") is marked `outside`: js/graph.js does not snap it to a Lower Ground corridor
//     inside the block, and joins it to the nearest mapped path with an announced "not on the map" approach, like other entrances
// Edits the generated data file in place and is safe to run again. Run from the project root:  node tools/admin_front_entry.js
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const file = resolve(import.meta.dirname, '..', 'data/sjec_campus.js');
const text = readFileSync(file, 'utf8');
const start = text.indexOf('window.BUILDING = ') + 'window.BUILDING = '.length, end = text.lastIndexOf('}') + 1;
const data = JSON.parse(text.slice(start, end));

const conn = data.connectors.find((c) => c.id === 'ADM-ENT');
if (!conn) throw new Error('connector ADM-ENT not found');
Object.assign(conn, { kind: 'entry', name: 'Admin Block main entrance', floors: ['G', '1'], costPerFloor: 2, outside: 'G' });

const lg = data.floors.find((f) => f.code === 'G'), ug = data.floors.find((f) => f.code === '1');
let room = lg.rooms.find((r) => r.id === 'ADMIN-ENT') || ug.rooms.find((r) => r.id === 'ADMIN-ENT');
if (!room) throw new Error('room ADMIN-ENT not found');
lg.rooms = lg.rooms.filter((r) => r.id !== 'ADMIN-ENT');
ug.rooms = ug.rooms.filter((r) => r.id !== 'ADMIN-ENT');
room.name = 'Admin Block entrance';   // the front (main) door; ADMIN-ENT2 is the Student Square door
ug.rooms.push(room);

// an earlier version of this tool added a corridor across the forecourt; that merged the Admin Block into the mapped
// path network and hid the "not on the map" approaches of its neighbours. The front door is joined by an approach edge instead.
lg.corridors = lg.corridors.filter((c) => !c.forecourt);

writeFileSync(file, text.slice(0, start) + JSON.stringify(data) + text.slice(end));
console.log('ADM-ENT is now a level entry onto the upper ground floor; ADMIN-ENT moved to floor 1');
