// Writes supabase/seed_campus.sql from the project's data files. Run: npm run build:campus-seed
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCampusDataset, renderSeedSql, TABLE_ORDER } from './campus_database_data.js';

const out = resolve(import.meta.dirname, '../supabase/seed_campus.sql');
const dataset = buildCampusDataset();
if (dataset.warnings.length) { console.error(dataset.warnings.join('\n')); process.exit(1); }
writeFileSync(out, renderSeedSql(dataset));
console.log(`wrote ${out}`);
for (const [name] of TABLE_ORDER) console.log(`  ${name.padEnd(20)} ${dataset.tables[name].length}`);
