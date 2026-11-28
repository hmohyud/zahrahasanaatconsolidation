/**
 * Runs or builds the EDITOR (not the public website).
 *
 *   node cms/scripts/with-cms.mjs dev     the editor at http://localhost:3100/cms
 *   node cms/scripts/with-cms.mjs build   a deployable editor in out-cms/
 *
 * The editor's two pages live in cms/entry/ and are copied into pages/ only
 * for the length of this command. The public build (npm run build) never sees
 * them, and removes any copy left behind by a crash before it starts.
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const mode = process.argv[2];
if (mode !== 'dev' && mode !== 'build') {
  console.error('usage: node cms/scripts/with-cms.mjs dev|build');
  process.exit(1);
}

const root = process.cwd();
const pages = ['cms.tsx', 'cms-frame.tsx'];
const copyIn = () => pages.forEach((p) => fs.copyFileSync(path.join(root, 'cms', 'entry', p), path.join(root, 'pages', p)));
const takeOut = () => pages.forEach((p) => fs.rmSync(path.join(root, 'pages', p), { force: true }));
const bin = (name) => path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
const quote = (s) => (/\s/.test(s) ? `"${s}"` : s);

// the editor's settings (.env.local, written by configure.mjs) are needed before Next starts too
const local = {};
if (fs.existsSync(path.join(root, '.env.local'))) {
  for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(String.fromCharCode(10))) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) local[m[1]] = m[2];
  }
}
const env = { ...local, ...process.env, NEXT_PUBLIC_CMS_BUILD: '1', NEXT_PUBLIC_BASE_PATH: '' };

// 1. the site's current content, for documents not yet edited in the editor
const exported = spawnSync(quote(bin('tsx')), ['cms/scripts/export-content.ts'], { stdio: 'inherit', shell: true, env });
if (exported.status !== 0) process.exit(exported.status || 1);

// 2. the editor's working copy of the Humrahe Khair pages, if that project sits next to this one
const hek = path.join(root, '..', 'humrahekhair');
if (fs.existsSync(path.join(hek, 'index.html'))) {
  const r = spawnSync(process.execPath, [path.join(root, 'cms', 'hek', 'export.mjs'), hek, path.join(root, 'public', 'cms-data', 'hek')], { stdio: 'inherit', env });
  if (r.status !== 0) process.exit(r.status || 1);
} else {
  console.log('Humrahe Khair pages not found next to this project; that site will not be editable in this run.');
}

// 3. run Next with the editor's pages in place, and always take them out again
copyIn();
let cleaned = false;
const cleanup = () => {
  if (cleaned) return;
  cleaned = true;
  takeOut();
};
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

const args = mode === 'dev' ? ['dev', '-p', process.env.PORT || '3100'] : ['build'];
const child = spawn(quote(bin('next')), args, { stdio: 'inherit', shell: true, env });
child.on('exit', (code) => {
  cleanup();
  process.exit(code ?? 0);
});
