/**
 * Loads a file made by export-data.mjs into a Firebase project, exactly as it
 * was: same documents, same history, same dates and names. Used to move the
 * editor to another Firebase project or Google account.
 *
 *   node cms/scripts/import-data.mjs --project <new project id> --from <file.jsonl>
 *
 * It refuses to touch a project that already has editor data in it, unless
 * --merge is added (then documents in the file replace ones with the same name).
 *
 * Not carried over, by design: each person's authenticator-app link belongs to
 * the old project, so everyone sets up two-step sign-in once more on first
 * sign-in to the new one. Access itself carries over, because it is granted
 * by email address.
 */
import fs from 'fs';
import readline from 'readline';
import { arg, decode, flag, openProject } from './lib/transfer.mjs';

const from = arg('from');
if (!from || !fs.existsSync(from)) {
  console.error('usage: node cms/scripts/import-data.mjs --project <new project id> --from <file.jsonl> [--merge]');
  process.exit(1);
}
const { db } = await openProject(arg('project'));

if (!flag('merge')) {
  for (const name of ['editors', 'sites', 'activity']) {
    const first = await db.collection(name).limit(1).get();
    if (!first.empty) {
      console.error(`This project already has data in "${name}". Nothing was changed. Add --merge only if you mean to combine them.`);
      process.exit(1);
    }
  }
}

const allowed = /^(editors|sites|activity)[/]/;
const writer = db.bulkWriter();
let count = 0;
let skipped = 0;
for await (const line of readline.createInterface({ input: fs.createReadStream(from, 'utf8') })) {
  if (!line.trim()) continue;
  const entry = JSON.parse(line);
  if (typeof entry.path !== 'string' || !allowed.test(entry.path)) {
    skipped += 1;
    continue;
  }
  writer.set(db.doc(entry.path), decode(entry.data));
  count += 1;
}
await writer.close();
console.log(`Imported ${count} documents into ${arg('project')}${skipped ? ` (${skipped} lines that are not editor data were left out)` : ''}.`);
console.log('Next: deploy the rules and the editor to this project (CMS-SETUP.md), then ask everyone to sign in and set up two-step sign-in again.');
// nobody has an authenticator link in the new project yet, so for now the second step protects no one
console.log('Have everyone do that on the same day, and confirm each of them by phone: until a person has set it up, whoever gets into their Google account first can link an app of their own.');
