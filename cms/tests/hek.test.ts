/**
 * Proves the Humrahe Khair path: changes made in the editor reach a copy of
 * the pages as intended, the hand-written pages themselves are never altered,
 * and hostile changes are refused. Uses the real pages from the folder next
 * to this project, read-only.   Run: npx tsx cms/tests/hek.test.ts
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { analyse, annotate, applyChanges, renderInline } from '../hek/core.mjs';
import { validateDoc } from '../shared/validate.mjs';

const repo = process.cwd();
const hek = path.join(repo, '..', 'humrahekhair');
let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};
const sha = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

if (!fs.existsSync(path.join(hek, 'atlas.html'))) {
  console.log('Humrahe Khair pages not found next to this project; nothing to test.');
  process.exit(0);
}
const before = { index: sha(path.join(hek, 'index.html')), atlas: sha(path.join(hek, 'atlas.html')) };

// ---- reading the pages
for (const file of ['index.html', 'atlas.html']) {
  const html = fs.readFileSync(path.join(hek, file), 'utf8');
  const pieces = analyse(html);
  check(pieces.length > 50, `${file}: editable pieces found (${pieces.length})`);
  check(new Set(pieces.map((p: any) => p.key)).size === pieces.length, `${file}: every piece has its own key`);
  check(pieces.every((p: any) => html[p.tag.start] === '<' && html[p.tag.end - 1] === '>'), `${file}: positions are exact`);
  check(applyChanges(html, {}).html === html, `${file}: no changes means the page comes out byte for byte the same`);
  check(analyse(annotate(html)).length === pieces.length, `${file}: the labelled copy has the same pieces`);
  check(!/<script[\s\S]*?data-cms/.test(annotate(html).replace(/<script\b[\s\S]*?<\/script>/g, (s: string) => (s.includes('data-cms') ? s : ''))), `${file}: nothing inside scripts is labelled`);
}

// ---- applying changes to the Atlas page
const atlas = fs.readFileSync(path.join(hek, 'atlas.html'), 'utf8');
const pieces: any[] = analyse(atlas);
const heading = pieces.find((p) => p.kind === 'text' && atlas.slice(p.start, p.end).includes('The Atlas Project'));
const mail = pieces.find((p) => p.kind === 'link' && p.href.startsWith('mailto:'));
const image = pieces.find((p) => p.kind === 'img');
const changes = {
  text: { [heading.key]: [{ t: 'text', v: 'The Atlas <Project> & "friends"' }, { t: 'br' }, { t: 'b', c: [{ t: 'text', v: 'bold' }] }, { t: 'a', href: 'https://example.org/x?a=1&b=2', c: [{ t: 'text', v: 'link' }] }] },
  links: { [mail.key]: 'mailto:hello@zahrahasanaat.org' },
  images: { [image.key]: { src: 'images/new-logo.webp', alt: 'New "logo"' } },
};
check(validateDoc('hek', changes).length === 0, `sound changes pass the check (${validateDoc('hek', changes).join('; ')})`);
const applied = applyChanges(atlas, { ...changes, text: { ...changes.text, 't-0000000000': [{ t: 'text', v: 'orphan' }] } });
check(applied.html.includes('The Atlas &lt;Project&gt; &amp; "friends"<br /><b>bold</b><a href="https://example.org/x?a=1&amp;b=2" target="_blank" rel="noopener">link</a>'), 'text is written out escaped, with its formatting');
check(applied.html.includes('href="mailto:hello@zahrahasanaat.org"') && !applied.html.includes(`href="${mail.href}"`), 'link changed');
check(applied.html.includes('src="images/new-logo.webp"') && applied.html.includes('alt="New &quot;logo&quot;"'), 'picture and its description changed');
check(applied.orphaned.length === 1 && applied.orphaned[0] === 't-0000000000', 'a change with nowhere to go is reported, not applied');
check(applied.applied.length === 3, 'three changes applied');
check(analyse(applied.html).length === pieces.length, 'the page still has the same structure afterwards');
check(renderInline([{ t: 'a', href: 'https://contribute.zahrahasanaat.org/?campaign=11530', c: [{ t: 'text', v: 'x' }] }]) === '<a href="https://contribute.zahrahasanaat.org/?campaign=11530">x</a>', 'contribution links are not forced into a new tab');

// ---- hostile changes
const key = heading.key;
const hostile: Record<string, any> = {
  'raw html as text node type': { text: { [key]: [{ t: 'html', v: '<script>alert(1)</script>' }] } },
  'script tag as formatting': { text: { [key]: [{ t: 'script', c: [{ t: 'text', v: 'alert(1)' }] }] } },
  'script link in text': { text: { [key]: [{ t: 'a', href: 'javascript:alert(1)', c: [{ t: 'text', v: 'x' }] }] } },
  'extra attribute on text': { text: { [key]: [{ t: 'text', v: 'x', onclick: 'alert(1)' }] } },
  'extra attribute on link': { text: { [key]: [{ t: 'a', href: 'a.html', onclick: 'alert(1)', c: [] }] } },
  'link inside link': { text: { [key]: [{ t: 'a', href: 'a.html', c: [{ t: 'a', href: 'b.html', c: [] }] }] } },
  'text that is not a list': { text: { [key]: '<img src=x onerror=alert(1)>' } },
  'script link on a button': { links: { [mail.key]: 'javascript:alert(1)' } },
  'data link on a button': { links: { [mail.key]: 'data:text/html,<script>alert(1)</script>' } },
  'picture from a script': { images: { [image.key]: { src: 'javascript:alert(1)' } } },
  'picture outside the site folder': { images: { [image.key]: { src: 'images/../../secret.png' } } },
  'php file as a picture': { images: { [image.key]: { src: 'images/shell.php' } } },
  'extra setting on a picture': { images: { [image.key]: { src: 'images/a.png', onerror: 'alert(1)' } } },
  'made-up key': { text: { '../../etc/passwd': [{ t: 'text', v: 'x' }] } },
  'key of the wrong kind': { links: { [key]: 'a.html' } },
  'unknown section': { scripts: { x: 1 } },
  'prototype key': JSON.parse('{"text":{"__proto__":[{"t":"text","v":"x"}]}}'),
};
for (const [name, doc] of Object.entries(hostile)) check(validateDoc('hek', doc).length > 0, `hostile change refused: ${name}`);
// text that merely looks like code is only ever text
const looksLikeCode = { text: { [key]: [{ t: 'text', v: '<script>alert(1)</script>' }] } };
check(validateDoc('hek', looksLikeCode).length === 0, 'text that looks like code is accepted as text');
check(applyChanges(atlas, looksLikeCode).html.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && !applyChanges(atlas, looksLikeCode).html.includes('<script>alert(1)'), 'and is written out as text, never as a tag');

// ---- the publish step and the build, end to end, in a throwaway copy
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-hek-'));
const copy = path.join(work, 'site');
fs.mkdirSync(copy);
for (const f of ['index.html', 'atlas.html']) fs.copyFileSync(path.join(hek, f), path.join(copy, f));
const fixture = path.join(work, 'fixture.json');
fs.writeFileSync(
  fixture,
  JSON.stringify({
    seq: 3,
    docs: [
      { id: 'page.atlas', kind: 'hek', publishedRev: 2, data: { text: changes.text, links: changes.links } },
      { id: 'page.index', kind: 'hek', publishedRev: 1, data: hostile['script link on a button'] },
      { id: 'page.other', kind: 'hek', publishedRev: 1, data: {} },
      { id: 'page.atlas', kind: 'page', publishedRev: 5, data: {} },
    ],
  }),
);
const bin = (name: string) => `"${path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name)}"`;
const pub = spawnSync(bin('tsx'), [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--site', 'hek', '--root', `"${copy}"`, '--from', `"${fixture}"`], { cwd: repo, encoding: 'utf8', shell: true });
check(fs.existsSync(path.join(copy, 'cms-content', 'page.atlas.json')), `published changes stored beside the pages (${pub.stdout}${pub.stderr})`);
check(!fs.existsSync(path.join(copy, 'cms-content', 'page.index.json')), 'hostile changes not stored');
check(!fs.existsSync(path.join(copy, 'cms-content', 'page.other.json')), 'a page that does not exist is not stored');
check((pub.stdout.match(/::error::Refused/g) || []).length === 3, 'three refusals reported');
const out = path.join(work, 'out');
const bake = spawnSync(process.execPath, [path.join(repo, 'cms', 'hek', 'bake.mjs'), copy, out], { encoding: 'utf8' });
check(bake.status === 0, `build succeeded (${bake.stdout}${bake.stderr})`);
check(fs.existsSync(path.join(out, 'atlas.html')) && fs.readFileSync(path.join(out, 'atlas.html'), 'utf8').includes('mailto:hello@zahrahasanaat.org'), 'built page carries the change');
check(sha(path.join(out, 'index.html')) === before.index, 'a page with no accepted changes is built unchanged');
check(!fs.existsSync(path.join(out, 'cms-content')), 'the stored changes are not part of the built site');
check(!fs.readFileSync(path.join(out, 'atlas.html'), 'utf8').includes('data-cms'), 'the built page has no editor labels in it');
check(sha(path.join(copy, 'atlas.html')) === before.atlas, 'the source page in the working copy was not altered');
fs.rmSync(work, { recursive: true, force: true });

// ---- the real pages were only read
check(sha(path.join(hek, 'index.html')) === before.index && sha(path.join(hek, 'atlas.html')) === before.atlas, 'the real Humrahe Khair pages are untouched');

console.log(failures ? `\n${failures} FAILURES` : 'Humrahe Khair: ALL PASSED');
process.exit(failures ? 1 : 0);
