/**
 * Checks the editor's build and admin scripts. It needs no build, no browser
 * and no Google project: everything runs on made-up files in a temporary
 * folder, and nothing in this project is written to.
 *
 *   node cms/scripts/self-test.mjs
 *
 *   - staging (with-cms.mjs): each web address gets only its own files, a new
 *     public page reaches neither, and a missing file stops the build;
 *   - hosting settings (configure.mjs): the folder each address serves, the
 *     policy on each page, the "nothing runs" policy on everything else, and
 *     running it again without retyping;
 *   - the backup tool (export-data.mjs) refuses to write inside a repository;
 *   - the editor-only build setting (next.config.mjs) leaves the public build alone;
 *   - the setup notes do not bring back advice that was found to be unsafe.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const NL = String.fromCharCode(10);

let checks = 0;
let failures = 0;
let skipped = 0;
const check = (ok, what) => {
  checks++;
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};
const skip = (why) => {
  skipped++;
  console.log('  not checked here:', why);
};
/** One group of checks. If it cannot even run to the end, that is a failure too, and the other groups still run. */
const section = async (name, body) => {
  try {
    await body();
  } catch (e) {
    check(false, `${name}: the checks could not be finished (${e && e.message ? e.message.split(NL)[0] : e})`);
  }
};

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cms-self-test-')));
const run = (script, args, cwd, env = {}) => {
  const r = spawnSync(process.execPath, [path.join(here, script), ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
};
const put = (root, rel, text = `made-up ${rel}`) => {
  const file = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const drop = (root, rel) => fs.rmSync(path.join(root, ...rel.split('/')), { recursive: true, force: true });
/** A file's text, or null when it is not there (so a comparison simply fails). */
const read = (root, rel) => {
  const file = path.join(root, ...rel.split('/'));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
};
/** Every file under a folder, as sorted names with forward slashes. */
const filesIn = (root) => {
  const found = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else found.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(root);
  return found.sort();
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------------------------ staging */

/** A made-up out-cms/: the two editor pages in the middle of a whole public website, as a real build leaves it. */
function madeUpBuild(root) {
  drop(root, 'out-cms');
  const out = path.join(root, 'out-cms');
  // the public website, which neither address may serve
  for (const page of ['index.html', 'about.html', 'contribute.html', 'search.html', 'sitemap.html', 'stories.html', '404.html', 'gate.html', 'story-medical-camp.html']) put(out, page);
  for (const other of ['search-index.json', 'search.js', '.nojekyll', 'admin/index.html', 'admin/assets/index-1.js', 'assets/uploads/zh/a.jpg', 'assets/video/film.mp4']) put(out, other);
  for (const data of ['_next/data/BUILD/about.json', '_next/data/BUILD/cms.json', '_next/data/BUILD/cms-frame.json']) put(out, data);
  // the editor's two pages and what they load
  for (const own of ['cms.html', 'cms-frame.html', 'site.js', 'favicon-32.png', 'apple-touch-icon.png']) put(out, own);
  for (const code of ['_next/static/chunks/main-1.js', '_next/static/chunks/pages/cms-1.js', '_next/static/chunks/pages/cms-frame-1.js', '_next/static/chunks/pages/[slug]-1.js', '_next/static/css/a.css', '_next/static/BUILD/_buildManifest.js', '_next/static/BUILD/_ssgManifest.js']) put(out, code);
  // the website's content as the editor reads it
  const docs = ['page.about', 'story.medical-camp', 'settings.home', 'settings.site'];
  put(out, 'cms-data/zh/index.json', JSON.stringify(docs.map((id) => ({ id, kind: 'page', title: id }))));
  put(out, 'cms-data/zh/media.json', JSON.stringify([{ path: '/assets/uploads/zh/a.jpg', bytes: 1 }]));
  for (const id of docs) put(out, `cms-data/zh/${id}.json`, '{}');
  put(out, 'cms-data/zh/page.about.before.json', '{}'); // it was published from the editor since
  // things in the data folder that the editor's lists do not name
  put(out, 'cms-data/zh/notes.html');
  put(out, 'cms-data/zh/page.not-listed.json', '{}');
  put(out, 'cms-data/zh/deeper/other.json', '{}');
  // the Humrahe Khair working copy: what the editor reads about each page, the pages, their own code and pictures
  put(out, 'cms-data/hek/index.json', JSON.stringify([{ id: 'page.index', kind: 'hek', title: 'Main page' }, { id: 'page.atlas', kind: 'hek', title: 'Atlas' }]));
  put(out, 'cms-data/hek/media.json', JSON.stringify([{ path: 'images/a.webp', bytes: 1 }, { path: 'images/hek2025/b (1).png', bytes: 1 }]));
  for (const file of ['page.index.json', 'page.atlas.json', 'frame.js']) put(out, `cms-data/hek/${file}`);
  for (const file of ['index.html', 'atlas.html', 'cms-scripts/index-1.js', 'cms-scripts/index-on.js', 'images/a.webp', 'images/hek2025/b (1).png', 'images/Logo.svg', 'images/.DS_Store']) put(out, `cms-data/hek/site/${file}`);
}

const CODE = ['_next/static/BUILD/_buildManifest.js', '_next/static/BUILD/_ssgManifest.js', '_next/static/chunks/main-1.js', '_next/static/chunks/pages/[slug]-1.js', '_next/static/chunks/pages/cms-1.js', '_next/static/chunks/pages/cms-frame-1.js', '_next/static/css/a.css'];
const EDITOR = [
  ...CODE,
  'apple-touch-icon.png',
  'cms-data/hek/index.json',
  'cms-data/hek/media.json',
  'cms-data/hek/page.atlas.json',
  'cms-data/hek/page.index.json',
  'cms-data/hek/site/images/a.webp',
  'cms-data/hek/site/images/hek2025/b (1).png',
  'cms-data/zh/index.json',
  'cms-data/zh/media.json',
  'cms-data/zh/page.about.before.json',
  'cms-data/zh/page.about.json',
  'cms-data/zh/settings.home.json',
  'cms-data/zh/settings.site.json',
  'cms-data/zh/story.medical-camp.json',
  'cms.html',
  'favicon-32.png',
].sort();
const FRAME = [
  ...CODE,
  'apple-touch-icon.png',
  'cms-data/hek/frame.js',
  'cms-data/hek/site/atlas.html',
  'cms-data/hek/site/cms-scripts/index-1.js',
  'cms-data/hek/site/cms-scripts/index-on.js',
  'cms-data/hek/site/images/Logo.svg',
  'cms-data/hek/site/images/a.webp',
  'cms-data/hek/site/images/hek2025/b (1).png',
  'cms-data/hek/site/index.html',
  'cms-frame.html',
  'favicon-32.png',
  'site.js',
].sort();

await section('staging', async () => {
  const root = path.join(tmp, 'staging');
  const editor = path.join(root, 'out-cms-editor');
  const frame = path.join(root, 'out-cms-frame');
  const stage = () => run('with-cms.mjs', ['stage'], root);
  const refused = (what, changeIt, mustSay) => {
    madeUpBuild(root);
    changeIt(path.join(root, 'out-cms'));
    const r = stage();
    check(r.code === 1 && r.out.includes(mustSay), `${what}: the build stops and says why (exit ${r.code}: ${r.out.trim().split(NL)[0]})`);
    check(!fs.existsSync(editor) && !fs.existsSync(frame), `${what}: nothing is left looking ready to deploy`);
  };

  madeUpBuild(root);
  let r = stage();
  check(r.code === 0, `staging a complete build works (${r.out.trim()})`);
  check(same(filesIn(editor), EDITOR), `the editor's address gets the editor and nothing else (${filesIn(editor).filter((f) => !EDITOR.includes(f)).join(', ') || 'missing: ' + EDITOR.filter((f) => !filesIn(editor).includes(f)).join(', ')})`);
  check(same(filesIn(frame), FRAME), `the page frame's address gets the frame, the Humrahe Khair working copy and nothing else (${filesIn(frame).filter((f) => !FRAME.includes(f)).join(', ') || 'missing: ' + FRAME.filter((f) => !filesIn(frame).includes(f)).join(', ')})`);
  check(same(filesIn(editor).filter((f) => /[.]html?$/i.test(f)), ['cms.html']), 'the only page at the editor address is cms.html');
  check(!filesIn(editor).includes('site.js') && !filesIn(editor).some((f) => f.startsWith('cms-data/hek/site/') && !f.startsWith('cms-data/hek/site/images/')), "neither the website's script nor the Humrahe Khair pages are at the editor address");
  check(!filesIn(frame).includes('cms.html') && !filesIn(frame).some((f) => f.endsWith('.json')), 'the editor and the content it reads are not at the page frame address');
  check(read(editor, 'cms.html') === read(root, 'out-cms/cms.html') && read(frame, 'cms-data/hek/site/index.html') === read(root, 'out-cms/cms-data/hek/site/index.html'), 'files are copied unchanged');

  // a page added to the public website later reaches neither address
  put(root, 'out-cms/donate-now.html');
  put(root, 'out-cms/campaign/index.html');
  put(root, 'out-cms-editor/left-from-last-time.html');
  r = stage();
  check(r.code === 0 && same(filesIn(editor), EDITOR) && same(filesIn(frame), FRAME), 'a new public page is at neither address, and files from an earlier build are cleared out');

  // without Humrahe Khair beside this project, the rest still works
  madeUpBuild(root);
  drop(root, 'out-cms/cms-data/hek');
  r = stage();
  check(r.code === 0 && same(filesIn(editor), EDITOR.filter((f) => !f.startsWith('cms-data/hek/'))) && same(filesIn(frame), FRAME.filter((f) => !f.startsWith('cms-data/hek/'))), `a build without Humrahe Khair is staged without it (${r.out.trim().split(NL)[0]})`);

  // an expected file is missing: stop, clearly
  refused('no editor page', (out) => drop(out, 'cms.html'), 'cms.html');
  refused('no page frame', (out) => drop(out, 'cms-frame.html'), 'cms-frame.html');
  refused('no code', (out) => drop(out, '_next/static'), '_next/static');
  refused("the website's script is missing", (out) => drop(out, 'site.js'), 'site.js');
  refused('a listed document is missing', (out) => drop(out, 'cms-data/zh/page.about.json'), 'cms-data/zh/page.about.json');
  refused('the list of documents is missing', (out) => drop(out, 'cms-data/zh/index.json'), 'cms-data/zh/index.json');
  refused('a listed Humrahe Khair picture is missing', (out) => drop(out, 'cms-data/hek/site/images/a.webp'), 'cms-data/hek/site/images/a.webp');
  refused('the Humrahe Khair editing script is missing', (out) => drop(out, 'cms-data/hek/frame.js'), 'cms-data/hek/frame.js');
  refused('the Humrahe Khair working copy has no pages', (out) => ['site/index.html', 'site/atlas.html'].forEach((f) => drop(out, `cms-data/hek/${f}`)), 'no pages');
  // names inside the data files cannot point anywhere else
  refused('a document name that climbs out of its folder', (out) => put(out, 'cms-data/zh/index.json', JSON.stringify([{ id: '../../contribute' }])), 'cannot be a file name');
  refused('a document name with a folder in it', (out) => put(out, 'cms-data/zh/index.json', JSON.stringify([{ id: 'page/../../../index' }])), 'cannot be a file name');
  refused('a picture name that climbs out of its folder', (out) => put(out, 'cms-data/hek/media.json', JSON.stringify([{ path: 'images/../../../../contribute.html' }])), 'not a picture');
  refused('a page listed as a picture', (out) => put(out, 'cms-data/hek/media.json', JSON.stringify([{ path: 'images/a.html' }])), 'not a picture');
  refused('a page hidden among the code', (out) => put(out, '_next/static/chunks/extra.html'), 'may serve');

  // the hosting settings must publish the staged folders, never out-cms itself
  madeUpBuild(root);
  put(root, 'firebase.json', JSON.stringify({ hosting: [{ target: 'editor', public: 'out-cms' }, { target: 'preview', public: 'out-cms' }] }));
  r = stage();
  check(r.code === 1 && r.out.includes('firebase.json') && r.out.includes('configure.mjs') && !fs.existsSync(editor), `hosting settings that would publish the whole build are refused (exit ${r.code})`);
  drop(root, 'firebase.json');
  const made = run('configure.mjs', ['--project', 'demo-zh-editor', '--api-key', 'demo-key', '--app-id', '1:1:web:demo'], root);
  r = stage();
  check(made.code === 0 && r.code === 0 && same(filesIn(editor), EDITOR), `the settings configure.mjs writes are accepted (${r.out.trim().split(NL)[0]})`);
});

/* --------------------------------------------------------- hosting settings */

await section('hosting settings', async () => {
  const root = path.join(tmp, 'configure');
  fs.mkdirSync(root, { recursive: true });
  const first = ['--project', 'demo-zh-editor', '--api-key', 'demo-key', '--app-id', '1:1:web:demo', '--preview-site', 'demo-zh-frame', '--public-site', 'https://www.example.org/site/', '--app-check', 'demo-app-check', '--support-email', 'owner@example.org'];
  let r = run('configure.mjs', first, root);
  check(r.code === 0, `configure.mjs runs (${r.out.trim()})`);
  const written = () => ['.env.local', '.firebaserc', 'firebase.json'].map((f) => read(root, f));
  const before = written();
  const settings = JSON.parse(before[2]);
  const editor = settings.hosting.find((h) => h.target === 'editor');
  const frame = settings.hosting.find((h) => h.target === 'preview');

  // each address serves its own staged folder
  check(editor.public === 'out-cms-editor' && frame.public === 'out-cms-frame' && settings.hosting.length === 2, `each address publishes only its own folder (${settings.hosting.map((h) => h.public).join(', ')})`);
  check(editor.ignore.includes('cms-frame.html') && editor.ignore.includes('cms-data/hek/frame.js') && frame.ignore.includes('cms.html'), 'the earlier "never publish this here" lists are still in place');

  // which rules apply to an address (the three kinds of pattern the settings use)
  const applies = (rule, address) => {
    if (rule.regex !== undefined) return new RegExp(rule.regex, 'u').test(address);
    const glob = rule.source;
    if (glob === '**') return true;
    if (glob.endsWith('/**') && !/[*?![{(]/.test(glob.slice(0, -3))) return address.startsWith(glob.slice(0, -2)) && address.length > glob.length - 2;
    if (!/[*?![{(]/.test(glob)) return address === glob;
    throw new Error(`a kind of pattern this test does not know: ${glob}`);
  };
  const sent = (site, address, key) => site.headers.filter((rule) => applies(rule, address)).flatMap((rule) => rule.headers.filter((h) => h.key === key).map((h) => h.value));
  const policy = (site, address) => sent(site, address, 'Content-Security-Policy');
  const INERT = "sandbox; default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
  const part = (csp, name) => (csp.split('; ').find((d) => d.startsWith(`${name} `)) || '').slice(name.length + 1);

  // the editor's address
  const editorPolicy = policy(editor, '/cms.html');
  check(editorPolicy.length === 1 && part(editorPolicy[0], 'script-src').startsWith("'self'") && part(editorPolicy[0], 'default-src') === "'none'" && part(editorPolicy[0], 'frame-ancestors') === "'none'", 'the editor page keeps its own policy');
  check(part(editorPolicy[0] || '', 'frame-src').includes('https://demo-zh-frame.web.app') && part(editorPolicy[0] || '', 'img-src').includes('https://www.example.org'), 'the editor may frame its page frame and show pictures from the website');
  check(part(editorPolicy[0] || '', 'script-src') === "'self' https://apis.google.com https://www.google.com/recaptcha/enterprise.js https://www.gstatic.com/recaptcha/", `besides its own code it runs Google's for signing in and for App Check, no whole host that holds more (${part(editorPolicy[0] || '', 'script-src')})`);
  check(same(sent(editor, '/cms.html', 'X-Frame-Options'), ['DENY']), 'the editor page cannot be framed');
  const elsewhere = ['/', '/index.html', '/contribute.html', '/404.html', '/search.html', '/cms-frame.html', '/cms.htm', '/cms.html.bak', '/cms.htmlx', '/CMS.HTML', '/x/cms.html', '//cms.html', '/cms', '/cms.', '/site.js', '/admin/', '/admin/index.html', '/cms-data/hek/site/index.html', '/cms-data/zh/index.json', '/_next/static/chunks/main-1.js', '/__', '/__x', '/cms%2Ehtml'];
  for (const address of elsewhere) check(same(policy(editor, address), [INERT]), `at the editor address, ${address} is answered with the "nothing runs" policy (${policy(editor, address).length} policies)`);
  for (const address of ['/__/auth/handler', '/__/auth/iframe', '/__/auth/handler.js', '/__/firebase/init.json']) check(policy(editor, address).length === 0, `Google's sign-in helper ${address} is left alone`);
  for (const address of ['/cms.html', '/index.html', '/_next/static/chunks/main-1.js']) check(same(sent(editor, address, 'X-Content-Type-Options'), ['nosniff']) && same(sent(editor, address, 'Referrer-Policy'), ['no-referrer']), `the general headers still apply to ${address}`);

  // the page frame's address
  const framePolicy = policy(frame, '/cms-frame.html');
  const own = "'self' data: blob: https://www.example.org";
  // what the website's own rules say about other sites (cms/shared/urls.mjs): the policy must agree with them
  const rules = await import(pathToFileURL(path.join(repo, 'cms', 'shared', 'urls.mjs')).href).catch(() => ({}));
  const keptFiles = (kind) => (rules.KEPT_OFF_SITE && Array.isArray(rules.KEPT_OFF_SITE[kind]) ? rules.KEPT_OFF_SITE[kind] : []);
  check(framePolicy.length === 1 && part(framePolicy[0], 'frame-ancestors') === 'https://demo-zh-editor.web.app' && part(framePolicy[0], 'connect-src') === "'none'", 'the page frame can still only be shown inside the editor, and talks to no one');
  check(
    part(framePolicy[0] || '', 'img-src') === [own, ...keptFiles('image')].join(' ') && part(framePolicy[0] || '', 'media-src') === [own, ...keptFiles('video')].join(' '),
    `pictures and video load only from the frame's own address, the website, and the few single files the website's rules keep elsewhere (${part(framePolicy[0] || '', 'img-src')})`,
  );
  check(
    [...keptFiles('image'), ...keptFiles('video')].every((address) => /^https:[/][/][a-z0-9.-]+[/].+[.][a-z0-9]+$/.test(address)),
    'each of those is the address of one file, never a whole site',
  );
  const framed = part(framePolicy[0] || '', 'frame-src');
  check(framed === 'https://www.youtube.com https://www.youtube-nocookie.com https://apply.zahrahasanaat.org https://contribute.zahrahasanaat.org', `only the listed sites can be framed (${framed})`);
  if (Array.isArray(rules.IFRAME_HOSTS)) check(framed === rules.IFRAME_HOSTS.map((host) => `https://${host}`).join(' '), `and they are the sites the website's own rules let a page frame (${rules.IFRAME_HOSTS.join(', ')})`);
  else skip("comparing the framed sites with the website's own list (cms/shared/urls.mjs could not be read)");
  check(
    part(framePolicy[0] || '', 'script-src') === "'self'" && part(framePolicy[0] || '', 'style-src') === "'self' 'unsafe-inline' https://fonts.googleapis.com",
    `the page frame runs scripts from its own address only, never another site's (${part(framePolicy[0] || '', 'script-src')})`,
  );
  check(part(policy(frame, '/cms-data/hek/site/index.html')[0] || '', 'script-src') === "'self'", 'and so does the Humrahe Khair working copy');
  for (const [address, fonts] of [['/cms-frame.html', 'https://fonts.gstatic.com'], ['/cms-data/hek/site/index.html', 'https://fonts.gstatic.com https://cdnjs.cloudflare.com']]) {
    const p = policy(frame, address)[0] || '';
    check(part(p, 'default-src') === "'none'" && part(p, 'font-src') === fonts, `what is not named is not loaded, and lettering comes from the known services only (${address}: ${part(p, 'default-src')}, ${part(p, 'font-src')})`);
  }
  for (const address of ['/cms-data/hek/site/index.html', '/cms-data/hek/site/atlas.html', '/cms-data/hek/site/images/a.webp']) {
    const p = policy(frame, address);
    check(p.length === 1 && part(p[0], 'frame-ancestors') === 'https://demo-zh-editor.web.app' && part(p[0], 'img-src') === own && part(p[0], 'frame-src') === 'https://player.vimeo.com', `the Humrahe Khair working copy has the frame policy, with only its own film framed (${address})`);
  }
  for (const address of ['/', '/index.html', '/contribute.html', '/cms.html', '/cms-frame.htm', '/cms-frame.html.bak', '/cms-data/hek/site/', '/cms-data/hek/site', '/cms-data/hek/frame.js', '/cms-data/hek/site.html', '/site.js', '/admin/index.html', '/_next/static/css/a.css', '/__']) {
    check(same(policy(frame, address), [INERT]), `at the page frame address, ${address} is answered with the "nothing runs" policy (${policy(frame, address).length} policies)`);
  }
  check(policy(frame, '/__/auth/handler').length === 0, "Google's reserved addresses are left alone on the page frame address too");

  // the "everything but" patterns, compared letter by letter with a plain description of what they should match
  const named = {
    editor: { pages: ['/cms.html'], below: ['/__/'] },
    preview: { pages: ['/cms-frame.html'], below: ['/cms-data/hek/site/', '/__/'] },
  };
  for (const site of [editor, frame]) {
    const rules = site.headers.filter((rule) => rule.regex !== undefined);
    check(rules.length === 1 && !rules[0].regex.includes(String.fromCharCode(92)) && !/[(][?][=!<]/.test(rules[0].regex), `${site.target}: one "everything but" pattern, written in the plain form Firebase Hosting reads`);
    if (rules.length !== 1) continue;
    const pattern = new RegExp(rules[0].regex, 'u');
    const { pages, below } = named[site.target];
    const tries = new Set(['', '/', 'cms.html']);
    const letters = ['a', 'c', 'm', 's', '_', '/', '.', '-', 'h', 'l', 'x', '0'];
    for (const text of [...pages, ...below]) {
      for (let i = 0; i <= text.length; i++) {
        const start = text.slice(0, i);
        tries.add(start);
        for (const a of letters) {
          tries.add(start + a);
          tries.add(start + a + text.slice(i + 1));
          for (const b of letters) tries.add(start + a + b);
        }
      }
      for (const a of letters) tries.add(`${text}${a}x/y.html`);
    }
    let wrong = 0;
    let example = '';
    for (const address of tries) {
      const expected = !pages.includes(address) && !below.some((folder) => address.startsWith(folder) && address.length > folder.length);
      if (pattern.test(address) !== expected) {
        wrong++;
        example = address;
      }
    }
    check(wrong === 0, `${site.target}: the pattern matches exactly "everything but" the named pages, over ${tries.size} addresses (${wrong} wrong, for example ${JSON.stringify(example)})`);
    check(pages.every((p) => !pattern.test(`${p}?x=1`)) && pattern.test('/index.html?x=1'), `${site.target}: a "?" and what follows is not part of the address`);
  }

  // running it again: nothing has to be typed twice
  r = run('configure.mjs', ['--project', 'demo-zh-editor'], root);
  check(r.code === 0 && same(written(), before), `given only --project, it writes the same three files again (${r.out.trim().split(NL)[0]})`);
  r = run('configure.mjs', ['--project', 'demo-zh-editor', '--public-site', 'https://new.example.org'], root);
  const moved = written();
  check(r.code === 0 && moved[0].includes('NEXT_PUBLIC_CMS_ASSET_BASE=https://new.example.org' + NL) && moved[0].includes('NEXT_PUBLIC_FIREBASE_API_KEY=demo-key' + NL) && moved[0].includes('NEXT_PUBLIC_FIREBASE_APPCHECK_KEY=demo-app-check' + NL) && moved[2].includes('https://new.example.org') && !moved[2].includes('www.example.org') && moved[2].includes('owner@example.org') && moved[1] === before[1], 'a value given on the command line replaces the stored one, and the rest is kept');
  r = run('configure.mjs', ['--project', 'another-project'], root);
  check(r.code === 1 && r.out.includes('another project') && same(written(), moved), "another project's stored settings are never reused, and nothing is written");
  const fresh = path.join(tmp, 'never-configured');
  fs.mkdirSync(fresh);
  r = run('configure.mjs', ['--project', 'demo-zh-editor'], fresh);
  check(r.code === 1 && r.out.includes('usage:') && filesIn(fresh).length === 0, 'the first run still needs the key and the app id');
  r = run('configure.mjs', ['--project', 'demo-zh-editor', '--public-site', 'javascript:alert(1)'], root);
  check(r.code === 1 && same(written(), moved), 'a website address that is not https is refused');
});

/* ------------------------------------------------------------- backup tool */

await section('backup tool', async () => {
  // Nothing here can reach Google: the project id is not a valid one, so the
  // tool stops before it opens any connection; the two settings below are a
  // second lock on that door.
  const closed = { GOOGLE_APPLICATION_CREDENTIALS: path.join(tmp, 'no-such-credentials.json'), FIRESTORE_EMULATOR_HOST: '127.0.0.1:9' };
  const backup = (out, cwd) => run('export-data.mjs', ['--project', 'X', '--out', out], cwd, closed);
  const refusedInside = (what, out, cwd) => {
    const r = backup(out, cwd);
    check(r.code === 1 && r.out.includes('private') && !r.out.includes('Give the Firebase project id'), `a backup ${what} is refused (${r.out.trim().split(NL)[0].slice(0, 120)})`);
    check(!fs.existsSync(path.resolve(cwd, out)), `a backup ${what}: nothing is written`);
  };
  refusedInside('in this project folder, under a name git does not ignore', '_archive-self-test.jsonl', repo);
  refusedInside('in this project folder, under _archive/', '_archive/self-test-backup.jsonl', repo);
  refusedInside('in this project folder, reached with ".." from a folder inside it', '../self-test-backup.jsonl', path.join(repo, 'cms'));
  // from here on the command is typed somewhere else altogether: where it is typed must make no difference
  const elsewhere = path.join(tmp, 'typed-here');
  fs.mkdirSync(elsewhere);
  refusedInside('in this project folder, named in full', path.join(repo, 'cms', 'scripts', 'self-test-backup.jsonl'), elsewhere);
  const hek = path.join(repo, '..', 'humrahekhair');
  if (fs.existsSync(hek)) refusedInside('in the Humrahe Khair project folder', path.join(hek, 'self-test-backup.jsonl'), elsewhere);
  else skip('a backup inside the Humrahe Khair folder (it is not beside this project)');

  // any other git repository, and a link that leads into one
  const other = path.join(tmp, 'another-repository');
  fs.mkdirSync(path.join(other, '.git'), { recursive: true });
  fs.mkdirSync(path.join(other, 'backups'), { recursive: true });
  refusedInside('in any other git repository', path.join(other, 'backups', 'new-folder', 'backup.jsonl'), elsewhere);
  const link = path.join(tmp, 'shortcut');
  let linked = false;
  try {
    fs.symlinkSync(path.join(other, 'backups'), link, 'junction');
    linked = true;
  } catch {
    skip('a backup through a link into a repository (links cannot be made on this computer)');
  }
  if (linked) refusedInside('reached through a link that leads into a repository', path.join(link, 'backup.jsonl'), elsewhere);

  // outside every repository the tool goes on (and here stops at the made-up project id)
  let inRepository = false;
  for (let dir = tmp; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) inRepository = true;
    if (path.dirname(dir) === dir) break;
  }
  if (inRepository) skip('a backup outside every repository (the temporary folder on this computer is inside one)');
  else {
    const r = backup(path.join(tmp, 'backups', 'editor-backup.jsonl'), elsewhere);
    check(r.code === 1 && r.out.includes('Give the Firebase project id') && !r.out.includes('private'), `a backup outside every repository is allowed to go ahead (${r.out.trim().split(NL)[0].slice(0, 120)})`);
    check(!fs.existsSync(path.join(tmp, 'backups')), 'and still nothing is written by this test');
  }
  put(tmp, 'already-there.jsonl');
  const r = backup(path.join(tmp, 'already-there.jsonl'), elsewhere);
  check(r.code === 1 && r.out.includes('already exists') && read(tmp, 'already-there.jsonl') === 'made-up already-there.jsonl', 'an existing file is still never overwritten');

  const ignored = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8').split(NL).map((line) => line.trim());
  check(ignored.includes('*.jsonl'), 'backup files are ignored by git wherever they land');
  check(ignored.includes('/out-cms-editor/') && ignored.includes('/out-cms-frame/') && ignored.includes('/out-cms/'), 'the folders a build makes are ignored by git');
});

/* ------------------------------------------------------ editor-only build */

await section('editor-only build setting', async () => {
  const load = async (env, tag) => {
    const saved = { ...process.env };
    for (const key of ['NEXT_PUBLIC_CMS_BUILD', 'NEXT_PUBLIC_CMS_ASSET_BASE', 'NEXT_PUBLIC_BASE_PATH', 'NEXT_PUBLIC_SITE_INDEXABLE', 'NODE_ENV']) delete process.env[key];
    Object.assign(process.env, env);
    try {
      return (await import(`${pathToFileURL(path.join(repo, 'next.config.mjs')).href}?${tag}`)).default;
    } finally {
      for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  };
  const site = await load({ NODE_ENV: 'production' }, 'site');
  const cms = await load({ NODE_ENV: 'production', NEXT_PUBLIC_CMS_BUILD: '1' }, 'editor');
  const cmsDev = await load({ NODE_ENV: 'development', NEXT_PUBLIC_CMS_BUILD: '1' }, 'editor-dev');
  check(site.webpack === undefined && site.distDir === undefined, 'the public build has no editor-only settings');
  check(same(Object.keys(site), Object.keys(cms).filter((key) => key !== 'webpack' && key !== 'distDir')), `the editor build adds only its own two settings (${Object.keys(cms).join(', ')})`);
  check(typeof cms.webpack === 'function' && typeof cmsDev.webpack === 'function' && cms.distDir === 'out-cms' && cmsDev.distDir === undefined, 'the editor build, and the editor on a developer machine, have the browser setting');
  if (typeof cms.webpack === 'function') {
    const browser = cms.webpack({ resolve: { fallback: { process: 'kept' } } }, { isServer: false });
    check(browser.resolve.fallback.fs === false && browser.resolve.fallback.process === 'kept', "in the editor's browser code, Node's file module resolves to nothing, and nothing else changes");
    const server = cms.webpack({ resolve: { fallback: { process: 'kept' } } }, { isServer: true });
    check(same(server, { resolve: { fallback: { process: 'kept' } } }), 'code that runs at build time keeps the real one');
    const bare = cms.webpack({ resolve: {} }, { isServer: false });
    check(bare.resolve.fallback.fs === false, 'it also works when no fallbacks are set');
  }
});

/* ------------------------------------------------------------ setup notes */

await section('setup notes', async () => {
  const lines = fs.readFileSync(path.join(repo, 'CMS-SETUP.md'), 'utf8').split(NL);
  const notes = lines.map((line) => line.trim()).join(' '); // as running text: a phrase may be split over two lines
  // publishing Humrahe Khair by hand: the Google token goes to the one command that needs it
  check(!lines.some((line) => /export .*CMS_ACCESS_TOKEN/.test(line)), 'the notes never export the Google token into the shell');
  check(lines.some((line) => /CMS_ACCESS_TOKEN=[$][(]gcloud auth print-access-token.*[)] node cms[/]pipeline[/]fetch[.]mjs /.test(line)), 'the token is given to fetch.mjs alone, on its own command line');
  check(!lines.some((line) => /(publish[.]ts|bake[.]mjs)/.test(line) && line.includes('CMS_ACCESS_TOKEN=')), 'the commands that run installed packages are not given the token');
  // the read-only publishing identity
  check(lines.some((line) => line.includes('add-iam-policy-binding') && line.includes('--member principal://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/subject/repo:R:ref:refs/heads/main')), 'the read-only account is tied to the one exact identity');
  check(!lines.some((line) => line.includes('add-iam-policy-binding') && line.includes('principalSet://')), 'and no longer to every identity carrying the repository id');
  check(/update-oidc site-publish/.test(notes) && /renamed or moved/i.test(notes), 'the notes say what to change when the repository is renamed or moved');
  // the web key
  check(['Identity Toolkit API', 'Token Service API', 'Cloud Firestore API', 'Firebase App Check API'].every((api) => notes.includes(api)), 'the web key is restricted to the APIs the editor uses');
  check(!/restrict the web API key to +the +editor's address/.test(notes), 'and the notes no longer say to restrict it by web address');
  // people
  check(/third owner/i.test(notes) && /Disable account/i.test(notes) && /never signed in/i.test(notes), 'the notes cover the third owner, removing someone in an emergency, and accounts that never signed in');
  check(notes.includes('out-cms-editor') && notes.includes('out-cms-frame'), 'the notes name the folders that are deployed');
});

/* ------------------------------------------------------------------- done */

try {
  // the link first, and never by a recursive delete: only the link itself goes
  const link = path.join(tmp, 'shortcut');
  if (fs.lstatSync(link, { throwIfNoEntry: false })) {
    try {
      fs.unlinkSync(link);
    } catch {
      fs.rmdirSync(link);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
} catch (e) {
  console.log(`  (the temporary folder could not be removed: ${tmp})`);
}
console.log(failures ? `${NL}${failures} FAILURES (of ${checks} checks)` : `scripts: ALL PASSED (${checks} checks${skipped ? `, ${skipped} not checked here` : ''})`);
process.exit(failures ? 1 : 0);
