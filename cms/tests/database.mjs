/**
 * The tests that need Google's Firestore emulator, one after the other:
 * the database rules, then the publish step's reader.
 *
 * Run: npm run cms:test:rules   (starts the emulator; needs Java, see CMS-SETUP.md)
 */
import { spawnSync } from 'child_process';

let failed = false;
for (const file of ['cms/tests/rules.test.mjs', 'cms/tests/fetch.test.mjs']) {
  const run = spawnSync(process.execPath, [file], { stdio: 'inherit' });
  if (run.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
