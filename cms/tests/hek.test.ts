/**
 * Proves the Humrahe Khair path: changes made in the editor reach a copy of
 * the pages as intended, the hand-written pages themselves are never altered,
 * and hostile changes are refused. Uses the real pages from the folder next
 * to this project, read-only.   Run: npx tsx cms/tests/hek.test.ts
 *
 * It also runs the real editing script (cms/hek/frame.js) on a real working
 * copy, inside a small stand-in for a browser, and checks the decisions the
 * editor screen makes (what it takes from the page, what it stores, what it
 * lets be published). Every tool that deletes its output folder is only ever
 * pointed at throwaway copies made here.
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { parse } from 'parse5';
import { analyse, annotate, applyChanges, outputProblem, pageBase, pageIndex, renderInline, splice } from '../hek/core.mjs';
import { describeDoc, diffLines, setHekPage, summariseDiff } from '../shared/describe.mjs';
import { urlProblem } from '../shared/urls.mjs';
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
const LF = String.fromCharCode(10);
const NBSP = String.fromCharCode(160); // a space that does not look like one
const SPACE = new RegExp(`[ ${String.fromCharCode(9, 10, 13)}]+`); // any run of spaces, tabs and line ends
const EDITOR = 'https://editor.example.org';
const last = <T,>(list: T[]): T => list[list.length - 1];
const put = (file: string, text: string | Buffer) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
/** Every file below a folder with its fingerprint: two listings are equal only if nothing at all changed. */
function listing(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(path.join(dir, rel)).sort()) {
    const at = rel ? `${rel}/${name}` : name;
    if (fs.statSync(path.join(dir, at)).isDirectory()) out.push(...listing(dir, at));
    else out.push(`${at} ${sha(path.join(dir, at))}`);
  }
  return out;
}
const tool = (script: string, args: string[], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, [path.join(repo, 'cms', 'hek', script), ...args], { encoding: 'utf8', env: { ...process.env, NEXT_PUBLIC_CMS_EDITOR_ORIGIN: EDITOR, ...env } });

/* ---- a stand-in for the browser: just enough of a page to run the real editing script on a real working copy */

class FakeTarget {
  listeners: Record<string, ((e: any) => void)[]> = {};
  addEventListener(type: string, fn: (e: any) => void) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  removeEventListener() {}
  /** What a person did (isTrusted) unless the test says a script made the event up. */
  fire(type: string, event: any = {}) {
    for (const fn of this.listeners[type] || []) fn({ type, isTrusted: true, preventDefault() {}, ...event });
  }
}
class FakeNode extends FakeTarget {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  attrs: Record<string, string> = {};
  constructor(
    public nodeType: number,
    public tagName = '',
    public nodeValue: string | null = null,
  ) {
    super();
  }
  get parentElement(): FakeNode | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }
  get firstChild(): FakeNode | null {
    return this.childNodes[0] || null;
  }
  get isContentEditable(): boolean {
    return this.attrs.contenteditable === 'true';
  }
  get textContent(): string {
    return this.nodeType === 3 ? this.nodeValue || '' : this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.childNodes = [];
    this.appendChild(new FakeNode(3, '', v));
  }
  getAttribute(name: string) {
    return name in this.attrs ? this.attrs[name] : null;
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = String(value);
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
  appendChild(child: FakeNode) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child: FakeNode) {
    this.childNodes = this.childNodes.filter((c) => c !== child);
    child.parentNode = null;
    return child;
  }
  /** Understands the few forms the script uses: a tag name, [attribute] and [attribute="value"]. */
  matches(selector: string): boolean {
    const parts = selector.split('[');
    const tag = parts.shift();
    if (tag && this.tagName.toLowerCase() !== tag.toLowerCase()) return false;
    return parts.every((part) => {
      const body = part.slice(0, part.lastIndexOf(']'));
      const eq = body.indexOf('=');
      return eq < 0 ? body in this.attrs : this.attrs[body.slice(0, eq)] === body.slice(eq + 1).split('"').join('');
    });
  }
  closest(selector: string): FakeNode | null {
    for (let n: FakeNode | null = this; n; n = n.parentNode) if (n.nodeType === 1 && n.matches(selector)) return n;
    return null;
  }
  querySelectorAll(selector: string): FakeNode[] {
    const out: FakeNode[] = [];
    (function walk(n: FakeNode) {
      for (const c of n.childNodes) {
        if (c.nodeType === 1 && c.matches(selector)) out.push(c);
        walk(c);
      }
    })(this);
    return out;
  }
  querySelector(selector: string): FakeNode | null {
    return this.querySelectorAll(selector)[0] || null;
  }
  focus() {}
}
function toFake(node: any): FakeNode | null {
  if (node.nodeName === '#text') return new FakeNode(3, '', node.value);
  if (node.nodeName === '#comment') return new FakeNode(8, '', node.data);
  if (typeof node.tagName !== 'string') return null;
  const el = new FakeNode(1, node.tagName.toUpperCase());
  for (const a of node.attrs || []) el.attrs[a.name] = a.value;
  for (const c of node.tagName === 'template' ? [] : node.childNodes || []) {
    const child = toFake(c);
    if (child) el.appendChild(child);
  }
  return el;
}
/** Opens a working-copy page as the editor's frame would, and runs the real cms/hek/frame.js in it. */
function browser(html: string) {
  const doc: any = new FakeNode(9, '#document');
  for (const c of (parse(html) as any).childNodes) {
    const child = toFake(c);
    if (child) doc.appendChild(child);
  }
  doc.head = doc.querySelector('head');
  doc.body = doc.querySelector('body');
  doc.readyState = 'complete';
  doc.createElement = (tag: string) => new FakeNode(1, tag.toUpperCase());
  doc.createTextNode = (v: string) => new FakeNode(3, '', String(v));
  doc.execCommand = () => false;
  doc.currentScript = doc.querySelectorAll('script').find((s: FakeNode) => (s.getAttribute('src') || '').endsWith('frame.js')) || null;
  const posted: any[] = [];
  const parent = { postMessage: (msg: any, to: string) => posted.push({ ...JSON.parse(JSON.stringify(msg)), to }) };
  const win: any = new FakeTarget();
  win.parent = parent;
  win.document = doc;
  const clock = { now: 1_000_000 };
  const timers: (null | (() => void))[] = [];
  vm.runInNewContext(fs.readFileSync(path.join(repo, 'cms', 'hek', 'frame.js'), 'utf8'), {
    window: win,
    document: doc,
    Date: { now: () => clock.now },
    setTimeout: (fn: () => void) => timers.push(fn),
    clearTimeout: (id: number) => {
      if (id > 0) timers[id - 1] = null;
    },
  });
  return {
    doc: doc as FakeNode,
    win: win as FakeTarget,
    posted,
    clock,
    /** A message from the editor's own address (or, to test that, from another one). */
    tell: (data: any, origin = EDITOR) => win.fire('message', { source: parent, origin, data: { source: 'hek-editor', ...data } }),
    runTimers: () => timers.splice(0).forEach((fn) => fn && fn()),
    of: (type: string) => posted.filter((m) => m.type === type),
  };
}

async function main() {
  if (!fs.existsSync(path.join(hek, 'atlas.html'))) {
    console.log('Humrahe Khair pages not found next to this project; nothing to test.');
    return;
  }
  const before = { index: sha(path.join(hek, 'index.html')), atlas: sha(path.join(hek, 'atlas.html')) };

  // ---- reading the pages
  for (const file of ['index.html', 'atlas.html']) {
    const html = fs.readFileSync(path.join(hek, file), 'utf8');
    const pieces = analyse(html);
    check(pieces.length > 50, `${file}: editable pieces found (${pieces.length})`);
    check(new Set(pieces.map((p: any) => p.key)).size === pieces.length, `${file}: every piece has its own key`);
    check(pieces.every((p: any) => /^[tli]-[a-f0-9]{10}(-[0-9]{1,3})?$/.test(p.key) && p.key[0] === p.kind[0]), `${file}: every key has the form the validator and the editing script expect`);
    check(pieces.every((p: any) => html[p.tag.start] === '<' && html[p.tag.end - 1] === '>'), `${file}: positions are exact`);
    check(applyChanges(html, {}).html === html, `${file}: no changes means the page comes out byte for byte the same`);
    check(analyse(annotate(html)).length === pieces.length, `${file}: the labelled copy has the same pieces`);
    check(!annotate(html).split('<script').slice(1).some((s: string) => s.split('</script>')[0].includes('data-cms')), `${file}: nothing inside scripts is labelled`);
    // every piece changed at once: nothing overlaps, every change lands, and the page keeps its structure
    const all: any = { base: pageBase(html), text: {}, links: {}, images: {} };
    for (const p of pieces as any[]) {
      if (p.kind === 'text') all.text[p.key] = [{ t: 'text', v: `Changed ${p.key}` }];
      else if (p.kind === 'link') all.links[p.key] = `https://example.org/${p.key}`;
      else all.images[p.key] = { src: `images/${p.key}.webp`, alt: `Picture ${p.key}` };
    }
    const everything = applyChanges(html, all);
    check(!everything.refused && everything.applied.length === pieces.length && everything.orphaned.length === 0, `${file}: a change to every piece at once is applied in full (${everything.refused})`);
    check(
      (pieces as any[]).every((p) => everything.html.includes(p.kind === 'text' ? `>Changed ${p.key}<` : p.kind === 'link' ? `href="https://example.org/${p.key}"` : `src="images/${p.key}.webp"`)),
      `${file}: and each one is in the built page`,
    );
    check(analyse(everything.html).length === pieces.length, `${file}: which still has the same structure`);
  }

  // ---- applying changes to the Atlas page
  const atlas = fs.readFileSync(path.join(hek, 'atlas.html'), 'utf8');
  const pieces: any[] = analyse(atlas);
  const heading = pieces.find((p) => p.kind === 'text' && atlas.slice(p.start, p.end).includes('The Atlas Project'));
  const mail = pieces.find((p) => p.kind === 'link' && p.href.startsWith('mailto:'));
  const image = pieces.find((p) => p.kind === 'img');
  const base = pageBase(atlas);
  const changes = {
    base,
    text: { [heading.key]: [{ t: 'text', v: 'The Atlas <Project> & "friends"' }, { t: 'br' }, { t: 'b', c: [{ t: 'text', v: 'bold' }] }, { t: 'a', href: 'https://example.org/x?a=1&b=2', c: [{ t: 'text', v: 'link' }] }] },
    links: { [mail.key]: 'mailto:hello@zahrahasanaat.org' },
    images: { [image.key]: { src: 'images/new-logo.webp', alt: 'New "logo"' } },
  };
  check(validateDoc('hek', changes).length === 0, `sound changes pass the check, the fingerprint of their page included (${validateDoc('hek', changes).join('; ')})`);
  check(validateDoc('hek', { ...changes, base: 'not a fingerprint' }).length === 1, 'a damaged fingerprint does not');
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
  const asText = applyChanges(atlas, { ...looksLikeCode, base }).html;
  check(asText.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && !asText.includes('<script>alert(1)'), 'and is written out as text, never as a tag');

  // ---- changes are applied only to the copy of the page they were made on (finding 38)
  const index = fs.readFileSync(path.join(hek, 'index.html'), 'utf8');
  const indexPieces: any[] = analyse(index);
  check(/^[a-f0-9]{64}$/.test(base) && base === pageBase(atlas.split(String.fromCharCode(13)).join('')) && base !== pageBase(`${atlas} `), 'a page has one fingerprint, whatever line endings it was checked out with, and another after any edit');
  const one = { text: { [heading.key]: [{ t: 'text', v: 'A new heading' }] } };
  const handEdited = atlas.replace('</footer>', '<p>Added by hand.</p></footer>');
  check(handEdited !== atlas, 'the page can be edited by hand for this test');
  for (const [name, set] of Object.entries({ 'made on the page before a hand edit': { ...one, base }, 'that do not say which copy they were made on': one, 'with a made-up fingerprint': { ...one, base: 'yes' } })) {
    const r = applyChanges(handEdited, set);
    check(r.refused !== '' && r.html === handEdited && r.applied.length === 0, `changes ${name} are refused, and the page comes back exactly as written`);
  }
  check(applyChanges(handEdited, { ...one, base: pageBase(handEdited) }).applied.length === 1, 'the same changes, checked on the page as it is now, apply again');

  // six labels that read the same: a hand edit to one must never move a stored change onto another
  const groups = new Map<string, any[]>();
  for (const p of indexPieces.filter((x) => x.kind === 'text')) {
    const says = index.slice(p.start, p.end).split(SPACE).join(' ');
    groups.set(says, [...(groups.get(says) || []), p]);
  }
  const twins = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  check(twins.length >= 3, `the main page has a run of labels that read the same to test with (${twins.length})`);
  const relabel = (p: any) => ({ text: { [p.key]: [{ t: 'text', v: 'See our education work' }] } });
  const onSecond = applyChanges(index, { ...relabel(twins[1]), base: pageBase(index) });
  check(onSecond.applied.length === 1 && onSecond.html.slice(twins[1].start).startsWith('See our education work') && onSecond.html.slice(0, twins[1].start) === index.slice(0, twins[1].start), 'a change to the 2nd of them lands on the 2nd');
  const reworded = index.slice(0, twins[0].start) + 'Tap to learn more' + index.slice(twins[0].end);
  const after = new Set(analyse(reworded).map((p: any) => p.key));
  check(twins.every((p) => !after.has(p.key)), 'rewording one of them by hand changes the keys of all of them');
  for (const [name, p] of [['another of them', twins[1]], ['the reworded one itself', twins[0]]] as [string, any][]) {
    const honest = applyChanges(reworded, { ...relabel(p), base: pageBase(index) });
    check(honest.refused !== '' && honest.html === reworded, `afterwards a stored change to ${name} is refused: the page was edited`);
    // even with the fingerprint brought up to date (which only a person checking the page should do)
    const rebased = applyChanges(reworded, { ...relabel(p), base: pageBase(reworded) });
    check(rebased.applied.length === 0 && rebased.orphaned[0] === p.key && rebased.html === reworded, `and is dropped, never moved onto a neighbour, if it is applied to the new page all the same (${name})`);
  }
  // pictures: the same file twice on a page is two pieces, and a third one added by hand moves nothing
  const logo = indexPieces.find((p) => p.kind === 'img');
  const swap = { images: { [logo.key]: { src: 'images/hek2025/img-0166.webp', alt: 'Participants' } } };
  const extraLogo = index.slice(0, logo.tag.start) + `<img class="hero-logo" src="${logo.src}" alt="${logo.alt}" />` + index.slice(logo.tag.start);
  const moved = applyChanges(extraLogo, { ...swap, base: pageBase(extraLogo) });
  check(moved.applied.length === 0 && moved.orphaned[0] === logo.key && moved.html === extraLogo, 'a picture change is dropped, not moved, when the same picture is added in front of it by hand');
  const keysOf = (html: string) => analyse(html).map((p: any) => p.key);
  const two = keysOf('<p><img src="images/a.png" alt="Left"><img src="images/a.png" alt="Right"><img src="images/a.png" alt="Left"></p>');
  check(new Set(two).size === 3, 'pictures are told apart by what they show and how they are described, and by their place among twins');
  const pair = keysOf('<p><img src="images/a.png" alt="Left"><img src="images/a.png" alt="Right"></p>');
  check(pair.every((k: string) => keysOf('<p><img src="images/a.png" alt="New"><img src="images/a.png" alt="Left"><img src="images/a.png" alt="Right"></p>').includes(k)), 'so the same file added with another description leaves the others alone');

  // ---- badly formed HTML is left alone, never cut in the wrong place (finding 39)
  const texts = (html: string) => analyse(html).filter((p: any) => p.kind === 'text').map((p: any) => html.slice(p.start, p.end));
  const faq = '<div class="faq">Intro text <!-- updated --> <ul><li>One</li><li>Two</li></ul><script>var a=1;</script></div>';
  check(JSON.stringify(texts(faq)) === JSON.stringify(['One', 'Two']), `text followed by a comment and then a list is not one piece of text, so editing it cannot delete the list (${JSON.stringify(texts(faq))})`);
  check(JSON.stringify(texts('<p>Hello <!-- note --> world</p>')) === JSON.stringify(['Hello <!-- note --> world']), 'a comment inside plain text is still fine');
  const mixed = '<div>Hi <!-- c --><img src="a.png"> there</div><p>Next</p><!-- <script src="old.js"></script> --><p>After</p>';
  const mixedPieces: any[] = analyse(mixed);
  check(JSON.stringify(texts(mixed)) === JSON.stringify(['Next', 'After']) && mixedPieces.filter((p) => p.kind === 'img').length === 1, 'text with a picture in it is not a piece of text; the picture still is a picture');
  const mixedOut = applyChanges(mixed, {
    base: pageBase(mixed),
    images: { [mixedPieces.find((p) => p.kind === 'img').key]: { src: 'images/a-much-longer-name-than-before.webp', alt: 'A description that is a good deal longer than the tag it goes into' } },
    text: { [mixedPieces.find((p) => p.kind === 'text').key]: [{ t: 'text', v: 'Changed' }] },
  });
  check(
    mixedOut.html === '<div>Hi <!-- c --><img src="images/a-much-longer-name-than-before.webp" alt="A description that is a good deal longer than the tag it goes into"> there</div><p>Changed</p><!-- <script src="old.js"></script> --><p>After</p>',
    `changes beside a commented-out script leave it commented out (${mixedOut.html})`,
  );
  const crossed = '<p><a href="x.html">Read <b>the report</a> today</b> tail</p>';
  const crossedPieces: any[] = analyse(crossed);
  check(crossedPieces.length === 1 && crossedPieces[0].kind === 'link' && texts(crossed).length === 0, 'wrongly nested tags give no text piece at all (a browser reads them as two overlapping elements)');
  check(analyse('<b><a href="1.html">x</b>y</a>').length === 0, 'and a link that a browser reads as two links sharing one opening tag is left alone');
  const crossedOut = applyChanges(crossed, { base: pageBase(crossed), links: { [crossedPieces.find((p) => p.kind === 'link').key]: 'y.html' } });
  check(crossedOut.html === '<p><a href="y.html">Read <b>the report</a> today</b> tail</p>', 'and the link around them can still be changed without losing its closing tag');
  check(texts('<p>Hello </x> world</p>').length === 0 && texts('<p>one<p>two</p>').join() === 'two', 'a stray closing tag, or a tag left open, is not treated as plain text');
  let threw = '';
  try {
    splice('abcdef', [{ start: 1, end: 4, text: 'X' }, { start: 3, end: 5, text: 'Y' }]);
  } catch (e: any) {
    threw = e.message;
  }
  check(threw !== '' && splice('abcdef', [{ start: 3, end: 5, text: 'Y' }, { start: 1, end: 3, text: 'X' }, { start: 3, end: 3, text: '-' }]) === 'aX-Yf', 'replacements that overlap are refused outright; ones that only touch are fine');

  // ---- a link cannot be put inside a link (finding 37)
  check(renderInline([{ t: 'b', c: [{ t: 'a', href: 'https://x.example/', c: [{ t: 'text', v: 'go' }] }] }], true) === '<b>go</b>', 'inside a link, only the words of an inner link are written');
  const inButton = pieces.find((p) => p.kind === 'text' && p.inLink && !pieces.some((l) => l.kind === 'link' && l.tag.start === p.tag.start));
  const nested = { base, text: { [inButton.key]: [{ t: 'a', href: 'https://contribute.zahrahasanaat.org.give.example/?campaign=11530', c: [{ t: 'text', v: 'Contribute to the Atlas Project' }] }] } };
  const nestedOut = applyChanges(atlas, nested).html;
  check(nestedOut.slice(inButton.start).startsWith('Contribute to the Atlas Project<') && !nestedOut.includes('give.example'), 'a link stored for the words of a button is written as words: the button is not split in two');

  // a replaced picture is the one a visitor gets, as on the editor's page: other sizes of the old one do not stay behind
  const sized = '<p><img srcset="images/old-2x.png 2x" src="images/old.png" alt="Old"></p>';
  const sizedOut = applyChanges(sized, { base: pageBase(sized), images: { [analyse(sized)[0].key]: { src: 'images/new.png' } } }).html;
  check(sizedOut === '<p><img  src="images/new.png" alt="Old"></p>', `a replaced picture takes its other sizes with it (${sizedOut})`);

  // ---- a change in plain words (findings 26 and 29)
  const page = pageIndex(atlas);
  const links = page.pieces.filter((p: any) => p.kind === 'link');
  const contribute = links.filter((p: any) => p.was.includes('contribute.zahrahasanaat.org'));
  const mailPiece = links.find((p: any) => p.was.startsWith('mailto:'));
  const show = (older: any, newer: any) => summariseDiff(diffLines(describeDoc('hek', older, page), describeDoc('hek', newer, page)));
  const form = 'https://forms.gle/AtlasVolunteer';
  const aLine = describeDoc('hek', { base, links: { [contribute[0].key]: form } }, page)[0];
  check(aLine === `Link on "${contribute[0].label}" (${contribute[0].was}) now goes to: ${form}`, `a change says what it is attached to and what that was (${aLine})`);
  const move = show({ base, links: { [mailPiece.key]: form } }, { base, links: { [contribute[0].key]: form } });
  check(move.length === 2 && move[0].op === 'del' && move[0].text.includes(mailPiece.label) && move[1].op === 'add' && move[1].text.includes(`"${contribute[0].label}"`), `moving a link change onto the Contribute button shows as one line out and one line in (${JSON.stringify(move)})`);
  const swapped = show({ base, links: { [contribute[0].key]: 'https://a.example/', [mailPiece.key]: 'https://b.example/' } }, { base, links: { [mailPiece.key]: 'https://a.example/', [contribute[0].key]: 'https://b.example/' } });
  check(swapped.filter((d: any) => d.op === 'del').length === 2 && swapped.filter((d: any) => d.op === 'add').length === 2, 'swapping where two links go shows both, whatever order they are stored in');
  check(show({ base, text: { [heading.key]: [{ t: 'text', v: 'x' }] } }, { base, text: { [inButton.key]: [{ t: 'text', v: 'x' }] } }).length === 2, 'moving a text change shows too');
  const oneWay = { base, links: { [contribute[0].key]: 'a.html', [mailPiece.key]: 'b.html', 'l-0000000001': 'c.html', 'l-0000000000': 'd.html' } };
  const otherWay = { base, links: { 'l-0000000000': 'd.html', 'l-0000000001': 'c.html', [mailPiece.key]: 'b.html', [contribute[0].key]: 'a.html' } };
  check(describeDoc('hek', oneWay, page).join(LF) === describeDoc('hek', otherWay, page).join(LF) && describeDoc('hek', oneWay, null).join(LF) === describeDoc('hek', otherWay, null).join(LF), 'the lines follow the page, not the order the changes happen to be stored in');
  for (const [name, html] of [['index.html', index], ['atlas.html', atlas]]) {
    const whole = pageIndex(html);
    const sameChange = (kind: string, value: any) => Object.fromEntries(whole.pieces.filter((p: any) => p.kind === kind).map((p: any) => [p.key, value]));
    const everyLine = describeDoc('hek', { base: whole.base, text: sameChange('text', [{ t: 'text', v: 'same' }]), links: sameChange('link', 'same.html'), images: sameChange('img', { src: 'images/same.png' }) }, whole);
    check(everyLine.length === whole.pieces.length && new Set(everyLine).size === everyLine.length, `${name}: no two pieces of a page are ever described by the same line, so a move can never read as "nothing would change"`);
    check(everyLine.some((l: string) => / [(]2 of [0-9]+[)] now /.test(l)), `${name}: pieces that read the same are told apart by their place ("2 of 4")`);
  }
  check(describeDoc('hek', { links: { 'l-0123456789': 'x.html' } }, { pieces: 'not a list' }).join() === 'Link l-0123456789 goes to: x.html', 'a damaged list of pieces is treated as none');
  const strange = describeDoc('hek', { base, links: { 'l-0000000000': 'x.html' } }, page);
  check(strange.length === 1 && strange[0].includes('l-0000000000') && strange[0].includes('no such part on this page'), 'a change for a piece the page does not have says so');
  check(describeDoc('hek', { base: 'f'.repeat(64), links: { [mailPiece.key]: form } }, page)[0].startsWith('Not made on the page as it is now'), 'changes made on another copy of the page say so first');
  const bare = describeDoc('hek', { text: { 't-0123456789': [{ t: 'text', v: 'Hello ' }, { t: 'a', href: 'a.html', c: [{ t: 'text', v: 'there' }] }] }, links: { 'l-0123456789': 'mailto:x@example.org' } }, null);
  check(bare.join('|') === 'Text t-0123456789: Hello [there](a.html)|Link l-0123456789 goes to: mailto:x@example.org', `with no page to go by, each line still carries the label of its piece (${bare.join('|')})`);
  check(summariseDiff(diffLines(describeDoc('hek', { links: { 'l-0123456789': 'x.html' } }, null), describeDoc('hek', { links: { 'l-1123456789': 'x.html' } }, null))).length === 2, 'so a move shows even then');
  setHekPage(page);
  check(describeDoc('hek', { base, links: { [contribute[0].key]: form } })[0] === aLine, 'the editor names the open page once, and the comparison screens need nothing more');
  setHekPage(null);

  const rebuilt = (diff: any[], skip: string) => diff.filter((d) => d.op !== skip && d.op !== 'gap').map((d) => d.text);
  const sound = (diff: any[], a: string[], b: string[]) => rebuilt(diff, 'add').join(LF) === a.join(LF) && rebuilt(diff, 'del').join(LF) === b.join(LF);
  const long = Array.from({ length: 3007 }, (_, i) => `Related link ${i}: page-${i}.html`);
  const longer = [...long];
  longer[3006] = 'Related link 3006: https://evil.example/pay';
  const far = summariseDiff(diffLines(long, longer));
  check(far.some((d: any) => d.op === 'add' && d.text.includes('evil.example')) && far.some((d: any) => d.op === 'del'), 'a change beyond line 3000 is shown');
  const big = Array.from({ length: 9000 }, (_, i) => `line ${i}`);
  const bigger = [...big];
  bigger[1] = 'changed near the top';
  bigger[8998] = 'changed near the end';
  const both = diffLines(big, bigger);
  check(sound(both, big, bigger) && both.filter((d: any) => d.op !== 'same').length === 4, 'two changes 9000 lines apart are both shown, and nothing else is marked');
  const dull = Array.from({ length: 9000 }, (_, i) => `line ${i % 3}`);
  const duller = [...dull];
  duller[1] = 'changed near the top';
  duller[8998] = 'changed near the end';
  const coarse = diffLines(dull, duller);
  check(
    sound(coarse, dull, duller) && coarse.filter((d: any) => d.op === 'gap').length === 1 && /^TOO LONG TO LINE UP: the next 8998 earlier lines and 8998 new lines/.test(coarse.find((d: any) => d.op === 'gap').text) && summariseDiff(coarse).some((d: any) => d.op === 'gap' && d.text.startsWith('TOO LONG')),
    'where two long versions cannot be lined up, every line is still shown, under a line that says so',
  );
  check(coarse.filter((d: any) => d.op === 'del').length === 8998 && coarse.filter((d: any) => d.op === 'add').length === 8998, 'and it says how many');
  for (const [a, b] of [[[], ['x']], [['x'], []], [['a', 'b', 'a'], ['b', 'a', 'b']], [long, long.slice().reverse()]] as [string[], string[]][]) check(sound(diffLines(a, b), a, b), 'a comparison always reads as the old version without its additions and as the new one without its removals');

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
        { id: 'page.atlas', kind: 'hek', publishedRev: 2, data: { text: changes.text, links: changes.links, base } },
        { id: 'page.index', kind: 'hek', publishedRev: 1, data: hostile['script link on a button'] },
        { id: 'page.other', kind: 'hek', publishedRev: 1, data: {} },
        { id: 'page.atlas', kind: 'page', publishedRev: 5, data: {} },
      ],
    }),
  );
  const bin = (name: string) => `"${path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name)}"`;
  const pub = spawnSync(bin('tsx'), [`"${path.join(repo, 'cms', 'pipeline', 'publish.ts')}"`, '--site', 'hek', '--root', `"${copy}"`, '--from', `"${fixture}"`], { cwd: repo, encoding: 'utf8', shell: true });
  check(fs.existsSync(path.join(copy, 'cms-content', 'page.atlas.json')), `published changes stored beside the pages, fingerprint and all (${pub.stdout}${pub.stderr})`);
  check(!fs.existsSync(path.join(copy, 'cms-content', 'page.index.json')), 'hostile changes not stored');
  check(!fs.existsSync(path.join(copy, 'cms-content', 'page.other.json')), 'a page that does not exist is not stored');
  check((pub.stdout.match(/::error::Refused/g) || []).length === 3, `three refusals reported (${pub.stdout})`);
  // the build itself is checked from here on with the stored changes written directly, as the publish step writes them
  put(path.join(copy, 'cms-content', 'page.atlas.json'), `${JSON.stringify({ text: changes.text, links: changes.links, base }, null, 2)}${LF}`);
  const out = path.join(work, 'out');
  const bake = tool('bake.mjs', [copy, out]);
  check(bake.status === 0, `build succeeded (${bake.stdout}${bake.stderr})`);
  check(fs.existsSync(path.join(out, 'atlas.html')) && fs.readFileSync(path.join(out, 'atlas.html'), 'utf8').includes('mailto:hello@zahrahasanaat.org'), 'built page carries the change');
  check(sha(path.join(out, 'index.html')) === before.index, 'a page with no accepted changes is built unchanged');
  check(!fs.existsSync(path.join(out, 'cms-content')), 'the stored changes are not part of the built site');
  check(!fs.readFileSync(path.join(out, 'atlas.html'), 'utf8').includes('data-cms'), 'the built page has no editor labels in it');
  check(sha(path.join(copy, 'atlas.html')) === before.atlas, 'the source page in the working copy was not altered');

  // ---- the build refuses changes made on another copy of the page, and says what to do (finding 38)
  fs.writeFileSync(path.join(copy, 'atlas.html'), handEdited);
  const stale = tool('bake.mjs', [copy, out]);
  check(stale.status === 2 && fs.readFileSync(path.join(out, 'atlas.html'), 'utf8') === handEdited, `after a hand edit the build is marked failed and the page is built exactly as written (${stale.status})`);
  check(/::error::atlas[.]html: changes refused, page left as it is [(]the page was edited by hand after these changes were made[.] Build and deploy the editor again/.test(stale.stdout) && stale.stdout.includes('publish it again'), `and the message says what to do (${stale.stdout})`);
  put(path.join(copy, 'cms-content', 'page.atlas.json'), JSON.stringify({ links: changes.links }));
  check(tool('bake.mjs', [copy, out]).status === 2 && fs.readFileSync(path.join(out, 'atlas.html'), 'utf8') === handEdited, 'changes that carry no fingerprint at all are refused the same way');
  fs.copyFileSync(path.join(hek, 'atlas.html'), path.join(copy, 'atlas.html'));

  // ---- the build copies the website and nothing else, and cannot be pointed at the wrong folder (finding 40)
  const picture = `images/cms/${'ab'.repeat(20)}.webp`;
  put(path.join(copy, picture), 'not really a picture, but nothing here opens it');
  put(path.join(copy, 'cms-content', 'page.atlas.json'), JSON.stringify({ base, images: { [image.key]: { src: picture } } }));
  put(path.join(copy, 'cms-content', '.cms-manifest.json'), '{}');
  const extras = ['.git/config', '.github/workflows/deploy.yml', '.claude/settings.json', '.env', '.gitignore', '.vscode/settings.json', 'node_modules/x/index.js', 'images/.DS_Store', 'images/Thumbs.db', 'notes.txt', 'secrets.json', 'README.md', 'old/site.zip'];
  for (const f of extras) put(path.join(copy, f), 'private');
  put(path.join(copy, 'images', 'Logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  put(path.join(copy, '2025', 'index.html'), '<p>2025</p>');
  put(path.join(copy, 'robots.txt'), 'User-agent: *');
  const source = listing(copy);
  const built = tool('bake.mjs', [copy, out]);
  const made = listing(out).map((l) => l.split(' ')[0]);
  check(built.status === 0 && JSON.stringify([...made].sort()) === JSON.stringify(['2025/index.html', 'atlas.html', picture, 'images/Logo.svg', 'index.html', 'robots.txt'].sort()), `only the website's own files are copied (${made.join(', ')}; ${built.stdout}${built.stderr})`);
  check(['notes.txt', 'secrets.json', 'README.md', 'old/site.zip'].every((f) => built.stdout.includes(f)) && !built.stdout.includes('.env'), 'files of other kinds are named, so nothing the site needs is left out unnoticed');
  check(built.stdout.includes('cms-content/') && built.stdout.includes('images/cms/') && built.stdout.includes('git add cms-content images/cms'), `the build says what to commit afterwards, the published pictures included (${built.stdout})`);
  check(fs.readFileSync(path.join(out, 'atlas.html'), 'utf8').includes(`src="${picture}"`), 'a page that uses a published picture is built with it');
  fs.rmSync(path.join(copy, 'images', 'cms'), { recursive: true });
  const lost = tool('bake.mjs', [copy, out]);
  check(lost.status === 2 && sha(path.join(out, 'atlas.html')) === before.atlas && lost.stdout.includes(picture) && lost.stdout.includes('not in the folder'), `a page whose published picture is missing (a fresh copy of the repository, say) is left as written, and the build says so (${lost.stdout})`);
  put(path.join(copy, picture), 'back again');

  const refusals: Record<string, string> = {
    'the Humrahe Khair folder itself': copy,
    'a folder inside it': path.join(copy, 'upload'),
    'a folder that contains it': work,
    'the same folder written another way': path.join(copy, 'images', '..'),
  };
  const repoLike = path.join(work, 'another-repo');
  put(path.join(repoLike, '.git', 'HEAD'), 'ref: refs/heads/main');
  put(path.join(repoLike, 'index.html'), 'theirs');
  refusals['a folder that holds a Git repository'] = repoLike;
  const other = path.join(work, 'documents');
  put(path.join(other, 'letter.txt'), 'theirs');
  refusals['a folder of other things'] = other;
  const fixed = listing(work).filter((l) => !l.startsWith('out/'));
  for (const [name, folder] of Object.entries(refusals)) {
    for (const script of ['bake.mjs', 'export.mjs']) {
      const r = tool(script, [copy, folder]);
      check(r.status === 1 && /Nothing was (built|written) or deleted/.test(r.stderr), `${script} refuses ${name} as its output folder (${r.status} ${r.stderr.slice(0, 200)})`);
    }
  }
  check(JSON.stringify(listing(work).filter((l) => !l.startsWith('out/'))) === JSON.stringify(fixed) && JSON.stringify(listing(copy)) === JSON.stringify(source.map((l) => (l.startsWith(picture) ? `${picture} ${sha(path.join(copy, picture))}` : l))), 'and none of those refusals deleted or changed a single file');
  // a home folder or a whole drive is asked about only, never tried
  check([os.homedir(), path.parse(copy).root, path.dirname(os.homedir())].every((folder) => outputProblem(copy, folder, 'index.html') !== '') && outputProblem(copy, path.join(work, 'not-there-yet'), 'index.html') === '', 'a home folder or a whole drive is refused too; a new folder beside the site is fine');
  const empty = path.join(work, 'fresh');
  fs.mkdirSync(empty);
  check(tool('bake.mjs', [copy, empty]).status === 0 && fs.existsSync(path.join(empty, 'index.html')) && tool('bake.mjs', [copy, empty]).status === 0, 'an empty folder, and afterwards an earlier build, are fine as the output folder');

  // ---- the editor's working copy runs no other site's code (finding 27)
  const hostileSite = path.join(work, 'hostile');
  put(
    path.join(hostileSite, 'index.html'),
    [
      '<!doctype html><html><head><title>x</title>',
      '<script async src="https://www.googletagmanager.com/gtag/js?id=AW-1"></script>',
      '<script>window.dataLayer=[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());</script>',
      '<script src="//evil.example/a.js"></script>',
      '<script src="/absolute.js"></script>',
      '<script src="../outside.js"></script>',
      '<script src="js/missing.js"></script>',
      '<script src="js/own.js?v=3"></script>',
      '<script type="application/ld+json">{"@type":"Organization"}</script>',
      '<script type="text/x-unknown">not code</script>',
      '<script type="module">window.viaModule = 1;</script>',
      '</head><body onload="boot()">',
      '<p onclick="first()" onclick="second()">Hello <b>world</b></p>',
      '<a href="other.html" onmouseover="hover(this)">A link</a>',
      '<svg><script>alert("svg")</script></svg>',
      '<img src="images/a.png" alt="A" onerror="this.remove()">',
      '<template><script>inTemplate()</script><i onclick="t()">x</i></template>',
      '<button ONCLICK="shout(&quot;hi&quot;)">Loud</button>',
      '<div onclick="broken(">Broken handler</div>',
      '<script>function boot(){ window.booted = true }</script>',
      '<script src="https://contribute.zahrahasanaat.org/embed.js" async></script>',
      '</body></html>',
    ].join(LF),
  );
  put(path.join(hostileSite, 'atlas.html'), '<!doctype html><html><head><title>y</title></head><body><p>Plain page</p></body></html>');
  put(path.join(hostileSite, 'js', 'own.js'), 'window.own = true;');
  put(path.join(hostileSite, 'images', 'a.png'), 'png');
  put(path.join(work, 'outside.js'), 'window.outside = true;');
  const hostileOut = path.join(work, 'hostile-out');
  const exp = tool('export.mjs', [hostileSite, hostileOut]);
  check(exp.status === 0, `the working copy is made (${exp.stdout}${exp.stderr})`);
  const scriptsOf = (html: string) => {
    const found: { src: string | null; type: string; code: string }[] = [];
    let handlers = 0;
    (function walk(n: any) {
      for (const c of n.childNodes || []) {
        if (typeof c.tagName !== 'string') continue;
        const at = (name: string) => ((c.attrs || []).find((a: any) => a.name === name) || { value: null }).value;
        if (c.tagName === 'script') found.push({ src: at('src'), type: at('type') || '', code: (c.childNodes || []).map((x: any) => x.value || '').join('') });
        handlers += (c.attrs || []).filter((a: any) => /^on/i.test(a.name)).length;
        walk(c.tagName === 'template' ? c.content : c);
      }
    })(parse(html));
    return { found, handlers };
  };
  const hostileCopy = fs.existsSync(path.join(hostileOut, 'site', 'index.html')) ? fs.readFileSync(path.join(hostileOut, 'site', 'index.html'), 'utf8') : '';
  const kept = scriptsOf(hostileCopy);
  check(
    JSON.stringify(kept.found.map((s) => s.src)) === JSON.stringify(['js/own.js?v=3', null, 'cms-scripts/index-1.js', 'cms-scripts/index-2.js', 'cms-scripts/index-3.js', 'cms-scripts/index-on.js', '../frame.js']),
    `every script left is one of the site's own files, the page's own code moved into a file, or the editing script (${JSON.stringify(kept.found.map((s) => s.src))})`,
  );
  check(kept.found.filter((s) => s.src === null).every((s) => s.type === 'application/ld+json') && kept.found.filter((s) => s.src !== null).every((s) => s.code === ''), 'no script text is left in the page itself (only data that a browser never runs)');
  check(kept.handlers === 0 && !/ on[a-z]+="/i.test(hostileCopy), 'and no onclick="..." of any kind, doubled ones and ones inside a template included');
  check(!/gtag|googletagmanager|evil[.]example|embed[.]js|absolute[.]js|outside[.]js|missing[.]js|alert[(]"svg"[)]|not code/.test(hostileCopy), 'analytics, the contribution pop-up, scripts from elsewhere and scripts of unknown kinds are gone');
  const read = (rel: string) => (fs.existsSync(path.join(hostileOut, 'site', rel)) ? fs.readFileSync(path.join(hostileOut, 'site', rel), 'utf8') : '');
  check(read('js/own.js') === 'window.own = true;' && !fs.existsSync(path.join(hostileOut, 'outside.js')) && !fs.existsSync(path.join(hostileOut, 'site', 'outside.js')), "the site's own script file is copied; one outside its folder is not");
  check(
    read('cms-scripts/index-1.js') === 'window.viaModule = 1;' && hostileCopy.includes('<script type="module" src="cms-scripts/index-1.js"></script>') && read('cms-scripts/index-2.js') === 'inTemplate()' && read('cms-scripts/index-3.js').includes('function boot()'),
    "the page's own code is moved into files, in the same places (a template's too)",
  );
  const on = read('cms-scripts/index-on.js');
  check(['boot()', 'first()', 'hover(this)', 'this.remove()', 't()', 'shout("hi")'].every((c) => on.includes(c)) && !on.includes('second()') && !on.includes('broken('), `its onclick="..." code becomes ordinary handlers; a doubled or broken one is dropped (${exp.stdout})`);
  let parses = true;
  for (const f of ['cms-scripts/index-2.js', 'cms-scripts/index-3.js', 'cms-scripts/index-on.js', 'js/own.js']) {
    try {
      new vm.Script(read(f));
    } catch {
      parses = false;
    }
  }
  check(parses, 'and every file written is code that can be read');
  // the handlers really are attached, with `this` and the element in reach as in the page itself
  const ran: any = { calls: [] as string[] };
  const fakeEls: Record<string, any> = {};
  vm.runInNewContext(on, {
    document: { querySelector: (sel: string) => (fakeEls[sel] = fakeEls[sel] || { id: sel }) },
    boot: () => ran.calls.push('boot'),
    first: () => ran.calls.push('first'),
    hover: (el: any) => ran.calls.push(`hover ${el.id}`),
    shout: (word: string) => ran.calls.push(`shout ${word}`),
    t: () => ran.calls.push('t'),
  });
  for (const el of Object.values(fakeEls)) for (const name of ['onload', 'onclick', 'onmouseover']) if (typeof el[name] === 'function') el[name].call(el, {});
  check(JSON.stringify(ran.calls) === JSON.stringify(['boot', 'first', 'hover [data-cms-on="2"]', 't', 'shout hi']), `the handlers do what the attributes did (${JSON.stringify(ran.calls)})`);
  const frameTag = /<script src="[.][.][/]frame[.]js" data-cms-editors="([^"]*)" data-cms-base="([a-f0-9]{64})"><[/]script><[/]body>/.exec(hostileCopy);
  check(!!frameTag && frameTag[1] === EDITOR && frameTag[2] === pageBase(fs.readFileSync(path.join(hostileSite, 'index.html'), 'utf8')), "the editing script comes last, with the editor's address and the page's fingerprint on its own tag (no script text is needed for either)");
  check(tool('export.mjs', [hostileSite, path.join(work, 'bad-origin')], { NEXT_PUBLIC_CMS_EDITOR_ORIGIN: 'https://editor.example.org" onload="x' }).status === 1, "an editor address that is not a plain web address stops the export");

  // the two real pages, exported from the throwaway copy of them
  for (const f of extras) fs.rmSync(path.join(copy, f.split('/')[0]), { recursive: true, force: true });
  const exported = path.join(work, 'exported');
  const real = tool('export.mjs', [copy, exported]);
  check(real.status === 0, `the real pages export (${real.stdout}${real.stderr})`);
  for (const file of ['index.html', 'atlas.html']) {
    const sourceHtml = fs.readFileSync(path.join(hek, file), 'utf8');
    const copyHtml = fs.readFileSync(path.join(exported, 'site', file), 'utf8');
    const s = scriptsOf(copyHtml);
    check(s.handlers === 0 && s.found.length >= 2 && s.found.every((x) => x.code === '' && x.src !== null && (x.src === '../frame.js' || /^cms-scripts[/][a-z]+-(on|[0-9]+)[.]js$/.test(x.src))), `${file}: the working copy runs only script files of its own (${JSON.stringify(s.found.map((x) => x.src))})`);
    check(scriptsOf(sourceHtml).found.some((x) => x.src && x.src.includes('googletagmanager')) && !/googletagmanager|contribute[.]zahrahasanaat[.]org[/]embed[.]js/.test(s.found.map((x) => x.src).join(' ')), `${file}: the analytics tag and the contribution pop-up of the real page are not in it`);
    const stored = JSON.parse(fs.readFileSync(path.join(exported, `page.${file.split('.')[0]}.json`), 'utf8'));
    check(stored.base === pageBase(sourceHtml) && copyHtml.includes(`data-cms-base="${stored.base}"`) && JSON.stringify(stored) === JSON.stringify(pageIndex(sourceHtml)), `${file}: the copy and the editor's list of its pieces both carry the page's fingerprint`);
    check((analyse(sourceHtml) as any[]).every((p) => copyHtml.includes(`="${p.key}"`)), `${file}: every piece is labelled in the copy with the key the build will use`);
  }

  // ---- the editing script, run on the real working copy of the Atlas page (findings 25, 37, 43, 27, 38, 41)
  const copyAtlas = fs.readFileSync(path.join(exported, 'site', 'atlas.html'), 'utf8');
  const contributeLink = pieces.find((p) => p.kind === 'link' && p.href.includes('contribute.zahrahasanaat.org'));
  const el = (b: ReturnType<typeof browser>, p: any) => b.doc.querySelector(`[${p.kind === 'text' ? 'data-cms' : p.kind === 'link' ? 'data-cms-link' : 'data-cms-img'}="${p.key}"]`) as FakeNode;

  // editing
  let b = browser(copyAtlas);
  check(b.posted.length === 1 && b.posted[0].type === 'ready' && b.posted[0].to === EDITOR, "the page says hello to the editor's address and to no other");
  b.tell({ type: 'init', changes: {}, media: {} }, 'https://elsewhere.example');
  check(b.posted.length === 1, 'it does not listen to any other address');
  b.tell({ type: 'init', changes: {}, media: {} });
  check(last(b.posted).type === 'applied' && last(b.posted).base === base && last(b.posted).missing.length === 0 && last(b.posted).refused.length === 0, `once set up, it reports which copy of the page it shows (${JSON.stringify(last(b.posted))})`);
  b.doc.fire('click', { target: el(b, heading) });
  check(el(b, heading).isContentEditable, 'clicking a piece of text makes it editable');
  el(b, heading).childNodes[0].nodeValue = 'A heading typed by a person';
  el(b, heading).fire('input', { isTrusted: false });
  b.runTimers();
  check(b.of('text').length === 0, 'an event made up by a script is not reported as an edit');
  el(b, heading).fire('input');
  b.runTimers();
  const typedText = last(b.of('text'));
  check(!!typedText && typedText.key === heading.key && typedText.changed === true && JSON.stringify(typedText.nodes) === JSON.stringify([{ t: 'text', v: 'A heading typed by a person' }]), 'what a person types is reported as plain data');
  b.doc.fire('click', { target: el(b, contributeLink), isTrusted: false });
  check(b.of('select').length === 0, 'a click made up by a script selects nothing');
  b.doc.fire('click', { target: el(b, contributeLink) });
  check(JSON.stringify(last(b.of('select'))) === JSON.stringify({ type: 'select', kind: 'link', key: contributeLink.key, source: 'hek-frame', to: EDITOR }), `a click on a link reports which link, and nothing read off the page (${JSON.stringify(last(b.of('select')))})`);
  b.tell({ type: 'set', kind: 'link', key: mail.key, value: 'https://example.org/form' });
  check(el(b, mail).getAttribute('href') === 'https://example.org/form' && last(b.posted).type === 'shown' && last(b.posted).how === 'ok', 'a link changed in the side panel is shown on the page, and the page says so');
  const odd = `https://contribute.zahrahasanaat.org.give.example/give${NBSP}now?campaign=11530`;
  b.tell({ type: 'set', kind: 'link', key: mail.key, value: odd });
  check(el(b, mail).getAttribute('href') === 'https://example.org/form' && last(b.posted).how === 'refused', 'an address the page will not use is not shown, and the page says that too');
  // the editing script has its own, shorter rules for links: they take every address in use, and none that could run something or that only looks like a page of the site
  const shows = (value: string) => {
    b.tell({ type: 'set', kind: 'link', key: mail.key, value });
    return last(b.posted).how === 'ok' && el(b, mail).getAttribute('href') === value;
  };
  const inUse = new Set([...indexPieces, ...pieces].filter((p) => p.kind === 'link' && p.href).map((p) => p.href)); // (the main page's name at the top has an empty one)
  check(inUse.size > 10, `the two pages have links to test with (${inUse.size})`);
  for (const href of inUse) check(!urlProblem(href, 'link') && shows(href), `a link that is on the pages today can still be used: ${href} (${urlProblem(href, 'link') || 'not shown'})`);
  for (const href of ['http://example.org/', '//evil.example', './/evil.example', 'atlas.html//evil.example', 'javascript:alert(1)', 'sms:+100']) check(!!urlProblem(href, 'link') && !shows(href), `the editor refuses ${href}, and the page does not show it`);
  shows('https://example.org/form');
  b.tell({ type: 'set', kind: 'img', key: image.key, value: { src: 'https://cdn.example/logo.webp' } });
  check(el(b, image).getAttribute('src') === image.src && last(b.posted).how === 'refused', 'a picture kept at another address is never fetched to be looked at: it counts as not shown');
  b.tell({ type: 'set', kind: 'img', key: image.key, value: { src: 'images/hek2025/img-0166.webp', alt: 'Participants' } });
  check(el(b, image).getAttribute('src') === 'images/hek2025/img-0166.webp' && el(b, image).getAttribute('alt') === 'Participants' && last(b.posted).how === 'ok', "one of the site's own pictures is shown");
  // activity, for the idle sign-out
  const pings = () => b.of('active').length;
  const start = pings();
  b.win.fire('keydown');
  b.win.fire('pointerdown');
  b.win.fire('scroll');
  check(pings() === start + 1, 'someone at the page is reported to the editor, once');
  b.clock.now += 4000;
  b.win.fire('keydown');
  check(pings() === start + 1, 'not again within a few seconds');
  b.clock.now += 2000;
  b.win.fire('keydown', { isTrusted: false });
  check(pings() === start + 1, 'never for an event a script made up');
  b.win.fire('scroll');
  check(pings() === start + 2 && JSON.stringify(last(b.of('active'))) === JSON.stringify({ type: 'active', source: 'hek-frame', to: EDITOR }), 'and again later, as a message that says nothing else');
  let held = 0;
  b.doc.fire('submit', { preventDefault: () => (held += 1), stopPropagation: () => (held += 10) });
  check(held === 11, "a form in the editor's copy is never sent, by the browser or by the page's own code");
  const editing = [...b.posted];

  // while something is being published: the page shows exactly what is on its way, and takes no changes
  const onItsWay = { links: { [contributeLink.key]: 'https://atlas-giving.example/donate' }, text: { [heading.key]: [{ t: 'text', v: 'The heading as published' }] } };
  b = browser(copyAtlas);
  b.tell({ type: 'init', changes: {}, media: {} });
  b.doc.fire('click', { target: el(b, heading) });
  check(el(b, heading).isContentEditable, 'a piece of text is open for typing');
  b.tell({ type: 'init', locked: true, changes: onItsWay, media: {} });
  check(last(b.posted).type === 'applied' && last(b.posted).missing.length + last(b.posted).refused.length === 0, 'sound changes are shown in full');
  check(el(b, contributeLink).getAttribute('href') === 'https://atlas-giving.example/donate' && el(b, heading).textContent === 'The heading as published', 'the locked page shows what is being published');
  check(b.doc.querySelectorAll('[data-cms-changed]').length === 2 && el(b, contributeLink).getAttribute('data-cms-changed') === '', 'and marks each changed piece');
  b.doc.fire('click', { target: el(b, heading) });
  check(!el(b, heading).isContentEditable && b.doc.querySelectorAll('[contenteditable]').length === 0, 'nothing on a locked page can be typed into');
  el(b, heading).childNodes[0].nodeValue = 'Typed while it was on its way';
  el(b, heading).fire('input');
  el(b, heading).fire('blur');
  b.runTimers();
  check(b.of('text').length === 0, 'and no edit is reported from it');
  const sent = b.posted.length;
  b.tell({ type: 'set', kind: 'link', key: contributeLink.key, value: null });
  b.tell({ type: 'set', kind: 'link', key: contributeLink.key, value: 'https://contribute.zahrahasanaat.org/?campaign=11530' });
  check(el(b, contributeLink).getAttribute('href') === 'https://atlas-giving.example/donate' && b.posted.length === sent, 'a locked page ignores "put back the original" and every other change from the side panel');
  b.doc.fire('click', { target: el(b, contributeLink) });
  check(last(b.posted).type === 'select' && last(b.posted).key === contributeLink.key, 'a link can still be clicked to look at it');
  check(!last(b.doc.querySelectorAll('style')).textContent.includes('cursor:text'), 'and the page no longer looks editable');
  // afterwards it is open again, and a piece that was open before is listened to only once
  let typedByPage = 0;
  (b.doc as any).execCommand = () => (typedByPage += 1) > 0;
  b.tell({ type: 'init', locked: false, changes: onItsWay, media: {} });
  b.doc.fire('click', { target: el(b, heading) });
  check(el(b, heading).isContentEditable && el(b, heading).textContent === 'The heading as published' && last(b.doc.querySelectorAll('style')).textContent.includes('cursor:text'), 'when that is over the page can be typed into again, starting from what was sent');
  el(b, heading).fire('keydown', { key: 'Enter' });
  check(typedByPage === 1, `and one press of Enter is one line break (${typedByPage})`);
  el(b, heading).childNodes[0].nodeValue = 'Typed afterwards';
  el(b, heading).fire('blur');
  check(b.of('text').length === 1 && JSON.stringify(last(b.of('text')).nodes) === JSON.stringify([{ t: 'text', v: 'Typed afterwards' }]), 'and what is typed is reported again, once');

  // what the page cannot show exactly as stored is reported, never passed over
  b = browser(copyAtlas);
  b.tell({
    type: 'init',
    locked: true,
    media: {},
    changes: {
      links: { [contributeLink.key]: odd },
      images: { [image.key]: { src: 'https://cdn.example/zahra..logo.webp' } },
      text: { [inButton.key]: nested.text[inButton.key], [heading.key]: 'not a list of text', 't-0000000000': [{ t: 'text', v: 'x' }] },
    },
  });
  const report = last(b.posted);
  check(report.type === 'applied' && JSON.stringify(report.missing) === JSON.stringify(['t-0000000000']), `a change for a piece the page does not have is reported as missing (${JSON.stringify(report.missing)})`);
  check([contributeLink.key, image.key, inButton.key, heading.key].every((k) => report.refused.includes(k)) && report.refused.length === 4, `an address with a hidden space, a picture kept elsewhere, a link inside a link and damaged text are each reported as not shown (${JSON.stringify(report.refused)})`);
  check(el(b, contributeLink).getAttribute('href') === contributeLink.href && el(b, image).getAttribute('src') === image.src, 'and the page keeps what it had for them, without fetching anything');

  // ---- the editor's own decisions (findings 25, 27, 37, 38, 43)
  let H: any = null;
  try {
    H = await import('../admin/HekEditor');
  } catch (e: any) {
    check(false, `the editor screen could not be loaded for testing (${String((e && e.message) || e).slice(0, 300)})`);
  }
  if (H) {
    const P = H.readPage(JSON.parse(fs.readFileSync(path.join(exported, 'page.atlas.json'), 'utf8')));
    check(!!P && P.base === base && P.pieces.length === pieces.length, "the editor reads the page's fingerprint and pieces from its own address");
    check(H.readPage({ base, pieces: [{ key: 'x', kind: 'text' }] }) === null && H.readPage({ base: 'short', pieces: [] }) === null && H.readPage({ base, pieces: [{ key: contributeLink.key, kind: 'text', label: '' }] }) === null, 'and does not use a list that is damaged');

    // every message the real script sent while editing is one the editor understands
    check(editing.every((m) => H.fromFrame(m, P, false) !== null), `the editor understands everything the editing script says (${JSON.stringify(editing.find((m) => H.fromFrame(m, P, false) === null))})`);
    const text = (k: any, nodes: any = [{ t: 'text', v: 'x' }]) => ({ source: 'hek-frame', type: 'text', key: k, changed: true, nodes });
    check(JSON.stringify(H.fromFrame(text(heading.key), P, false)) === JSON.stringify({ type: 'text', key: heading.key, nodes: [{ t: 'text', v: 'x' }] }), 'typed text for a piece of the page is taken');
    check(H.fromFrame(text(heading.key), P, true) === null, 'but not while something is being published: the page is locked');
    check(H.fromFrame(text('t-0000000000'), P, false) === null && H.fromFrame(text(contributeLink.key), P, false) === null && H.fromFrame(text('__proto__'), P, false) === null, 'nor for a label the page does not have, or one of another kind');
    check(H.fromFrame(text(heading.key, 'x'), P, false) === null && H.fromFrame({ ...text(heading.key), changed: 'yes' }, P, false) === null && H.fromFrame({ ...text(heading.key), source: 'someone-else' }, P, false) === null, 'nor in any other shape, or from anything but the editing script');
    check(JSON.stringify(H.fromFrame({ source: 'hek-frame', type: 'select', kind: 'link', key: 'l-0000000000' }, P, false)) === JSON.stringify({ type: 'select', kind: null, key: '' }), 'a click reported with a made-up label selects nothing, so no edit can be steered onto another button');
    check(H.fromFrame({ source: 'hek-frame', type: 'select', kind: 'link', key: contributeLink.key, href: 'https://lie.example/', label: 'Lie' }, P, true).key === contributeLink.key && !('href' in H.fromFrame({ source: 'hek-frame', type: 'select', kind: 'link', key: contributeLink.key, href: 'https://lie.example/' }, P, true)), 'what a link says and where it goes is never taken from the page');
    check(['save', 'publish', 'discard', 'init', 'set', undefined].every((type) => H.fromFrame({ source: 'hek-frame', type, key: heading.key, nodes: [], changed: true }, P, false) === null), 'no other kind of message does anything');
    const told = H.fromFrame({ source: 'hek-frame', type: 'applied', base: 'not-a-fingerprint', missing: ['t-0000000000', 7, '<img>'], refused: 'all' }, P, true);
    check(told.shown.base === '' && JSON.stringify(told.shown.missing) === JSON.stringify(['t-0000000000']) && told.shown.refused.length === 0, 'what the page reports is tidied before it is used');

    // what is stored
    const mine = { text: { [heading.key]: [{ t: 'text', v: 'x' }] }, links: {}, junk: 1, base: 'f'.repeat(64) };
    const kept2 = H.toStore(mine, P);
    check(JSON.stringify(kept2) === JSON.stringify({ text: mine.text, base }), `changes are stored with the fingerprint of the copy of the page they were made on, and nothing else (${JSON.stringify(kept2)})`);
    check(H.storedProblems(kept2).length === 0 && H.storedProblems({ ...kept2, base: 'x' }).length === 1 && H.storedProblems({ ...kept2, scripts: {} }).length === 1 && H.storedProblems(hostile['script link on a button']).length === 1 && H.storedProblems([]).length === 1, 'what is stored is checked in full, the fingerprint too');

    // what may be published
    const seen = { base, missing: [], refused: [] };
    const link = { links: { [contributeLink.key]: 'https://atlas-giving.example/donate' }, base };
    const why = (content: any, shown: any): string => H.publishProblems(content, P, shown).join(' | ');
    check(why(link, seen) === '' && why(kept2, seen) === '', `sound changes, shown in full on the page, may be published (${why(link, seen)}${why(kept2, seen)})`);
    check(why(link, null).includes('not finished loading'), 'not before the page has shown them');
    check(why(link, { ...seen, missing: [contributeLink.key] }).includes('not shown on the page') && why(link, { ...seen, refused: [contributeLink.key] }).includes('not shown on the page'), 'not while any of them is not shown on the page');
    check(why(link, { ...seen, base: pageBase(handEdited) }).includes('do not match'), "not if the page on screen is not the copy the editor's own list describes");
    check(why({ ...hostile['script link on a button'], base }, seen) !== '', 'and not if they do not pass the checks');
    check(H.toStore({ ...link, base: pageBase(handEdited) }, P).base === base, 'changes made on an earlier copy of the page are published for the copy they are shown on now');
    check(JSON.stringify(H.without({ text: { a: [], b: [] }, links: { c: 'x' } }, ['a', 'c'])) === JSON.stringify({ text: { b: [] } }) && JSON.stringify(H.without({ text: { a: [], b: [] }, links: { c: 'x' } }, ['a', 'c'], true)) === JSON.stringify({ text: { a: [] }, links: { c: 'x' } }), 'changes the page does not show can be taken out, and are listed first');

    // the screen itself: wired to the above, and locked while something is on its way
    const screen = fs.readFileSync(path.join(repo, 'cms', 'admin', 'HekEditor.tsx'), 'utf8');
    const flat = screen.split(SPACE).join(' ');
    check(flat.includes("const update = useCallback( (next: Changes, where = 'panel') => { if (lockedRef.current) return;") && screen.includes('lockedRef.current = !!busy;'), 'no change is recorded while the page is locked');
    check(
      screen.includes("post({ type: 'init', changes: changesRef.current, media: media.current, locked: lockedRef.current })") && flat.includes("if (ready) post({ type: 'init', changes: changesRef.current, media: media.current, locked: !!busy }); // eslint-disable-next-line react-hooks/exhaustive-deps }, [busy]);"),
      'the page is told when it is locked, and when it is open again',
    );
    check(
      flat.includes("const sent = toStore(changesRef.current, page); const found = publishProblems(sent, page, shownRef.current); if (found.length) {") && (screen.match(/backend[.]publish[(]/g) || []).length === 1 && screen.includes("(await confirm()) ? backend.publish(site, ref(), 'publish', sent, rev) : null"),
      'publishing takes exactly the changes that were checked, and only from a person whose sign-in is recent',
    );
    check(
      flat.includes('forget(); // what was kept here is now published setDirty(false); return reload(m);') && flat.includes('setShowVersions(false); forget(); return reload(state);'),
      'after publishing or discarding, the screen is loaded again from what is stored',
    );
    check(screen.includes("window.dispatchEvent(new Event('cms-activity'))"), 'work on the page is passed on to the editor as activity');
    check(screen.includes("historyNow.current[says.type]();") && screen.includes("m.type === 'undo' || m.type === 'redo'"), 'Ctrl+Z and Ctrl+Y on the page undo and redo whole steps in the editor');
    const pageScript = fs.readFileSync(path.join(repo, 'cms', 'hek', 'frame.js'), 'utf8');
    check(pageScript.includes("send({ type: k === 'y' || e.shiftKey ? 'redo' : 'undo' });") && pageScript.includes("if (!e.isTrusted || !(e.ctrlKey || e.metaKey) || e.altKey) return;"), 'the page passes real Ctrl+Z and Ctrl+Y presses on, and nothing else');
  }

  fs.rmSync(work, { recursive: true, force: true });

  // ---- the real pages were only read
  check(sha(path.join(hek, 'index.html')) === before.index && sha(path.join(hek, 'atlas.html')) === before.atlas, 'the real Humrahe Khair pages are untouched');
}

main()
  .catch((e) => {
    failures++;
    console.log('  FAIL the tests stopped:', e);
  })
  .then(() => {
    console.log(failures ? `${LF}${failures} FAILURES` : 'Humrahe Khair: ALL PASSED');
    process.exit(failures ? 1 : 0);
  });
