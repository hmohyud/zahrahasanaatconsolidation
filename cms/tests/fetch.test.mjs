/**
 * Proves cms/pipeline/fetch.mjs against Google's Firestore emulator: it reads
 * exactly what has been published since the last run and the pictures that
 * shows, nothing private (no drafts, people, activity, names or addresses),
 * and the file it writes drives the publish step to the right result. It asks
 * the database only for published documents, so drafts are never read; and
 * what it tells the workflow a run may change is what the commit job's own
 * check (read out of .github/workflows/cms-publish.yml) then accepts.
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
import { Bytes, doc, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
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
// the database's own times: pictures are added, then a change is asked for, then an owner approves it
const when = Timestamp.fromMillis(1795000000000);
const approved = new Timestamp(1795000600, 0);
const aMomentLater = new Timestamp(1795000600, 1000); // one millionth of a second after the approval
const afterwards = new Timestamp(1795000900, 0); // a later approval
const DRAFTS = 300;
const draftName = (i) => `page.draft-${String(i).padStart(3, '0')}`;
const meta = (extra) => ({ kind: 'page', title: 'x', rev: 1, publishedRev: 1, deleted: false, hasDraft: false, pendingRev: 0, by: 'editor@example.org', at: when, publishedBy: 'owner.two@example.org', publishedAt: approved, ...extra });
const draft = () => {
  const { publishedBy, publishedAt, ...rest } = meta({ publishedRev: 0, hasDraft: true });
  return rest;
};
/** Writes straight into the database, as the editor's approvals would have left it. */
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
  await put('sites/zh/state/publish', { seq: 5, doc: 'page.education', by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/page.education', meta({ rev: 3, publishedRev: 2, hasDraft: true, pendingBy: 'editor@example.org' }));
  await put('sites/zh/docs/page.education/content/published', { json: JSON.stringify(education), rev: 2, by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/page.education/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 3, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.with-picture', meta({}));
  await put('sites/zh/docs/page.with-picture/content/published', { json: JSON.stringify(withPicture), rev: 1, by: 'owner.two@example.org', at: approved });
  await put(`sites/zh/media/${hash}`, { bytes: Bytes.fromUint8Array(picture), type: 'image/webp', name: 'family-holiday.webp', by: 'editor@example.org', at: when });
  await put(`sites/zh/media/${unusedHash}`, { bytes: Bytes.fromUint8Array(unused), type: 'image/webp', name: 'not-used.webp', by: 'editor@example.org', at: when });
  // a page that named a picture which was only added once the page had been approved
  await put('sites/zh/docs/page.late-picture', meta({}));
  await put('sites/zh/docs/page.late-picture/content/published', { json: JSON.stringify(withLatePicture), rev: 1, by: 'owner.two@example.org', at: approved });
  await put(`sites/zh/media/${lateHash}`, { bytes: Bytes.fromUint8Array(late), type: 'image/webp', name: 'added-afterwards.webp', by: 'editor@example.org', at: aMomentLater });
  await put('sites/zh/docs/page.old-page', meta({ publishedRev: 4, deleted: true }));
  await put('sites/zh/docs/page.old-page/content/published', { json: JSON.stringify(page('Old')), rev: 3, by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/page.same', meta({}));
  await put('sites/zh/docs/page.same/content/published', { json: JSON.stringify(page('Already on the site')), rev: 1, by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/page.never', draft());
  await put('sites/zh/docs/page.never/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 1, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.broken', meta({}));
  await put('sites/zh/docs/page.broken/content/published', { json: '{not json', rev: 1, by: 'owner.two@example.org', at: approved });
  // published documents the site has no place for: a name that is not a file name, and a story's name on a page
  await put('sites/zh/docs/page.Not_A_Name', meta({}));
  await put('sites/zh/docs/page.Not_A_Name/content/published', { json: JSON.stringify(page('No place')), rev: 1, by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/story.wrong-kind', meta({}));
  await put('sites/zh/docs/story.wrong-kind/content/published', { json: JSON.stringify(page('No place')), rev: 1, by: 'owner.two@example.org', at: approved });
  await put('sites/zh/docs/settings.home', meta({ kind: 'home' }));
  await put('sites/zh/docs/settings.home/content/published', { json: JSON.stringify({ unknown: 'setting' }), rev: 1, by: 'owner.two@example.org', at: approved });
  // drafts that were never published, as any editor can save without limit
  const drafts = writeBatch(db);
  for (let i = 0; i < DRAFTS; i++) drafts.set(doc(db, 'sites', 'zh', 'docs', draftName(i)), draft());
  await drafts.commit();
  // the other site's documents stay out of this site's file
  await put('sites/hek/state/publish', { seq: 9, doc: 'page.index', by: 'owner.two@example.org', at: approved });
  await put('sites/hek/docs/page.index', { ...meta({}), kind: 'hek' });
  await put('sites/hek/docs/page.index/content/published', { json: JSON.stringify({ text: {} }), rev: 1, by: 'owner.two@example.org', at: approved });
});

// a site folder as the publish step finds it in the repository: a git checkout
const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-fetch-'));
const work = path.join(lab, 'site');
fs.mkdirSync(path.join(work, 'content', 'pages'), { recursive: true });
fs.writeFileSync(path.join(work, 'content', 'pages', 'old-page.mdx'), ['---', 'title: Old', '---', '', 'Old page.', ''].join(NL));
const manifestFile = path.join(work, 'content', '.cms-manifest.json');
const writeManifest = (m) => fs.writeFileSync(manifestFile, JSON.stringify(m));
writeManifest({ project: PROJECT, seq: 4, docs: { 'page.same': 1 } });
// (whatever this computer's own git settings are, no hook runs here and nothing is signed)
const plainGit = ['-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${slash(path.join(lab, 'no-hooks'))}`];
const git = (cwd, ...args) => {
  const r = spawnSync('git', [...plainGit, ...args], { cwd, encoding: 'utf8' });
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
// keeps a copy of each request and answer.
const [emulatorHost, emulatorPort] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
let seen = [];
const relay = http.createServer((req, res) => {
  const asked = [];
  req.on('data', (c) => asked.push(c));
  req.on('end', () => {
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
check(byId['page.old-page'] && byId['page.old-page'].deleted === true && byId['page.old-page'].data === null, 'for a removed page it reads only that it was removed');
check(byId['page.broken'] && byId['page.broken'].unreadable === true, 'a published copy that cannot be read is marked, so the publish step refuses it');
check(JSON.stringify(Object.keys(got.media || {}).sort()) === JSON.stringify([hash, lateHash].sort()) && got.media[hash].base64 === picture.toString('base64'), 'it reads only the pictures the published pages show');
check(!text.includes('@example.org') && !text.includes('SECRET') && !text.includes('family-holiday') && !text.includes('Chrome on Windows'), 'nothing private is read: no addresses, drafts, file names or devices');
check(told().changed === 'true', 'it tells the workflow there is something to publish');
// the times the publish step needs to tell a picture the approver could see from one added afterwards
check(byId['page.with-picture'] && byId['page.with-picture'].publishedAt === '2026-11-18T11:16:40Z' && got.media[hash].at === '2026-11-18T11:06:40Z', `it reads when each document was approved and when each picture was added (${byId['page.with-picture'] && byId['page.with-picture'].publishedAt}, ${got.media[hash] && got.media[hash].at})`);
check(got.media[lateHash] && got.media[lateHash].at === '2026-11-18T11:16:40.000001Z', `to the millionth of a second (${got.media[lateHash] && got.media[lateHash].at})`);

// ---- 2. drafts are never read, however many there are: the database is asked for published documents only
const asked = queries();
check(asked.length === 1 && asked[0].url.endsWith(`/documents/sites/zh:runQuery`) && JSON.parse(asked[0].sent).structuredQuery.where.fieldFilter.field.fieldPath === 'publishedRev', `it asks once, for the documents that have a published version (${seen.map((r) => `${r.method} ${r.url.split('/documents/')[1]}`).join(' | ')})`);
const given = asked.length === 1 ? namesGiven(asked[0]) : [];
check(JSON.stringify(given.slice().sort()) === JSON.stringify([...newlyPublished, 'page.same'].sort()), `and is given the ${newlyPublished.length + 1} published documents, not the ${DRAFTS + 1} drafts (${given.length} given)`);
check(!seen.some((r) => r.url.includes('/docs?')), 'it never goes through the whole list of documents');
check(!seen.some((r) => r.got.includes('page.draft-') || r.got.includes('page.never') || r.got.includes('SECRET')), 'no draft, nor its name, is in anything the database gave it');
// one read of the publish count, one question, one read for each new document still on the website, one for each picture not yet on it
check(seen.length === 2 + (newlyPublished.length - 1) + 2 && seen.every((r) => r.status === 200 || r.status === 404), `with ${DRAFTS} drafts in the database it makes ${seen.length} requests, as it would with none`);
check(asked.length === 1 && Object.keys(JSON.parse(asked[0].got).find((row) => row.document).document.fields).sort().join(',') === 'deleted,kind,publishedRev', 'and of each published document it is given three facts, not its title or who worked on it');

// ---- 3. it tells the workflow exactly which files this run may change, and what the record may then show
const said = told();
const forPage = (name) => [`content/pages/${name}.mdx`, `content/.removed/pages/${name}.mdx`];
const mayChange = ['content/.cms-manifest.json', ...forPage('broken'), ...forPage('education'), ...forPage('late-picture'), ...forPage('old-page'), ...forPage('with-picture'), 'content/settings/home.json', `public/assets/uploads/cms/${hash}.webp`, `public/assets/uploads/cms/${lateHash}.webp`];
check(JSON.stringify(String(said.allowed).split(NL).sort()) === JSON.stringify(mayChange.slice().sort()), `the files of the documents and pictures it read, and the record: nothing for a document with no place on the site, nothing for any other page (${String(said.allowed).split(NL).join(' ')})`);
check(said.expected === JSON.stringify({ project: PROJECT, seq: 5, docs: { 'page.broken': 1, 'page.education': 2, 'page.late-picture': 1, 'page.old-page': 4, 'page.with-picture': 1, 'settings.home': 1 } }), `and the database, the publish count and the versions it read (${said.expected})`);

// ---- 4. the publish step works from that file
const applied = publishRun();
const report = `${applied.stdout}${applied.stderr}`;
check(applied.status === 2, `the publish step marks the documents it refuses (exit ${applied.status})`);
check(has('content/pages/education.mdx') && fs.readFileSync(path.join(work, 'content', 'pages', 'education.mdx'), 'utf8').includes('Published words.'), 'the published page is written');
check(has('content/pages/with-picture.mdx') && has(`public/assets/uploads/cms/${hash}.webp`), 'the page with a picture is written, and its picture saved');
check(!has('content/pages/old-page.mdx') && has('content/.removed/pages/old-page.mdx'), 'the removed page is taken off the site and kept');
check(!has('content/pages/broken.mdx') && !has('content/pages/same.mdx') && !has('content/pages/never.mdx') && !has('content/settings/home.json') && !has('content/pages/Not_A_Name.mdx') && !has('content/stories/wrong-kind.mdx'), 'nothing else is written');
check(/Refused page[.]late-picture: .*a picture was added after this change was approved; approve the change again/.test(report) && !has('content/pages/late-picture.mdx') && !has(`public/assets/uploads/cms/${lateHash}.webp`), `a page whose picture was added after it was approved is refused, and the picture is not saved (${report})`);
check((report.match(/::error::Refused/g) || []).length === 5, `five documents are refused: the unreadable one, the late picture, the two with no place on the site, and the unknown setting (${report})`);
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
check(manifest.project === PROJECT && manifest.seq === 5 && manifest.docs['page.education'] === 2 && !('page.broken' in manifest.docs) && !('page.late-picture' in manifest.docs), 'the record of what was applied is updated, leaving the refused documents to be tried again');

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

// ---- 6. the refused page is tried again on every later run, and its late picture never gets it through
// Another page, approved after the picture was added, shows the same picture: that page and the picture are
// published, the first page still is not...
let publishedDocuments = newlyPublished.length + 1;
const approveAnother = async (name, seq, ...children) => {
  await seed(async (put) => {
    await put(`sites/zh/docs/page.${name}`, meta({ publishedAt: afterwards }));
    await put(`sites/zh/docs/page.${name}/content/published`, { json: JSON.stringify(page(name, ...children)), rev: 1, by: 'owner.two@example.org', at: afterwards });
    await put('sites/zh/state/publish', { seq, doc: `page.${name}`, by: 'owner.two@example.org', at: afterwards });
  });
  publishedDocuments++;
  const fetched = fetchRun('--out', fixture);
  return { fetched, file: JSON.parse(fs.readFileSync(fixture, 'utf8')), applied: publishRun() };
};
const sameRun = await approveAnother('second', 6, shows(lateHash));
const sameRunReport = `${sameRun.applied.stdout}${sameRun.applied.stderr}`;
check(sameRun.fetched.status === 0 && has('content/pages/second.mdx') && has(`public/assets/uploads/cms/${lateHash}.webp`), `a page approved after the picture was added is published with it (${sameRunReport})`);
check(/Refused page[.]late-picture: .*a picture was added after this change was approved/.test(sameRunReport) && !has('content/pages/late-picture.mdx'), 'the page approved before it was added is refused again in that same run');
// ...nor on a later run, when the website already has the picture and only the time it was added is read
const laterRun = await approveAnother('third', 7);
const laterRunReport = `${laterRun.applied.stdout}${laterRun.applied.stderr}`;
check(JSON.stringify(laterRun.file.media) === JSON.stringify({ [lateHash]: { at: '2026-11-18T11:16:40.000001Z' } }) && !String(told().allowed).includes(lateHash), `of a picture the website already has, only the time it was added is read (${JSON.stringify(laterRun.file.media).slice(0, 120)})`);
check(has('content/pages/third.mdx') && /Refused page[.]late-picture: .*a picture was added after this change was approved/.test(laterRunReport) && !has('content/pages/late-picture.mdx'), `and the page approved before its picture was added is still refused (${laterRunReport})`);
// ...nor after the page is taken off the website and put back. Those two approvals move the time of approval on
// the document's record past the picture's, but they show nobody the picture: what counts is when the page's
// own words were approved, which is the time on the published copy and does not move.
await seed(async (put) => {
  await put('sites/zh/docs/page.late-picture', meta({ publishedRev: 3, publishedAt: afterwards }));
  await put('sites/zh/state/publish', { seq: 8, doc: 'page.late-picture', by: 'owner.two@example.org', at: afterwards });
});
const putBack = fetchRun('--out', fixture);
const putBackFile = JSON.parse(fs.readFileSync(fixture, 'utf8'));
const putBackReport = ((r) => `${r.stdout}${r.stderr}`)(publishRun());
const putBackDoc = (putBackFile.docs || []).find((d) => d.id === 'page.late-picture');
check(putBack.status === 0 && putBackDoc && putBackDoc.publishedRev === 3 && putBackDoc.publishedAt === '2026-11-18T11:16:40Z', `the time it reads for a page is when its words were approved, not the later time on its record (${putBackDoc && putBackDoc.publishedAt})`);
check(/Refused page[.]late-picture: .*a picture was added after this change was approved/.test(putBackReport) && !has('content/pages/late-picture.mdx'), `so taking a page off the website and putting it back does not get a late picture through (${putBackReport})`);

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

// ---- 10. more published at once than can be handed to the commit job whole: it stops, and says so, before reading further
const MANY = 300;
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const batch = writeBatch(db);
  for (let i = 0; i < MANY; i++) {
    batch.set(doc(db, 'sites', 'zh', 'docs', `page.${'long-name-'.repeat(16)}${i}`), { kind: 'page', title: 'x', rev: 1, publishedRev: 1, deleted: false, hasDraft: false, pendingRev: 0, by: 'editor@example.org', at: when, publishedBy: 'owner.two@example.org', publishedAt: approved });
  }
  await batch.commit();
});
fs.rmSync(fixture);
const tooMany = await watched('--out', fixture);
check(tooMany.status === 1 && /too much has been published since the last run to hand over in one go/.test(tooMany.stderr) && !fs.existsSync(fixture) && fs.readFileSync(outputs, 'utf8') === '', `it stops rather than hand over a list that would arrive cut short (${tooMany.stderr.trim().slice(0, 200)})`);
check(seen.length === 2, `and it stops before reading any of those documents (${seen.length} requests)`);
// by hand, on an owner's own computer, there is no commit job to hand anything to, and so no limit
const byHand = spawnSync(process.execPath, [fetchScript, '--root', work, '--out', fixture], { encoding: 'utf8', env: { ...fetchEnv, GITHUB_OUTPUT: '' } });
check(byHand.status === 0 && JSON.parse(fs.readFileSync(fixture, 'utf8')).docs.length === MANY + publishedDocuments, `an owner can still apply such a batch by hand (${byHand.stderr.trim()})`);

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
