/**
 * Proves the editor's safety net against the real site:
 *   1. every existing page, story and settings file passes the validator;
 *   2. every page and story survives stored -> editor -> stored unchanged,
 *      and is written back out as exactly the same .mdx text;
 *   3. a set of hostile documents is refused, and so is every link that would
 *      lead somewhere else than it seems to, with the reason in a few plain
 *      words and an explanation behind it;
 *   4. the site's own page code draws whatever the validator accepts, every
 *      look among it, and no address can add CSS of its own to a page;
 *   5. what the text editor produces can always be published, and what would
 *      not read back from its file is still refused;
 *   6. the most awkward documents the validator accepts are read back quickly;
 *   7. every reason given for refusing something is short enough to be read at
 *      once, and every explanation of one belongs to a reason that is given.
 * Run: npx tsx cms/tests/content.test.mjs
 *
 * The publish workflow runs this before it commits what it has written, so a
 * failure here stops everybody's changes. Nothing below may fail for a
 * document that the publish step accepted: what is asked of the files is in
 * cms/pipeline/check.ts, which that step asks first, and everything else is
 * tried on made-up documents. There it runs with --changed, and then looks
 * only at the files that were just written, and leaves out what takes longest
 * or says nothing about them: every look (in 4), 6 and 7.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import * as tmdx from '@tinacms/mdx';
import { draw, drawProblem, drawSite, fileProblems } from '../pipeline/check.ts';
import { BLOCKS, bodyField } from '../../lib/blocks.mjs';
import * as checks from '../shared/validate.mjs';
import { storedToEditor, editorToStored } from '../shared/convert.mjs';
import * as urls from '../shared/urls.mjs';
import { WHY, whyOf } from '../shared/why.mjs';
import { KINDS, LIMITS } from '../shared/schema.mjs';
import { harmless } from '../shared/tagging.mjs';
import * as format from '../pipeline/format.ts';
import { siteClasses } from '../../lib/looks.mjs';
import { cssUrl, link as linkOnSite } from '../../lib/url.ts';

const { default: ContentView } = await import('../../components/ContentView.tsx');
const { default: HomeView } = await import('../../components/HomeView.tsx');
const { default: PageHero } = await import('../../components/PageHero.tsx');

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

const { KEPT_OFF_SITE, IFRAME_HOSTS, frameAddress } = urls;
const { readBack, render } = format;
// every reason that any of the checks below gives is kept, to be looked at in 7
const reasons = new Set();
const kept = (check) => (...given) => {
  const said = check(...given);
  for (const reason of [said].flat()) if (reason) reasons.add(reason);
  return said;
};
const validateDoc = kept(checks.validateDoc);
const slugProblem = kept(checks.slugProblem);
const urlProblem = kept(urls.urlProblem);
const readBackProblems = kept(format.readBackProblems);

const NUL = String.fromCharCode(0);
const RLO = String.fromCharCode(0x202e); // right-to-left override
const TAB = String.fromCharCode(9);
const LF = String.fromCharCode(10);
const BACKSLASH = String.fromCharCode(92);
const NBSP = String.fromCharCode(0xa0);

// ---- 1 + 2: the real content
let docs = 0;
let rewritten = 0;
const onlyChanged = process.argv.includes('--changed');
const justWritten = onlyChanged ? execFileSync('git', ['ls-files', '--modified', '--others', '--exclude-standard', '-z', '--', 'content'], { encoding: 'utf8' }).split(NUL) : [];
const asked = (file) => fs.existsSync(file) && (!onlyChanged || justWritten.includes(file));
// (git keeps no empty folder: when every story is off the website, there is none)
const namesIn = (dir) =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => f.slice(0, -4));
for (const [dir, kind] of [
  ['content/pages', 'page'],
  ['content/stories', 'story'],
]) {
  for (const name of namesIn(dir)) {
    const file = `${dir}/${name}.mdx`;
    if (!asked(file)) continue;
    docs++;
    const raw = fs.readFileSync(file, 'utf8');
    const checked = fileProblems(kind, name, raw);
    for (const problem of checked.found) fail(`${name}.mdx ${problem}`);
    if (checked.differsInLayout) rewritten++;
  }
}
const settings = {};
for (const kind of ['home', 'site']) {
  const file = `content/settings/${kind}.json`;
  if (!asked(file)) continue;
  docs++;
  settings[kind] = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = validateDoc(kind, settings[kind]);
  if (errors.length) fail(`${kind}.json does not validate: ${errors.slice(0, 4).join(' | ')}`);
  const undrawn = drawProblem(kind, settings[kind]);
  if (undrawn) fail(`${kind}.json: ${undrawn}`);
}
// Pages, stories and the hand-written files in public/ share one set of web addresses: no two may have the same one.
// (The publish step sees to it for what it writes.)
const [pageNames, storyNames] = onlyChanged ? [[], []] : [namesIn('content/pages'), namesIn('content/stories')];
for (const name of pageNames) if (storyNames.includes(name)) fail(`"${name}" is both a page and a story; only one of them can be at ${name}.html`);
const handWritten = onlyChanged ? [] : fs.readdirSync('public').filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));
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
const THEIRS = 'https://cdn.attacker.example'; // a site an editor could control, and change after publishing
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
  'link over plain http': body(link('http://www.example.org/')),
  'link over plain http whose words name another site': body(p({ type: 'a', url: 'http://www.evil.example', title: null, children: [t('www.example.org')] })),
  'an address typed as words, with letters of another alphabet': body(p({ type: 'a', url: `http://www.ex${String.fromCharCode(0x430)}mple.org`, title: null, children: [t(`www.ex${String.fromCharCode(0x430)}mple.org`)] })),
  'a look-alike of our email address in the address of a contact card': body(block('ContactCard', { address: 'Write to info@zahrahasanaat.org.pay.example or come by' })),
  'the same in its note': body(block('ContactCard', { note: 'info@zahra-hasanaat.org' })),
  'contact address that adds someone else': body(block('ContactCard', { email: 'info@zahrahasanaat.org?bcc=thief%40evil.example' })),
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
  'focus on phones breaking out of css': { title: 'x', heroFocusPhone: '50% 10%; background:url(//evil.example)', body: emptyBody },
  'hero image via script': { title: 'x', heroImage: 'javascript:alert(1)', body: emptyBody },
  'related link via script': { title: 'x', body: emptyBody, related: [{ title: 'x', links: [{ label: 'x', href: 'javascript:alert(1)' }] }] },
  'body is a string of html': { title: 'x', body: '<script>alert(1)</script>' },
  'curly brackets in text (they make the whole page unreadable)': body(p(t('a stipend of {500}'))),
  'a curly bracket in a picture description': body(p({ type: 'img', url: '/assets/a.webp', alt: 'a { b', caption: null, children: [t('')] })),
  'a curly bracket in a block setting': body(block('Gallery', { caption: 'x }', children: { type: 'root', children: [] } })),
  'a paragraph starting with import': body(p(t('import x from "y"'))),
  'words that only keep a place': body(p(t('Write here.'))),
  'an editor marker left in text': body(p(t(`word${String.fromCharCode(0x2061, 0x2062, 0x2063, 0x2064)}`))),

  // pictures and videos kept on another site: whoever runs that site can swap the file after the page is published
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
  'one bracket more than the limit, spread over the page': body(...Array.from({ length: LIMITS.richBrackets + 1 }, (_, i) => p(t('see [<'[4 + (i % 2)])))),
  'brackets past the limit in picture descriptions': body(img('/assets/a.webp', '!['.repeat(LIMITS.richBrackets / 2)), img('/assets/a.webp', '['.repeat(LIMITS.richBrackets / 2 + 1))),
  'brackets past the limit in block settings': body(block('ContactCard', { address: '<'.repeat(LIMITS.richBrackets), note: '<' })),
  'one character more than a page may have': body(...Array.from({ length: Math.ceil((LIMITS.richChars + 1) / 1000) }, () => p(t('a word '.repeat(150).slice(0, 1000))))),
  'one uploaded picture more than a page may have': body(...Array.from({ length: LIMITS.pictures + 1 }, (_, i) => img(`/assets/uploads/cms/${String(i).padStart(40, '0')}.webp`))),
  'one line break more than the limit inside text': body(p(t(`a${LF}`.repeat(LIMITS.richLines + 1)))),
  'line breaks past the limit in picture descriptions': body(...Array.from({ length: 3 }, () => img('/assets/a.webp', LF.repeat(Math.ceil((LIMITS.richLines + 1) / 3))))),
  'line breaks past the limit in picture captions': body(...Array.from({ length: 3 }, () => img('/assets/a.webp', 'x', LF.repeat(Math.ceil((LIMITS.richLines + 1) / 3))))),
  'line breaks past the limit in a block setting': body(block('ContactCard', { email: 'a@b.co', address: `a${LF}`.repeat(LIMITS.richLines + 1) })),
  'a paragraph one character over the limit': body(p(t('a'.repeat(LIMITS.richBlockChars + 1)))),
  'a paragraph over the limit, in several pieces': body(p(t('a '.repeat(LIMITS.richBlockChars / 4), { bold: true }), t('b '.repeat(LIMITS.richBlockChars / 4 + 1)))),
  'a list item over the limit': body({ type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('a'.repeat(LIMITS.richBlockChars + 1))] }] }] }),
  'settings that are too much only together': body(...Array.from({ length: Math.ceil(LIMITS.docBytes / LIMITS.text) }, () => block('ContactCard', { address: 'x'.repeat(LIMITS.text) }))),
  'blank space past the limit between pictures': body(block('Gallery', { children: { type: 'root', children: [p(t(' '.repeat(LIMITS.richBlockChars + 1)))] } })),
  'blank space past the limit between buttons': body(block('ButtonRow', { children: { type: 'root', children: [p(t(' '.repeat(LIMITS.richBlockChars + 1)))] } })),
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
const card = validateDoc('page', body(block('ContactCard', { address: 'Hall 2, near the station. connect@zahrahasanaat.org, a.name+x@hospital.example', note: 'or x@humrahekhair.org' })));
if (card.length) fail(`the email addresses in an ordinary contact card are refused: ${card[0]}`);
// each problem says where it is, for the editor to go there
const row = { type: 'root', children: [p({ type: 'a', url: '', title: null, children: [t('Help a family')] })] };
const list = { type: 'ul', children: [{ type: 'li', children: [{ type: 'lic', children: [t('One')] }] }, { type: 'li', children: [{ type: 'lic', children: [t('Your heading')] }] }] };
mustRefuse('page', 'a button that leads nowhere', body(block('ButtonRow', { children: row })));
const places = checks.problemsOf('page', { ...body(p(t('x')), block('ButtonRow', { children: row }), block('CoverCard', { children: { type: 'root', children: [p(t('x')), list] } })), related: [{ title: 'More', links: [{ label: 'x', href: 'about.html' }, { label: 'y', href: 'http://x.org' }] }] });
const at = places.map((one) => `${one.at.join('.')}: ${checks.shortly(one)}`).sort().join(' | ');
if (at !== 'body.children.1.props.children.children.0: "Help a family" has no link | body.children.2.props.children.children.1.children.1.children.0: Still says "Your heading" | related.0.links.1.href: Link must start with https://, not http://') fail(`the places of what is wrong: ${at}`);
// an entry that was only just added is not published
const added = (nav) => checks.problemsOf('site', { siteTitle: 'x', footer: {}, nav }).map((one) => `${one.at.join('.')}: ${checks.shortly(one)}`).join(' | ');
for (const [nav, says] of [
  [[{ label: 'Programs', href: 'about.html' }, {}], 'nav.1: This is not filled in yet'],
  [[{ label: 'Programs', href: '' }], 'nav.0: This is not filled in yet'],
  [[{ label: 'Programs', children: [{ label: 'Medical', href: 'medical.html' }, { href: 'about.html' }] }], 'nav.0.children.1: This is not filled in yet'],
]) if (added(nav) !== says) fail(`an empty entry of the menu: ${added(nav)}`);
for (const group of ['look', 'title']) if (checks.problemsOf('page', { ...body(p(t('x'))), related: [{ [group]: group === 'look' ? 'none' : 'More' }] }).length) fail(`links at the end that only have a ${group} are refused`);
const menu = { siteTitle: 'x', nav: [{ label: 'x', href: 'javascript:alert(1)', children: [{ label: 'y', href: 'data:text/html,x' }] }] };
hostileCount++;
if (validateDoc('site', menu).length >= 2) refused++;
else fail('hostile menu accepted');
mustRefuse('__proto__', 'prototype kind', {});

// A homepage and menus with something in every field, made up from the schema: whatever is written further
// down about the site's own page code holds for any settings, not only for those the website has today.
const SAMPLE = { string: 'x', text: 'x', link: 'a.html', image: '/assets/a.webp', video: '/assets/video/a.mp4', iframe: VIDEO, focus: '50% 30%', boolean: true, tags: ['x'], slugs: ['story-x'] };
const sampleOf = (field) => {
  if (field.pattern) return { email: 'a@b.co', phone: '+91 22 1234 5678' }[field.pattern];
  if (field.type === 'select') return field.options[0].value;
  if (field.type === 'number') return field.min;
  if (field.type === 'object') return filled(field.fields);
  if (field.type === 'list') return [filled(field.fields)];
  if (field.type === 'richtext') return { type: 'root', children: [field.blocks === 'all' ? p(t('x')) : img('/assets/a.webp')] };
  return SAMPLE[field.type];
};
const filled = (fields) => Object.fromEntries(fields.map((field) => [field.name, sampleOf(field)]));
const home = filled(KINDS.home.fields);
const site = filled(KINDS.site.fields);
for (const [kind, { fields }] of Object.entries(KINDS)) if (validateDoc(kind, filled(fields)).length) fail(`the made-up ${kind} is refused: ${validateDoc(kind, filled(fields))[0]}`);

// the homepage and the menus: every group the site's page code reads without checking must be there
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
// every setting that holds text or a list has its limit
const tooMuch = (field) =>
  ({
    string: () => 'x'.repeat((field.max || LIMITS.string) + 1),
    text: () => 'x'.repeat((field.max || LIMITS.text) + 1),
    tags: () => Array(LIMITS.tags + 1).fill('x'),
    slugs: () => Array(LIMITS.tags + 1).fill('story-x'),
    list: () => Array(LIMITS.listItems + 1).fill(filled(field.fields)),
  })[field.type]?.();
for (const [kind, { fields }] of Object.entries(KINDS)) {
  for (const field of fields) if (tooMuch(field)) mustRefuse(kind, `${kind}: too much in "${field.name}"`, { ...filled(fields), [field.name]: tooMuch(field) });
}
for (const [name, { fields }] of Object.entries(BLOCKS)) {
  for (const field of fields) if (tooMuch(field)) mustRefuse('page', `${name}: too much in "${field.name}"`, body(block(name, { [field.name]: tooMuch(field) })));
}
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
mustRefuse('hek', 'more text than a piece of a Humrahe Khair page may have', { text: { [KEY]: [{ t: 'text', v: 'x'.repeat(LIMITS.text + 1) }] } });
mustRefuse('hek', 'more pieces of text than a Humrahe Khair page may have', { text: { [KEY]: Array(LIMITS.richNodes + 1).fill({ t: 'br' }) } });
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
// A link that would lead somewhere else than it seems to is refused, and the editor says why ("This link …").
const CYRILLIC_A = String.fromCharCode(0x430); // looks exactly like an a
const HTTPS = 'https:' + '//';
const misleading = [
  [/^must start with https:[/][/], not http:[/][/]$/, 'http://www.example.org/', 'HTTP://example.org', 'http://contribute.zahrahasanaat.org/', 'http://203.0.113.7/donate'],
  [/^has an unusual letter in the site's name$/, `https://contribute.z${CYRILLIC_A}hrahasanaat.org/`, 'https://xn--zahrahasanat-abc.org/', 'https://www.xn--80ak6aa92e.example/x', `mailto:info@z${CYRILLIC_A}hrahasanaat.org`],
  [/^only looks like our own address$/, 'https://contribute-zahrahasanaat.org/?campaign=11530', 'https://contribute.zahrahasanaat.org.pay.example/', 'https://zahra-hasanaat.org', 'https://zahrahasanaat.com/', 'mailto:info@zahrahasanaat.org.example'],
  [/^must not have an @ before the site's name$/, 'https://contribute.zahrahasanaat.org@evil.example/', 'https://user:pw@evil.example/', 'https://@evil.example/'],
  [/^does not have a valid site name$/, 'https://203.0.113.7/donate', 'https://203.0.113.7:8443/donate', 'https://[2001:db8::1]/', 'https://localhost/', 'https://evil.example:8443/', 'https://ev%69l.example/', 'https://evil.example./', 'https://evil_site.example/'],
  [/^must start with https:[/][/]( and the site's name)?$/, '//evil.example', 'https:evil.example', 'https:/evil.example', `${HTTPS}/evil.example`],
  [/^must not contain "[/][/]"$/, './/evil.example', '/.//evil.example', '/%2e//evil.example', '/%2E/.//evil.example', 'about.html//evil.example'],
  [/^must not contain "[.][.]"$/, '..//evil.example', '../../other-site/', '%2e%2e/other-site/'],
  [/^is not one plain email address$/, 'mailto:info@zahrahasanaat.org,thief@evil.example', 'mailto:?to=thief@evil.example', 'mailto:info%40zahrahasanaat.org%2Cthief%40evil.example', 'mailto:info@zahrahasanaat.org;thief@evil.example'],
  [/^may only fill in an email's subject and text$/, ...['bcc=thief@evil.example', 'cc=thief@evil.example&subject=Gift', 'subject=Gift&BCC=thief@evil.example', 'to=thief@evil.example', 'b%63c=thief@evil.example', 'subject=Gift%0D%0ABcc:thief@evil.example', 'subject=Gift&amp;bcc=thief@evil.example', 'attach=/etc/passwd'].map((more) => `mailto:info@zahrahasanaat.org?${more}`)],
  [/^leads to a program [(][.]exe[)]$/, 'https://evil.example/invoice.exe', 'https://evil.example/invoice.EXE?download=1', 'https://evil.example/invoice.exe/download', 'https://evil.example/get?file=invoice%2Eexe&x=1', 'https://evil.example/invoice.exe.', 'assets/invoice.exe'],
  [/^leads to a program [(][.][a-z0-9]+[)]$/, ...['apk', 'dmg', 'pkg', 'msi', 'msix', 'bat', 'cmd', 'scr', 'jar', 'js', 'vbs', 'ps1', 'hta', 'lnk', 'iso'].map((ending) => `https://evil.example/files/update.${ending}`)],
  [/^leads to no page of this website$/, 'getinvolved', 'about', 'about.htm', 'example.org/help', 'www.example.org', '#', '#/example.org', 'about.html.', 'about html', '?page=about.html'],
  [/^is not a valid phone link$/, 'tel:*21*0123456789#', 'tel:%2A21%2A0123456789%23', 'tel:12'],
  [/^must start with https:[/][/], mailto: or tel:$/, 'sms:+100', 'whatsapp://send?phone=1', 'ftp://example.org/x', 'intent://scan/#Intent;end', 'javascript:alert(1)'],
];
for (const [reason, ...links] of misleading) {
  for (const u of links) {
    const said = urlProblem(u, 'link') || '';
    if (!reason.test(said)) fail(`the link ${u} is ${said ? `refused with another reason: "${said}"` : 'accepted'}`);
    if (said && !whyOf(said) && !said.startsWith('must start with https://')) fail(`the editor does not explain why the link ${u} is refused: "${said}"`);
  }
}
// what only resembles these is fine
for (const u of [
  'https://zahrahasanaat.org',
  'https://humrahekhair.zahrahasanaat.org/2025/index.html',
  'https://www.instagram.com/zahra.hasanaat/',
  'https://www.youtube.com/@ZahraHasanaat',
  'https://web.archive.org/web/20240424093436/https://newshindindia.com/news/5157/',
  'https://web.archive.org/web/2024/https://www.iso.org/',
  `https://ur.wikipedia.org/wiki/${String.fromCharCode(0x645, 0x645, 0x628, 0x626, 0x6cc)}`,
  'https://www.google.com/maps?q=Mazaar-e-Qutbi,+Pokhran+Road+No.+1,+Thane+West',
  'https://example.org/annual-report.pdf',
  'mailto:info@zahrahasanaat.org?subject=May%20I%20visit?&body=Salaam%0D%0AFrom',
  'MAILTO:qjsp.office+forms@fatemidawat.com',
  'stories.html#theme=Food%20aid',
  'index.html#programs',
  '/contribute.html',
]) {
  if (urlProblem(u, 'link')) fail(`good link refused: ${u} (${urlProblem(u, 'link')})`);
}
// and whatever the content says, the site's own pages stay on the site
for (const u of ['.//evil.example', '/.//evil.example', './/.//evil.example/x', '/evil.example']) if (!linkOnSite(u).startsWith('/evil.example')) fail(`the link ${u} becomes ${linkOnSite(u)}`);
// (an address typed as words is a link on the page, which must not be over http either)
const typed = draw(ContentView, { kind: 'page', site: { siteTitle: 'x', nav: [], footer: {} }, doc: { title: 'x', body: parse('Visit www.example.org/a today.') } });
if (!typed.includes('<a href="https://www.example.org/a"')) fail(`the address "www.example.org/a" in a text leads elsewhere: ${typed.slice(typed.indexOf('Visit') - 40).slice(0, 200)}`);
if (linkOnSite('./about.html') !== '/about.html' || linkOnSite('about.html') !== '/about.html') fail('a link to a page of the site leads elsewhere');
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
console.log(`hostile input: ${refused} of ${hostileCount} refused, and ${misleading.reduce((sum, [, ...links]) => sum + links.length, 0)} misleading links`);

// what YouTube hands out for a video becomes the one address a page may frame; anything else stays as it is, and is refused as before
for (const copied of [
  'https://www.youtube.com/watch?v=2WxlcQOZ7Vk',
  'https://www.youtube.com/watch?app=desktop&v=2WxlcQOZ7Vk&list=PL0123456789&t=30s',
  'https://youtu.be/2WxlcQOZ7Vk?si=abcdefgh',
  'https://m.youtube.com/shorts/2WxlcQOZ7Vk',
  'youtube.com/live/2WxlcQOZ7Vk',
  'https://www.youtube.com/embed/2WxlcQOZ7Vk?si=abcdefgh',
]) {
  if (frameAddress(copied) !== VIDEO) fail(`the address of a video is not understood: ${copied}`);
}
for (const other of [
  VIDEO,
  'https://www.youtube.com/playlist?list=PL0123456789',
  'https://www.youtube.com/watch?v=short',
  'https://www.youtube.com.evil.example/watch?v=2WxlcQOZ7Vk',
  'https://evil.example/?to=https://youtu.be/2WxlcQOZ7Vk',
  'https://apply.zahrahasanaat.org/',
]) {
  if (frameAddress(other) !== other) fail(`an address is changed that is no video's: ${other}`);
}
if (!urlProblem(frameAddress('https://www.youtube.com/embed/videoseries?list=PL0123456789'), 'iframe')) fail('a playlist gets through as a video');

// ---- 4: the site's own page code
const before = failures;
// 4a. Whatever the validator accepts, the site can draw. A settings file that it could not draw would stop
// the whole site from building: so each group and field is taken out in turn, and wherever the validator
// still accepts the document, the page code must still draw it.
const settingPaths = (fields, base = []) => fields.flatMap((f) => [[...base, f.name], ...(f.type === 'object' ? settingPaths(f.fields, [...base, f.name]) : [])]);
const changed = (doc, where, value) => {
  const copy = JSON.parse(JSON.stringify(doc));
  let at = copy;
  for (const key of where.slice(0, -1)) at = at?.[key];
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
const section = (props) => block('Section', props);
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
  const page = (doc) => draw(ContentView, { kind: 'page', doc: { title: 'x', body: emptyBody, ...doc }, site });
  for (const [where, style, ...wanted] of [
    ['the homepage hero', styleOf(draw(HomeView, { site, home: { ...home, hero: { ...home.hero, image: picture } }, featured: [] }), '<section class="hero'), '--hero-img'],
    ['a page banner', styleOf(draw(PageHero, { title: 'x', heroImage: picture }), '<section class="page-hero'), '--hero-img', '--longest'],
    ['a page banner with a focal point', styleOf(page({ heroImage: picture, heroFocus: '50% 10%' }), '<section class="page-hero'), '--hero-img', '--hero-pos', '--longest'],
    ['a photo behind a section', styleOf(page(body(section({ image: picture }), p(t('x')))), '<div class="part'), '--behind'],
    ['a photo behind a section with a focal point', styleOf(page(body(section({ image: picture, focus: '50% 10%' }), p(t('x')))), '<div class="part'), '--behind', '--focus'],
  ]) {
    const found = declarations(style);
    if (found.length !== wanted.length || found.some((d, i) => !d.startsWith(`${wanted[i]}:`))) fail(`${where}: the address ${shown} adds CSS of its own: ${style.slice(0, 200)}`);
    const value = found.length ? found[0].slice(`${wanted[0]}:`.length) : '';
    const inside = value.slice(5, -2);
    if (!value.startsWith('url("') || !value.endsWith('")') || [...'"()' + "'" + BACKSLASH + ' ' + LF].some((ch) => inside.includes(ch))) fail(`${where}: the address ${shown} is not held inside one url("..."): ${value.slice(0, 200)}`);
  }
  if (cssUrl(picture).split('"').length !== 3) fail(`cssUrl lets a quote through: ${shown}`);
}
// an ordinary picture is written exactly as before
if (cssUrl('/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg') !== 'url("/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg")') fail('cssUrl changes an ordinary address');
if (cssUrl('assets/uploads/cms/0123456789012345678901234567890123456789.webp') !== 'url("/assets/uploads/cms/0123456789012345678901234567890123456789.webp")') fail('cssUrl changes an uploaded picture');
if (cssUrl('') !== undefined || cssUrl(null) !== undefined) fail('cssUrl makes something of no picture at all');
if (styleOf(draw(HomeView, { site, home, featured: [] }), '<section class="hero') !== `--hero-img:url("${home.hero.image}")`) fail('the homepage hero is not drawn with its own photo');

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
// a Section after some words begins a part there: every word is drawn once, in its order
const pageOf = (...pieces) => draw(ContentView, { kind: 'page', site, doc: { title: 'x', body: parse(pieces.join(LF + LF)) } });
// the words that Google gets wrong may be many, other lists not as many
const entriesOf = (n) => Array.from({ length: n }, () => ({ from: 'x', label: 'x', href: 'about.html' }));
const clearerOf = (n) => validateDoc('site', { ...site, languages: { ...site.languages, clearer: entriesOf(n).map(({ from }) => ({ from })) } });
const menuOf = (n) => validateDoc('site', { ...site, nav: entriesOf(n).map(({ label, href }) => ({ label, href })) });
if (clearerOf(1000).length || !clearerOf(1001).length || menuOf(300).length || !menuOf(301).length) fail(`a list holds as many entries as it may: ${[clearerOf(1000), clearerOf(1001), menuOf(300), menuOf(301)].map((said) => said.join(' | ').slice(0, 120)).join(' / ')}`);
// an entry that is half filled in is no use: the problem is where the words are missing, so that the editor can lead there
const lacking = (languages) => checks.problemsOf('site', { ...site, languages: { ...site.languages, ...languages } }).map(({ at, what }) => `${at.join('.')} ${what}`)[0];
for (const [entry, at] of [[{ to: 'x' }, 'from'], [{ from: '' }, 'from'], [{}, 'from']]) if (lacking({ clearer: [{ from: 'x' }, entry] }) !== `languages.clearer.1.${at} is required`) fail(`clearer English for nothing: ${lacking({ clearer: [{ from: 'x' }, entry] })}`);
for (const [one, at] of [[{ from: 'x', to: 'y' }, 'language'], [{ language: 'hi', to: 'x' }, 'from'], [{ language: 'hi', from: 'x', to: '' }, 'to']]) if (lacking({ corrections: [one] }) !== `languages.corrections.0.${at} is required`) fail(`a correction of nothing, by nothing, or in no language: ${lacking({ corrections: [one] })}`);
if (lacking({ names: [{ hi: 'x' }] }) !== 'languages.names.0.name is required' || lacking({ names: [{ name: 'x' }], corrections: [{ language: 'hi', from: 'x', to: 'y' }] })) fail(`how a name is written, without the name: ${lacking({ names: [{ hi: 'x' }] })}`);
if (lacking({ offered: [{}] }) !== 'languages.offered.0.language is required') fail(`a language that is none: ${lacking({ offered: [{}] })}`);
// the number under a row of photos belongs to public/site.js, which writes into it: Google's translator would put its own in that place
if (!/<p class="carousel-count"[^>]* translate="no">/.test(draw(ContentView, { kind: 'page', site, doc: { title: 'x', body: parse(`<Carousel>${LF}  ![one](/assets/a.webp)${LF}${LF}  ![two](/assets/b.webp)${LF}</Carousel>`) } }))) fail('the number under a row of photos is for no translator');
// a verse or a hadith is not for a translator either, whether its Arabic stands above it or only its source below it. A quotation of somebody else is
for (const [words, stays] of [
  [`قل هو الله احد${LF}${LF}> “Say: He is Allah, the One.”`, true], [`> “He is Allah, the One.”${LF}>${LF}> — Qur’an 112:1`, true], [`> “Fast and you will be healthy.”${LF}>${LF}> — Rasulullah SA`, true],
  [`> “Knowledge is better than wealth.”${LF}>${LF}> — Maulana Ali AS`, true], [`> “We thank all who came.”${LF}>${LF}> — Syedna Taher Fakhruddin TUS`, false], [`> “It is as good as home.”${LF}>${LF}> — Ali, a student`, false],
]) {
  const quotation = /<blockquote[^]*<[/]blockquote>/.exec(draw(ContentView, { kind: 'page', site, doc: { title: 'x', body: parse(`Some words first.${LF}${LF}${words}`) } }))?.[0] || '';
  if (!quotation || quotation.includes('translate="no"') !== stays) fail(`a quotation that ${stays ? 'stays as it is' : 'may be translated'}: ${quotation}`);
}
// a page that stays in English: Google leaves all of its words alone, and says nothing of it itself (public/languages.js)
const mainOf = (kind, english) => /<main [^>]*>/.exec(draw(ContentView, { kind, site: { ...site, languages: { english: 'It "stays"' } }, doc: { title: 'x', body: emptyBody, english } }))[0];
if (mainOf('page', true) !== '<main id="main" tabindex="-1" translate="no" data-english="It &quot;stays&quot;">' || mainOf('story', true) !== mainOf('page', true)) fail(`a page that stays in English says so: ${mainOf('page', true)}`);
if ([undefined, null, false].some((not) => mainOf('page', not) !== '<main id="main" tabindex="-1">')) fail(`every other page is translated: ${mainOf('page')}`);
const inOrder = (drawn, words) => {
  const html = drawn.replaceAll('\u00a0', ' '); // words that stay on one line
  return words.every((w, i) => html.split(w).length === 2 && (!i || html.indexOf(words[i - 1]) < html.indexOf(w)));
};
const banded = pageOf('first words', '<Section background="green" />', 'second words', '## A heading', '<Section background="sand" />', 'third words', '<Section background="night" />', '- fourth words');
if (!inOrder(banded, ['first words', 'second words', 'A heading', 'third words', 'fourth words'])) fail('words are lost or out of order in a page with several looks');
if (['ivory', 'green', 'sand', 'night'].some((ground) => banded.split(`part--${ground}`).length !== 2)) fail('a Section in the middle of the words does not begin a part of its own');
// a photo among words that stand on one side goes on the other, also where it comes before the heading
const sided = pageOf('<Section text="left" />', 'first words', '![one photo](/assets/a.jpg)', 'second words', '<Section text="right" />', '![two photo](/assets/b.jpg)', '## A heading', 'third words');
if (!inOrder(sided, ['first words', 'one photo', 'second words', 'two photo', 'A heading', 'third words'])) fail('words or photos are lost or out of order where a photo stands beside its words');
if (sided.split('media-row--plain').length !== 3) fail('a photo among words that stand on one side does not go on the other');
// where the site has little gold, or none, a page is laid out as if no drawing had been chosen for it: no half of a section stays empty
const gilded = (gold, look, ...pieces) => draw(ContentView, { kind: 'page', site: { ...site, look: { gold } }, doc: { title: 'x', look, body: parse(['first words', ...pieces].join(LF + LF)) } });
for (const gold of ['full', 'quiet', 'none']) {
  const same = gilded(gold, { header: 'wheel', drawing: 'bowl' }, '## A heading', '<Section art="lustre" />', 'second words') === gilded(gold, { header: 'plain', drawing: 'none' }, '## A heading', 'second words');
  if (same !== (gold !== 'full')) fail(`gold “${gold}”: the drawings chosen for a page ${same ? 'are gone' : 'still have their room'}`);
}

// 4d. Every choice that any setting offers can be published and drawn, and shows: no two choices of a setting give
// the same page. The choices are read from the schema, so one that is added there is tried here from then on.
const choicesIn = (fields, base = []) =>
  fields.flatMap((f) => (f.type === 'select' ? [[[...base, f.name], f.options.map((o) => o.value)]] : f.type === 'object' ? choicesIn(f.fields, [...base, f.name]) : f.type === 'list' ? choicesIn(f.fields, [...base, f.name, 0]) : []));
// a heading, a text, three short topics and a list: something for every setting of a section to act on
// (enough of them for two columns, and more than one paragraph for a timeline)
const words = [['h2', 'A heading'], ['p', 'Some words. '.repeat(45).trim()], ['p', 'And more.'], ...['One', 'Two', 'Three'].flatMap((topic) => [['h3', topic], ['p', `About ${topic}.`]])].map(([type, text]) => ({ type, children: [t(text)] }));
const pointsOf = (...things) => ({ type: 'ul', children: things.map((thing) => ({ type: 'li', children: [{ type: 'lic', children: [t(thing)] }] })) });
const twoThings = pointsOf('this', 'that');
// two looks of a card draw what its facts count (lib/facts.ts), so there has to be something to count
const facts = pointsOf('Five kitchens', 'Nine schools');
const inBlock = ({ images, buttons }) => ({ type: 'root', children: images ? [...'abcde'].map((name) => img(`/assets/${name}.webp`)) : buttons ? [link('a.html')] : [p(t('Inside.')), facts] });
// the build knows the size of every photo (lib/content.ts), and a gallery needs it
const withSizes = (doc) => JSON.parse(JSON.stringify(doc), (key, v) => (v && (v.type === 'img' || v.image) ? { ...v, picture: { w: 1200, h: 800, copies: [['/assets/a.webp', 1200]] } } : v));
const tried = [];
for (const [name, info] of Object.entries(BLOCKS)) {
  const full = filled(info.fields);
  if (full.children) full.children = inBlock(info);
  const least = { ...(full.children ? { children: full.children } : {}), ...(name === 'MediaText' ? { image: full.image } : {}) };
  const among = (props) => ({ title: 'x', body: { type: 'root', children: [p(t('First words.')), words[0], block(name, props), ...words.slice(1), twoThings] } });
  for (const [[setting], values] of choicesIn(info.fields)) tried.push(['page', `${name}: ${setting}`, values, [least, full].map((props) => (value) => among({ ...props, [setting]: value }))]);
}
for (const kind of ['page', 'story', 'home', 'site']) {
  const full = filled(KINDS[kind].fields);
  if (full.body) full.body = { type: 'root', children: [p(t('First words.')), ...words, twoThings] };
  if (full.related) full.related[0].links = Array(3).fill(full.related[0].links[0]);
  // (the look of a header without a photo needs a page that has none. And what is put right in a translation shows on no page of ours)
  for (const [where, values] of choicesIn(KINDS[kind].fields)) if (!where.includes('corrections')) tried.push([kind, `${kind}: ${where.join('.')}`, values, [full, ...(full.heroImage ? [{ ...full, heroImage: undefined }] : [])].map((doc) => (value) => changed(doc, where, value))]);
}
if (onlyChanged) tried.length = 0;
let choices = 0;
for (const [kind, what, values, documents] of tried) {
  const looksOf = values.map((value) => {
    choices++;
    return documents
      .map((make) => {
        const doc = make(value);
        const filed = kind === 'page' || kind === 'story';
        const problems = filed ? fileProblems(kind, `${kind}-x`, render(kind, doc)).found : [...validateDoc(kind, doc), drawProblem(kind, doc)].filter(Boolean);
        if (problems.length) fail(`${what} “${value}”: ${problems[0]}`);
        return problems.length ? '' : kind === 'home' ? drawSite(site, doc) : filed ? draw(ContentView, { kind, doc: withSizes(doc), site }) : siteClasses(doc.look) + drawSite(doc, home);
      })
      .join('');
  });
  values.forEach((value, i) => {
    if (looksOf.indexOf(looksOf[i]) !== i) fail(`${what}: “${value}” gives the same page as “${values[looksOf.indexOf(looksOf[i])]}”`);
  });
}
console.log(`the site's page code: ${drawn} settings documents and ${choices} looks drawn, ${HOSTILE_PICTURES.length} hostile picture addresses contained${failures === before ? '' : ` (${failures - before} problems)`}`);

// ---- 5: what the text editor produces can be published
// The editor's own JSON for a document, as cms/admin/text/arrange.ts hands it to editorToStored.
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

// ---- 6: the most awkward documents the validator accepts are read back quickly
// Some text takes the code that reads a file far longer than its size suggests: a page of "]" characters
// used to take minutes, and held up publishing for every page. The validator now caps what causes it.
// These are the worst shapes known, each of them exactly on the caps it is about: one more character is
// refused, and as it is it must be written out and read back in seconds. (The publish step does that some
// three times over for each document, and refuses one that takes it more than a minute.)
const listOf = (unit) => ({ type: 'ul', children: Array.from({ length: LIMITS.richChars / 100 }, () => ({ type: 'li', children: [{ type: 'lic', children: [t(unit.repeat(100))] }] })) });
const tableOf = (text) => ({ type: 'table', children: Array.from({ length: LIMITS.richChars / text.length / 2 }, () => ({ type: 'tr', children: [0, 1].map(() => ({ type: 'td', children: [p(t(text))] })) })) });
const lineBreaks = `a${LF}`.repeat(LIMITS.richLines);
const unbroken = p(t('a'.repeat(Math.min(LIMITS.richBlockChars, LIMITS.richChars - lineBreaks.length))));
const awkward = {
  // a list and a table are read as one piece, however many items or cells they have
  'a list of underscores': [[listOf('_')], 'x'],
  'a table of underscores': [[tableOf('_'.repeat(5000))], 'x'],
  'a table with every bracket allowed': [[tableOf(`${'*'.repeat((2 * LIMITS.richChars) / LIMITS.richBrackets - 2)}]]`)], ']'],
  'every line break allowed, and unbroken words as long as a paragraph may be': [[p(t(lineBreaks)), ...Array.from({ length: (LIMITS.richChars - lineBreaks.length) / unbroken.children[0].text.length }, () => unbroken)], LF],
};
let slowest = 0;
for (const [name, [children, more]] of onlyChanged ? [] : Object.entries(awkward)) {
  const doc = body(...children);
  const refused = validateDoc('page', doc);
  if (refused.length) fail(`${name}: a document on the limits is refused: ${refused[0]}`);
  if (!validateDoc('page', body(...children, p(t(more)))).length) fail(`${name}: the document meant to sit on the limits does not`);
  const started = Date.now();
  const misread = readBackProblems('page', doc, render('page', doc));
  const seconds = (Date.now() - started) / 1000;
  if (misread.length) fail(`${name}: a document on the limits does not read back: ${misread[0]}`);
  if (seconds > 20) fail(`${name}: a document on the limits took ${seconds.toFixed(1)} seconds to write out and read back`);
  slowest = Math.max(slowest, seconds);
}
if (!onlyChanged) console.log(`the limits: ${Object.keys(awkward).length} documents as awkward as they may be were written out and read back; the slowest took ${slowest.toFixed(1)} seconds`);

// ---- 7: the reasons, and what explains them
if (!onlyChanged) {
  // (without what stands before it, which says where: "Page content › part 2 › link "…": must start with https://")
  const long = [...reasons].filter((r) => r.replace(/^(?:[^]*›)?[^]*?: /, '').length > 80);
  if (long.length) fail(`${long.length} reasons are too long to be read at once: ${long.slice(0, 5).join(' | ')}`);
  const idle = WHY.map(([says]) => says).filter((says) => ![...reasons].some((r) => r.includes(says)));
  if (idle.length) fail(`these explanations belong to no reason that is given: ${idle.join(' | ')}`);
  console.log(`the reasons: ${reasons.size} given, ${WHY.length} explanations`);
}

console.log(failures ? `${LF}${failures} FAILURES` : `${LF}ALL PASSED`);
process.exit(failures ? 1 : 0);
