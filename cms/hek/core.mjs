/**
 * Editing support for the Humrahe Khair pages, which are hand-written HTML.
 *
 * The pages themselves are never altered. This file reads a page, works out
 * which pieces an editor may change (runs of text, where links go, pictures),
 * and gives each a key derived from what it says today. An editor's changes
 * are stored against those keys as plain data, never as HTML, and are applied
 * to a copy of the page when it is published.
 *
 * If someone later edits a piece by hand in the HTML, its key changes and the
 * stored change for it is simply no longer applied: the hand edit wins.
 *
 * A set of changes also records which copy of the page it was made on (`base`,
 * the page's fingerprint) and is only ever applied to that exact copy. After
 * a hand edit the changes are refused until someone has looked at them on the
 * new page in the editor and published them again, so what the person who
 * published them saw is always what gets built.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { parse } from 'parse5';
import { HEK_BASE, HEK_INLINE } from '../shared/schema.mjs';

export const HEK_PAGES = [
  { id: 'page.index', file: 'index.html', title: 'Main page' },
  { id: 'page.atlas', file: 'atlas.html', title: 'Atlas Project page' },
];

const SKIP = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'head', 'select', 'textarea', 'code', 'pre', 'title']);
/** Formatting allowed inside a run of text. Anything else makes it "not simple text". */
export const INLINE_TAGS = HEK_INLINE;
const INLINE = new Set([...INLINE_TAGS, 'br', 'a']);
const LINK_ATTRS = new Set(['href', 'target', 'rel']);

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);
/**
 * The fingerprint of a page file (SHA-256). Line endings are read the way a
 * browser reads them (every kind becomes one line feed), so the same page
 * checked out on Windows and elsewhere has the same fingerprint.
 */
export const pageBase = (html) => crypto.createHash('sha256').update(String(html).split(CR + LF).join(LF).split(CR).join(LF)).digest('hex');

/** Where a folder really is (links followed, capitals as the disk has them), even if it does not exist yet. */
export function realFolder(folder) {
  let dir = path.resolve(folder);
  const rest = [];
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) {
    rest.unshift(path.basename(dir));
    dir = path.dirname(dir);
  }
  return path.join(fs.existsSync(dir) ? fs.realpathSync.native(dir) : dir, ...rest);
}
/** True when `inner` is the folder `outer` itself or somewhere inside it. */
export function within(inner, outer) {
  const rel = path.relative(outer, inner);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}
/**
 * The tools here empty their output folder before they write to it, so a slip
 * in the command could delete the wrong thing. This says why a folder must not
 * be used as the output (or '' when it may): it is the Humrahe Khair folder,
 * inside it or around it, a home folder or a whole drive, a folder holding a
 * Git repository, or a folder of other things (not empty, and without the
 * `marker` file that every earlier output of the same tool has).
 */
export function outputProblem(hekDir, outDir, marker) {
  const src = realFolder(hekDir);
  const out = realFolder(outDir);
  if (out === src) return 'is the Humrahe Khair folder itself';
  if (within(out, src)) return 'is inside the Humrahe Khair folder';
  if (within(src, out)) return 'contains the Humrahe Khair folder';
  if (path.parse(out).root === out || within(realFolder(os.homedir()), out)) return 'is a whole drive or a home folder';
  if (!fs.existsSync(out)) return '';
  if (!fs.statSync(out).isDirectory()) return 'is a file, not a folder';
  const there = fs.readdirSync(out);
  if (there.includes('.git')) return 'holds a Git repository';
  if (there.length && !there.includes(marker)) return `is not empty and is not an earlier output of this tool (it has no ${marker}), so it will not be deleted`;
  return '';
}

const isEl = (n) => typeof n.tagName === 'string';
const isText = (n) => n.nodeName === '#text';
const squash = (s) => s.replace(/\s+/g, ' ').trim();

function simpleInline(el) {
  for (const child of el.childNodes || []) {
    if (isText(child)) continue;
    // a comment is passed over, and whatever comes after it is still checked
    if (!isEl(child)) {
      if (child.nodeName === '#comment') continue;
      return false;
    }
    if (!INLINE.has(child.tagName)) return false;
    const attrs = child.attrs || [];
    if (child.tagName === 'a' ? attrs.some((a) => !LINK_ATTRS.has(a.name)) : attrs.length > 0) return false;
    if (!simpleInline(child)) return false;
  }
  return true;
}

const hasOwnText = (el) => (el.childNodes || []).some((c) => isText(c) && c.value.trim() !== '');

// a tag written where text is expected, such as a closing tag that closes nothing
const STRAY_TAG = /<[/a-zA-Z!?]/;
/**
 * True when what lies between an element's two tags in the file is exactly
 * its own contents: each part follows the one before, everything opened is
 * closed again inside, and no tag belongs to a neighbour. Badly nested HTML
 * fails this, and is then left alone rather than cut in the wrong place.
 */
function tiled(el, html) {
  const loc = el.sourceCodeLocation;
  if (!loc || !loc.startTag) return false;
  if (!loc.endTag) return el.tagName === 'br' && (el.childNodes || []).length === 0;
  let at = loc.startTag.endOffset;
  for (const child of el.childNodes || []) {
    const c = child.sourceCodeLocation;
    if (!c || c.startOffset !== at) return false;
    if (isEl(child) ? !tiled(child, html) : isText(child) && STRAY_TAG.test(html.slice(c.startOffset, c.endOffset))) return false;
    at = c.endOffset;
  }
  return at === loc.endTag.startOffset;
}

/** The words of an element as a person reads them, for naming it in "what would change". */
function textOf(el) {
  let out = '';
  for (const c of el.childNodes || []) {
    if (isText(c)) out += c.value;
    else if (!isEl(c) || SKIP.has(c.tagName)) continue;
    else if (c.tagName === 'img') {
      const alt = (c.attrs || []).find((a) => a.name === 'alt');
      out += alt && alt.value.trim() ? ` [picture: ${alt.value}] ` : ' [picture] ';
    } else if (c.tagName === 'br') out += ' ';
    else out += INLINE.has(c.tagName) || c.tagName === 'span' ? textOf(c) : ` ${textOf(c)} `;
  }
  return out;
}

/**
 * Every editable piece of a page, with where it sits in the source text.
 *
 * A key is made from what the piece says and, where several pieces say the
 * same thing (six "Learn more" labels, the logo used twice), from its place
 * among those twins: "the 2nd of 6". If one of the twins is later added,
 * removed or reworded by hand, all their keys change, so a stored change is
 * dropped and reported rather than moved onto a neighbour that reads the same.
 */
export function analyse(html) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const found = [];
  // a badly nested tag can be read as two elements that share one opening tag; only the first is used
  const taken = new Set();
  const attr = (el, name) => {
    const a = (el.attrs || []).find((x) => x.name === name);
    return a ? a.value : null;
  };

  (function walk(node, insideText, insideLink) {
    for (const el of node.childNodes || []) {
      if (!isEl(el) || SKIP.has(el.tagName)) continue;
      const loc = el.sourceCodeLocation;
      if (!loc || !loc.startTag) {
        walk(el, insideText, insideLink);
        continue;
      }
      const first = !taken.has(loc.startTag.startOffset);
      taken.add(loc.startTag.startOffset);
      const tag = { start: loc.startTag.startOffset, end: loc.startTag.endOffset, attrs: loc.attrs || {} };
      if (el.tagName === 'img' && attr(el, 'src')) {
        const alt = attr(el, 'alt') || '';
        if (first) found.push({ kind: 'img', basis: `${attr(el, 'src')}|${alt}`, tag, src: attr(el, 'src'), alt, label: alt });
        continue;
      }
      if (insideText) continue;
      const linked = insideLink || el.tagName === 'a';
      let text = false;
      if (first && loc.endTag && hasOwnText(el) && simpleInline(el) && tiled(el, html)) {
        const inner = html.slice(loc.startTag.endOffset, loc.endTag.startOffset);
        // inLink: this text is (in) a link already, so a link inside it is written as plain words
        found.push({ kind: 'text', basis: `${el.tagName}|${squash(inner)}`, tag, start: loc.startTag.endOffset, end: loc.endTag.startOffset, inLink: linked, label: squash(textOf(el)) });
        text = true;
      }
      if (first && el.tagName === 'a' && attr(el, 'href') !== null && loc.endTag) {
        const inner = html.slice(loc.startTag.endOffset, loc.endTag.startOffset);
        found.push({ kind: 'link', basis: `${attr(el, 'href')}|${squash(inner.replace(/<[^>]*>/g, ' '))}`, tag, href: attr(el, 'href'), label: squash(textOf(el)) });
      }
      walk(el, text, linked);
    }
  })(doc, false, false);

  const twins = new Map();
  for (const p of found) twins.set(p.kind + p.basis, (twins.get(p.kind + p.basis) || 0) + 1);
  const nth = new Map();
  const used = new Map();
  return found.map(({ basis, ...piece }) => {
    const n = (nth.get(piece.kind + basis) || 0) + 1;
    nth.set(piece.kind + basis, n);
    const key = `${piece.kind[0]}-${hash(JSON.stringify([basis, n, twins.get(piece.kind + basis)]))}`;
    // two different pieces getting the same ten letters is next to impossible; they are still told apart if it happens
    const clash = used.get(key) || 0;
    used.set(key, clash + 1);
    return { ...piece, key: clash ? `${key}-${clash}` : key };
  });
}

/** What the editor is told about a page: its fingerprint, and a name for each piece so a change can say what it is attached to. */
export function pageIndex(html) {
  const clip = (s) => (s.length > 200 ? `${s.slice(0, 200)}…` : s);
  return {
    base: pageBase(html),
    pieces: analyse(html).map((p) => (p.kind === 'text' ? { key: p.key, kind: p.kind, label: clip(p.label) } : { key: p.key, kind: p.kind, label: clip(p.label), was: p.kind === 'link' ? p.href : p.src })),
  };
}

const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

/**
 * Formatted text, stored as data, written out as HTML. This is the only place that happens.
 * `inLink` says the text sits inside a link already. HTML cannot hold a link
 * inside a link (a browser would split the outer one in two), so there only
 * the words of an inner link are written, just as the editor's page shows it.
 */
export function renderInline(nodes, inLink = false) {
  let out = '';
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n || typeof n !== 'object') continue;
    if (n.t === 'text') out += escText(n.v);
    else if (n.t === 'br') out += '<br />';
    else if (n.t === 'a' && inLink) out += renderInline(n.c, true);
    else if (n.t === 'a') {
      const outside = /^https?:\/\//i.test(n.href) && !/^https:\/\/contribute\.zahrahasanaat\.org(\/|\?|$)/i.test(n.href);
      out += `<a href="${escAttr(n.href)}"${outside ? ' target="_blank" rel="noopener"' : ''}>${renderInline(n.c, true)}</a>`;
    } else if (INLINE_TAGS.includes(n.t)) out += `<${n.t}>${renderInline(n.c, inLink)}</${n.t}>`;
  }
  return out;
}

/**
 * Puts each replacement into the text at its place. Two replacements may touch
 * but never overlap: cutting the file on positions that an earlier cut has
 * already moved would write garbage, so that is refused outright.
 */
export function splice(html, edits) {
  let out = '';
  let at = 0;
  for (const e of [...edits].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (!Number.isInteger(e.start) || !Number.isInteger(e.end) || e.start < at || e.end < e.start || e.end > html.length) {
      throw new Error('two of the changes are for overlapping parts of the page');
    }
    out += html.slice(at, e.start) + e.text;
    at = e.end;
  }
  return out + html.slice(at);
}

/** Where to add an attribute at the end of a start tag such as <a ...> or <img ... />. */
function tagTail(html, tag) {
  let at = tag.end - 1;
  if (html[at - 1] === '/') at -= 1;
  while (html[at - 1] === ' ' || html[at - 1] === '\n' || html[at - 1] === '\r' || html[at - 1] === '\t') at -= 1;
  return at;
}

/** A copy of the page with each editable piece labelled, for the editor only. */
export function annotate(html) {
  const names = { text: 'data-cms', link: 'data-cms-link', img: 'data-cms-img' };
  const byTag = new Map();
  for (const p of analyse(html)) {
    const at = tagTail(html, p.tag);
    byTag.set(at, (byTag.get(at) || '') + ` ${names[p.kind]}="${p.key}"`);
  }
  return splice(html, [...byTag].map(([at, text]) => ({ start: at, end: at, text })));
}

/**
 * The page with an editor's changes applied. Returns the new HTML and which changes found their place.
 *
 * Changes are only ever applied to the copy of the page they were made on:
 * their `base` must be this page's fingerprint. If it is not (the page was
 * edited by hand since, or the changes do not say), nothing is applied: the
 * page comes back exactly as it was given and `refused` says why.
 */
export function applyChanges(html, changes) {
  const group = (name) => (changes && changes[name] && typeof changes[name] === 'object' && !Array.isArray(changes[name]) ? changes[name] : {});
  const has = (set, key) => Object.prototype.hasOwnProperty.call(set, key);
  const text = group('text');
  const links = group('links');
  const images = group('images');
  const asked = [...Object.keys(text), ...Object.keys(links), ...Object.keys(images)];
  const refuse = (why) => ({ html, applied: [], orphaned: [], refused: why });
  if (asked.length) {
    if (typeof changes.base !== 'string' || !HEK_BASE.test(changes.base)) return refuse('the changes do not say which copy of the page they were made on');
    if (changes.base !== pageBase(html)) return refuse('the page was edited by hand after these changes were made');
  }
  const edits = [];
  const applied = new Set();
  for (const p of analyse(html)) {
    if (p.kind === 'text' && has(text, p.key) && Array.isArray(text[p.key])) {
      edits.push({ start: p.start, end: p.end, text: renderInline(text[p.key], p.inLink) });
      applied.add(p.key);
    } else if (p.kind === 'link' && has(links, p.key) && typeof links[p.key] === 'string') {
      const a = p.tag.attrs.href;
      if (a) edits.push({ start: a.startOffset, end: a.endOffset, text: `href="${escAttr(links[p.key])}"` });
      applied.add(p.key);
    } else if (p.kind === 'img' && has(images, p.key) && images[p.key] && typeof images[p.key] === 'object') {
      const im = images[p.key];
      const s = p.tag.attrs.src;
      if (s && typeof im.src === 'string') {
        edits.push({ start: s.startOffset, end: s.endOffset, text: `src="${escAttr(im.src)}"` });
        // other sizes of the old picture would be shown in place of the new one, so they go (as on the editor's page)
        const sizes = p.tag.attrs.srcset;
        if (sizes) edits.push({ start: sizes.startOffset, end: sizes.endOffset, text: '' });
      }
      if (typeof im.alt === 'string') {
        const a = p.tag.attrs.alt;
        if (a) edits.push({ start: a.startOffset, end: a.endOffset, text: `alt="${escAttr(im.alt)}"` });
        else {
          const at = tagTail(html, p.tag);
          edits.push({ start: at, end: at, text: ` alt="${escAttr(im.alt)}"` });
        }
      }
      applied.add(p.key);
    }
  }
  let out;
  try {
    out = splice(html, edits);
  } catch (e) {
    return refuse(e.message);
  }
  return { html: out, applied: [...applied], orphaned: asked.filter((k) => !applied.has(k)), refused: '' };
}
