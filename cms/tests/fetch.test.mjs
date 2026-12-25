/**
 * Proves cms/pipeline/fetch.mjs against Google's Firestore emulator: it reads
 * exactly what has been published since the last run and the pictures that
 * shows, nothing private (no drafts, people, activity, names or addresses),
 * and the file it writes drives the publish step to the right result. It asks
 * the database only for published documents, so drafts are never read; what
 * it tells the workflow a run may change is what the commit job's own check
 * (read out of .github/workflows/cms-publish.yml) then accepts; and no
 * document, nor any number of them, keeps the others from being read.
 *
 * Run inside the emulator:  npm run cms:test:rules   (it runs this after the rules tests)
 * Needs git, bash and Python 3 for the last part, as the workflow does.
 */
import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, collection, doc, getDocs, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
import yaml from 'js-yaml';
import sharp from 'sharp';

const PROJECT = 'demo-zh-editor';
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Run this inside the Firestore emulator: npm run cms:test:rules');
  process.exit(1);
}
const NL = String.fromCharCode(10);
const slash = (p) => p.split(path.sep).join('/');
const repo = process.cwd();
const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: fs.readFileSync('cms/firebase/firestore.rules', 'utf8') } });

let failures = 0;
let passed = 0;
const check = (ok, what) => {
  if (ok) passed++;
  else {
    failures++;
    console.log('  FAIL', what);
  }
};

const fingerprint = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 40);
const square = (size, r, g, b) => sharp({ create: { width: size, height: size, channels: 3, background: { r, g, b } } }).webp().toBuffer();
const picture = await sharp({ create: { width: 24, height: 18, channels: 3, background: { r: 200, g: 120, b: 40 } } }).webp().toBuffer();
const hash = fingerprint(picture);
const unused = await square(8, 0, 0, 255);
const unusedHash = fingerprint(unused);
const late = await square(12, 220, 20, 20);
const lateHash = fingerprint(late);

const t = (text) => ({ type: 'text', text });
const page = (title, ...children) => ({ title, body: { type: 'root', children: children.length ? children : [{ type: 'p', children: [t(title)] }] } });
const shows = (h) => ({ type: 'p', children: [{ type: 'img', url: `/assets/uploads/cms/${h}.webp`, alt: 'A picture', caption: null, children: [t('')] }] });
const education = page('Education and Learning', { type: 'p', children: [t('Published words.')] });
const withPicture = page('With a picture', shows(hash));
const withLatePicture = page('With a picture nobody saw', shows(lateHash));
// the database's own times: pictures are added, and then a page that shows them is published
const when = Timestamp.fromMillis(1795000000000);
const publishTime = new Timestamp(1795000600, 0);
const aMomentLater = new Timestamp(1795000600, 1000); // one millionth of a second after it was published
const afterwards = new Timestamp(1795000900, 0); // published later
const DRAFTS = 300;
const draftName = (i) => `page.draft-${String(i).padStart(3, '0')}`;
const meta = (extra) => ({ kind: 'page', title: 'x', rev: 1, publishedRev: 1, deleted: false, hasDraft: false, pendingRev: 0, by: 'editor@example.org', at: when, publishedBy: 'owner.two@example.org', publishedAt: publishTime, ...extra });
const draft = () => {
  const { publishedBy, publishedAt, ...rest } = meta({ publishedRev: 0, hasDraft: true });
  return rest;
};
/** Writes straight into the database, as publishing in the editor would have left it. */
const seed = (write) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await write((p, data) => setDoc(doc(db, ...p.split('/')), data), db);
  });

await env.clearFirestore();
await seed(async (put, db) => {
  // private things the publish step must never read
  await put('editors/owner.one@example.org', { name: 'Owner One', role: 'owner', sites: ['zh', 'hek'] });
  await put('activity/zh.page.education.3', { action: 'save', by: 'editor@example.org', device: 'Chrome on Windows', zone: 'Asia/Kolkata', at: when });
  // what has been published
  await put('sites/zh/state/publish', { seq: 5, doc: 'page.education', by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/page.education', meta({ rev: 3, publishedRev: 2, hasDraft: true, pendingBy: 'editor@example.org' }));
  await put('sites/zh/docs/page.education/content/published', { json: JSON.stringify(education), rev: 2, by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/page.education/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 3, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.with-picture', meta({}));
  await put('sites/zh/docs/page.with-picture/content/published', { json: JSON.stringify(withPicture), rev: 1, by: 'owner.two@example.org', at: publishTime });
  await put(`sites/zh/media/${hash}`, { bytes: Bytes.fromUint8Array(picture), type: 'image/webp', name: 'family-holiday.webp', by: 'editor@example.org', at: when });
  await put(`sites/zh/media/${unusedHash}`, { bytes: Bytes.fromUint8Array(unused), type: 'image/webp', name: 'not-used.webp', by: 'editor@example.org', at: when });
  // a page that named a picture which was only added once the page had been published
  await put('sites/zh/docs/page.late-picture', meta({}));
  await put('sites/zh/docs/page.late-picture/content/published', { json: JSON.stringify(withLatePicture), rev: 1, by: 'owner.two@example.org', at: publishTime });
  await put(`sites/zh/media/${lateHash}`, { bytes: Bytes.fromUint8Array(late), type: 'image/webp', name: 'added-afterwards.webp', by: 'editor@example.org', at: aMomentLater });
  await put('sites/zh/docs/page.old-page', meta({ publishedRev: 4, deleted: true }));
  await put('sites/zh/docs/page.old-page/content/published', { json: JSON.stringify(page('Old')), rev: 3, by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/page.same', meta({}));
  await put('sites/zh/docs/page.same/content/published', { json: JSON.stringify(page('Already on the site')), rev: 1, by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/page.never', draft());
  await put('sites/zh/docs/page.never/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 1, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.broken', meta({}));
  await put('sites/zh/docs/page.broken/content/published', { json: '{not json', rev: 1, by: 'owner.two@example.org', at: publishTime });
  // published documents the site has no place for: a name that is not a file name, and a story's name on a page
  await put('sites/zh/docs/page.Not_A_Name', meta({}));
  await put('sites/zh/docs/page.Not_A_Name/content/published', { json: JSON.stringify(page('No place')), rev: 1, by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/story.wrong-kind', meta({}));
  await put('sites/zh/docs/story.wrong-kind/content/published', { json: JSON.stringify(page('No place')), rev: 1, by: 'owner.two@example.org', at: publishTime });
  await put('sites/zh/docs/settings.home', meta({ kind: 'home' }));
  await put('sites/zh/docs/settings.home/content/published', { json: JSON.stringify({ unknown: 'setting' }), rev: 1, by: 'owner.two@example.org', at: publishTime });
  // drafts that were never published, as any editor can save without limit
  const drafts = writeBatch(db);
  for (let i = 0; i < DRAFTS; i++) drafts.set(doc(db, 'sites', 'zh', 'docs', draftName(i)), draft());
  await drafts.commit();
  // the other site's documents stay out of this site's file
  await put('sites/hek/state/publish', { seq: 9, doc: 'page.index', by: 'owner.two@example.org', at: publishTime });
  await put('sites/hek/docs/page.index', { ...meta({}), kind: 'hek' });
  await put('sites/hek/docs/page.index/content/published', { json: JSON.stringify({ text: {} }), rev: 1, by: 'owner.two@example.org', at: publishTime });
});

// a site folder as the publish step finds it in the repository: a git checkout
const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-fetch-'));
const work = path.join(lab, 'site');
fs.mkdirSync(path.join(work, 'content', 'pages'), { recursive: true });
fs.writeFileSync(path.join(work, 'content', 'pages', 'old-page.mdx'), ['---', 'title: Old', '---', '', 'Old page.', ''].join(NL));
const manifestFile = path.join(work, 'content', '.cms-manifest.json');
const writeManifest = (m) => fs.writeFileSync(manifestFile, JSON.stringify(m));
writeManifest({ project: PROJECT, seq: 4, docs: { 'page.same': 1 } });
// (whatever this computer's own git settings are, no hook runs here and nothing is signed; and the site was there before anything was published)
const plainGit = ['-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${slash(path.join(lab, 'no-hooks'))}`];
const git = (cwd, ...args) => {
  const r = spawnSync('git', [...plainGit, ...args], { cwd, encoding: 'utf8', env: { ...process.env, GIT_COMMITTER_DATE: '2026-11-01T08:00:00Z' } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
};
git(work, 'init', '-q', '-b', 'main');
git(work, 'config', 'core.autocrlf', 'false');
git(work, 'add', '-A');
git(work, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-q', '-m', 'The site');
const outputs = path.join(lab, 'github-output.txt');
const fixture = path.join(lab, 'published.json');

const fetchScript = path.join(repo, 'cms', 'pipeline', 'fetch.mjs');
const fetchEnv = { ...process.env, CMS_FIREBASE_PROJECT: PROJECT, GITHUB_OUTPUT: outputs, CMS_ACCESS_TOKEN: '' };
const fetchRun = (...extra) => {
  fs.writeFileSync(outputs, '');
  return spawnSync(process.execPath, [fetchScript, '--root', work, ...extra], { encoding: 'utf8', env: fetchEnv });
};
const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
const publishRun = () => spawnSync(`"${tsx}"`, [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--from', `"${fixture}"`], { cwd: work, encoding: 'utf8', shell: true });
const has = (rel) => fs.existsSync(path.join(work, rel));
const handed = () => JSON.parse(fs.readFileSync(fixture, 'utf8'));
const record = () => JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const inOrder = (versions) => JSON.stringify(Object.entries(versions || {}).sort(([a], [b]) => (a < b ? -1 : 1)));
/** What a run told the workflow: its step outputs, by name. */
const told = () => {
  const lines = fs.readFileSync(outputs, 'utf8').split(NL);
  const found = {};
  for (let i = 0; i < lines.length; i++) {
    const many = /^([a-z]+)<<(.+)$/.exec(lines[i]);
    const one = /^([a-z]+)=(.*)$/.exec(lines[i]);
    if (many) {
      const end = lines.indexOf(many[2], i + 1);
      found[many[1]] = lines.slice(i + 1, end).join(NL);
      i = end;
    } else if (one) found[one[1]] = one[2];
  }
  return found;
};

// Everything fetch.mjs asks the database and is given can be watched: it is sent through a relay that
// keeps a copy of each request and answer. The relay can also play a database that has trouble with some
// documents: `trouble` says for an address whether it is refused (403), never answered ('silence'), or neither.
const [emulatorHost, emulatorPort] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
let seen = [];
let trouble = () => null;
const relay = http.createServer((req, res) => {
  const asked = [];
  req.on('data', (c) => asked.push(c));
  req.on('end', () => {
    const wrong = trouble(decodeURIComponent(req.url));
    if (wrong) {
      seen.push({ method: req.method, url: decodeURIComponent(req.url), sent: '', status: wrong, got: '' });
      if (wrong !== 'silence') res.writeHead(wrong, { 'content-type': 'application/json' }).end('{"error":{"message":"trouble"}}');
      return;
    }
    const headers = { ...req.headers, host: `${emulatorHost}:${emulatorPort}` };
    delete headers['accept-encoding']; // answers stay readable
    const onward = http.request({ host: emulatorHost, port: emulatorPort, method: req.method, path: req.url, headers }, (answer) => {
      const given = [];
      answer.on('data', (c) => given.push(c));
      answer.on('end', () => {
        const body = Buffer.concat(given);
        seen.push({ method: req.method, url: decodeURIComponent(req.url), sent: Buffer.concat(asked).toString('utf8'), status: answer.statusCode, got: body.toString('utf8') });
        res.writeHead(answer.statusCode, { 'content-type': answer.headers['content-type'] || 'application/json' });
        res.end(body);
      });
    });
    onward.end(Buffer.concat(asked));
  });
});
await new Promise((resolve) => relay.listen(0, '127.0.0.1', resolve));
const watched = (...extra) =>
  new Promise((resolve) => {
    seen = [];
    fs.writeFileSync(outputs, '');
    const child = spawn(process.execPath, [fetchScript, '--root', work, ...extra], { env: { ...fetchEnv, FIRESTORE_EMULATOR_HOST: `127.0.0.1:${relay.address().port}` } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c));
    child.stderr.on('data', (c) => (stderr += c));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
const queries = () => seen.filter((r) => r.method === 'POST' && r.url.endsWith(':runQuery'));
const namesGiven = (r) => JSON.parse(r.got).filter((row) => row.document).map((row) => String(row.document.name).split('/').pop());

// ---- 1. something new has been published
const first = await watched('--out', fixture);
check(first.status === 0, `the fetch succeeds (${first.stderr.trim()})`);
const text = fs.existsSync(fixture) ? fs.readFileSync(fixture, 'utf8') : '{}';
const got = JSON.parse(text);
check(got.project === PROJECT && got.seq === 5, 'it records which database and which publish it read');
const ids = (got.docs || []).map((d) => d.id).sort();
const newlyPublished = ['page.Not_A_Name', 'page.broken', 'page.education', 'page.late-picture', 'page.old-page', 'page.with-picture', 'settings.home', 'story.wrong-kind'];
check(JSON.stringify(ids) === JSON.stringify(newlyPublished), `it reads only documents with a newer published version (${ids.join(', ')})`);
const byId = Object.fromEntries((got.docs || []).map((d) => [d.id, d]));
check(byId['page.education'] && JSON.stringify(byId['page.education'].data) === JSON.stringify(education) && byId['page.education'].publishedRev === 2, 'it reads the published copy, not the draft');
check(byId['page.old-page'] && byId['page.old-page'].deleted === true && byId['page.old-page'].data === null && byId['page.old-page'].publishedAt === '2026-11-18T11:16:40Z' && got.docs[0].id === 'page.old-page', 'for a removed page it reads only that it was removed, and when; and it comes first');
check(byId['page.broken'] && byId['page.broken'].unreadable === 'the published copy could not be read', 'a published copy that cannot be read is marked, so the publish step refuses it');
check(JSON.stringify(Object.keys(got.media || {}).sort()) === JSON.stringify([hash, lateHash].sort()) && got.media[hash].base64 === picture.toString('base64'), 'it reads only the pictures the published pages show');
check(!text.includes('@example.org') && !text.includes('SECRET') && !text.includes('family-holiday') && !text.includes('Chrome on Windows'), 'nothing private is read: no addresses, drafts, file names or devices');
check(told().changed === 'true', 'it tells the workflow there is something to publish');
// the times the publish step needs to tell a picture that was there from one added afterwards
check(byId['page.with-picture'] && byId['page.with-picture'].publishedAt === '2026-11-18T11:16:40Z' && got.media[hash].at === '2026-11-18T11:06:40Z', `it reads when each document was published and when each picture was added (${byId['page.with-picture'] && byId['page.with-picture'].publishedAt}, ${got.media[hash] && got.media[hash].at})`);
check(got.media[lateHash] && got.media[lateHash].at === '2026-11-18T11:16:40.000001Z', `to the millionth of a second (${got.media[lateHash] && got.media[lateHash].at})`);

// ---- 2. drafts are never read, however many there are: the database is asked for published documents only
const asked = queries();
check(asked.length === 1 && asked[0].url.endsWith(`/documents/sites/zh:runQuery`) && JSON.parse(asked[0].sent).structuredQuery.where.fieldFilter.field.fieldPath === 'publishedRev', `it asks once, for the documents that have a published version (${seen.map((r) => `${r.method} ${r.url.split('/documents/')[1]}`).join(' | ')})`);
const given = asked.length === 1 ? namesGiven(asked[0]) : [];
check(JSON.stringify(given.slice().sort()) === JSON.stringify([...newlyPublished, 'page.same'].sort()), `and is given the ${newlyPublished.length + 1} published documents, not the ${DRAFTS + 1} drafts (${given.length} given)`);
check(!seen.some((r) => r.url.includes('/docs?')), 'it never goes through the whole list of documents');
check(!seen.some((r) => r.got.includes('page.draft-') || r.got.includes('page.never') || r.got.includes('SECRET')), 'no draft, nor its name, is in anything the database gave it');
// one read of the publish count, one question, one read for each new document that has a place on the website and is still on it, one for each picture not yet there
check(seen.length === 2 + (newlyPublished.length - 3) + 2 && seen.every((r) => r.status === 200 || r.status === 404), `with ${DRAFTS} drafts in the database it makes ${seen.length} requests, as it would with none`);
check(asked.length === 1 && Object.keys(JSON.parse(asked[0].got).find((row) => row.document).document.fields).sort().join(',') === 'deleted,kind,publishedAt,publishedRev', 'and of each published document it is given four facts, not its title or who worked on it');

// ---- 3. it tells the workflow exactly which files this run may change, and what the record may then show
const said = told();
const forPage = (name) => [`content/pages/${name}.mdx`, `content/.removed/pages/${name}.mdx`];
const mayChange = ['content/.cms-manifest.json', ...forPage('broken'), ...forPage('education'), ...forPage('late-picture'), ...forPage('old-page'), ...forPage('with-picture'), 'content/settings/home.json', `public/assets/uploads/cms/${hash}.webp`, `public/assets/uploads/cms/${lateHash}.webp`];
check(JSON.stringify(String(said.allowed).split(NL).sort()) === JSON.stringify(mayChange.slice().sort()), `the files of the documents and pictures it read, and the record: nothing for a document with no place on the site, nothing for any other page (${String(said.allowed).split(NL).join(' ')})`);
const versions = { 'page.Not_A_Name': 1, 'page.broken': 1, 'page.education': 2, 'page.late-picture': 1, 'page.old-page': 4, 'page.with-picture': 1, 'settings.home': 1, 'story.wrong-kind': 1 };
const saidToExpect = JSON.parse(said.expected);
check(saidToExpect.project === PROJECT && saidToExpect.seq === 5 && inOrder(saidToExpect.docs) === inOrder(versions), `and the database, the publish count and the versions it read (${said.expected})`);
check(said.more === 'false', 'and that nothing is left for the next run');

// ---- 4. the publish step works from that file
const applied = publishRun();
const report = `${applied.stdout}${applied.stderr}`;
check(applied.status === 2, `the publish step marks the documents it refuses (exit ${applied.status})`);
check(has('content/pages/education.mdx') && fs.readFileSync(path.join(work, 'content', 'pages', 'education.mdx'), 'utf8').includes('Published words.'), 'the published page is written');
check(has('content/pages/with-picture.mdx') && has(`public/assets/uploads/cms/${hash}.webp`), 'the page with a picture is written, and its picture saved');
check(!has('content/pages/old-page.mdx') && has('content/.removed/pages/old-page.mdx'), 'the removed page is taken off the site and kept');
check(!has('content/pages/broken.mdx') && !has('content/pages/same.mdx') && !has('content/pages/never.mdx') && !has('content/settings/home.json') && !has('content/pages/Not_A_Name.mdx') && !has('content/stories/wrong-kind.mdx'), 'nothing else is written');
check(/Refused page[.]late-picture: .*a picture was added after this change was published; publish the change again/.test(report) && !has('content/pages/late-picture.mdx') && !has(`public/assets/uploads/cms/${lateHash}.webp`), `a page whose picture was added after it was published is refused, and the picture is not saved (${report})`);
check((report.match(/::error::Refused/g) || []).length === 5, `five documents are refused: the unreadable one, the late picture, the two with no place on the site, and the unknown setting (${report})`);
const { docs: appliedVersions, refused: refusedVersions, ...rest } = record();
check(JSON.stringify(rest) === JSON.stringify({ project: PROJECT, seq: 5 }) && inOrder(appliedVersions) === inOrder({ 'page.education': 2, 'page.old-page': 4, 'page.same': 1, 'page.with-picture': 1 }), `the record says what was applied (${inOrder(appliedVersions)})`);
check(inOrder(refusedVersions) === inOrder({ 'page.Not_A_Name': 1, 'page.broken': 1, 'page.late-picture': 1, 'settings.home': 1, 'story.wrong-kind': 1 }), `and what was refused (${inOrder(refusedVersions)})`);

// ---- 5. the workflow's own steps: the changes are packaged, and the commit job accepts them on the word of this fetch
const workflow = yaml.load(fs.readFileSync(path.join(repo, '.github', 'workflows', 'cms-publish.yml'), 'utf8'));
const stepScript = (job, id) => String((workflow.jobs[job].steps.find((s) => s.id === id) || {}).run || '');
let bash = 'bash';
if (process.platform === 'win32') {
  // Git for Windows brings its own bash; plain "bash" can be something else there
  const core = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim();
  for (const rel of ['../../../bin/bash.exe', '../../../usr/bin/bash.exe', '../../bin/bash.exe']) {
    if (bash === 'bash' && fs.existsSync(path.resolve(core, rel))) bash = path.resolve(core, rel);
  }
}
const stepEnv = { ...process.env };
delete stepEnv.GITHUB_OUTPUT;
const pathKey = Object.keys(stepEnv).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
const tried = (program) => spawnSync(bash, ['-c', `${program} -I -c "print(1)"`], { encoding: 'utf8', env: stepEnv }).status === 0;
if (!tried('python3') && tried('python')) {
  // the runner calls it python3; where only "python" exists, that name is lent to it
  fs.mkdirSync(path.join(lab, 'bin'));
  fs.writeFileSync(path.join(lab, 'bin', 'python3'), ['#!/bin/sh', 'exec python "$@"', ''].join(NL), { mode: 0o755 });
  stepEnv[pathKey] = `${path.join(lab, 'bin')}${path.delimiter}${stepEnv[pathKey]}`;
}
let steps = 0;
const step = (script, cwd, extra) => {
  const file = path.join(lab, `step-${steps++}.sh`);
  fs.writeFileSync(file, script);
  const r = spawnSync(bash, ['-e', slash(file)], { cwd, encoding: 'utf8', env: { ...stepEnv, ...extra } });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};
const judge = (allowed, expected) => {
  // the commit job's own checkout of the same commit, with the patch the apply job handed on
  const tree = path.join(lab, `commit-${steps}`);
  git(lab, 'clone', '-q', '-c', 'core.autocrlf=false', slash(work), slash(tree));
  const temp = path.join(lab, `commit-temp-${steps}`);
  fs.mkdirSync(path.join(temp, 'changes'), { recursive: true });
  fs.copyFileSync(path.join(lab, 'changes.patch'), path.join(temp, 'changes', 'changes.patch'));
  const judged = step(stepScript('commit', 'check'), tree, { RUNNER_TEMP: slash(temp), FETCH_ALLOWED: allowed, FETCH_EXPECTED: expected });
  return { ...judged, changed: judged.status === 0 ? git(tree, 'diff', '--cached', '--no-renames', '--name-only').split(NL).filter(Boolean) : [] };
};
const packaged = step(stepScript('apply', 'package'), work, { RUNNER_TEMP: slash(lab) });
check(packaged.status === 0 && fs.statSync(path.join(lab, 'changes.patch')).size > 0, `the changes are packaged for the commit job (${packaged.out.trim()})`);
const accepted = judge(said.allowed, said.expected);
check(accepted.status === 0 && accepted.changed.length === 6 && accepted.changed.every((f) => mayChange.includes(f)), `the commit job accepts what the publish step wrote, on the word of this fetch (${accepted.changed.join(' ')}) (${accepted.out.trim()})`);
const another = judge(said.allowed, String(said.expected).split('"page.education":2').join('"page.education":1'));
check(another.status === 1 && /claims documents or versions that this run did not read/.test(another.out), `and would not accept it had another version been read (${another.out.trim()})`);

// ---- 6. what was refused is not read again, and a late picture never gets a page through
// Another page, published after the picture was added, shows the same picture: that page and the picture
// reach the website, the first page still does not.
await seed(async (put) => {
  await put('sites/zh/docs/page.second', meta({ publishedAt: afterwards }));
  await put('sites/zh/docs/page.second/content/published', { json: JSON.stringify(page('second', shows(lateHash))), rev: 1, by: 'owner.two@example.org', at: afterwards });
  await put('sites/zh/state/publish', { seq: 6, doc: 'page.second', by: 'owner.two@example.org', at: afterwards });
});
let publishedDocuments = newlyPublished.length + 2;
const second = await watched('--out', fixture);
check(second.status === 0 && handed().docs.length === 1 && handed().docs[0].id === 'page.second' && seen.length === 4, `after a run that refused five documents, only what is new is read (${seen.map((r) => r.url.split('/documents/')[1]).join(' | ')})`);
const secondReport = ((r) => `${r.stdout}${r.stderr}`)(publishRun());
check(has('content/pages/second.mdx') && has(`public/assets/uploads/cms/${lateHash}.webp`), `a page published after the picture was added reaches the website with it (${secondReport})`);
check(!has('content/pages/late-picture.mdx') && record().refused['page.late-picture'] === 1, 'the page published before it was added does not');
// ...nor after that page is taken off the website and put back. Those two steps give it a new version, and move
// the time of publishing on the document's record past the picture's, but they show nobody the picture: what
// counts is when the page's own words were published, which is the time on the published copy and does not move.
await seed(async (put) => {
  await put('sites/zh/docs/page.late-picture', meta({ publishedRev: 3, publishedAt: afterwards }));
  await put('sites/zh/state/publish', { seq: 7, doc: 'page.late-picture', by: 'owner.two@example.org', at: afterwards });
});
const putBack = fetchRun('--out', fixture);
const [putBackDoc] = handed().docs;
check(putBack.status === 0 && handed().docs.length === 1 && putBackDoc.id === 'page.late-picture' && putBackDoc.publishedRev === 3 && putBackDoc.publishedAt === '2026-11-18T11:16:40Z', `a new version of a refused page is read, and the time it reads is when the page's words were published, not the later time on its record (${putBackDoc && putBackDoc.publishedAt})`);
check(JSON.stringify(handed().media) === JSON.stringify({ [lateHash]: { at: '2026-11-18T11:16:40.000001Z' } }) && !String(told().allowed).includes(lateHash), `of a picture the website already has, only the time it was added is read (${JSON.stringify(handed().media).slice(0, 120)})`);
const putBackReport = ((r) => `${r.stdout}${r.stderr}`)(publishRun());
check(/Refused page[.]late-picture: .*a picture was added after this change was published/.test(putBackReport) && !has('content/pages/late-picture.mdx') && record().refused['page.late-picture'] === 3, `so taking a page off the website and putting it back does not get a late picture through (${putBackReport})`);

// ---- 7. nothing new
fs.rmSync(fixture);
const quiet = fetchRun('--out', fixture);
check(quiet.status === 0 && /Nothing has been published/.test(quiet.stdout) && !fs.existsSync(fixture), 'with nothing new it reads one document and writes nothing');
check(told().changed === 'false' && !('allowed' in told()) && !('expected' in told()), 'and tells the workflow there is nothing to do');
const checked = await watched('--check');
check(checked.status === 0 && /can be read/.test(checked.stdout) && fs.readFileSync(outputs, 'utf8') === '', `the access check reports, and sets nothing (${checked.stderr.trim()})`);
check(seen.length === 2 && queries().length === 1 && namesGiven(queries()[0]).length === 0, 'it also asks the question a real run asks, in a form that gives it no document');

// ---- 8. the record belongs to another database: everything published is read again, pictures already saved are not
writeManifest({ project: 'another-project', seq: 5, docs: { 'page.education': 2, 'page.same': 1 } });
const again = fetchRun('--out', fixture);
const all = JSON.parse(fs.existsSync(fixture) ? fs.readFileSync(fixture, 'utf8') : '{}');
check(again.status === 0 && (all.docs || []).length === publishedDocuments, `after a move to another database, every published document is read again (${(all.docs || []).length})`);
const timesOnly = Object.keys(all.media || {}).length === 2 && JSON.stringify(all.media[hash]) === JSON.stringify({ at: '2026-11-18T11:06:40Z' }) && JSON.stringify(all.media[lateHash]) === JSON.stringify({ at: '2026-11-18T11:16:40.000001Z' });
check(timesOnly && String(told().allowed).split(NL).every((f) => !f.startsWith('public/')), `pictures already on the site are not read again: only when each was added (${JSON.stringify(all.media).slice(0, 200)})`);

// ---- 9. the other site
writeManifest({ project: PROJECT, seq: 0, docs: {} });
fs.mkdirSync(path.join(work, 'cms-content'), { recursive: true });
const hek = fetchRun('--site', 'hek', '--out', fixture);
const hekGot = JSON.parse(fs.readFileSync(fixture, 'utf8'));
check(hek.status === 0 && hekGot.seq === 9 && hekGot.docs.length === 1 && hekGot.docs[0].id === 'page.index' && hekGot.docs[0].kind === 'hek', 'each site reads only its own documents');
check(told().allowed === ['cms-content/.cms-manifest.json', 'cms-content/page.index.json'].join(NL), `and names only its own files (${told().allowed})`);

// ---- 10. nothing anyone publishes keeps the rest from being read
/** The record as it is after a run that dealt with everything there is. */
const upToDate = async () => {
  const everything = {};
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const d of (await getDocs(collection(ctx.firestore(), 'sites', 'zh', 'docs'))).docs) if (d.data().publishedRev > 0) everything[d.id] = d.data().publishedRev;
  });
  writeManifest({ project: PROJECT, seq: 7, docs: everything });
};
let seq = 7;
/** Published one after the other, in this order. */
const publishAll = async (documents) => {
  seq += 1;
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (let i = 0; i < documents.length; i += 200) {
      const batch = writeBatch(db);
      documents.slice(i, i + 200).forEach(({ id, json, ...extra }, j) => {
        const at = new Timestamp(1795002000 + i + j, 0);
        batch.set(doc(db, 'sites', 'zh', 'docs', id), meta({ publishedAt: at, ...extra }));
        if (json) batch.set(doc(db, 'sites', 'zh', 'docs', id, 'content', 'published'), { json, rev: 1, by: 'owner.two@example.org', at });
      });
      await batch.commit();
    }
  });
  await seed((put) => put('sites/zh/state/publish', { seq, doc: 'page.education', by: 'owner.two@example.org', at: afterwards }));
};
const good = (name) => ({ id: `page.${name}`, json: JSON.stringify(page(name)) });

// documents made to be too much: each is marked, by itself, and nothing is done for it
await upToDate();
const deepest = 60000;
await publishAll([
  { id: 'page.deep', json: `{"title":"x","body":${'['.repeat(deepest)}${']'.repeat(deepest)}}` },
  { id: 'page.large', json: JSON.stringify(page('x'.repeat(400000))) },
  { id: 'page.pictures', json: JSON.stringify(page('x', ...Array.from({ length: 101 }, (_, i) => shows(String(i).padStart(40, '0'))))) },
  { id: 'page.no-copy' },
  good('sound'),
]);
const hostile = await watched('--out', fixture);
const marked = Object.fromEntries((hostile.status === 0 ? handed().docs : []).map((d) => [d.id, d.unreadable || (d.data ? 'read' : 'nothing')]));
check(hostile.status === 0 && JSON.stringify(marked) === JSON.stringify({ 'page.deep': 'it is nested too deeply', 'page.large': 'it is too large', 'page.pictures': 'it shows more than 100 uploaded pictures', 'page.no-copy': 'nothing', 'page.sound': 'read' }), `documents that are too much are handed on marked, and the others whole (${JSON.stringify(marked)}) (${hostile.stderr})`);
check(!seen.some((r) => r.url.includes('/media/')) && fs.statSync(fixture).size < 5000, `for none of them is a picture asked for (${seen.length} requests, ${fs.statSync(fixture).size} bytes handed on)`);
const hostileReport = ((r) => `${r.status} ${r.stdout}${r.stderr}`)(publishRun());
check(hostileReport.startsWith('2 ') && has('content/pages/sound.mdx') && inOrder(record().refused) === inOrder({ 'page.deep': 1, 'page.large': 1, 'page.pictures': 1, 'page.no-copy': 1 }) && record().seq === seq, `the publish step refuses them, publishes the other, and that is the end of it (${hostileReport})`);
publishedDocuments += 5;

// a great many documents, some with the longest names there can be: they are handed on in portions, what is to be taken off the website first
await upToDate();
const MANY = 1100;
const longest = (i) => `page.${'a'.repeat(1490)}${String(i).padStart(5, '0')}`;
await publishAll([...Array.from({ length: MANY }, (_, i) => ({ id: i < 20 ? longest(i) : `page.many-${i}` })), { id: 'page.off', deleted: true }]);
const portion = await watched('--out', fixture);
const firstPortion = handed();
check(portion.status === 0 && queries().length === 2 && queries().flatMap(namesGiven).length === publishedDocuments + MANY + 1, `however many there are, it learns of all of them (${queries().map((q) => namesGiven(q).length).join(' and ')})`);
check(firstPortion.docs.length === 15 && firstPortion.docs[0].id === 'page.off' && firstPortion.docs.slice(1).every((d, i) => d.id === longest(i)), `and hands on fifteen: the page to be taken off, and then those published first (${firstPortion.docs.map((d) => d.id.slice(-9)).join(' ')})`);
check(told().more === 'true' && /1086 more are left for the next run/.test(portion.stdout), `it says that more is waiting (${told().more}: ${portion.stdout.slice(-60).trim()})`);
check(firstPortion.seq === 7 && JSON.parse(told().expected).seq === 7, 'and leaves the publish count where it was, so that the next run goes on');
check(Buffer.byteLength(told().allowed) < 70000 && Buffer.byteLength(told().expected) < 70000, `what the commit job is told stays well below what it can be given (${Buffer.byteLength(told().allowed)} and ${Buffer.byteLength(told().expected)} bytes)`);
publishRun();
const secondPortion = fetchRun('--out', fixture);
check(secondPortion.status === 0 && handed().docs.length === 15 && handed().docs.every((d) => !firstPortion.docs.some((other) => other.id === d.id)), `which it does (${handed().docs.map((d) => d.id.slice(-9)).join(' ')})`);
await env.withSecurityRulesDisabled(async (ctx) => {
  // (they would be in the way of what follows)
  const db = ctx.firestore();
  for (let from = 0; from <= MANY; from += 500) {
    const batch = writeBatch(db);
    for (let i = from; i < Math.min(MANY, from + 500); i++) batch.delete(doc(db, 'sites', 'zh', 'docs', i < 20 ? longest(i) : `page.many-${i}`));
    await batch.commit();
  }
});

// pictures: no more in one run than the publish step can redraw in time
await upToDate();
await publishAll(['one', 'two', 'three'].map((name, n) => ({ id: `page.album-${name}`, json: JSON.stringify(page('x', ...Array.from({ length: 80 }, (_, i) => shows(String(n * 80 + i).padStart(40, '0'))))) })));
const albums = fetchRun('--out', fixture);
check(albums.status === 0 && handed().docs.length === 2 && told().more === 'true', `of three pages with 80 pictures each, two go into one run (${handed().docs.length})`);

// a document that the database will not give waits for the next run; the others do not wait for it
await upToDate();
await publishAll(['before', 'stuck', 'behind'].map(good));
trouble = (url) => (url.includes('/page.stuck/') ? 403 : null);
const around = await watched('--out', fixture);
check(around.status === 0 && JSON.stringify(handed().docs.map((d) => d.id)) === '["page.before","page.behind"]' && told().more === 'true' && handed().seq === 7 && /page[.]stuck is left for the next run/.test(around.stdout), `a document that cannot be read is left for the next run, and the others are read (${around.stdout}${around.stderr})`);
trouble = (url) => (url.includes('/content/') ? 403 : null);
const nothing = await watched('--out', fixture);
check(nothing.status === 1 && /nothing of what is waiting could be read [(]3 documents[)]/.test(nothing.stderr) && fs.readFileSync(outputs, 'utf8') === '', `when none can be read, the run fails (${nothing.stderr})`);
// and it ends when its time is up, whether or not the database answers
trouble = (url) => (url.includes('/content/') ? 'silence' : null);
const began = Date.now();
const silent = await watched('--out', fixture, '--seconds', '3');
check(silent.status === 1 && Date.now() - began < 15000, `a database that does not answer is not waited for longer than the run may take (${((Date.now() - began) / 1000).toFixed(1)} s: ${silent.stderr})`);
trouble = () => null;
relay.closeAllConnections();

// ---- 11. it refuses to run without what it needs
const noProject = spawnSync(process.execPath, [fetchScript, '--out', fixture], { encoding: 'utf8', env: { ...process.env, CMS_FIREBASE_PROJECT: 'Bad Project/../x' } });
check(noProject.status === 1, 'a malformed project id is refused');
const remote = spawnSync(process.execPath, [fetchScript, '--out', fixture], { encoding: 'utf8', env: { ...process.env, CMS_FIREBASE_PROJECT: PROJECT, FIRESTORE_EMULATOR_HOST: 'example.org:8080' } });
check(remote.status === 1, 'an emulator address that is not on this computer is refused');

relay.close();
await env.cleanup();
fs.rmSync(lab, { recursive: true, force: true });
console.log(failures ? `${NL}fetch: ${failures} FAILED, ${passed} passed` : `fetch: ALL ${passed} PASSED`);
process.exit(failures ? 1 : 0);
