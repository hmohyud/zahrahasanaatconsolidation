/**
 * Proves the editor's safety net against the real site:
 *   1. every existing page, story and settings file passes the validator;
 *   2. every page and story survives stored -> editor -> stored unchanged,
 *      and is written back out as exactly the same .mdx text;
 *   3. a set of hostile documents is refused.
 * Run: npx tsx cms/tests/content.test.mjs
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import * as tmdx from '@tinacms/mdx';
import { bodyField } from '../../tina/templates.ts';
import { validateDoc, slugProblem } from '../shared/validate.mjs';
import { storedToEditor, editorToStored } from '../shared/convert.mjs';
import { urlProblem } from '../shared/urls.mjs';
import { readBackProblems, render } from '../pipeline/format.ts';

const parse = (mdx) => tmdx.parseMDX(mdx, bodyField, (u) => u);
const write = (ast) => tmdx.serializeMDX(ast, bodyField, (u) => u);
const sortKeys = (k, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x;
const canon = (v) => JSON.stringify(v, sortKeys);
let failures = 0;
const fail = (msg) => {
  failures++;
  if (failures <= 25) console.log('  FAIL', msg);
};

// ---- 1 + 2: the real content
let docs = 0;
let rewritten = 0;
for (const [dir, kind] of [
  ['content/pages', 'page'],
  ['content/stories', 'story'],
]) {
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.mdx'))) {
    docs++;
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const { data, content } = matter(raw);
    const ast = parse(content);
    const errors = validateDoc(kind, { ...data, body: ast });
    if (errors.length) fail(`${file} does not validate: ${errors.slice(0, 3).join(' | ')}`);
    if (slugProblem(file.replace(/\.mdx$/, ''))) fail(`${file}: file name refused`);
    const back = editorToStored(storedToEditor(ast));
    if (canon(back) !== canon(ast)) {
      const a = canon(ast);
      const b = canon(back);
      let i = 0;
      while (a[i] === b[i]) i++;
      fail(`${file} changes in the editor round trip near: ${a.slice(Math.max(0, i - 80), i + 120)}  =/=  ${b.slice(Math.max(0, i - 80), i + 120)}`);
    }
    if (write(back) !== write(ast)) fail(`${file} would be written out differently after an editor round trip`);
    const doc = { ...data, body: ast };
    const misread = readBackProblems(kind, doc, render(kind, doc));
    if (misread.length) fail(`${file} does not read back the same once published: ${misread.slice(0, 3).join(' | ')}`);
    if (write(ast).trim() !== content.trim()) rewritten++;
  }
}
for (const kind of ['home', 'site']) {
  docs++;
  const errors = validateDoc(kind, JSON.parse(fs.readFileSync(`content/settings/${kind}.json`, 'utf8')));
  if (errors.length) fail(`${kind}.json does not validate: ${errors.slice(0, 4).join(' | ')}`);
}
console.log(`real content: ${docs} documents checked, ${failures} problems; ${rewritten} files differ in layout only from how the site would write them`);

// ---- 3: hostile input must be refused
const NUL = String.fromCharCode(0);
const RLO = String.fromCharCode(0x202e); // right-to-left override
const TAB = String.fromCharCode(9);
const LF = String.fromCharCode(10);
const p = (...children) => ({ type: 'p', children });
const t = (text, extra = {}) => ({ type: 'text', text, ...extra });
const body = (...children) => ({ title: 'x', body: { type: 'root', children } });
const block = (name, props) => ({ type: 'mdxJsxFlowElement', name, children: [t('')], props });
const link = (url) => p({ type: 'a', url, title: null, children: [t('click')] });
const img = (url) => p({ type: 'img', url, alt: 'x', caption: null, children: [t('')] });
const deep = (n) => {
  let node = { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('x')] }] }] };
  for (let i = 0; i < n; i++) node = { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('x')] }, node] }] };
  return node;
};
const emptyBody = { type: 'root', children: [] };
const hostile = {
  'script link': body(link('javascript:alert(1)')),
  'script link, mixed case': body(link('JaVaScRiPt:alert(1)')),
  'script link, leading space': body(link(' javascript:alert(1)')),
  'script link, tab inside': body(link(`java${TAB}script:alert(1)`)),
  'script link, newline inside': body(link(`java${LF}script:alert(1)`)),
  'data link': body(link('data:text/html,<script>alert(1)</script>')),
  'vbscript link': body(link('vbscript:msgbox(1)')),
  'file link': body(link('file:///etc/passwd')),
  'protocol-relative link': body(link('//evil.example/x')),
  'backslash link': body(link('\\\\evil.example\\x')),
  'link with password': body(link('https://user:pw@evil.example/')),
  'link breaking out of an attribute': body(link('https://a.example/"><script>alert(1)</script>')),
  'link with a hidden right-to-left mark': body(link(`https://a.example/${RLO}gpj.exe`)),
  'image from a script': body(img('javascript:alert(1)')),
  'image as data': body(img('data:image/svg+xml,<svg onload=alert(1)>')),
  'image over plain http': body(img('http://evil.example/x.png')),
  'svg upload': body(img('assets/uploads/x.svg')),
  'image path escaping the site': body(img('assets/../../etc/passwd.png')),
  'php file as an image': body(img('assets/uploads/shell.php')),
  'raw html block': body({ type: 'html', value: '<script>alert(1)</script>', children: [t('')] }),
  'raw inline html': body(p({ type: 'html_inline', value: '<img src=x onerror=alert(1)>', children: [t('')] })),
  'unknown block': body(block('Script', { src: 'https://evil.example/x.js' })),
  'prototype block name': body(block('constructor', {})),
  'unknown setting on a block': body(block('Embed', { url: 'https://www.youtube.com/embed/x', onload: 'alert(1)' })),
  'frame of an unlisted site': body(block('Embed', { url: 'https://evil.example/login' })),
  'frame of a look-alike site': body(block('Embed', { url: 'https://www.youtube.com.evil.example/embed/x' })),
  'frame via script': body(block('PortalEmbed', { url: 'javascript:alert(1)' })),
  'video via script': body(block('VideoFile', { src: 'javascript:alert(1)' })),
  'button with script': body(block('ButtonRow', { children: { type: 'root', children: [link('javascript:alert(1)')] } })),
  'gallery holding a block': body(block('Gallery', { children: { type: 'root', children: [block('Embed', { url: 'https://www.youtube.com/embed/x' })] } })),
  'card inside a card': body(block('CoverCard', { children: { type: 'root', children: [block('CoverCard', { children: emptyBody })] } })),
  'extra key on text': body(p(t('hello', { onclick: 'alert(1)' }))),
  'extra key on a paragraph': body({ type: 'p', children: [t('x')], dangerouslySetInnerHTML: { __html: '<script>' } }),
  'link inside a link': body(p({ type: 'a', url: 'a.html', title: null, children: [{ type: 'a', url: 'b.html', title: null, children: [t('x')] }] })),
  'null byte in text': body(p(t(`abc${NUL}def`))),
  'bidi override in text': body(p(t(`safe ${RLO}evil`))),
  'very deep nesting': body(deep(40)),
  'huge document': { title: 'x', body: { type: 'root', children: Array.from({ length: 7000 }, () => p(t('x'))) } },
  'unknown field': { title: 'x', body: emptyBody, script: 'alert(1)' },
  'missing title': { body: emptyBody },
  'focus breaking out of css': { title: 'x', heroFocus: '50% 10%; background:url(//evil.example)', body: emptyBody },
  'hero image via script': { title: 'x', heroImage: 'javascript:alert(1)', body: emptyBody },
  'related link via script': { title: 'x', body: emptyBody, related: [{ title: 'x', links: [{ label: 'x', href: 'javascript:alert(1)' }] }] },
  'body is a string of html': { title: 'x', body: '<script>alert(1)</script>' },
  'curly brackets in text (they make the whole page unreadable)': body(p(t('a stipend of {500}'))),
  'a curly bracket in a picture description': body(p({ type: 'img', url: '/assets/a.webp', alt: 'a { b', caption: null, children: [t('')] })),
  'a curly bracket in a block setting': body(block('Gallery', { caption: 'x }', children: { type: 'root', children: [] } })),
  'a paragraph starting with import': body(p(t('import x from "y"'))),
  'an editor marker left in text': body(p(t(`word${String.fromCharCode(0x2061, 0x2062, 0x2063, 0x2064)}`))),
};
let refused = 0;
for (const [name, doc] of Object.entries(hostile)) {
  if (validateDoc('page', doc).length) refused++;
  else fail(`hostile document accepted: ${name}`);
}
const menu = { siteTitle: 'x', nav: [{ label: 'x', href: 'javascript:alert(1)', children: [{ label: 'y', href: 'data:text/html,x' }] }] };
if (validateDoc('site', menu).length >= 2) refused++;
else fail('hostile menu accepted');
if (validateDoc('__proto__', {}).length) refused++;
else fail('prototype kind accepted');
for (const s of ['../x', 'a/b', 'A', 'index', 'cms', 'a b', 'x.html', '']) if (!slugProblem(s)) fail(`bad file name accepted: "${s}"`);

// plain text that merely looks like code is just text, and must be allowed
if (validateDoc('page', body(p(t('<script>alert(1)</script> & "quotes"')))).length) fail('harmless text refused');
if (validateDoc('page', body(p(t('Import duties and exports (2026) cost $500')))).length) fail('ordinary text with "Import", brackets and a dollar sign refused');
for (const text of ['say "hi" <b> & * _ [x] `y` # | ~', 'write to info@zahrahasanaat.org or https://example.org', 'Import duties']) {
  const doc = body(p(t(text)));
  const problems = readBackProblems('page', doc, render('page', doc));
  if (problems.length) fail(`text "${text}" does not read back once published: ${problems.join(' | ')}`);
}
for (const [u, k] of [
  ['education.html', 'link'],
  ['#food', 'link'],
  ['mailto:info@zahrahasanaat.org', 'link'],
  ['tel:+91 22 1234 5678', 'link'],
  ['https://contribute.zahrahasanaat.org/?campaign=11530', 'link'],
  ['/assets/uploads/zh/2026/11/a b (1).webp', 'image'],
  ['https://www.youtube.com/embed/abc', 'iframe'],
]) {
  if (urlProblem(u, k)) fail(`good ${k} refused: ${u} (${urlProblem(u, k)})`);
}
console.log(`hostile input: ${refused} of ${Object.keys(hostile).length + 2} refused`);
console.log(failures ? `\n${failures} FAILURES` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
