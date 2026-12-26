/**
 * Runs or builds the EDITOR (not the public website).
 *
 *   node cms/scripts/with-cms.mjs dev     the editor at http://localhost:3100/cms
 *   node cms/scripts/with-cms.mjs build   a deployable editor in out-cms-editor/ and out-cms-frame/
 *   node cms/scripts/with-cms.mjs stage   only the last step of a build, from the out-cms/ already there
 *
 * The editor's two pages live in cms/entry/ and are copied into pages/ only
 * for the length of this command. The public build (npm run build) never sees
 * them, and removes any copy left behind by a crash before it starts.
 *
 * What gets deployed. Next writes the whole build into out-cms/, and that
 * includes every page of the public website (the page frame draws the site
 * with the site's own components). Neither of the editor's two web addresses
 * may serve that folder: a public page, and any script it loads from another
 * site, would then run at the address people sign in on. So a build ends by
 * copying, file by named file, only what each address needs into a folder of
 * its own ("staging"):
 *
 *   out-cms-editor/   the editor's address: cms.html, its code, and the content it opens with
 *   out-cms-frame/    the page frame's address: cms-frame.html, its code, and the Humrahe Khair working copy
 *
 * firebase.json (cms/scripts/configure.mjs) publishes those two folders and
 * nothing else. A page added to the website later is in neither of them unless
 * it is added to the lists below. cms/scripts/self-test.mjs checks all of this
 * on a made-up build.
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const mode = process.argv[2];
if (mode !== 'dev' && mode !== 'build' && mode !== 'stage') {
  console.error('usage: node cms/scripts/with-cms.mjs dev [--demo]|build|stage');
  process.exit(1);
}
// `dev --demo` (npm run cms:demo): the editor on this computer with the demo store, whatever .env.local says:
// nothing is read from or saved to the real database. Only for dev; a build always uses the real project.
const demo = mode === 'dev' && process.argv.includes('--demo');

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
// Every setting of the real project is set, though empty: Next then leaves it as it is instead of reading it from
// .env.local, so the editor uses the demo store, and the page frame and pictures of this computer.
if (demo) for (const key of Object.keys(local)) env[key] = '';

/* ---------------------------------------------------------------- staging */

const NL = String.fromCharCode(10);
const BACKSLASH = String.fromCharCode(92);
const built = (rel) => path.join(root, 'out-cms', ...rel.split('/'));
const STAGED = { editor: path.join(root, 'out-cms-editor'), frame: path.join(root, 'out-cms-frame') };

const entry = (rel) => fs.lstatSync(built(rel), { throwIfNoEntry: false });
const isFile = (rel) => {
  const e = entry(rel);
  return !!e && e.isFile();
};
const isFolder = (rel) => {
  const e = entry(rel);
  return !!e && e.isDirectory();
};

// A name is used as a file name only when it is an ordinary one: forward
// slashes, nothing hidden, and no way up and out of the folder.
const ordinary = (rel) => typeof rel === 'string' && !rel.includes(BACKSLASH) && !rel.includes(':') && rel.split('/').every((part) => part !== '' && !part.startsWith('.'));

/** Every ordinary file under a folder of the build. Hidden files and links are left out. */
function filesUnder(rel) {
  if (!isFolder(rel)) throw new Error(`an expected folder is missing from out-cms/: ${rel}`);
  const found = [];
  for (const item of fs.readdirSync(built(rel), { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    if (item.isDirectory()) found.push(...filesUnder(`${rel}/${item.name}`));
    else if (item.isFile()) found.push(`${rel}/${item.name}`);
  }
  return found;
}

/** A list the build wrote for the editor (of documents, or of pictures). */
function listIn(rel) {
  let list = null;
  try {
    list = JSON.parse(fs.readFileSync(built(rel), 'utf8'));
  } catch {
    throw new Error(`an expected file is missing from out-cms/, or cannot be read: ${rel}`);
  }
  if (!Array.isArray(list)) throw new Error(`${rel} is not a list`);
  return list;
}

const DOC_ID = /^[a-z]+[.][a-z0-9-]+$/; // page.about, story.medical-camp, settings.home
const PICTURE = /^images[/].+[.](jpe?g|png|webp|gif|avif)$/i;

/** What the editor's address serves: the editor, and what it reads from its own address. */
function editorFiles(code) {
  // the page itself, the two icons its <head> asks for, and its code
  const files = ['cms.html', 'favicon-32.png', 'apple-touch-icon.png', ...code];
  // The website as it stood when this was built: the list of documents, each
  // document on it, and the list of pictures (cms/admin/util.ts:
  // loadBaselineIndex, loadBaseline, loadMediaList). These are the only files
  // the editor reads from its own address; one it comes to read later has to
  // be added here, or it will not be found.
  for (const site of ['zh', 'hek']) {
    const base = `cms-data/${site}`;
    // Humrahe Khair is left out of a build when its folder is not beside this one
    if (site === 'hek' && !isFile(`${base}/index.json`)) continue;
    files.push(`${base}/index.json`, `${base}/media.json`);
    for (const doc of listIn(`${base}/index.json`)) {
      if (!doc || typeof doc.id !== 'string' || !DOC_ID.test(doc.id)) throw new Error(`${base}/index.json names a document in a way that cannot be a file name: ${JSON.stringify(doc && doc.id)}`);
      files.push(`${base}/${doc.id}.json`);
      // (what it was before anything was published from the editor, if anything was: loadByHand)
      if (isFile(`${base}/${doc.id}.before.json`)) files.push(`${base}/${doc.id}.before.json`);
    }
    // The Humrahe Khair pictures offered in its picture chooser
    // (cms/admin/HekEditor.tsx). Its pages and its editing script are NOT
    // copied here: they belong to the page frame's address only.
    if (site !== 'hek') continue;
    for (const picture of listIn(`${base}/media.json`)) {
      if (!picture || typeof picture.path !== 'string' || !PICTURE.test(picture.path) || !ordinary(picture.path)) throw new Error(`${base}/media.json lists something that is not a picture under images/: ${JSON.stringify(picture && picture.path)}`);
      files.push(`${base}/site/${picture.path}`);
    }
  }
  return files;
}

/** What the page frame's address serves: the frame, and the Humrahe Khair working copy. */
function frameFiles(code) {
  // the page itself, the website's own script and icons that its <head> asks for, and its code.
  // (Pictures and video are not copied: the frame loads them from the public website.)
  const files = ['cms-frame.html', 'site.js', 'favicon-32.png', 'apple-touch-icon.png', ...code];
  // the working copy of the Humrahe Khair pages (cms/hek/export.mjs), and the editing script those pages load
  if (isFile('cms-data/hek/index.json')) {
    const copy = filesUnder('cms-data/hek/site');
    if (!copy.some((f) => /^cms-data[/]hek[/]site[/][^/]+[.]html$/.test(f))) throw new Error('the Humrahe Khair working copy has no pages: cms-data/hek/site/*.html');
    files.push('cms-data/hek/frame.js', ...copy);
  }
  return files;
}

// A second check, on the finished lists and whatever produced them: each folder
// may only ever hold files of these shapes...
const SHAPES = {
  editor: [/^cms[.]html$/, /^(favicon-32|apple-touch-icon)[.]png$/, /^_next[/]static[/]/, /^cms-data[/](zh|hek)[/][a-z0-9.-]+[.]json$/, /^cms-data[/]hek[/]site[/]images[/].+[.](jpe?g|png|webp|gif|avif)$/i],
  frame: [/^cms-frame[.]html$/, /^site[.]js$/, /^(favicon-32|apple-touch-icon)[.]png$/, /^_next[/]static[/]/, /^cms-data[/]hek[/]frame[.]js$/, /^cms-data[/]hek[/]site[/]/],
};
// ...and the only pages (files a browser opens as a page) are these.
const PAGE = /[.]html?$/i;
const PAGES = { editor: /^cms[.]html$/, frame: /^(cms-frame[.]html|cms-data[/]hek[/]site[/].+)$/ };

/** Copies what each address may serve into its own folder. Stops, leaving neither folder, if anything is not as expected. */
function stage() {
  try {
    if (!fs.existsSync(path.join(root, 'out-cms'))) throw new Error('out-cms/ is not there: build first (npm run cms:build)');
    const code = filesUnder('_next/static');
    if (!code.some((f) => f.endsWith('.js'))) throw new Error('an expected folder is empty in out-cms/: _next/static');
    const lists = { editor: [...new Set(editorFiles(code))], frame: [...new Set(frameFiles(code))] };
    // everything is checked before anything is written
    for (const [name, files] of Object.entries(lists)) {
      for (const rel of files) {
        const allowed = ordinary(rel) && SHAPES[name].some((shape) => shape.test(rel)) && (!PAGE.test(rel) || PAGES[name].test(rel));
        if (!allowed) throw new Error(`"${rel}" is not something the ${name === 'editor' ? "editor's" : "page frame's"} address may serve`);
        if (!isFile(rel)) throw new Error(`an expected file is missing from out-cms/: ${rel}`);
      }
    }
    for (const [name, files] of Object.entries(lists)) {
      fs.rmSync(STAGED[name], { recursive: true, force: true });
      for (const rel of files) {
        const to = path.join(STAGED[name], ...rel.split('/'));
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(built(rel), to);
      }
    }
    const pages = (name) => lists[name].filter((f) => PAGE.test(f)).length;
    console.log(
      [
        'Ready to deploy (and nothing else is):',
        `  out-cms-editor/  ${lists.editor.length} files, ${pages('editor')} page: the editor`,
        `  out-cms-frame/   ${lists.frame.length} files, ${pages('frame')} page${pages('frame') === 1 ? '' : 's'}: the page frame${pages('frame') > 1 ? ' and the Humrahe Khair working copy' : ''}`,
      ].join(NL),
    );
  } catch (e) {
    // nothing half-made is left behind looking ready to deploy
    for (const folder of Object.values(STAGED)) fs.rmSync(folder, { recursive: true, force: true });
    console.error(`with-cms: the build was not made ready to deploy: ${e && e.message ? e.message : e}`);
    console.error('The lists of what each address serves are in cms/scripts/with-cms.mjs.');
    process.exit(1);
  }
}

/**
 * firebase.json decides which folder each address serves. One written before
 * staging existed serves the whole of out-cms/, public pages and all, so it is
 * refused here, before a build, and not found out after a deployment.
 */
function hostingProblem() {
  const file = path.join(root, 'firebase.json');
  if (!fs.existsSync(file)) return null; // not connected to a project: nothing can be deployed from here
  let hosting = null;
  try {
    hosting = JSON.parse(fs.readFileSync(file, 'utf8')).hosting;
  } catch {
    return 'firebase.json cannot be read';
  }
  const wanted = { editor: 'out-cms-editor', preview: 'out-cms-frame' };
  for (const site of Array.isArray(hosting) ? hosting : hosting ? [hosting] : []) {
    const target = site && typeof site.target === 'string' ? site.target : '';
    if (!site || !Object.hasOwn(wanted, target) || site.public !== wanted[target]) return `firebase.json would publish "${site && site.public}" at the "${target}" address`;
  }
  return null;
}

if (mode !== 'dev') {
  const problem = hostingProblem();
  if (problem) {
    console.error(
      [
        `with-cms: ${problem}.`,
        'It was written by an earlier version of cms/scripts/configure.mjs, or changed by hand. Each address must',
        'publish only its own folder (out-cms-editor, out-cms-frame). Write it again, then run this again:',
        '  node cms/scripts/configure.mjs --project <project id>',
      ].join(NL),
    );
    process.exit(1);
  }
}
if (mode === 'stage') {
  stage();
  process.exit(0);
}
// a build that fails must not leave an older copy looking ready to deploy
for (const folder of mode === 'build' ? Object.values(STAGED) : []) fs.rmSync(folder, { recursive: true, force: true });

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
  // 4. copy what each address may serve into its own folder (see the top of this file)
  if (mode === 'build' && code === 0) stage();
  process.exit(code ?? 0);
});
