/**
 * Saves a complete copy of the editor's database to a file: every document,
 * draft, published version, history line, activity line, uploaded picture and
 * the editors list. Use it for backups, and to move to another Firebase
 * project or Google account (see import-data.mjs and CMS-SETUP.md).
 *
 *   node cms/scripts/export-data.mjs --project <project id> --out <file.jsonl>
 *
 * The file holds editors' email addresses and unpublished drafts. Keep it
 * private; do not put it in this (public) repository.
 */
import fs from 'fs';
import path from 'path';
import { arg, encode, everyDocument, openProject } from './lib/transfer.mjs';

const out = arg('out');
if (!out) {
  console.error('usage: node cms/scripts/export-data.mjs --project <project id> --out <file.jsonl>');
  process.exit(1);
}
if (fs.existsSync(out)) {
  console.error(`${out} already exists. Choose another name so nothing is overwritten.`);
  process.exit(1);
}
const inside = path.relative(process.cwd(), path.resolve(out));
if (!inside.startsWith('..') && !path.isAbsolute(inside) && !inside.startsWith('_archive')) {
  console.error('Save the export outside this project folder (or under _archive/, which is never committed): it contains private data.');
  process.exit(1);
}

const { db } = await openProject(arg('project'));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const file = fs.createWriteStream(out, { encoding: 'utf8' });
let count = 0;
const groups = {};
for await (const doc of everyDocument(db)) {
  file.write(JSON.stringify({ path: doc.path, data: encode(doc.data) }) + '\n');
  count += 1;
  const group = doc.path.split('/')[0];
  groups[group] = (groups[group] || 0) + 1;
}
await new Promise((resolve) => file.end(resolve));
console.log(`Exported ${count} documents to ${out}`);
for (const [group, n] of Object.entries(groups)) console.log(`  ${group}: ${n}`);
