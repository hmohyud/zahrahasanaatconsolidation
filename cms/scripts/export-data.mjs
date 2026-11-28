/**
 * Saves a complete copy of the editor's database to a file: every document,
 * draft, published version, history line, activity line, uploaded picture and
 * the editors list. Use it for backups, and to move to another Firebase
 * project or Google account (see import-data.mjs and CMS-SETUP.md).
 *
 *   node cms/scripts/export-data.mjs --project <project id> --out <file.jsonl>
 *
 * The file holds editors' email addresses, unpublished drafts and the activity
 * log. Keep it private. It is never written inside this project folder (a
 * public repository), the Humrahe Khair one beside it, or any other git
 * repository: one "commit everything" there would publish it. Save it outside
 * both project folders (from here: --out ../editor-backup.jsonl), or better on
 * a private drive.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { arg, encode, everyDocument, openProject } from './lib/transfer.mjs';

const out = arg('out');
if (!out) {
  console.error('usage: node cms/scripts/export-data.mjs --project <project id> --out <file.jsonl>');
  process.exit(1);
}
// anything already there counts, even a link that leads nowhere yet: nothing is ever written over or through one
if (fs.lstatSync(out, { throwIfNoEntry: false })) {
  console.error(`${out} already exists. Choose another name so nothing is overwritten.`);
  process.exit(1);
}

// Where would the file really land? Its folder may not exist yet, and any part
// of the path may be a link or be reached with "..", so the nearest folder that
// does exist is resolved to its real place before anything is compared.
let folder = path.dirname(path.resolve(out));
while (!fs.existsSync(folder) && path.dirname(folder) !== folder) folder = path.dirname(folder);
const landing = fs.realpathSync.native(folder);
const holds = (parent) => {
  const rel = path.relative(parent, landing);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
// this project, and Humrahe Khair beside it (measured from this file, not from where the command was typed)...
const here = path.dirname(fileURLToPath(import.meta.url));
let repository = [path.resolve(here, '..', '..'), path.resolve(here, '..', '..', '..', 'humrahekhair')]
  .filter((project) => fs.existsSync(project))
  .map((project) => fs.realpathSync.native(project))
  .find(holds);
// ...and any other folder that git looks after
for (let dir = landing; !repository; dir = path.dirname(dir)) {
  if (fs.existsSync(path.join(dir, '.git'))) repository = dir;
  if (path.dirname(dir) === dir) break;
}
if (repository) {
  console.error(
    [
      `Nothing was written: ${path.resolve(out)} is inside ${repository}.`,
      'The export holds private data (email addresses, unpublished drafts, the activity log), and a file inside a',
      'project folder is one "commit everything" away from being published.',
      'Save it outside both project folders instead: for example in the folder that holds them',
      '(from this project folder: --out ../editor-backup.jsonl), or better on a private drive.',
    ].join(String.fromCharCode(10)),
  );
  process.exit(1);
}

const { db } = await openProject(arg('project'));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
// 'wx': a new file only, so nothing can be overwritten even if one appeared since the check above
const file = fs.createWriteStream(out, { encoding: 'utf8', flags: 'wx' });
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
