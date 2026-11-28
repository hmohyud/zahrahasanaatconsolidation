/**
 * Proves cms/pipeline/fetch.mjs against Google's Firestore emulator: it reads
 * exactly what has been published since the last run and the pictures that
 * shows, nothing private (no drafts, people, activity, names or addresses),
 * and the file it writes drives the publish step to the right result.
 *
 * Run inside the emulator:  npm run cms:test:rules   (it runs this after the rules tests)
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, doc, setDoc, Timestamp } from 'firebase/firestore';
import sharp from 'sharp';

const PROJECT = 'demo-zh-editor';
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Run this inside the Firestore emulator: npm run cms:test:rules');
  process.exit(1);
}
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
const picture = await sharp({ create: { width: 24, height: 18, channels: 3, background: { r: 200, g: 120, b: 40 } } }).webp().toBuffer();
const hash = fingerprint(picture);
const unused = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 0, g: 0, b: 255 } } }).webp().toBuffer();
const unusedHash = fingerprint(unused);

const t = (text) => ({ type: 'text', text });
const page = (title, ...children) => ({ title, body: { type: 'root', children: children.length ? children : [{ type: 'p', children: [t(title)] }] } });
const education = page('Education and Learning', { type: 'p', children: [t('Published words.')] });
const withPicture = page('With a picture', { type: 'p', children: [{ type: 'img', url: `/assets/uploads/cms/${hash}.webp`, alt: 'A picture', caption: null, children: [t('')] }] });
const when = Timestamp.fromMillis(1795000000000);

await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const put = (p, data) => setDoc(doc(db, ...p.split('/')), data);
  // private things the publish step must never read
  await put('editors/owner.one@example.org', { name: 'Owner One', role: 'owner', sites: ['zh', 'hek'] });
  await put('activity/zh.page.education.3', { action: 'save', by: 'editor@example.org', device: 'Chrome on Windows', zone: 'Asia/Kolkata', at: when });
  // what has been published
  await put('sites/zh/state/publish', { seq: 5, doc: 'page.education', by: 'owner.two@example.org', at: when });
  const meta = (extra) => ({ kind: 'page', title: 'x', rev: 1, publishedRev: 1, deleted: false, hasDraft: false, pendingRev: 0, by: 'editor@example.org', at: when, publishedBy: 'owner.two@example.org', ...extra });
  await put('sites/zh/docs/page.education', meta({ rev: 3, publishedRev: 2, hasDraft: true, pendingBy: 'editor@example.org' }));
  await put('sites/zh/docs/page.education/content/published', { json: JSON.stringify(education), rev: 2, by: 'owner.two@example.org', at: when });
  await put('sites/zh/docs/page.education/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 3, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.with-picture', meta({}));
  await put('sites/zh/docs/page.with-picture/content/published', { json: JSON.stringify(withPicture), rev: 1, by: 'owner.two@example.org', at: when });
  await put(`sites/zh/media/${hash}`, { bytes: Bytes.fromUint8Array(picture), type: 'image/webp', name: 'family-holiday.webp', by: 'editor@example.org', at: when });
  await put(`sites/zh/media/${unusedHash}`, { bytes: Bytes.fromUint8Array(unused), type: 'image/webp', name: 'not-used.webp', by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.old-page', meta({ publishedRev: 4, deleted: true }));
  await put('sites/zh/docs/page.old-page/content/published', { json: JSON.stringify(page('Old')), rev: 3, by: 'owner.two@example.org', at: when });
  await put('sites/zh/docs/page.same', meta({}));
  await put('sites/zh/docs/page.same/content/published', { json: JSON.stringify(page('Already on the site')), rev: 1, by: 'owner.two@example.org', at: when });
  await put('sites/zh/docs/page.never', meta({ publishedRev: 0, hasDraft: true }));
  await put('sites/zh/docs/page.never/content/draft', { json: JSON.stringify(page('SECRET DRAFT')), rev: 1, by: 'editor@example.org', at: when });
  await put('sites/zh/docs/page.broken', meta({}));
  await put('sites/zh/docs/page.broken/content/published', { json: '{not json', rev: 1, by: 'owner.two@example.org', at: when });
  // the other site's documents stay out of this site's file
  await put('sites/hek/state/publish', { seq: 9, doc: 'page.index', by: 'owner.two@example.org', at: when });
  await put('sites/hek/docs/page.index', { ...meta({}), kind: 'hek' });
  await put('sites/hek/docs/page.index/content/published', { json: JSON.stringify({ text: {} }), rev: 1, by: 'owner.two@example.org', at: when });
});

// a site folder as the publish step finds it in the repository
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-fetch-'));
fs.mkdirSync(path.join(work, 'content', 'pages'), { recursive: true });
fs.writeFileSync(path.join(work, 'content', 'pages', 'old-page.mdx'), ['---', 'title: Old', '---', '', 'Old page.', ''].join(String.fromCharCode(10)));
const manifestFile = path.join(work, 'content', '.cms-manifest.json');
const writeManifest = (m) => fs.writeFileSync(manifestFile, JSON.stringify(m));
writeManifest({ project: PROJECT, seq: 4, docs: { 'page.same': 1 } });
const outputs = path.join(work, 'github-output.txt');
const fixture = path.join(work, 'published.json');

const fetchScript = path.join(repo, 'cms', 'pipeline', 'fetch.mjs');
const fetchRun = (...extra) => {
  fs.writeFileSync(outputs, '');
  return spawnSync(process.execPath, [fetchScript, '--root', work, ...extra], {
    encoding: 'utf8',
    env: { ...process.env, CMS_FIREBASE_PROJECT: PROJECT, GITHUB_OUTPUT: outputs, CMS_ACCESS_TOKEN: '' },
  });
};
const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
const publishRun = () => spawnSync(`"${tsx}"`, [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--from', `"${fixture}"`], { cwd: work, encoding: 'utf8', shell: true });
const has = (rel) => fs.existsSync(path.join(work, rel));

// ---- 1. something new has been published
const first = fetchRun('--out', fixture);
check(first.status === 0, `the fetch succeeds (${first.stderr.trim()})`);
const text = fs.existsSync(fixture) ? fs.readFileSync(fixture, 'utf8') : '{}';
const got = JSON.parse(text);
check(got.project === PROJECT && got.seq === 5, 'it records which database and which publish it read');
const ids = (got.docs || []).map((d) => d.id).sort();
check(JSON.stringify(ids) === JSON.stringify(['page.broken', 'page.education', 'page.old-page', 'page.with-picture']), `it reads only documents with a newer published version (${ids.join(', ')})`);
const byId = Object.fromEntries((got.docs || []).map((d) => [d.id, d]));
check(byId['page.education'] && JSON.stringify(byId['page.education'].data) === JSON.stringify(education) && byId['page.education'].publishedRev === 2, 'it reads the published copy, not the draft');
check(byId['page.old-page'] && byId['page.old-page'].deleted === true && byId['page.old-page'].data === null, 'for a removed page it reads only that it was removed');
check(byId['page.broken'] && byId['page.broken'].unreadable === true, 'a published copy that cannot be read is marked, so the publish step refuses it');
check(JSON.stringify(Object.keys(got.media || {})) === JSON.stringify([hash]) && got.media[hash].base64 === picture.toString('base64'), 'it reads only the pictures the published pages show');
check(!text.includes('@example.org') && !text.includes('SECRET') && !text.includes('family-holiday') && !text.includes('Chrome on Windows'), 'nothing private is read: no addresses, drafts, file names or devices');
check(fs.readFileSync(outputs, 'utf8').includes('changed=true'), 'it tells the workflow there is something to publish');

// ---- 2. the publish step works from that file
const applied = publishRun();
check(applied.status === 2, `the publish step marks the unreadable document as refused (exit ${applied.status})`);
check(has('content/pages/education.mdx') && fs.readFileSync(path.join(work, 'content', 'pages', 'education.mdx'), 'utf8').includes('Published words.'), 'the published page is written');
check(has('content/pages/with-picture.mdx') && has(`public/assets/uploads/cms/${hash}.webp`), 'the page with a picture is written, and its picture saved');
check(!has('content/pages/old-page.mdx') && has('content/.removed/pages/old-page.mdx'), 'the removed page is taken off the site and kept');
check(!has('content/pages/broken.mdx') && !has('content/pages/same.mdx') && !has('content/pages/never.mdx'), 'nothing else is written');
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
check(manifest.project === PROJECT && manifest.seq === 5 && manifest.docs['page.education'] === 2 && !('page.broken' in manifest.docs), 'the record of what was applied is updated, leaving the refused document to be tried again');

// ---- 3. nothing new
fs.rmSync(fixture);
const quiet = fetchRun('--out', fixture);
check(quiet.status === 0 && /Nothing has been published/.test(quiet.stdout) && !fs.existsSync(fixture), 'with nothing new it reads one document and writes nothing');
check(fs.readFileSync(outputs, 'utf8').includes('changed=false'), 'and tells the workflow there is nothing to do');
const checked = fetchRun('--check');
check(checked.status === 0 && /can be read/.test(checked.stdout) && fs.readFileSync(outputs, 'utf8') === '', 'the access check reports, and sets nothing');

// ---- 4. the record belongs to another database: everything published is read again, pictures already saved are not
writeManifest({ project: 'another-project', seq: 5, docs: { 'page.education': 2, 'page.same': 1 } });
const again = fetchRun('--out', fixture);
const all = JSON.parse(fs.existsSync(fixture) ? fs.readFileSync(fixture, 'utf8') : '{}');
check(again.status === 0 && (all.docs || []).length === 5, `after a move to another database, every published document is read again (${(all.docs || []).length})`);
check(JSON.stringify(all.media) === '{}', 'pictures already on the site are not read again');

// ---- 5. the other site
writeManifest({ project: PROJECT, seq: 0, docs: {} });
fs.mkdirSync(path.join(work, 'cms-content'), { recursive: true });
const hek = fetchRun('--site', 'hek', '--out', fixture);
const hekGot = JSON.parse(fs.readFileSync(fixture, 'utf8'));
check(hek.status === 0 && hekGot.seq === 9 && hekGot.docs.length === 1 && hekGot.docs[0].id === 'page.index' && hekGot.docs[0].kind === 'hek', 'each site reads only its own documents');

// ---- 6. it refuses to run without what it needs
const noProject = spawnSync(process.execPath, [fetchScript, '--out', fixture], { encoding: 'utf8', env: { ...process.env, CMS_FIREBASE_PROJECT: 'Bad Project/../x' } });
check(noProject.status === 1, 'a malformed project id is refused');
const remote = spawnSync(process.execPath, [fetchScript, '--out', fixture], { encoding: 'utf8', env: { ...process.env, CMS_FIREBASE_PROJECT: PROJECT, FIRESTORE_EMULATOR_HOST: 'example.org:8080' } });
check(remote.status === 1, 'an emulator address that is not on this computer is refused');

await env.cleanup();
fs.rmSync(work, { recursive: true, force: true });
console.log(failures ? `\nfetch: ${failures} FAILED, ${passed} passed` : `fetch: ALL ${passed} PASSED`);
process.exit(failures ? 1 : 0);
