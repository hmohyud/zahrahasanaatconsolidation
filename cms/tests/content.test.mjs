/**
 * Proves the editor's safety net against the real site:
 *   1. every existing page, story and settings file passes the validator;
 *   2. every page and story survives stored -> editor -> stored unchanged,
 *      and is written back out as exactly the same .mdx text;
 *   3. a set of hostile documents is refused;
 *   4. the site's own page code draws whatever the validator accepts, and no
 *      address can add CSS of its own to a page;
 *   5. what the text editor produces can always be published, and what would
 *      not read back from its file is still refused;
 *   6. the largest document the validator accepts is read back quickly.
 * Run: npx tsx cms/tests/content.test.mjs
 *
 * The publish workflow runs this on the content it is about to commit, so a
 * failure here stops that run. Nothing below may fail for a document that the
 * publish step itself accepted.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import * as tmdx from '@tinacms/mdx';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { bodyField } from '../../tina/templates.ts';
import { validateDoc, slugProblem } from '../shared/validate.mjs';
import { storedToEditor, editorToStored } from '../shared/convert.mjs';
import { urlProblem, KEPT_OFF_SITE, IFRAME_HOSTS } from '../shared/urls.mjs';
import { KINDS, LIMITS } from '../shared/schema.mjs';
import { harmless } from '../shared/tagging.mjs';
import { readBack, readBackProblems, render } from '../pipeline/format.ts';
import { cssUrl } from '../../lib/url.ts';

// The site's page code is written for Next, which supplies React to it; here it has to be put in reach by hand.
globalThis.React = React;
const { default: HomeView } = await import('../../components/HomeView.tsx');
const { default: ContentView } = await import('../../components/ContentView.tsx');
const { default: PageHero } = await import('../../components/PageHero.tsx');
const { default: StoriesView } = await import('../../components/StoriesView.tsx');
const { default: SitemapView, sitemapColumns } = await import('../../components/SitemapView.tsx');
const { default: SearchView } = await import('../../components/SearchView.tsx');
const { default: NotFoundView } = await import('../../components/NotFoundView.tsx');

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

const NUL = String.fromCharCode(0);
const RLO = String.fromCharCode(0x202e); // right-to-left override
const TAB = String.fromCharCode(9);
const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const BACKSLASH = String.fromCharCode(92);
const NBSP = String.fromCharCode(0xa0);

// ---- 1 + 2: the real content
let docs = 0;
let rewritten = 0;
const namesIn = (dir) =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => f.slice(0, -4));
/** A page's text without the empty lines at its two ends, as the publish step writes it. */
const withoutBlankLines = (text) => {
  let from = 0;
  let to = text.length;
  while (from < to && (text[from] === LF || text[from] === CR)) from++;
  while (to > from && (text[to - 1] === LF || text[to - 1] === CR)) to--;
  return text.slice(from, to);
};
/**
 * Everything that is asked of one page or story file, given its text. Returns
 * what is wrong with it (nothing, for a sound file). The same is asked further
 * down of the file the publish step would write for anything typed in the
 * editor, since this is what that file will meet in the publish workflow.
 */
function fileProblems(kind, name, raw) {
  const found = [];
  const { data, content } = matter(raw);
  const ast = parse(content);
  const errors = validateDoc(kind, { ...data, body: ast });
  if (errors.length) found.push(`does not validate: ${errors.slice(0, 3).join(' | ')}`);
  if (slugProblem(name, kind)) found.push(`file name refused (${slugProblem(name, kind)})`);
  const back = editorToStored(storedToEditor(ast));
  if (canon(back) !== canon(ast)) {
    const a = canon(ast);
    const b = canon(back);
    let i = 0;
    while (a[i] === b[i]) i++;
    found.push(`changes in the editor round trip near: ${a.slice(Math.max(0, i - 80), i + 120)}  =/=  ${b.slice(Math.max(0, i - 80), i + 120)}`);
  }
  if (write(back) !== write(ast)) found.push('would be written out differently after an editor round trip');
  const doc = { ...data, body: ast };
  const misread = readBackProblems(kind, doc, render(kind, doc));
  if (misread.length) found.push(`does not read back the same once published: ${misread.slice(0, 3).join(' | ')}`);

  // The publish step writes and reads the settings at the top of a file with parts of gray-matter, not
  // its front door (cms/shared/format.ts says why). The site's build reads with gray-matter itself, so
  // the two must agree, on this file and on the file the publish step would write for it.
  let mine = null;
  try {
    mine = readBack(kind, raw);
  } catch (e) {
    found.push(`cannot be read by the publish step (${e.message})`);
  }
  if (mine && canon(mine) !== canon(doc)) found.push("is not read by the publish step the way the site's build reads it");
  const front = {};
  for (const field of KINDS[kind].fields) if (field.name !== 'body' && data[field.name] !== undefined && data[field.name] !== null) front[field.name] = data[field.name];
  if (render(kind, doc) !== matter.stringify(`${LF}${withoutBlankLines(String(write(ast)))}${LF}`, front)) found.push('would not be written the way gray-matter writes it');
  return { found, differsInLayout: write(ast).trim() !== content.trim() };
}
for (const [dir, kind] of [
  ['content/pages', 'page'],
  ['content/stories', 'story'],
]) {
  for (const name of namesIn(dir)) {
    docs++;
    const checked = fileProblems(kind, name, fs.readFileSync(path.join(dir, `${name}.mdx`), 'utf8'));
    for (const problem of checked.found) fail(`${name}.mdx ${problem}`);
    if (checked.differsInLayout) rewritten++;
  }
}
const settings = {};
for (const kind of ['home', 'site']) {
  docs++;
  settings[kind] = JSON.parse(fs.readFileSync(`content/settings/${kind}.json`, 'utf8'));
  const errors = validateDoc(kind, settings[kind]);
  if (errors.length) fail(`${kind}.json does not validate: ${errors.slice(0, 4).join(' | ')}`);
}
// Pages, stories and the hand-written files in public/ share one set of web addresses: no two may have the same one.
const pageNames = namesIn('content/pages');
const storyNames = namesIn('content/stories');
for (const name of pageNames) if (storyNames.includes(name)) fail(`"${name}" is both a page and a story; only one of them can be at ${name}.html`);
const handWritten = fs.existsSync('public') ? fs.readdirSync('public').filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)) : [];
for (const name of handWritten) {
  if (pageNames.includes(name) || storyNames.includes(name)) fail(`public/${name}.html and a page or story share the address ${name}.html`);
  if (!slugProblem(name, 'page') || !slugProblem(name, 'story')) {
    fail(`"${name}" (public/${name}.html) is not among the names the site keeps for itself; add it to RESERVED_SLUGS in cms/shared/schema.mjs, or a page could be given that address`);
  }
}
console.log(`real content: ${docs} documents checked, ${failures} problems; ${rewritten} files differ in layout only from how the site would write them`);

// ---- 3: hostile input must be refused
const p = (...children) => ({ type: 'p', children });
const t = (text, extra = {}) => ({ type: 'text', text, ...extra });
const body = (...children) => ({ title: 'x', body: { type: 'root', children } });
const block = (name, props) => ({ type: 'mdxJsxFlowElement', name, children: [t('')], props });
const link = (url) => p({ type: 'a', url, title: null, children: [t('click')] });
const img = (url, alt = 'x', caption = null) => p({ type: 'img', url, alt, caption, children: [t('')] });
const deep = (n) => {
  let node = { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('x')] }] }] };
  for (let i = 0; i < n; i++) node = { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('x')] }, node] }] };
  return node;
};
const emptyBody = { type: 'root', children: [] };
const VIDEO = 'https://www.youtube.com/embed/2WxlcQOZ7Vk'; // one YouTube video: the only kind of frame from another site
const THEIRS = 'https://cdn.attacker.example'; // a site an editor could control, and change after approval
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
  'backslash link': body(link(`${BACKSLASH}${BACKSLASH}evil.example${BACKSLASH}x`)),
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
  'unknown setting on a block': body(block('Embed', { url: VIDEO, onload: 'alert(1)' })),
  'frame of an unlisted site': body(block('Embed', { url: 'https://evil.example/login' })),
  'frame of a look-alike site': body(block('Embed', { url: 'https://www.youtube.com.evil.example/embed/2WxlcQOZ7Vk' })),
  'frame via script': body(block('PortalEmbed', { url: 'javascript:alert(1)' })),
  'video via script': body(block('VideoFile', { src: 'javascript:alert(1)' })),
  'button with script': body(block('ButtonRow', { children: { type: 'root', children: [link('javascript:alert(1)')] } })),
  'gallery holding a block': body(block('Gallery', { children: { type: 'root', children: [block('Embed', { url: VIDEO })] } })),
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

  // pictures and videos kept on another site: whoever runs that site can swap the file after the page is approved
  'picture kept on another site': body(img(`${THEIRS}/p.jpg`)),
  'picture kept on another site, no file ending': body(img(`${THEIRS}/no-extension-needed`)),
  'image row with a picture kept on another site': body(block('MediaText', { image: `${THEIRS}/row.jpg`, children: emptyBody })),
  'gallery with a picture kept on another site': body(block('Gallery', { children: { type: 'root', children: [img(`${THEIRS}/g1.jpg`)] } })),
  'banner photo kept on another site': { title: 'x', heroImage: `${THEIRS}/hero.jpg`, body: emptyBody },
  'video kept on another site': body(block('VideoFile', { src: `${THEIRS}/film.mp4` })),
  'video poster kept on another site': body(block('VideoFile', { src: '/assets/video/zh-film-web.mp4', poster: `${THEIRS}/poster.jpg` })),
  'the one kept video used as a picture': body(img(KEPT_OFF_SITE.video[0])),
  'the one kept picture used as a video': body(block('VideoFile', { src: KEPT_OFF_SITE.image[0] })),
  'another file from the kept site': body(block('VideoFile', { src: 'https://www.mazaar-e-qutbi.org/wp-content/uploads/2022/10/other.mp4' })),
  // "%2e" is a full stop to a browser, so these leave the folder the site's own files are in, just as ".." would
  'image path escaping the site with coded dots': body(img('assets/%2e%2e/%2E%2E/another-site/p.png')),
  'video path escaping the site with one coded dot': body(block('VideoFile', { src: '/assets/.%2e/elsewhere/film.mp4' })),
  // frames: only one YouTube video, or the charity's own two sites
  'frame of a Google form': body(block('Embed', { url: 'https://docs.google.com/forms/d/e/1FAIpQLSf-someone-elses-form/viewform?embedded=true' })),
  'frame of a Google document': body(block('PortalEmbed', { url: 'https://docs.google.com/document/d/e/2PACX-someone-elses-doc/pub' })),
  'frame of a Vimeo video': body(block('Embed', { url: 'https://player.vimeo.com/video/1219867963' })),
  'frame of a YouTube playlist': body(block('Embed', { url: 'https://www.youtube.com/embed/videoseries?list=PL0123456789' })),
  'frame of a YouTube playlist, by list type': body(block('Embed', { url: 'https://www.youtube.com/embed?listType=playlist&list=PL0123456789' })),
  'frame of a YouTube live stream': body(block('Embed', { url: 'https://www.youtube.com/embed/live_stream?channel=UC0123456789' })),
  'frame named videoseries with nothing after it': body(block('Embed', { url: 'https://www.youtube.com/embed/videoseries' })),
  'frame named live_stream with nothing after it': body(block('Embed', { url: 'https://www.youtube.com/embed/live_stream' })),
  'YouTube video with a playlist added': body(block('Embed', { url: `${VIDEO}?playlist=abcdefghijk` })),
  'YouTube video with a list added': body(block('Embed', { url: `${VIDEO}?list=PL0123456789` })),
  'YouTube video with anything after it': body(block('Embed', { url: `${VIDEO}?si=abc` })),
  'YouTube video with a fragment': body(block('Embed', { url: `${VIDEO}#t=10` })),
  'YouTube video id of the wrong length': body(block('Embed', { url: 'https://www.youtube.com/embed/abc' })),
  'YouTube watch page': body(block('Embed', { url: 'https://www.youtube.com/watch?v=2WxlcQOZ7Vk' })),
  'YouTube without www': body(block('Embed', { url: 'https://youtube.com/embed/2WxlcQOZ7Vk' })),
  'YouTube on another port': body(block('Embed', { url: 'https://www.youtube.com:8443/embed/2WxlcQOZ7Vk' })),
  'a look-alike of the application site': body(block('PortalEmbed', { url: 'https://apply.zahrahasanaat.org.evil.example/' })),
  'the application site as a user name': body(block('PortalEmbed', { url: 'https://apply.zahrahasanaat.org@evil.example/' })),
  'the application site on another port': body(block('PortalEmbed', { url: 'https://apply.zahrahasanaat.org:8443/' })),
  'another part of the charity address': body(block('PortalEmbed', { url: 'https://evil.zahrahasanaat.org/' })),
  'the application site over plain http': body(block('PortalEmbed', { url: 'http://apply.zahrahasanaat.org/' })),
  // a picture address that could end the CSS it is written into
  'banner photo that ends its CSS': { title: 'x', heroImage: "/assets/hero.jpg');position:fixed;inset:0;--x:('", body: emptyBody },
  'picture file name with a space and brackets': body(img('/assets/uploads/zh/2026/11/a b (1).webp')),
  'picture file name with a semicolon': body(img('/assets/a;b.jpg')),
  'picture file name with a quote': body(img("/assets/a'b.jpg")),
  'video file name with a space': body(block('VideoFile', { src: '/assets/video/a b.mp4' })),
  // text the publish step would take minutes to read back (the limits are in cms/shared/schema.mjs)
  'a wall of ] characters': body(p(t(']'.repeat(400000)))),
  'one ] more than the limit, spread over the page': body(...Array.from({ length: LIMITS.richBrackets + 1 }, () => p(t('see [1]')))),
  'one line break more than the limit inside text': body(p(t(`a${LF}`.repeat(LIMITS.richLines + 1)))),
  'line breaks past the limit in picture descriptions': body(...Array.from({ length: 3 }, () => img('/assets/a.webp', LF.repeat(Math.ceil((LIMITS.richLines + 1) / 3))))),
  'line breaks past the limit in picture captions': body(...Array.from({ length: 3 }, () => img('/assets/a.webp', 'x', LF.repeat(Math.ceil((LIMITS.richLines + 1) / 3))))),
  'line breaks past the limit in a block setting': body(block('ContactCard', { email: 'a@b.co', address: `a${LF}`.repeat(LIMITS.richLines + 1) })),
  'a paragraph one character over the limit': body(p(t('a'.repeat(LIMITS.richBlockChars + 1)))),
  'a paragraph over the limit, in several pieces': body(p(t('a '.repeat(LIMITS.richBlockChars / 4), { bold: true }), t('b '.repeat(LIMITS.richBlockChars / 4 + 1)))),
  'a list item over the limit': body({ type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('a'.repeat(LIMITS.richBlockChars + 1))] }] }] }),
  'a table cell over the limit': body({ type: 'table', children: [{ type: 'tr', children: [{ type: 'td', children: [p(t('a'.repeat(LIMITS.richBlockChars + 1)))] }] }] }),
};
let refused = 0;
let hostileCount = 0;
const mustRefuse = (kind, name, doc) => {
  hostileCount++;
  if (validateDoc(kind, doc).length) refused++;
  else fail(`hostile document accepted: ${name}`);
};
for (const [name, doc] of Object.entries(hostile)) mustRefuse('page', name, doc);
const menu = { siteTitle: 'x', nav: [{ label: 'x', href: 'javascript:alert(1)', children: [{ label: 'y', href: 'data:text/html,x' }] }] };
hostileCount++;
if (validateDoc('site', menu).length >= 2) refused++;
else fail('hostile menu accepted');
mustRefuse('__proto__', 'prototype kind', {});

// the homepage and the menus: every group the site's page code reads without checking must be there
const home = settings.home;
const site = settings.site;
const without = (doc, name, value) => {
  const copy = { ...doc };
  if (value === undefined) delete copy[name];
  else copy[name] = value;
  return copy;
};
for (const [kind, doc, name] of [
  ['home', home, 'hero'],
  ['home', home, 'feature'],
  ['home', home, 'cta'],
  ['site', site, 'siteTitle'],
  ['site', site, 'nav'],
  ['site', site, 'footer'],
]) {
  mustRefuse(kind, `${kind} settings without "${name}"`, without(doc, name, undefined));
  mustRefuse(kind, `${kind} settings with "${name}" set to nothing`, without(doc, name, null));
}
mustRefuse('site', 'menus with an empty site title', without(site, 'siteTitle', ''));
mustRefuse('home', 'homepage with its hero as a list', without(home, 'hero', []));
mustRefuse('site', 'menus with the main menu as text', without(site, 'nav', 'Home'));
mustRefuse('home', 'homepage hero video kept on another site', { ...home, hero: { ...home.hero, video: `${THEIRS}/zh-hero-loop.mp4` } });
mustRefuse('home', 'homepage hero photo kept on another site', { ...home, hero: { ...home.hero, image: `${THEIRS}/hero.jpg` } });
mustRefuse('home', 'homepage hero photo that ends its CSS', { ...home, hero: { ...home.hero, image: "https://www.zahrahasanaat.org/assets/hero.jpg');position:fixed;inset:0;z-index:2147483647;background:url('https://attacker.example/notice.png');--x:('" } });
mustRefuse('home', 'homepage film kept on another site', { ...home, film: { ...home.film, src: `${THEIRS}/film.mp4` } });

// Humrahe Khair changes
const KEY = 't-0123456789';
const PICTURE = 'i-0123456789';
const BASE = '0123456789abcdef'.repeat(4); // the fingerprint of the page the changes were made on: 64 characters
mustRefuse('hek', 'Humrahe Khair picture kept on another site', { images: { [PICTURE]: { src: `${THEIRS}/hek.jpg` } } });
mustRefuse('hek', 'Humrahe Khair picture file name with a space', { images: { [PICTURE]: { src: 'images/a b.png' } } });
mustRefuse('hek', 'Humrahe Khair picture file name with brackets', { images: { [PICTURE]: { src: 'images/a(1).png' } } });
mustRefuse('hek', 'Humrahe Khair picture path escaping the site with coded dots', { images: { [PICTURE]: { src: 'images/%2e%2e/x.png' } } });
for (const [what, base] of [
  ['one character short', BASE.slice(1)],
  ['one character long', `${BASE}0`],
  ['in capital letters', BASE.toUpperCase()],
  ['with a letter that is not a hex digit', `g${BASE.slice(1)}`],
  ['with a line break after it', `${BASE}${LF}`],
  ['as a number', 12345],
  ['set to nothing', null],
  ['as a list', [BASE]],
  ['empty', ''],
]) {
  mustRefuse('hek', `Humrahe Khair page fingerprint ${what}`, { text: { [KEY]: [{ t: 'text', v: 'x' }] }, base });
}
mustRefuse('hek', 'Humrahe Khair changes with an unknown part beside the fingerprint', { base: BASE, scripts: { x: 1 } });
mustRefuse('hek', 'Humrahe Khair changes with a second fingerprint under another name', { base: BASE, basis: BASE });
for (const [name, doc] of Object.entries({
  'no changes at all': {},
  'changes with no fingerprint': { text: { [KEY]: [{ t: 'text', v: 'x' }] } },
  'a fingerprint and no changes': { base: BASE },
  'changes with their fingerprint': { text: { [KEY]: [{ t: 'text', v: 'x' }] }, links: { 'l-0123456789': 'a.html' }, images: { [PICTURE]: { src: 'images/cms/0123456789012345678901234567890123456789.webp', alt: 'x' } }, base: BASE },
})) {
  if (validateDoc('hek', doc).length) fail(`sound Humrahe Khair changes refused (${name}): ${validateDoc('hek', doc).join(' | ')}`);
}

// file names
for (const s of ['../x', 'a/b', 'A', 'index', 'cms', 'a b', 'x.html', '', 'gate', 'taqreeb-about', 'taqreeb-overview', 'taqreeb-stories', 'story-covid-19-assistance', 'story-x']) {
  if (!slugProblem(s)) fail(`bad file name accepted: "${s}"`);
  if (!slugProblem(s, 'page')) fail(`bad page file name accepted: "${s}"`);
}
for (const s of ['../x', 'a/b', 'A', 'index', 'cms', 'a b', 'x.html', '', 'gate', 'taqreeb-about', 'taqreeb-overview', 'taqreeb-stories']) if (!slugProblem(s, 'story')) fail(`bad story file name accepted: "${s}"`);
for (const s of ['story-covid-19-assistance', 'story-x']) if (slugProblem(s, 'story')) fail(`a story's own file name refused: "${s}" (${slugProblem(s, 'story')})`);
for (const s of ['summer-camp-2027', 'history-of-the-centre', 'story', 'storytelling', 'my-story-so-far', 'taqreeb-2018-conference', 'gateway']) {
  if (slugProblem(s) || slugProblem(s, 'page')) fail(`an ordinary page file name refused: "${s}" (${slugProblem(s)})`);
}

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
  ['https://en.wikipedia.org/wiki/Zahra_(name)', 'link'],
  ['/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg', 'image'],
  ['assets/uploads/cms/0123456789012345678901234567890123456789.webp', 'image'],
  ['/assets/uploads/zh/2019/a%20photo.v2%2Efinal.jpg', 'image'], // a coded space, and coded full stops that lead nowhere
  ['/assets/video/zh-hero-loop.mp4', 'video'],
  ['images/cms/0123456789012345678901234567890123456789.jpg', 'hekimage'],
  [KEPT_OFF_SITE.image[0], 'image'],
  [KEPT_OFF_SITE.video[0], 'video'],
  [VIDEO, 'iframe'],
  ['https://www.youtube-nocookie.com/embed/2WxlcQOZ7Vk', 'iframe'],
  ['https://www.youtube.com/embed/RW5_QzoQ4z0', 'iframe'],
  ['https://apply.zahrahasanaat.org/', 'iframe'],
  ['https://apply.zahrahasanaat.org', 'iframe'],
  ['https://contribute.zahrahasanaat.org/?campaign=11530', 'iframe'],
]) {
  if (urlProblem(u, k)) fail(`good ${k} refused: ${u} (${urlProblem(u, k)})`);
}
if (KEPT_OFF_SITE.image.length !== 1 || KEPT_OFF_SITE.video.length !== 1 || Object.keys(KEPT_OFF_SITE).length !== 2) fail('more than the two agreed files from another site are let through');
// every site a page may frame has its own exact rule: one video on the two YouTube addresses, any page on the charity's own two
if (canon(IFRAME_HOSTS) !== canon(['www.youtube.com', 'www.youtube-nocookie.com', 'apply.zahrahasanaat.org', 'contribute.zahrahasanaat.org'])) {
  fail(`the list of sites a page may frame has changed (${IFRAME_HOSTS.join(', ')}); each needs an exact shape in cms/shared/urls.mjs and a case here`);
}
for (const host of IFRAME_HOSTS) {
  const own = host.endsWith('.zahrahasanaat.org');
  if (!!urlProblem(`https://${host}/any/other/page`, 'iframe') === own) fail(`https://${host}/any/other/page is ${own ? 'refused' : 'accepted'} as a frame`);
  if (!own && urlProblem(`https://${host}/embed/2WxlcQOZ7Vk`, 'iframe')) fail(`one video on ${host} is refused as a frame`);
}
console.log(`hostile input: ${refused} of ${hostileCount} refused`);

// ---- 4: the site's own page code
const before = failures;
const draw = (view, props) => renderToStaticMarkup(React.createElement(view, props));
const stories = namesIn('content/stories')
  .slice(0, 6)
  .map((slug) => ({ slug, title: slug, date: '', tags: [], heroImage: null }));
/** Draws every kind of page with the given menus and homepage. Throws if the page code cannot. */
function drawSite(siteDoc, homeDoc) {
  const samplePage = { title: 'x', body: emptyBody, heroImage: '/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg' };
  return [
    draw(HomeView, { site: siteDoc, home: homeDoc, featured: stories.slice(0, 3) }),
    draw(ContentView, { kind: 'page', doc: samplePage, site: siteDoc }),
    draw(ContentView, { kind: 'story', doc: { ...samplePage, tags: ['x'], date: 'July 2022' }, site: siteDoc }),
    draw(StoriesView, { site: siteDoc, stories, themes: [] }),
    draw(SitemapView, { site: siteDoc, columns: sitemapColumns(siteDoc.nav), stories: [] }),
    draw(SearchView, { site: siteDoc }),
    draw(NotFoundView, { site: siteDoc }),
  ].join('');
}
// 4a. Whatever the validator accepts, the site can draw. A settings file that it could not draw would stop
// the whole site from building: so each group and field is taken out in turn, and wherever the validator
// still accepts the document, the page code must still draw it.
try {
  drawSite(site, home);
} catch (e) {
  fail(`the site cannot draw its own settings: ${e.message}`);
}
const settingPaths = (fields, base = []) => fields.flatMap((f) => [[...base, f.name], ...(f.type === 'object' ? settingPaths(f.fields, [...base, f.name]) : [])]);
const changed = (doc, where, value) => {
  const copy = JSON.parse(JSON.stringify(doc));
  let at = copy;
  for (const key of where.slice(0, -1)) at = at[key];
  if (at === undefined || at === null) return null;
  if (value === undefined) delete at[where[where.length - 1]];
  else at[where[where.length - 1]] = value;
  return copy;
};
let drawn = 0;
for (const [kind, real] of [
  ['home', home],
  ['site', site],
]) {
  const candidates = [];
  for (const where of settingPaths(KINDS[kind].fields)) for (const value of [undefined, null, {}, []]) candidates.push([`${where.join('.')} ${value === undefined ? 'left out' : `set to ${JSON.stringify(value)}`}`, changed(real, where, value)]);
  // and the smallest document the validator accepts: only what is required, each as empty as it may be
  candidates.push(['only what is required', kind === 'home' ? { hero: {}, feature: {}, cta: {} } : { siteTitle: 'x', nav: [], footer: {} }]);
  for (const [what, doc] of candidates) {
    if (!doc || validateDoc(kind, doc).length) continue;
    drawn++;
    try {
      const html = kind === 'home' ? draw(HomeView, { site, home: doc, featured: [] }) : drawSite(doc, home);
      if (html.includes('url(&quot;undefined') || html.includes('url(&#x27;undefined')) fail(`${kind} settings with ${what}: the page asks for a picture called "undefined"`);
    } catch (e) {
      fail(`${kind} settings with ${what} pass the validator, but the site cannot draw them: ${e.message}`);
    }
  }
}
if (drawn < 60) fail(`too few settings documents were drawn (${drawn}) for that check to mean anything`);

// 4b. An address written into a style can never end it. The hero photo goes into url("...") in a style
// attribute; these addresses try to close that and add CSS of their own (the first is the one from the review).
const unescaped = (s) => s.split('&quot;').join('"').split('&#x27;').join("'").split('&lt;').join('<').split('&gt;').join('>').split('&amp;').join('&');
const styleOf = (html, tagStart) => {
  const at = html.indexOf(tagStart);
  const end = html.indexOf('>', at);
  const tag = at < 0 ? '' : html.slice(at, end);
  const s = tag.indexOf('style="');
  return s < 0 ? '' : unescaped(tag.slice(s + 7, tag.indexOf('"', s + 7)));
};
/** The declarations in a style, split at each ; that is not inside a quoted piece. */
const declarations = (style) => {
  const out = [''];
  let quote = '';
  for (const ch of style) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ';') {
      out.push('');
      continue;
    }
    out[out.length - 1] += ch;
  }
  return out.filter((d) => d.trim() !== '');
};
const HOSTILE_PICTURES = [
  "https://www.zahrahasanaat.org/assets/hero.jpg');position:fixed;inset:0;z-index:2147483647;box-sizing:border-box;border-top:100vh solid transparent;overflow:hidden;background:url('https://attacker.example/notice.png') center/cover #fff;--x:('",
  "https://a.example/x.jpg');position:fixed;--x:('",
  "/assets/x.jpg');position:fixed;--x:('",
  '/assets/x.jpg");position:fixed;--x:("',
  '/assets/x.jpg);position:fixed;--x:(',
  `/assets/x.jpg${BACKSLASH}");position:fixed;--x:("`,
  `/assets/x.jpg"${LF});position:fixed;--x:("`,
  '/assets/x.jpg" );position:fixed',
];
for (const picture of HOSTILE_PICTURES) {
  const shown = JSON.stringify(picture).slice(0, 60);
  for (const [where, style] of [
    ['the homepage hero', styleOf(draw(HomeView, { site, home: { ...home, hero: { ...home.hero, image: picture } }, featured: [] }), '<section class="hero')],
    ['a page banner', styleOf(draw(PageHero, { title: 'x', heroImage: picture }), '<section class="page-hero')],
    ['a page banner with a focal point', styleOf(draw(ContentView, { kind: 'page', doc: { title: 'x', body: emptyBody, heroImage: picture, heroFocus: '50% 10%' }, site }), '<section class="page-hero')],
  ]) {
    const found = declarations(style);
    const wanted = where.endsWith('focal point') ? ['--hero-img', '--hero-pos'] : ['--hero-img'];
    if (found.length !== wanted.length || found.some((d, i) => !d.startsWith(`${wanted[i]}:`))) fail(`${where}: the address ${shown} adds CSS of its own: ${style.slice(0, 200)}`);
    const value = found.length ? found[0].slice('--hero-img:'.length) : '';
    const inside = value.slice(5, -2);
    if (!value.startsWith('url("') || !value.endsWith('")') || [...'"()' + "'" + BACKSLASH + ' ' + LF].some((ch) => inside.includes(ch))) fail(`${where}: the address ${shown} is not held inside one url("..."): ${value.slice(0, 200)}`);
  }
  if (cssUrl(picture).split('"').length !== 3) fail(`cssUrl lets a quote through: ${shown}`);
}
// an ordinary picture is written exactly as before
if (cssUrl('/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg') !== 'url("/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg")') fail('cssUrl changes an ordinary address');
if (cssUrl('assets/uploads/cms/0123456789012345678901234567890123456789.webp') !== 'url("/assets/uploads/cms/0123456789012345678901234567890123456789.webp")') fail('cssUrl changes an uploaded picture');
if (cssUrl('') !== undefined || cssUrl(null) !== undefined) fail('cssUrl makes something of no picture at all');
// (only when the homepage has a hero photo: this file also runs in the publish workflow, and a
// homepage without one is valid and must still publish)
if (home.hero?.image && styleOf(draw(HomeView, { site, home, featured: [] }), '<section class="hero') !== `--hero-img:url("${home.hero.image}")`) fail('the homepage hero is not drawn with its own photo');

// 4c. In the editor's own view of a page, every address the validator refuses is blanked before the page is drawn.
const addresses = (fields, value, out = []) => {
  if (!value || typeof value !== 'object') return out;
  for (const field of fields) {
    const v = value[field.name];
    if (['link', 'image', 'video', 'iframe'].includes(field.type)) out.push([field.type, v]);
    else if (field.type === 'object') addresses(field.fields, v, out);
    else if (field.type === 'list' && Array.isArray(v)) v.forEach((item) => addresses(field.fields, item, out));
  }
  return out;
};
const poisoned = {
  home: { ...home, hero: { ...home.hero, image: HOSTILE_PICTURES[0], video: `${THEIRS}/v.mp4`, videoPoster: `${THEIRS}/p.jpg`, buttons: [{ label: 'x', href: 'javascript:alert(1)' }] }, film: { ...home.film, src: 'https://evil.example/film.mp4', poster: 'data:image/svg+xml,<svg>' }, feature: { ...home.feature, image: '/assets/a b.jpg', buttonHref: 'vbscript:x' } },
  site: { ...site, nav: [{ label: 'x', href: 'javascript:alert(1)', children: [{ label: 'y', href: 'data:text/html,x' }] }] },
  page: { title: 'x', heroImage: `${THEIRS}/hero.jpg`, body: emptyBody, related: [{ title: 'x', links: [{ label: 'x', href: 'javascript:alert(1)' }] }] },
};
for (const [kind, doc] of Object.entries(poisoned)) {
  if (!validateDoc(kind, doc).length) fail(`the poisoned ${kind} document was not refused`);
  const safe = harmless(kind, doc, urlProblem);
  const left = addresses(KINDS[kind].fields, safe).filter(([type, v]) => v !== undefined && v !== '' && v !== '#' && urlProblem(v, type));
  if (left.length) fail(`harmless() leaves an address the validator refuses in a ${kind} document: ${JSON.stringify(left[0])}`);
  if (addresses(KINDS[kind].fields, safe).length !== addresses(KINDS[kind].fields, doc).length) fail(`harmless() loses fields of a ${kind} document`);
}
console.log(`the site's page code: ${drawn} settings documents drawn, ${HOSTILE_PICTURES.length} hostile picture addresses contained${failures === before ? '' : ` (${failures - before} problems)`}`);

// ---- 5: what the text editor produces can be published
// The editor's own JSON for a document, as cms/admin/RichText.tsx hands it to editorToStored.
const T = (text, ...marks) => (marks.length ? { type: 'text', text, marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : { type: 'text', text });
const LINKED = { type: 'link', attrs: { href: 'https://example.org/', title: null } };
const P = (...content) => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' });
const H = (level, ...content) => ({ type: 'heading', attrs: { level }, content });
const BR = () => ({ type: 'hardBreak' });
const LI = (...content) => ({ type: 'listItem', content });
const UL = (...content) => ({ type: 'bulletList', content });
const OL = (...content) => ({ type: 'orderedList', content });
const QUOTE = (...content) => ({ type: 'blockquote', content });
const CELL = (...content) => ({ type: 'tableCell', content });
const ROW = (...content) => ({ type: 'tableRow', content });
const TABLE = (...content) => ({ type: 'table', attrs: { tableProps: null }, content });
const DOC = (...content) => ({ type: 'doc', content });
const PICTURE_NODE = { type: 'image', attrs: { src: '/assets/a.webp', alt: 'x', title: null } };

// every character a visitor sees, with its formatting, in the editor's document and in a stored one
const SPACE = new RegExp(`${BACKSLASH}s`);
const seen = (c) => !SPACE.test(c.ch);
function typedCharacters(nodes, out = []) {
  for (const n of nodes || []) {
    if (n.type === 'text') {
      const marks = n.marks || [];
      const linked = marks.find((m) => m.type === 'link');
      for (const ch of n.text) out.push({ ch, bold: marks.some((m) => m.type === 'bold'), italic: marks.some((m) => m.type === 'italic'), link: linked ? linked.attrs.href : '' });
    } else if (n.content) typedCharacters(n.content, out);
  }
  return out;
}
function storedCharacters(nodes, out = [], link = '') {
  for (const n of nodes || []) {
    if (n.type === 'text') for (const ch of n.text) out.push({ ch, bold: !!n.bold, italic: !!n.italic, link });
    else if (n.type === 'a') storedCharacters(n.children, out, n.url);
    else if (n.children) storedCharacters(n.children, out, link);
  }
  return out;
}
const lettersOf = (list) => list.filter(seen).map((c) => c.ch).join('');
const formattingOf = (list) => list.filter(seen).map((c) => `${c.bold ? 'b' : '-'}${c.italic ? 'i' : '-'}`).join('');

/**
 * What must hold for anything typed in the editor: it is stored with every
 * visible character in place, storing it again changes nothing, it passes the
 * validator, the publish step can write it out and read it back, and the page
 * then has exactly the bold and italic that was stored.
 */
function publishable(name, editorDoc, expectFile) {
  const stored = editorToStored(editorDoc);
  if (lettersOf(storedCharacters(stored.children)) !== lettersOf(typedCharacters(editorDoc.content))) return fail(`${name}: storing it changes the words`);
  if (canon(editorToStored(storedToEditor(stored))) !== canon(stored)) return fail(`${name}: storing it a second time changes it again`);
  const doc = { title: 'x', body: stored };
  const invalid = validateDoc('page', doc);
  if (invalid.length) return fail(`${name}: does not pass the validator (${invalid[0]})`);
  let file = '';
  let problems;
  try {
    file = render('page', doc);
    problems = readBackProblems('page', doc, file);
  } catch (e) {
    problems = [`could not be written out (${e.message})`];
  }
  if (problems.length) return fail(`${name}: passes the editor but would be refused when published: ${problems.join(' | ')}   [stored: ${JSON.stringify(stored.children).slice(0, 300)}]`);
  const published = readBack('page', file).body;
  if (formattingOf(storedCharacters(published.children)) !== formattingOf(storedCharacters(stored.children))) return fail(`${name}: the published page would not have the bold and italic that was stored`);
  // and the file, once written, meets everything the publish workflow will ask of it (or every later run would stop on it)
  const later = fileProblems('page', 'summer-camp-2027', file).found;
  if (later.length) return fail(`${name}: its file would be published, and then fail the check of the whole site: ${later.join(' | ').slice(0, 500)}`);
  if (expectFile !== undefined && String(write(stored)).trim() !== expectFile) fail(`${name}: stored as ${JSON.stringify(String(write(stored)).trim())}, expected ${JSON.stringify(expectFile)}`);
  return stored;
}

const editorCases = [
  // finding (a): a space at the edge of bold or italic
  ['bold "today " then text', DOC(P(T('Come '), T('today ', 'bold'), T('please.'))), 'Come **today** please.'],
  ['italic "today " then text', DOC(P(T('Meet us '), T('today ', 'italic'), T('at noon.'))), 'Meet us *today* at noon.'],
  ['bold " today" after text', DOC(P(T('Meet us'), T(' today', 'bold'), T(' at noon.'))), 'Meet us **today** at noon.'],
  ['bold and italic "today "', DOC(P(T('Meet us '), T('today ', 'bold', 'italic'), T('at noon.'))), 'Meet us ***today*** at noon.'],
  ['typed with bold on: "Important " then text', DOC(P(T('Important ', 'bold'), T('read this before you come.'))), '**Important** read this before you come.'],
  ['bold "Read this " then "now."', DOC(P(T('Read this ', 'bold'), T('now.'))), '**Read this** now.'],
  ['italic " donate" in "Please donate today."', DOC(P(T('Please'), T(' donate', 'italic'), T(' today.'))), 'Please *donate* today.'],
  ['bold "Note: " then text', DOC(P(T('Note: ', 'bold'), T('the office is closed on Friday.'))), '**Note:** the office is closed on Friday.'],
  ['a single bolded space', DOC(P(T('a'), T(' ', 'bold'), T('b'))), 'a b'],
  ['bold at the end of a paragraph, with its space', DOC(P(T('Come '), T('today ', 'bold'))), 'Come **today**'],
  ['italic inside a quote, with its space', DOC(QUOTE(P(T('He said '), T('never ', 'italic'), T('again.')))), '> He said *never* again.'],
  ['a bold link ending in a space', DOC(P(T('our website ', 'bold', LINKED), T('today.'))), '[**our website** ](https://example.org/)today.'],
  ['bold with a non-breaking space at its end', DOC(P(T(`word${NBSP}`, 'bold'), T('next'))), `**word**${NBSP}next`],
  // two bold stretches that touch are written as one: the space between them has to stay inside
  ['bold, then bold italic, touching', DOC(P(T('Syedna Fakhruddin’s ', 'bold'), T('Futoohaat', 'bold', 'italic'))), '**Syedna Fakhruddin’s *Futoohaat***'],
  ['italic, then bold italic, touching', DOC(P(T('An ', 'italic'), T('important', 'bold', 'italic'), T(' notice.', 'italic'))), '*An **important** notice.*'],
  ['bold spanning text and a whole link', DOC(P(T('see ', 'bold'), T('our site', 'bold', LINKED), T(' now', 'bold'))), '**see [our site](https://example.org/) now**'],
  // finding (b): a table cell left empty
  ['a table with an empty cell', DOC(TABLE(ROW(CELL(P(T('Lentils'))), CELL(P())), ROW(CELL(P(T('a'))), CELL(P(T('b'))))))],
  ['a table with an empty first-row cell', DOC(TABLE(ROW(CELL(P()), CELL(P(T('x')))), ROW(CELL(P(T('a'))), CELL(P(T('b'))))))],
  ['a table left completely empty', DOC(TABLE(ROW(CELL(P()), CELL(P())), ROW(CELL(P()), CELL(P())), ROW(CELL(P()), CELL(P()))))],
  ['a new row left empty', DOC(TABLE(ROW(CELL(P(T('a'))), CELL(P(T('b')))), ROW(CELL(P()), CELL(P()))))],
  ['a table row with a cell missing', DOC(TABLE(ROW(CELL(P(T('a'))), CELL(P(T('b')))), ROW(CELL(P(T('c'))))))],
  // finding (c): a line break at the end of a line
  ['a line break ending a paragraph', DOC(P(T('Line one'), BR())), 'Line one'],
  ['a line break ending a heading', DOC(H(2, T('Our work'), BR())), '## Our work'],
  ['a line break ending a list item', DOC(UL(LI(P(T('First'), BR())))), '* First'],
  ['a line break ending a line of a quote', DOC(QUOTE(P(T('Quote'), BR()))), '> Quote'],
  ['a line break in an empty paragraph', DOC(P(T('Before')), P(BR()), P(T('After')))],
  ['a line break, then a space, ending a paragraph', DOC(P(T('Line one'), BR(), T(' '))), 'Line one'],
  ['a line break in the middle of a small heading', DOC(H(3, T('Our'), BR(), T('work'))), '### Our work'],
  // finding (d): Enter or Shift+Enter inside a table cell
  ['Enter inside a table cell', DOC(TABLE(ROW(CELL(P(T('Rice')), P(T('Wheat'))), CELL(P(T('500')))), ROW(CELL(P(T('a'))), CELL(P(T('b'))))))],
  ['Shift+Enter inside a table cell', DOC(TABLE(ROW(CELL(P(T('Rice'), BR(), T('Wheat'))), CELL(P(T('500')))), ROW(CELL(P(T('a'))), CELL(P(T('b'))))))],
  // finding (e): bold text followed directly by text
  ['bold "Note:" then "Bring water."', DOC(P(T('Note:', 'bold'), T('Bring water.'))), '**Note**:Bring water.'],
  ['bold "50%" then "overnight"', DOC(P(T('It grew '), T('50%', 'bold'), T('overnight'))), 'It grew **50**%overnight'],
  ['italic "(optional)" straight after a word', DOC(P(T('name'), T('(optional)', 'italic'), T(' here'))), 'name(*optional)* here'],
  // finding (f): a list item that holds only a nested list
  ['a list item holding only a nested list', DOC(UL(LI(P(), UL(LI(P(T('Child'))))))), '* Child'],
  ['an empty list item between two others', DOC(UL(LI(P(T('a'))), LI(P()), LI(P(T('b'))))), `* a${LF}* b`],
  // the second finding: addresses typed as plain text (the editor does not turn them into links)
  ...['Write to info@zahrahasanaat.org.', 'Write to info@zahrahasanaat.org, or call us.', 'Donate at https://contribute.zahrahasanaat.org.', 'Our partners (www.example.org) help.', 'Visit www.zahrahasanaat.org!', 'Email info@zahrahasanaat.org today'].map((s) => [`typed: ${s}`, DOC(P(T(s)))]),
  ['a typed address in bold', DOC(P(T('Write to '), T('info@zahrahasanaat.org', 'bold'), T(' today.')))],
  // the same family, found while fixing these
  ['bold first word of an italic sentence', DOC(P(T('Note:', 'bold', 'italic'), T(' please bring ID.', 'italic'))), '***Note:*** *please bring ID.*'],
  ['bold and italic that overlap', DOC(P(T('very ', 'italic'), T('important', 'bold', 'italic'), T(' notice', 'bold'))), '*very **important*** **notice**'],
  ['two bulleted lists in a row', DOC(UL(LI(P(T('a')))), UL(LI(P(T('b'))))), `* a${LF}* b`],
  ['two lists with an empty line between them', DOC(UL(LI(P(T('a')))), P(), UL(LI(P(T('b')))))],
  ['a paragraph that starts with spaces, after a list', DOC(UL(LI(P(T('item')))), P(T('   after')))],
  ['a list item that starts with a space, with a list inside it', DOC(UL(LI(P(T(' parent')), UL(LI(P(T('child')))))))],
  ['a paragraph of nothing but spaces', DOC(P(T('before')), P(T('   ')), P(T('after'))), `before${LF}${LF}after`],
  ['a paragraph of one non-breaking space, as pasted from a word processor', DOC(P(T('before')), P(T(NBSP)))],
  ['a heading that is only a line break', DOC(P(T('x')), H(2, BR()), P(T('y'))), `x${LF}${LF}y`],
  ['a bold link straight after a letter', DOC(P(T('the'), T('website', 'bold', LINKED), T(' is'))), 'the[website](https://example.org/) is'],
  ['bold over text and part of a link', DOC(P(T('see ', 'bold'), T('our', 'bold', LINKED), T(' site', LINKED), T(' now'))), '**see** [**our** site](https://example.org/) now'],
  ['a picture inside bold text', DOC(P(T('a ', 'bold'), PICTURE_NODE, T(' b', 'bold'))), '**a** ![x](/assets/a.webp) **b**'],
  // bold that cannot end where it does, on a piece the file writer would then make bold again: this must settle, not go round in a circle
  ['a bold italic link ending in a full stop, straight before italic letters', DOC(P(T('our website.', 'bold', 'italic', LINKED), T('org', 'italic'), T('anisation', 'bold', 'italic'))), '[***our website***.](https://example.org/)*org**anisation***'],
  ['the same, with the characters a random document found it with', DOC(P(T('*"', 'bold', 'italic', LINKED), T('m', 'italic'), T('*', 'bold', 'italic'), T('<', 'bold', LINKED)))],
  // shapes that were always fine, and must stay as they are
  ['a bold word', DOC(P(T('Come '), T('today', 'bold'), T(' please.'))), 'Come **today** please.'],
  ['a link with a trailing space', DOC(P(T('see '), T('our website ', LINKED), T('today.'))), 'see [our website ](https://example.org/)today.'],
  ['a line break in the middle of a paragraph', DOC(P(T('Line one'), BR(), T('Line two')))],
  ['a full table', DOC(TABLE(ROW(CELL(P(T('a'))), CELL(P(T('b')))), ROW(CELL(P(T('c'))), CELL(P(T('d'))))))],
  ['a list inside a list item with words', DOC(UL(LI(P(T('Parent')), UL(LI(P(T('Child'))))))), `* Parent${LF}  * Child`],
  ['italic inside a word', DOC(P(T('un'), T('believ', 'italic'), T('able'))), 'un*believ*able'],
  ['a bulleted list then a numbered list', DOC(UL(LI(P(T('a')))), OL(LI(P(T('b')))))],
];
const beforeEditor = failures;
for (const [name, editorDoc, expectFile] of editorCases) publishable(name, editorDoc, expectFile);
// the shape of a few of them, as stored
const storedAs = (editorDoc) => editorToStored(editorDoc).children;
if (canon(storedAs(DOC(TABLE(ROW(CELL(P(T('Lentils'))), CELL(P())))))[0].children[0].children[1]) !== canon({ type: 'td', children: [{ type: 'p', children: [] }] })) fail('an empty table cell is not stored as one empty paragraph');
if (canon(storedAs(DOC(TABLE(ROW(CELL(P(T('Rice')), P(T('Wheat')))))))[0].children[0].children[0]) !== canon({ type: 'td', children: [p(t('Rice Wheat'))] })) fail('two lines in a table cell are not joined with a space');
if (canon(storedAs(DOC(TABLE(ROW(CELL(P(T('a'))), CELL(P(T('b')))), ROW(CELL(P(T('c')))))))[0].children[1].children.length) !== '2') fail('a short table row is not filled out');
const emptyItemWithList = DOC(UL(LI(P(), OL(LI(P(T('one'))), LI(P(T('two')))))));
if (canon(storedAs(emptyItemWithList)) !== canon([{ type: 'ul', children: ['one', 'two'].map((x) => ({ type: 'li', children: [{ type: 'lic', children: [t(x)] }] })) }])) fail('the items of a list that sits in an empty item do not take its place');
if (canon(storedAs(DOC(P(T('Come '), T('today ', 'bold'), T('please.'))))) !== canon([p(t('Come '), t('today', { bold: true }), t(' please.'))])) fail('bold "today " is not stored as bold "today" and a plain space');
// where two kinds of formatting touch with no space, the files cannot keep them apart: it is stored as it will be published
if (canon(storedAs(DOC(P(T('Import', 'bold', 'italic'), T('ant', 'italic'))))) !== canon([p(t('Important', { bold: true, italic: true }))])) fail('bold-italic touching italic is not stored the way it will be published');

// Documents that must still be refused: stored like this (put in the database some other way than by
// the editor), the page really would come out different, so the publish step may not write it.
const stillRefused = {
  'bold "today " stored with its space': body(p(t('Come '), t('today ', { bold: true }), t('please.'))),
  'bold "Read this " stored with its space': body(p(t('Read this ', { bold: true }), t('now.'))),
  'italic " donate" stored with its space': body(p(t('Please'), t(' donate', { italic: true }), t(' today.'))),
  'bold "Note: " stored with its space': body(p(t('Note: ', { bold: true }), t('the office is closed on Friday.'))),
  'bold "Note:" stored straight before a word': body(p(t('Note:', { bold: true }), t('Bring water.'))),
  'bold "50%" stored straight before a word': body(p(t('It grew '), t('50%', { bold: true }), t('overnight'))),
  'a bold link stored with a space at its end, before a word': body(p({ type: 'a', url: 'https://example.org/', title: null, children: [t('our website ', { bold: true })] }, t('today.'))),
  'a table cell stored with nothing in it': body({ type: 'table', children: [{ type: 'tr', children: [{ type: 'td', children: [p(t('Lentils'))] }, { type: 'td', children: [] }] }] }),
  'a table cell stored with two paragraphs': body({ type: 'table', children: [{ type: 'tr', children: [{ type: 'td', children: [p(t('Rice')), p(t('Wheat'))] }, { type: 'td', children: [p(t('500'))] }] }] }),
  'a table cell stored with a line break': body({ type: 'table', children: [{ type: 'tr', children: [{ type: 'td', children: [p(t('Rice'), { type: 'break', children: [t('')] }, t('Wheat'))] }] }] }),
  'a paragraph stored with a line break at its end': body(p(t('Line one'), { type: 'break', children: [t('')] })),
  'a heading stored with a line break at its end': body({ type: 'h2', children: [t('Our work'), { type: 'break', children: [t('')] }] }),
  'a list item stored with a line break at its end': body({ type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('First'), { type: 'break', children: [t('')] }] }] }] }),
  'a list item stored with no words, only a list': body({ type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('')] }, { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('Child')] }] }] }] }] }),
  'two bulleted lists stored one after the other': body({ type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('a')] }] }] }, { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('b')] }] }] }),
  'a paragraph stored with nothing but spaces': body(p(t('before')), p(t('   ')), p(t('after'))),
  // real differences in the words must still be caught, however the text is cut into pieces
  'two links to one address stored side by side (the editor would join them)': body(p({ type: 'a', url: 'a.html', title: null, children: [t('one')] }, { type: 'a', url: 'a.html', title: null, children: [t('two')] })),
};
let stillCaught = 0;
for (const [name, doc] of Object.entries(stillRefused)) {
  if (validateDoc('page', doc).length) {
    fail(`${name}: this case is meant to pass the validator and be caught on reading back`);
    continue;
  }
  let problems;
  try {
    problems = readBackProblems('page', doc, render('page', doc));
  } catch (e) {
    problems = [e.message];
  }
  if (problems.length) stillCaught++;
  else fail(`${name}: stored like this it would be published, and come out different`);
}
// and the comparison itself: the same words cut into different pieces are the same; anything else is not
const sentence = (...children) => body(p(...children));
const written = (doc) => render('page', doc);
for (const [name, stored, otherFile, same] of [
  ['an address that comes back as a link', sentence(t('Write to info@zahrahasanaat.org.')), written(sentence(t('Write to '), { type: 'a', url: 'mailto:info@zahrahasanaat.org', title: null, children: [t('info@zahrahasanaat.org')] }, t('.'))), true],
  ['a word that changed', sentence(t('Write to us today.')), written(sentence(t('Write to us to-day.'))), false],
  ['a space that appeared inside a word', sentence(t('Write to info@zahrahasanaat.org.')), written(sentence(t('Write to info@zahrahasanaat.org .'))), false],
  ['two words that ran together', sentence(t('Write to us.')), written(sentence(t('Writeto us.'))), false],
  ['words that moved to another paragraph', body(p(t('one two')), p(t('three'))), written(body(p(t('one')), p(t('two three')))), false],
  ['a paragraph that went missing', body(p(t('one')), p(t('two'))), written(body(p(t('one two')))), false],
  ['a picture description that changed', body(img('/assets/a.webp', 'A red door')), written(body(img('/assets/a.webp', 'A blue door'))), false],
  ['a block setting that changed', body(block('Gallery', { caption: 'Spring 2026', children: emptyBody })), written(body(block('Gallery', { caption: 'Spring 2025', children: emptyBody }))), false],
  ['a title that changed', { title: 'One', body: emptyBody }, written({ title: 'Two', body: emptyBody }), false],
]) {
  const problems = readBackProblems('page', stored, otherFile);
  if (same && problems.length) fail(`the read-back takes ${name} for a change: ${problems.join(' | ')}`);
  if (!same && !problems.length) fail(`the read-back misses ${name}`);
}

// Random documents, as varied as the editor allows: the same must hold for every one of them. The
// characters include the ones the file format gives a meaning to, non-breaking spaces and letters from
// other alphabets; the "words" include addresses typed as plain text.
let seed = 20261128;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const CHARACTERS = ['a', 'b', 'Z', '9', ' ', ' ', ' ', '.', ',', ':', '!', '(', ')', '-', "'", '"', '*', '_', '[', ']', '&', '<', '#', NBSP, TAB, String.fromCharCode(0x645), String.fromCharCode(0xe9)];
const WORDS = [' word', ' two words', ' and', ', then', '. Next', ' (aside)', ' "quoted"', ' ends!', ' info@example.org', ' info@example.org,', ' (www.example.org)', ' https://example.org/a_b.', ' www.example.org/a(b)c'];
const randomText = (wordy) => (wordy ? Array.from({ length: 1 + Math.floor(random() * 3) }, () => pick(WORDS)).join('') : Array.from({ length: 1 + Math.floor(random() * 5) }, () => pick(CHARACTERS)).join(''));
const LINK_CHOICES = [null, null, null, LINKED, { type: 'link', attrs: { href: 'page.html', title: null } }];
function randomLine(wordy) {
  const out = [];
  let linked = null;
  for (let i = 1 + Math.floor(random() * 6); i > 0; i--) {
    if (random() < 0.3) linked = pick(LINK_CHOICES);
    const r = random();
    if (r < 0.08) out.push(BR());
    else if (r < 0.12) out.push(linked ? { ...PICTURE_NODE, marks: [linked] } : PICTURE_NODE);
    else {
      const marks = [];
      if (random() < 0.4) marks.push({ type: 'bold' });
      if (random() < 0.3) marks.push({ type: 'italic' });
      if (linked) marks.push(linked);
      const text = randomText(wordy);
      const last = out[out.length - 1];
      // (the editor never holds two neighbouring pieces of text with the same formatting)
      if (last && last.type === 'text' && JSON.stringify(last.marks || []) === JSON.stringify(marks)) last.text += text;
      else out.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text });
    }
  }
  return out;
}
function randomBlock(wordy) {
  const line = () => randomLine(wordy);
  const r = random();
  if (r < 0.5) return P(...line());
  if (r < 0.6) return H(pick([2, 3, 4]), ...line());
  if (r < 0.7) return QUOTE(P(...line()), ...(random() < 0.4 ? [P(...line())] : []));
  if (r < 0.85) return (random() < 0.5 ? UL : OL)(...Array.from({ length: 1 + Math.floor(random() * 2) }, () => LI(random() < 0.15 ? P() : P(...line()), ...(random() < 0.25 ? [UL(LI(P(...line())))] : []))));
  const columns = 1 + Math.floor(random() * 2);
  return TABLE(...Array.from({ length: 1 + Math.floor(random() * 2) }, () => ROW(...Array.from({ length: columns }, () => (random() < 0.2 ? CELL(P()) : CELL(P(...line()), ...(random() < 0.2 ? [P(...line())] : [])))))));
}
const RANDOM_DOCUMENTS = 400;
for (let n = 0; n < RANDOM_DOCUMENTS; n++) {
  const wordy = n % 4 === 3; // one in four is made of whole words and typed addresses
  const editorDoc = DOC(...Array.from({ length: 1 + Math.floor(random() * 2) }, () => randomBlock(wordy)));
  publishable(`random document ${n + 1} ${JSON.stringify(editorDoc.content).slice(0, 400)}`, editorDoc);
}
console.log(`the text editor: ${editorCases.length} everyday shapes and ${RANDOM_DOCUMENTS} random documents stored, written out and read back; ${stillCaught} of ${Object.keys(stillRefused).length} unpublishable documents still refused${failures === beforeEditor ? '' : ` (${failures - beforeEditor} problems)`}`);

// ---- 6: the largest document the validator accepts is read back quickly
// Some text takes the code that reads a file far longer than its size suggests: a page of "]" characters
// used to take minutes, and held up publishing for every page. The validator now caps what causes it.
// This document sits exactly on those caps (and is otherwise as awkward as can be); it must be accepted,
// and written out and read back in seconds.
const ROWS = LIMITS.richBrackets / 4;
const atTheLimits = body(
  p(t('a'.repeat(LIMITS.richBlockChars))), // one unbroken "word" as long as a paragraph may be
  p(t(`a${LF}`.repeat(LIMITS.richLines))), // every line break allowed inside text
  // a table is read as one piece however many cells it has: the last "]" allowed, each after a stretch of characters that have to be escaped
  { type: 'table', children: Array.from({ length: ROWS }, () => ({ type: 'tr', children: [0, 1].map(() => ({ type: 'td', children: [p(t(`${'*'.repeat(690)}]]`))] })) })) },
);
const used = { brackets: 0, lines: 0, characters: 0 };
for (const c of storedCharacters(atTheLimits.body.children)) {
  used.characters++;
  if (c.ch === ']') used.brackets++;
  if (c.ch === LF) used.lines++;
}
if (used.brackets !== LIMITS.richBrackets || used.lines !== LIMITS.richLines) fail(`the document meant to sit on the limits does not (${JSON.stringify(used)})`);
if (validateDoc('page', atTheLimits).length) fail(`a document on the limits is refused: ${validateDoc('page', atTheLimits)[0]}`);
const started = Date.now();
const limitProblems = readBackProblems('page', atTheLimits, render('page', atTheLimits));
const seconds = (Date.now() - started) / 1000;
if (limitProblems.length) fail(`a document on the limits does not read back: ${limitProblems.join(' | ')}`);
if (seconds > 30) fail(`a document on the limits took ${seconds.toFixed(1)} seconds to write out and read back`);
console.log(`the limits: a document of ${used.characters} characters with ${used.brackets} "]" and ${used.lines} line breaks was written out and read back in ${seconds.toFixed(1)} seconds`);

console.log(failures ? `${LF}${failures} FAILURES` : `${LF}ALL PASSED`);
process.exit(failures ? 1 : 0);
