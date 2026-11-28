/**
 * Proves the publish step: sound documents are written to the right files,
 * and hostile ones never reach the site. Runs in a throwaway folder, so the
 * real content is not touched.   Run: npx tsx cms/tests/pipeline.test.ts
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { getPage, getSite } from '../../lib/content';

const repo = process.cwd();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-pipeline-'));
fs.mkdirSync(path.join(work, 'content', 'pages'), { recursive: true });
fs.writeFileSync(path.join(work, 'content', 'pages', 'old-page.mdx'), '---\ntitle: Old\n---\n\nOld page.\n');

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

async function main() {
  // a real picture, with a text comment hidden after the image data
  const clean = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 30, g: 120, b: 90 } } }).webp().toBuffer();
  const withPayload = Buffer.concat([clean, Buffer.from('<?php system($_GET["c"]); ?>')]);
  const goodHash = fingerprint(withPayload);
  const notAPicture = Buffer.from('<?php echo "shell"; ?>');
  const fakeHash = fingerprint(notAPicture);
  const wrongHash = 'a'.repeat(40);

  const education = getPage('education');
  delete education._sys;
  education.title = 'Education and Learning';

  const fixture = {
    seq: 7,
    docs: [
      { id: 'page.education', kind: 'page', publishedRev: 2, data: education },
      { id: 'page.with-picture', kind: 'page', publishedRev: 1, data: page('With a picture', img(`/assets/uploads/cms/${goodHash}.webp`)) },
      { id: 'settings.site', kind: 'site', publishedRev: 3, data: getSite() },
      { id: 'page.old-page', kind: 'page', publishedRev: 4, deleted: true },
      // --- everything below must be refused
      { id: 'page.script-link', kind: 'page', publishedRev: 1, data: page('x', p({ type: 'a', url: 'javascript:alert(1)', title: null, children: [t('x')] })) },
      { id: 'page.raw-html', kind: 'page', publishedRev: 1, data: page('x', { type: 'html', value: '<script>alert(1)</script>', children: [t('')] }) },
      { id: 'page.fake-picture', kind: 'page', publishedRev: 1, data: page('x', img(`/assets/uploads/cms/${fakeHash}.webp`)) },
      { id: 'page.wrong-fingerprint', kind: 'page', publishedRev: 1, data: page('x', img(`/assets/uploads/cms/${wrongHash}.webp`)) },
      { id: 'page.missing-picture', kind: 'page', publishedRev: 1, data: page('x', img(`/assets/uploads/cms/${'b'.repeat(40)}.webp`)) },
      { id: 'page...escape', kind: 'page', publishedRev: 1, data: page('x') },
      { id: 'page.index', kind: 'page', publishedRev: 1, data: page('Takes over the homepage') },
      { id: 'settings.home', kind: 'page', publishedRev: 1, data: page('Wrong kind for this file') },
      { id: 'settings.site', kind: 'home', publishedRev: 9, data: {} },
      { id: 'story.not-a-story', kind: 'page', publishedRev: 1, data: page('x') },
      { id: 'page.unpublished', kind: 'page', publishedRev: 0, data: page('Never published') },
    ],
    media: {
      [goodHash]: { type: 'image/webp', base64: withPayload.toString('base64') },
      [fakeHash]: { type: 'image/webp', base64: notAPicture.toString('base64') },
      [wrongHash]: { type: 'image/webp', base64: clean.toString('base64') },
    },
  };
  const fixtureFile = path.join(work, 'fixture.json');
  fs.writeFileSync(fixtureFile, JSON.stringify(fixture));

  const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
  const run = () => spawnSync(`"${tsx}"`, [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--from', `"${fixtureFile}"`], { cwd: work, encoding: 'utf8', shell: true });
  const first = run();
  const out = first.stdout + first.stderr;

  const has = (rel: string) => fs.existsSync(path.join(work, rel));
  const read = (rel: string) => fs.readFileSync(path.join(work, rel), 'utf8');

  check(first.status === 2, `exit code marks the run as needing attention (got ${first.status})`);
  check(has('content/pages/education.mdx') && read('content/pages/education.mdx').includes('title: Education and Learning'), 'education page written with its new title');
  check(has('content/pages/education.mdx') && read('content/pages/education.mdx').includes('<MediaText'), 'education page keeps its blocks');
  check(has('content/settings/site.json') && JSON.parse(read('content/settings/site.json')).siteTitle === getSite().siteTitle, 'site settings written');
  check(!has('content/pages/old-page.mdx') && has('content/.removed/pages/old-page.mdx'), 'removed page taken off the site but kept, so it can be put back');
  check(has('content/pages/with-picture.mdx'), 'page with a picture written');

  const saved = path.join(work, 'public', 'assets', 'uploads', 'cms', `${goodHash}.webp`);
  check(fs.existsSync(saved), 'picture saved');
  if (fs.existsSync(saved)) {
    const bytes = fs.readFileSync(saved);
    check(!bytes.includes(Buffer.from('<?php')), 'hidden payload stripped from the saved picture');
    const meta = await sharp(bytes).metadata();
    check(meta.format === 'webp' && meta.width === 40 && meta.height === 30, 'saved picture is the same picture');
  }
  const cmsDir = path.join(work, 'public', 'assets', 'uploads', 'cms');
  check(fs.readdirSync(cmsDir).length === 1, 'no other file was saved as a picture');

  for (const name of ['script-link', 'raw-html', 'fake-picture', 'wrong-fingerprint', 'missing-picture', 'index', 'unpublished']) {
    check(!has(`content/pages/${name}.mdx`), `"${name}" was not written`);
  }
  check(!has('content/settings/home.json'), 'settings file not written from a document of the wrong kind');
  check(!has('content/stories/not-a-story.mdx'), 'story file not written from a page');
  const everything: string[] = [];
  (function walk(dir: string) {
    for (const n of fs.readdirSync(dir)) {
      const full = path.join(dir, n);
      if (fs.statSync(full).isDirectory()) walk(full);
      else everything.push(path.relative(work, full).split(path.sep).join('/'));
    }
  })(work);
  const expected = ['content/.cms-manifest.json', 'content/.removed/pages/old-page.mdx', 'content/pages/education.mdx', 'content/pages/with-picture.mdx', 'content/settings/site.json', 'fixture.json', `public/assets/uploads/cms/${goodHash}.webp`];
  check(JSON.stringify(everything.sort()) === JSON.stringify(expected.sort()), `only the expected files exist (found: ${everything.join(', ')})`);
  check((out.match(/::error::Refused/g) || []).length === 10, `ten documents reported as refused (output:\n${out})`);

  // a second run with nothing new must do nothing
  const second = run();
  check(second.status === 0 && /Nothing has been published/.test(second.stdout), 'second run finds nothing new');

  // the removed page is put back (no new content): it returns exactly as it was
  fs.writeFileSync(fixtureFile, JSON.stringify({ seq: 8, docs: [{ id: 'page.old-page', kind: 'page', publishedRev: 6, deleted: false }], media: {} }));
  const third = run();
  check(third.status === 0, `putting a page back succeeds (${third.stdout}${third.stderr})`);
  const original = ['---', 'title: Old', '---', '', 'Old page.', ''].join('\n');
  check(has('content/pages/old-page.mdx') && read('content/pages/old-page.mdx') === original && !has('content/.removed/pages/old-page.mdx'), 'the page is back exactly as it was');

  fs.rmSync(work, { recursive: true, force: true });
  console.log(failures ? `\n${failures} FAILURES` : 'publish step: ALL PASSED');
  process.exit(failures ? 1 : 0);
}

main();
