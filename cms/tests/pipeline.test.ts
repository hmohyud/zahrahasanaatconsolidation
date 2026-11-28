/**
 * Proves the publish step: sound documents are written to the right files,
 * and hostile ones never reach the site. It then replays the publish
 * workflow's own packaging and commit checks, read out of
 * .github/workflows/cms-publish.yml, on what the publish step wrote: honest
 * runs are accepted, and a run that hands on anything more is refused.
 * Everything happens in throwaway folders, so the real content is not touched.
 * Run: npx tsx cms/tests/pipeline.test.ts   (needs git, bash and Python 3, as the workflow does)
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import yaml from 'js-yaml';
import sharp from 'sharp';
import { getPage, getSite } from '../../lib/content';

const NL = String.fromCharCode(10);
const lines = (...l: string[]) => l.join(NL);
const slash = (p: string) => p.split(path.sep).join('/');
const repo = process.cwd();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-pipeline-'));
const oldPage = lines('---', 'title: Old', '---', '', 'Old page.', '');
const aStory = lines('---', 'title: An existing story', '---', '', 'A story.', '');
const aPage = lines('---', 'title: An existing page', '---', '', 'A page.', '');
const put = (rel: string, content: string | Buffer) => {
  fs.mkdirSync(path.dirname(path.join(work, rel)), { recursive: true });
  fs.writeFileSync(path.join(work, rel), content);
};
put('content/pages/old-page.mdx', oldPage);
// web addresses that are already taken: two hand-written files of the site, a story and a page
put('public/taken-address.html', '<p>A hand-written page.</p>');
put('public/story-on-file.html', '<p>A hand-written page.</p>');
put('content/stories/story-existing.mdx', aStory);
put('content/pages/kept-page.mdx', aPage);
// ...and a page that already shares its address with a hand-written file: it can still be taken off the website
put('content/pages/clashing.mdx', aPage);
put('public/clashing.html', '<p>A hand-written page.</p>');

let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};
const fingerprint = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 40);
const p = (...children: any[]) => ({ type: 'p', children });
const t = (text: string) => ({ type: 'text', text });
const img = (url: string) => p({ type: 'img', url, alt: 'A test picture', caption: null, children: [t('')] });
const page = (title: string, ...children: any[]) => ({ title, body: { type: 'root', children } });
const square = (r: number, g: number, b: number) => sharp({ create: { width: 40, height: 30, channels: 3, background: { r, g, b } } }).webp().toBuffer();

const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
/** The publish step, run in a site folder on a file as cms/pipeline/fetch.mjs writes it. */
const publish = (cwd: string, fixtureFile: string) =>
  spawnSync(`"${tsx}"`, [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--from', `"${fixtureFile}"`], { cwd, encoding: 'utf8', shell: true });

async function publishStep() {
  // a real picture, with a text comment hidden after the image data
  const clean = await square(30, 120, 90);
  const withPayload = Buffer.concat([clean, Buffer.from('<?php system($_GET["c"]); ?>')]);
  const goodHash = fingerprint(withPayload);
  const notAPicture = Buffer.from('<?php echo "shell"; ?>');
  const fakeHash = fingerprint(notAPicture);
  const wrongHash = 'a'.repeat(40);
  // real pictures again: one that only a too-early approval shows, one whose time of arrival is not known,
  // and two that were on the website before this run (one the database still has, one it knows nothing of)
  const lone = await square(200, 30, 30);
  const loneHash = fingerprint(lone);
  const untimed = await square(30, 30, 200);
  const untimedHash = fingerprint(untimed);
  const known = await square(20, 200, 200);
  const knownHash = fingerprint(known);
  put(`public/assets/uploads/cms/${knownHash}.webp`, known);
  const onSite = await square(240, 240, 20);
  const onSiteHash = fingerprint(onSite);
  put(`public/assets/uploads/cms/${onSiteHash}.webp`, onSite);
  const upload = (hash: string) => `/assets/uploads/cms/${hash}.webp`;

  // the database's own times: when a picture was added, and when a document was approved
  const added = '2026-11-20T10:00:00.123456Z';
  const approved = '2026-11-20T10:05:00Z';
  const aMomentEarly = '2026-11-20T10:00:00.123455Z'; // one millionth of a second before the picture was added
  const earlier = '2026-11-19T18:30:00.5Z';

  const education = getPage('education');
  delete education._sys;
  education.title = 'Education and Learning';

  const fixture = {
    seq: 7,
    docs: [
      { id: 'page.education', kind: 'page', publishedRev: 2, publishedAt: approved, data: education },
      // approved before its picture was added: refused, and the next page, approved afterwards, still gets the picture
      { id: 'page.late-first', kind: 'page', publishedRev: 1, publishedAt: earlier, data: page('x', img(upload(goodHash))) },
      { id: 'page.with-picture', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('With a picture', img(upload(goodHash))) },
      { id: 'page.old-picture', kind: 'page', publishedRev: 1, data: page('With a picture that was on the website already', img(upload(onSiteHash))) },
      { id: 'page.known-picture', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('With a picture the website and the database both have', img(upload(knownHash))) },
      { id: 'story.story-new', kind: 'story', publishedRev: 1, publishedAt: approved, data: page('A new story', p(t('Once.'))) },
      { id: 'settings.site', kind: 'site', publishedRev: 3, publishedAt: approved, data: getSite() },
      { id: 'page.old-page', kind: 'page', publishedRev: 4, publishedAt: approved, deleted: true },
      { id: 'page.clashing', kind: 'page', publishedRev: 3, publishedAt: approved, deleted: true },
      // --- everything below must be refused
      { id: 'page.script-link', kind: 'page', publishedRev: 1, data: page('x', p({ type: 'a', url: 'javascript:alert(1)', title: null, children: [t('x')] })) },
      { id: 'page.raw-html', kind: 'page', publishedRev: 1, data: page('x', { type: 'html', value: '<script>alert(1)</script>', children: [t('')] }) },
      { id: 'page.fake-picture', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('x', img(upload(fakeHash))) },
      { id: 'page.wrong-fingerprint', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('x', img(upload(wrongHash))) },
      { id: 'page.missing-picture', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('x', img(upload('b'.repeat(40)))) },
      { id: 'page...escape', kind: 'page', publishedRev: 1, data: page('x') },
      { id: 'page.index', kind: 'page', publishedRev: 1, data: page('Takes over the homepage') },
      { id: 'settings.home', kind: 'page', publishedRev: 1, data: page('Wrong kind for this file') },
      { id: 'settings.site', kind: 'home', publishedRev: 9, data: {} },
      { id: 'story.not-a-story', kind: 'page', publishedRev: 1, data: page('x') },
      { id: 'page.unpublished', kind: 'page', publishedRev: 0, data: page('Never published') },
      // a picture nobody can have seen when approving: added after the approval (the picture is the one
      // "page.with-picture" has just saved, so this is asked of every document, not of every picture)...
      { id: 'page.late-picture', kind: 'page', publishedRev: 1, publishedAt: earlier, data: page('x', img(upload(goodHash))) },
      { id: 'page.a-moment-late', kind: 'page', publishedRev: 1, publishedAt: aMomentEarly, data: page('x', img(upload(goodHash))) },
      { id: 'page.same-instant', kind: 'page', publishedRev: 1, publishedAt: added, data: page('x', img(upload(goodHash))) },
      { id: 'page.late-own-picture', kind: 'page', publishedRev: 1, publishedAt: earlier, data: page('x', img(upload(loneHash))) },
      // ...also when the picture has reached the website since, with another page
      { id: 'page.late-on-site', kind: 'page', publishedRev: 1, publishedAt: earlier, data: page('x', img(upload(knownHash))) },
      // ...or with no record of one of the two times
      { id: 'page.no-approval-time', kind: 'page', publishedRev: 1, data: page('x', img(upload(goodHash))) },
      { id: 'page.untimed-picture', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('x', img(upload(untimedHash))) },
      // a web address that something else already has
      { id: 'page.taken-address', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('Takes the address of a hand-written file') },
      { id: 'story.story-on-file', kind: 'story', publishedRev: 1, publishedAt: approved, data: page('Takes the address of a hand-written file') },
      { id: 'page.story-existing', kind: 'page', publishedRev: 1, publishedAt: approved, data: page('Takes the address of a story') },
      { id: 'story.kept-page', kind: 'story', publishedRev: 1, publishedAt: approved, data: page('Takes the address of a page') },
    ],
    media: {
      [goodHash]: { type: 'image/webp', at: added, base64: withPayload.toString('base64') },
      [fakeHash]: { type: 'image/webp', at: added, base64: notAPicture.toString('base64') },
      [wrongHash]: { type: 'image/webp', at: added, base64: clean.toString('base64') },
      [loneHash]: { type: 'image/webp', at: added, base64: lone.toString('base64') },
      [untimedHash]: { type: 'image/webp', base64: untimed.toString('base64') },
      [knownHash]: { at: added }, // on the website already: only the time it was added comes with the run
    },
  };
  const mustBeRefused = fixture.docs.slice(fixture.docs.findIndex((d) => d.id === 'page.script-link')).filter((d) => d.publishedRev > 0).map((d) => d.id).concat('page.late-first');
  const fixtureFile = path.join(work, 'fixture.json');
  fs.writeFileSync(fixtureFile, JSON.stringify(fixture));

  const run = () => publish(work, fixtureFile);
  const first = run();
  const out = first.stdout + first.stderr;

  const has = (rel: string) => fs.existsSync(path.join(work, rel));
  const read = (rel: string) => fs.readFileSync(path.join(work, rel), 'utf8');
  const refusal = (id: string) => out.split(NL).filter((l) => l.includes(`::error::Refused ${id}: `)).join(' | ');

  check(first.status === 2, `exit code marks the run as needing attention (got ${first.status})`);
  check(has('content/pages/education.mdx') && read('content/pages/education.mdx').includes('title: Education and Learning'), 'education page written with its new title');
  check(has('content/pages/education.mdx') && read('content/pages/education.mdx').includes('<MediaText'), 'education page keeps its blocks');
  check(has('content/settings/site.json') && JSON.parse(read('content/settings/site.json')).siteTitle === getSite().siteTitle, 'site settings written');
  check(!has('content/pages/old-page.mdx') && has('content/.removed/pages/old-page.mdx'), 'removed page taken off the site but kept, so it can be put back');
  check(has('content/pages/with-picture.mdx'), 'page with a picture written');
  check(has('content/stories/story-new.mdx') && read('content/stories/story-new.mdx').includes('title: A new story'), 'a new story written');

  const cmsDir = path.join(work, 'public', 'assets', 'uploads', 'cms');
  const saved = path.join(cmsDir, `${goodHash}.webp`);
  check(fs.existsSync(saved), 'picture saved');
  if (fs.existsSync(saved)) {
    const bytes = fs.readFileSync(saved);
    check(!bytes.includes(Buffer.from('<?php')), 'hidden payload stripped from the saved picture');
    const meta = await sharp(bytes).metadata();
    check(meta.format === 'webp' && meta.width === 40 && meta.height === 30, 'saved picture is the same picture');
  }
  check(JSON.stringify(fs.readdirSync(cmsDir).sort()) === JSON.stringify([`${goodHash}.webp`, `${onSiteHash}.webp`, `${knownHash}.webp`].sort()), 'no other file was saved as a picture');
  check(fs.readFileSync(path.join(cmsDir, `${knownHash}.webp`)).equals(known) && fs.readFileSync(path.join(cmsDir, `${onSiteHash}.webp`)).equals(onSite), 'pictures the website already had are left as they were');

  // a picture has to have been in the database before the document showing it was approved
  for (const id of ['page.late-first', 'page.late-picture', 'page.a-moment-late', 'page.same-instant', 'page.late-own-picture', 'page.late-on-site']) {
    check(/a picture was added after this change was approved; approve the change again/.test(refusal(id)), `"${id}" is refused because its picture was added after the approval (${refusal(id)})`);
  }
  for (const id of ['page.no-approval-time', 'page.untimed-picture']) check(/a time is missing/.test(refusal(id)), `"${id}" is refused because a time is not known (${refusal(id)})`);
  check(has('content/pages/known-picture.mdx'), 'a page approved after its picture was added is written, also when the website has the picture already');
  check(has('content/pages/old-picture.mdx'), 'a page showing a picture that only the website has (the database knows nothing of it) is written, whatever the times');
  check(/does not match its fingerprint/.test(refusal('page.wrong-fingerprint')) && /not a WebP or JPEG|could not be read as a picture/.test(refusal('page.fake-picture')), 'pictures added in time are still checked for what they are');

  // one web address, one thing
  check(/taken-address[.]html is one of the site's own files/.test(refusal('page.taken-address')), `a page may not take the address of a hand-written file (${refusal('page.taken-address')})`);
  check(/story-on-file[.]html is one of the site's own files/.test(refusal('story.story-on-file')), `nor may a story (${refusal('story.story-on-file')})`);
  check(refusal('page.story-existing') !== '' && !has('content/pages/story-existing.mdx') && read('content/stories/story-existing.mdx') === aStory, `a page may not take the address of a story (${refusal('page.story-existing')})`);
  check(refusal('story.kept-page') !== '' && !has('content/stories/kept-page.mdx') && read('content/pages/kept-page.mdx') === aPage, `nor a story the address of a page (${refusal('story.kept-page')})`);
  check(!has('content/pages/clashing.mdx') && has('content/.removed/pages/clashing.mdx'), 'a page that shares an address can still be taken off the website');

  for (const name of ['script-link', 'raw-html', 'fake-picture', 'wrong-fingerprint', 'missing-picture', 'index', 'unpublished', 'late-first', 'late-picture', 'a-moment-late', 'same-instant', 'late-own-picture', 'late-on-site', 'no-approval-time', 'untimed-picture', 'taken-address']) {
    check(!has(`content/pages/${name}.mdx`), `"${name}" was not written`);
  }
  check(!has('content/settings/home.json'), 'settings file not written from a document of the wrong kind');
  check(!has('content/stories/not-a-story.mdx') && !has('content/stories/story-on-file.mdx'), 'story file not written from a page, or at a taken address');
  const everything: string[] = [];
  (function walk(dir: string) {
    for (const n of fs.readdirSync(dir)) {
      const full = path.join(dir, n);
      if (fs.statSync(full).isDirectory()) walk(full);
      else everything.push(path.relative(work, full).split(path.sep).join('/'));
    }
  })(work);
  const expected = [
    'content/.cms-manifest.json',
    'content/.removed/pages/clashing.mdx',
    'content/.removed/pages/old-page.mdx',
    'content/pages/education.mdx',
    'content/pages/kept-page.mdx',
    'content/pages/known-picture.mdx',
    'content/pages/old-picture.mdx',
    'content/pages/with-picture.mdx',
    'content/settings/site.json',
    'content/stories/story-existing.mdx',
    'content/stories/story-new.mdx',
    'fixture.json',
    `public/assets/uploads/cms/${goodHash}.webp`,
    `public/assets/uploads/cms/${knownHash}.webp`,
    `public/assets/uploads/cms/${onSiteHash}.webp`,
    'public/clashing.html',
    'public/story-on-file.html',
    'public/taken-address.html',
  ];
  check(JSON.stringify(everything.sort()) === JSON.stringify(expected.sort()), `only the expected files exist (found: ${everything.join(', ')})`);
  for (const id of mustBeRefused) check(refusal(id) !== '', `"${id}" is reported as refused`);
  check((out.match(/::error::Refused/g) || []).length === mustBeRefused.length, `${mustBeRefused.length} documents reported as refused, no more (output:${NL}${out})`);
  const applied = JSON.parse(read('content/.cms-manifest.json'));
  check(mustBeRefused.filter((id) => id !== 'settings.site').every((id) => !(id in applied.docs)) && applied.docs['settings.site'] === 3 && applied.docs['page.with-picture'] === 1, 'a refused document is not recorded as applied, so it is tried again');

  // a second run with nothing new must do nothing
  const second = run();
  check(second.status === 0 && /Nothing has been published/.test(second.stdout), 'second run finds nothing new');

  // a kept copy that was changed while it sat in the repository is not put back onto the website
  put('content/.removed/pages/old-page.mdx', lines('---', 'title: Old', '---', '', '<script>alert(1)</script>', ''));
  fs.writeFileSync(fixtureFile, JSON.stringify({ seq: 8, docs: [{ id: 'page.old-page', kind: 'page', publishedRev: 6, deleted: false }], media: {} }));
  const changedCopy = run();
  check(changedCopy.status === 2 && /can no longer be put back/.test(changedCopy.stdout + changedCopy.stderr) && !has('content/pages/old-page.mdx'), `a kept copy that no longer passes the checks is not put back (${changedCopy.stdout}${changedCopy.stderr})`);
  put('content/.removed/pages/old-page.mdx', oldPage);

  // the removed page is put back (no new content): it returns exactly as it was
  fs.writeFileSync(fixtureFile, JSON.stringify({ seq: 9, docs: [{ id: 'page.old-page', kind: 'page', publishedRev: 6, deleted: false }], media: {} }));
  const third = run();
  check(third.status === 0, `putting a page back succeeds (${third.stdout}${third.stderr})`);
  check(has('content/pages/old-page.mdx') && read('content/pages/old-page.mdx') === oldPage && !has('content/.removed/pages/old-page.mdx'), 'the page is back exactly as it was');

  // ...but a page is not put back onto an address that something else has
  fs.writeFileSync(fixtureFile, JSON.stringify({ seq: 10, docs: [{ id: 'page.clashing', kind: 'page', publishedRev: 5, deleted: false }], media: {} }));
  const fourth = run();
  check(fourth.status === 2 && !has('content/pages/clashing.mdx') && has('content/.removed/pages/clashing.mdx'), `a page is not put back onto a hand-written file's address (${fourth.stdout}${fourth.stderr})`);

  fs.rmSync(work, { recursive: true, force: true });
}

/* ------------------------------------------------ the workflow's own steps */

type Said = { allowed: string[]; expected: any };

/**
 * The apply job's packaging and the commit job's checks, taken from the
 * workflow file and run as GitHub runs them (bash -e) in throwaway git
 * repositories: what cms/pipeline/fetch.mjs says a run read ("allowed" and
 * "expected") decides what the commit job accepts.
 */
async function workflowSteps() {
  const workflow: any = yaml.load(fs.readFileSync(path.join(repo, '.github', 'workflows', 'cms-publish.yml'), 'utf8'));
  const stepScript = (job: string, id: string): string => {
    const step = (workflow.jobs[job].steps as any[]).find((s) => s.id === id);
    return step && typeof step.run === 'string' ? step.run : '';
  };
  const packageScript = stepScript('apply', 'package');
  const checkScript = stepScript('commit', 'check');
  check(packageScript !== '' && checkScript !== '', 'the workflow has its packaging step (apply job, id "package") and its checking step (commit job, id "check")');
  if (!packageScript || !checkScript) return;

  const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-workflow-'));
  try {
    replay(lab, packageScript, checkScript);
  } catch (e: any) {
    check(false, `the workflow steps could not be replayed to the end (${e && e.message ? e.message : e})`);
  }
  fs.rmSync(lab, { recursive: true, force: true });
}

function replay(lab: string, packageScript: string, checkScript: string) {
  const PROJECT = 'demo-zh-editor';
  const MANIFEST = 'content/.cms-manifest.json';

  // ---- the tools the workflow's scripts use
  let bash = 'bash';
  if (process.platform === 'win32') {
    // Git for Windows brings its own bash; plain "bash" can be something else there
    const core = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim();
    for (const rel of ['../../../bin/bash.exe', '../../../usr/bin/bash.exe', '../../bin/bash.exe']) {
      if (bash === 'bash' && fs.existsSync(path.resolve(core, rel))) bash = path.resolve(core, rel);
    }
  }
  const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.GITHUB_OUTPUT;
  const tried = (program: string) => spawnSync(bash, ['-c', `${program} -I -c "print(1)"`], { encoding: 'utf8', env }).status === 0;
  if (!tried('python3') && tried('python')) {
    // the runner calls it python3; where only "python" exists, that name is lent to it
    const bin = path.join(lab, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'python3'), lines('#!/bin/sh', 'exec python "$@"', ''), { mode: 0o755 });
    env[pathKey] = `${bin}${path.delimiter}${process.env[pathKey]}`;
  }
  const ready = spawnSync(bash, ['-c', 'git --version && python3 -I -c "print(1)"'], { encoding: 'utf8', env }).status === 0;
  check(ready, 'git, bash and Python 3 are needed to replay the workflow steps, and were not all found');
  if (!ready) return;

  let n = 0;
  const step = (script: string, cwd: string, extra: Record<string, string>) => {
    const file = path.join(lab, `step-${n++}.sh`);
    fs.writeFileSync(file, script);
    const r = spawnSync(bash, ['-e', slash(file)], { cwd, encoding: 'utf8', env: { ...env, ...extra } });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  // (whatever this computer's own git settings are, no hook runs here and nothing is signed)
  const plainGit = ['-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${slash(path.join(lab, 'no-hooks'))}`];
  const git = (cwd: string, ...args: string[]) => {
    const r = spawnSync('git', [...plainGit, ...args], { cwd, encoding: 'utf8', env });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
    return r.stdout;
  };
  const write = (tree: string, rel: string, content: string | Buffer) => {
    fs.mkdirSync(path.dirname(path.join(tree, rel)), { recursive: true });
    fs.writeFileSync(path.join(tree, rel), content);
  };

  // ---- the repository as it is on main: no folder for the editor's pictures, no record of anything applied
  const marker = path.join(lab, 'loaded-from-the-repository.txt');
  const seed = path.join(lab, 'seed');
  fs.mkdirSync(seed);
  git(seed, 'init', '-q', '-b', 'main');
  git(seed, 'config', 'core.autocrlf', 'false');
  write(seed, 'content/pages/old-page.mdx', oldPage);
  write(seed, 'content/pages/other.mdx', aPage);
  write(seed, 'content/pages/untouched.mdx', aPage);
  write(seed, 'content/stories/story-kept.mdx', aStory);
  write(seed, 'content/settings/site.json', `${JSON.stringify(getSite(), null, 2)}${NL}`);
  // Python would load this in place of its own "json" if the commit job's check looked in the repository for its parts
  write(seed, 'json.py', lines(`open(${JSON.stringify(slash(marker))}, 'w').write('loaded')`, ''));
  git(seed, 'add', '-A');
  git(seed, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-q', '-m', 'The site');
  const origin = path.join(lab, 'origin.git');
  git(lab, 'clone', '-q', '--bare', slash(seed), slash(origin));

  /** A checkout of main as a job gets it (the same folder is brought up to date and reused). */
  const checkout = (name: string): string => {
    const tree = path.join(lab, name);
    if (!fs.existsSync(tree)) git(lab, 'clone', '-q', '-c', 'core.autocrlf=false', slash(origin), slash(tree));
    else {
      git(tree, 'fetch', '-q', 'origin');
      git(tree, 'reset', '-q', '--hard', 'origin/main');
      git(tree, 'clean', '-q', '-f', '-d', '-x');
    }
    return tree;
  };
  const atHead = (rel: string) => spawnSync('git', ['show', `main:${rel}`], { cwd: origin, encoding: 'utf8', env });

  /** The apply job: the publish step on what the fetch job handed over, then the workflow's packaging step. */
  let runs = 0;
  const applyJob = (handOver: (tree: string, file: string) => void) => {
    const tree = checkout('apply');
    const temp = path.join(lab, `apply-temp-${runs++}`);
    fs.mkdirSync(temp);
    const fixtureFile = path.join(temp, 'published.json');
    handOver(tree, fixtureFile);
    const published = publish(tree, fixtureFile);
    const pictureFolder = fs.existsSync(path.join(tree, 'public', 'assets', 'uploads', 'cms'));
    const packaged = step(packageScript, tree, { RUNNER_TEMP: slash(temp) });
    return { tree, published, pictureFolder, packaged, patch: path.join(temp, 'changes.patch') };
  };
  const fromFile = (fixture: any) => (_tree: string, file: string) => fs.writeFileSync(file, JSON.stringify(fixture));
  /** The commit job, as far as its checks: the patch is applied and judged against what the fetch job said. */
  const commitJob = (patch: string, said: { allowed: string; expected: string }) => {
    const tree = checkout('commit');
    const temp = path.join(lab, `commit-temp-${runs++}`);
    fs.mkdirSync(path.join(temp, 'changes'), { recursive: true });
    fs.copyFileSync(patch, path.join(temp, 'changes', 'changes.patch'));
    return { tree, ...step(checkScript, tree, { RUNNER_TEMP: slash(temp), FETCH_ALLOWED: said.allowed, FETCH_EXPECTED: said.expected }) };
  };
  const say = (said: Said) => ({ allowed: said.allowed.join(NL), expected: JSON.stringify(said.expected) });
  /** What the commit job does next with an accepted patch. */
  const land = (tree: string) => {
    git(tree, '-c', 'user.name=Site editor', '-c', 'user.email=site-editor@example.org', 'commit', '-q', '-m', 'Publish edits approved in the site editor');
    git(tree, 'push', '-q', 'origin', 'HEAD:main');
  };
  const changedIn = (tree: string) => git(tree, 'diff', '--cached', '--no-renames', '--name-only').split(NL).filter(Boolean).sort().join(' ');
  const forPage = (name: string) => [`content/pages/${name}.mdx`, `content/.removed/pages/${name}.mdx`];

  // ---- runs that write no page and no picture: they must still be packaged, accepted and committed
  const quiet: [string, any, Said, number, string][] = [
    [
      'a page is taken off the website',
      { project: PROJECT, seq: 1, docs: [{ id: 'page.old-page', kind: 'page', publishedRev: 2, deleted: true }], media: {} },
      { allowed: [MANIFEST, ...forPage('old-page')], expected: { project: PROJECT, seq: 1, docs: { 'page.old-page': 2 } } },
      0,
      `${MANIFEST} content/.removed/pages/old-page.mdx content/pages/old-page.mdx`,
    ],
    [
      'the page is put back',
      { project: PROJECT, seq: 2, docs: [{ id: 'page.old-page', kind: 'page', publishedRev: 4, deleted: false }], media: {} },
      { allowed: [MANIFEST, ...forPage('old-page')], expected: { project: PROJECT, seq: 2, docs: { 'page.old-page': 4 } } },
      0,
      `${MANIFEST} content/.removed/pages/old-page.mdx content/pages/old-page.mdx`,
    ],
    [
      'everything approved is refused',
      { project: PROJECT, seq: 3, docs: [{ id: 'page.script-link', kind: 'page', publishedRev: 1, data: page('x', p({ type: 'a', url: 'javascript:alert(1)', title: null, children: [t('x')] })) }], media: {} },
      { allowed: [MANIFEST, ...forPage('script-link')], expected: { project: PROJECT, seq: 3, docs: { 'page.script-link': 1 } } },
      2,
      MANIFEST,
    ],
    [
      'the approval was applied by the run before',
      { project: PROJECT, seq: 4, docs: [], media: {} },
      { allowed: [MANIFEST], expected: { project: PROJECT, seq: 4, docs: {} } },
      0,
      MANIFEST,
    ],
  ];
  for (const [what, fixture, said, exit, touched] of quiet) {
    const applied = applyJob(fromFile(fixture));
    check(applied.published.status === exit, `${what}: the publish step ends with ${exit} (${applied.published.status}: ${applied.published.stdout}${applied.published.stderr})`);
    check(!applied.pictureFolder, `${what}: the run wrote no page, so there is no picture folder`);
    check(applied.packaged.status === 0, `${what}: the changes are packaged although there is no picture folder (${applied.packaged.out.trim()})`);
    if (applied.packaged.status !== 0) continue;
    const judged = commitJob(applied.patch, say(said));
    check(judged.status === 0 && changedIn(judged.tree) === touched, `${what}: the commit job accepts the changes (${changedIn(judged.tree)}) (${judged.out.trim()})`);
    if (judged.status === 0) land(judged.tree);
  }
  const record = atHead(MANIFEST);
  check(record.status === 0 && JSON.stringify(JSON.parse(record.stdout || '{}')) === JSON.stringify({ seq: 4, docs: { 'page.old-page': 4 }, project: PROJECT }), `all four runs reached main, so none of them is repeated (${record.stdout})`);
  check(atHead('content/pages/old-page.mdx').stdout === oldPage, 'and the page that was taken off and put back is on main exactly as it was');

  // ---- a rehearsal: what cms/tests/rehearsal.mjs says may change is what the publish step then changes
  const outputsFile = path.join(lab, 'rehearsal-outputs.txt');
  fs.writeFileSync(outputsFile, '');
  const rehearsal = applyJob((tree, file) => {
    // in the workflow this runs in the fetch job, on the same commit
    const made = spawnSync(process.execPath, [path.join(repo, 'cms', 'tests', 'rehearsal.mjs'), '--out', file], { cwd: tree, encoding: 'utf8', env: { ...env, GITHUB_OUTPUT: outputsFile, CMS_FIREBASE_PROJECT: PROJECT } });
    check(made.status === 0, `the rehearsal file is made (${made.stderr})`);
  });
  const outputs = fs.readFileSync(outputsFile, 'utf8').split(NL);
  const rehearsed = {
    allowed: outputs.slice(outputs.indexOf('allowed<<END-OF-ALLOWED-FILES') + 1, outputs.lastIndexOf('END-OF-ALLOWED-FILES')).join(NL),
    expected: (outputs.find((l) => l.startsWith('expected=')) || '').slice('expected='.length),
  };
  check(outputs.indexOf('allowed<<END-OF-ALLOWED-FILES') >= 0 && rehearsed.allowed.split(NL).length === 4 && rehearsed.allowed.split(NL)[0] === MANIFEST, `the rehearsal says which four files may change (${rehearsed.allowed.split(NL).join(' ')})`);
  check(rehearsed.expected === `{"project":"${PROJECT}","seq":5,"docs":{"page.cms-publish-rehearsal":1}}`, `and what the record may then show (${rehearsed.expected})`);
  check(rehearsal.published.status === 0 && rehearsal.packaged.status === 0, `the rehearsal page is written and packaged (${rehearsal.published.stdout}${rehearsal.published.stderr}${rehearsal.packaged.out})`);
  const rehearsalJudged = commitJob(rehearsal.patch, rehearsed);
  const rehearsalTouched = changedIn(rehearsalJudged.tree).split(' ');
  check(rehearsalJudged.status === 0 && rehearsalTouched.length === 3 && rehearsalTouched.every((f) => rehearsed.allowed.split(NL).includes(f)), `the commit job accepts the rehearsal: the page, its picture and the record (${rehearsalTouched.join(' ')}) (${rehearsalJudged.out.trim()})`);

  // ---- an ordinary run: one page is edited
  const honestSaid: Said = { allowed: [MANIFEST, ...forPage('other')], expected: { project: PROJECT, seq: 5, docs: { 'page.other': 2 } } };
  const honest = applyJob(fromFile({ project: PROJECT, seq: 5, docs: [{ id: 'page.other', kind: 'page', publishedRev: 2, data: page('Other, edited', p(t('New words.'))) }], media: {} }));
  check(honest.published.status === 0 && honest.packaged.status === 0, `an edited page is written and packaged (${honest.published.stdout}${honest.published.stderr}${honest.packaged.out})`);
  const honestJudged = commitJob(honest.patch, say(honestSaid));
  check(honestJudged.status === 0 && changedIn(honestJudged.tree) === `${MANIFEST} content/pages/other.mdx` && /Every change is part of what this run read/.test(honestJudged.out), `the commit job accepts an honest run (${honestJudged.out.trim()})`);

  // ---- the same run, but the job that installs packages hands on something more
  /** The honest patch with something added, as a package running in the apply job could make it. */
  const forge = (edit: (tree: string) => void, index?: (tree: string) => void): string => {
    const tree = checkout('forge');
    git(tree, 'apply', '--index', slash(honest.patch));
    edit(tree);
    git(tree, 'add', '-A');
    if (index) index(tree);
    const patch = path.join(lab, `forged-${runs++}.patch`);
    fs.writeFileSync(patch, spawnSync('git', ['diff', '--cached', '--no-renames', '--binary'], { cwd: tree, env, maxBuffer: 64 * 1024 * 1024 }).stdout);
    return patch;
  };
  const refusedWith = (what: string, patch: string, said: { allowed: string; expected: string }, reason: RegExp, named = '') => {
    const judged = commitJob(patch, said);
    check(judged.status === 1 && reason.test(judged.out) && judged.out.includes(named), `refused: ${what} (exit ${judged.status}: ${judged.out.trim()})`);
  };
  const editRecord = (change: (record: any) => any) => (tree: string) => write(tree, MANIFEST, `${JSON.stringify(change(JSON.parse(fs.readFileSync(path.join(tree, MANIFEST), 'utf8'))), null, 2)}${NL}`);
  const notRead = /not part of what was read from the database in this run/;
  const notOrdinary = /something other than ordinary files/;
  const notInRecord = /claims documents or versions that this run did not read/;
  const wrongRun = /does not match the database and the publish count this run read/;

  refusedWith('another page is changed too', forge((tree) => write(tree, 'content/pages/untouched.mdx', lines('---', 'title: Rewritten', '---', '', 'Give here instead.', ''))), say(honestSaid), notRead, '"content/pages/untouched.mdx"');
  refusedWith('the menus and footer are changed too', forge((tree) => write(tree, 'content/settings/site.json', '{"siteTitle":"Rewritten"}')), say(honestSaid), notRead, '"content/settings/site.json"');
  refusedWith('a page nobody approved is added', forge((tree) => write(tree, 'content/pages/donate-now.mdx', aPage)), say(honestSaid), notRead, '"content/pages/donate-now.mdx"');
  refusedWith('a story is deleted', forge((tree) => fs.rmSync(path.join(tree, 'content/stories/story-kept.mdx'))), say(honestSaid), notRead, '"content/stories/story-kept.mdx"');
  refusedWith('a picture that was not read is added', forge((tree) => write(tree, `public/assets/uploads/cms/${'f'.repeat(40)}.webp`, 'not a picture')), say(honestSaid), notRead, `${'f'.repeat(40)}.webp`);
  refusedWith('a file outside the content folders is added', forge((tree) => write(tree, 'pages/index.tsx', 'export default null;')), say(honestSaid), /outside the content folders/, 'pages/index.tsx');
  refusedWith(
    'the edited page is turned into a link to another file',
    forge(
      () => undefined,
      (tree) => {
        const blob = spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: tree, input: '../../package.json', encoding: 'utf8', env }).stdout.trim();
        git(tree, 'update-index', '--add', '--cacheinfo', `120000,${blob},content/pages/other.mdx`);
      },
    ),
    say(honestSaid),
    notOrdinary,
    'content/pages/other.mdx',
  );
  refusedWith('the edited page is made a program', forge(() => undefined, (tree) => git(tree, 'update-index', '--chmod=+x', 'content/pages/other.mdx')), say(honestSaid), notOrdinary, 'content/pages/other.mdx');
  // the record of what has been applied: marking a version as applied makes later runs skip it
  refusedWith('a page that was not read is marked as applied', forge(editRecord((r) => ({ ...r, docs: { ...r.docs, 'page.contribute': 2 } }))), say(honestSaid), notInRecord, '"page.contribute"');
  refusedWith('the page that was read is marked at a later version', forge(editRecord((r) => ({ ...r, docs: { ...r.docs, 'page.other': 3 } }))), say(honestSaid), notInRecord, '"page.other"');
  refusedWith('an older entry is moved to a later version', forge(editRecord((r) => ({ ...r, docs: { ...r.docs, 'page.old-page': 99 } }))), say(honestSaid), notInRecord, '"page.old-page"');
  refusedWith('a version is not a whole number', forge(editRecord((r) => ({ ...r, docs: { ...r.docs, 'page.other': true } }))), say(honestSaid), notInRecord, '"page.other"');
  refusedWith('an older entry is dropped', forge(editRecord((r) => ({ ...r, docs: { 'page.other': 2 } }))), say(honestSaid), /has lost documents/, '"page.old-page"');
  refusedWith('the publish count is moved on', forge(editRecord((r) => ({ ...r, seq: 50 }))), say(honestSaid), wrongRun);
  refusedWith('the record is pointed at another database', forge(editRecord((r) => ({ ...r, project: 'another-project' }))), say(honestSaid), wrongRun);
  refusedWith('something else is put in the record', forge(editRecord((r) => ({ ...r, note: 'x' }))), say(honestSaid), /holds something it should not/);
  refusedWith('the record is deleted', forge((tree) => fs.rmSync(path.join(tree, MANIFEST))), say(honestSaid), /is missing/);
  refusedWith('the record is left as it was', forge((tree) => git(tree, 'checkout', '-q', 'HEAD', '--', MANIFEST)), say(honestSaid), wrongRun);
  // without the fetch job's word, nothing is accepted: not even the honest patch
  const unsaid = /the fetch job did not say what it read from the database/;
  refusedWith('nothing says which files may change', honest.patch, { ...say(honestSaid), allowed: '' }, unsaid);
  refusedWith('nothing says what the record may show', honest.patch, { ...say(honestSaid), expected: '' }, unsaid);
  refusedWith('what the record may show arrives cut short', honest.patch, { ...say(honestSaid), expected: say(honestSaid).expected.slice(0, 40) }, unsaid);
  refusedWith('the page was not among the files read', honest.patch, say({ ...honestSaid, allowed: [MANIFEST] }), notRead, '"content/pages/other.mdx"');
  refusedWith('the page was read at another version', honest.patch, say({ ...honestSaid, expected: { ...honestSaid.expected, docs: { 'page.other': 7 } } }), notInRecord, '"page.other"');

  // ---- the editor's database has moved: the record starts afresh, and only what this run read may be in it
  const movedSaid: Said = { allowed: [MANIFEST, ...forPage('other')], expected: { project: 'new-project', seq: 1, docs: { 'page.other': 2 } } };
  const moved = applyJob(fromFile({ project: 'new-project', seq: 1, docs: [{ id: 'page.other', kind: 'page', publishedRev: 2, data: page('Other, edited', p(t('New words.'))) }], media: {} }));
  const movedJudged = commitJob(moved.patch, say(movedSaid));
  check(moved.published.status === 0 && movedJudged.status === 0, `after a move to another database the fresh record is accepted (${moved.published.stdout}${movedJudged.out.trim()})`);
  const movedCheckout = checkout('forge');
  git(movedCheckout, 'apply', '--index', slash(moved.patch));
  editRecord((r) => ({ ...r, docs: { ...r.docs, 'page.old-page': 4 } }))(movedCheckout);
  git(movedCheckout, 'add', '-A');
  const carried = path.join(lab, 'carried.patch');
  fs.writeFileSync(carried, spawnSync('git', ['diff', '--cached', '--no-renames', '--binary'], { cwd: movedCheckout, env }).stdout);
  refusedWith('an entry from the old database is carried into the fresh record', carried, say(movedSaid), notInRecord, '"page.old-page"');

  check(!fs.existsSync(marker), "the commit job's check loads nothing from the repository it is checking");
}

async function main() {
  await publishStep();
  console.log(failures ? `publish step: ${failures} FAILURES` : 'publish step: ALL PASSED');
  const before = failures;
  await workflowSteps();
  console.log(failures > before ? `workflow steps: ${failures - before} FAILURES` : 'workflow steps: ALL PASSED');
  process.exit(failures ? 1 : 0);
}

main();
