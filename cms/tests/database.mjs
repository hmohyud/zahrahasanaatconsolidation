/**
 * The tests that need Google's Firestore emulator, one after the other: the
 * database rules, the editor's own database code against those rules, then the
 * publish step's reader.
 *
 * Run: npm run cms:test:rules   (starts the emulator; needs Java, see CMS-SETUP.md)
 */
import { spawnSync } from 'child_process';

let failed = false;
for (const file of ['cms/tests/rules.test.mjs', 'cms/tests/backend.test.ts', 'cms/tests/fetch.test.mjs']) {
  // (tsx, for the one written in TypeScript)
  const run = spawnSync(process.execPath, [...(file.endsWith('.ts') ? ['--import', 'tsx'] : []), file], { stdio: 'inherit' });
  if (run.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
