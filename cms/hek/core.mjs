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
 */
import crypto from 'crypto';
import { parse } from 'parse5';
import { HEK_INLINE } from '../shared/schema.mjs';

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
const isEl = (n) => typeof n.tagName === 'string';
const isText = (n) => n.nodeName === '#text';
const squash = (s) => s.replace(/\s+/g, ' ').trim();

function simpleInline(el) {
  for (const child of el.childNodes || []) {
    if (isText(child)) continue;
    if (!isEl(child)) return child.nodeName === '#comment';
    if (!INLINE.has(child.tagName)) return false;
    const attrs = child.attrs || [];
    if (child.tagName === 'a' ? attrs.some((a) => !LINK_ATTRS.has(a.name)) : attrs.length > 0) return false;
    if (!simpleInline(child)) return false;
  }
  return true;
}

const hasOwnText = (el) => (el.childNodes || []).some((c) => isText(c) && c.value.trim() !== '');

/** Every editable piece of a page, with where it sits in the source text. */
export function analyse(html) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const pieces = [];
  const seen = new Map();
  const keyFor = (prefix, basis) => {
    const h = hash(basis);
    const n = seen.get(prefix + h) || 0;
    seen.set(prefix + h, n + 1);
    return `${prefix}-${h}${n ? `-${n}` : ''}`;
  };
  const attr = (el, name) => {
    const a = (el.attrs || []).find((x) => x.name === name);
    return a ? a.value : null;
  };

  (function walk(node, insideText) {
    for (const el of node.childNodes || []) {
      if (!isEl(el) || SKIP.has(el.tagName)) continue;
      const loc = el.sourceCodeLocation;
      if (!loc || !loc.startTag) {
        walk(el, insideText);
        continue;
      }
      const tag = { start: loc.startTag.startOffset, end: loc.startTag.endOffset, attrs: loc.attrs || {} };
      if (el.tagName === 'img' && attr(el, 'src')) {
        pieces.push({ kind: 'img', key: keyFor('i', attr(el, 'src')), tag, src: attr(el, 'src'), alt: attr(el, 'alt') || '' });
        continue;
      }
      if (insideText) continue;
      let text = false;
      if (loc.endTag && hasOwnText(el) && simpleInline(el)) {
        const inner = html.slice(loc.startTag.endOffset, loc.endTag.startOffset);
        pieces.push({ kind: 'text', key: keyFor('t', `${el.tagName}|${squash(inner)}`), tag, start: loc.startTag.endOffset, end: loc.endTag.startOffset });
        text = true;
      }
      if (el.tagName === 'a' && attr(el, 'href') !== null && loc.endTag) {
        const inner = html.slice(loc.startTag.endOffset, loc.endTag.startOffset);
        pieces.push({ kind: 'link', key: keyFor('l', `${attr(el, 'href')}|${squash(inner.replace(/<[^>]*>/g, ' '))}`), tag, href: attr(el, 'href') });
      }
      walk(el, text);
    }
  })(doc, false);
  return pieces;
}

const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

/** Formatted text, stored as data, written out as HTML. This is the only place that happens. */
export function renderInline(nodes) {
  let out = '';
  for (const n of nodes || []) {
    if (n.t === 'text') out += escText(n.v);
    else if (n.t === 'br') out += '<br />';
    else if (n.t === 'a') {
      const outside = /^https?:\/\//i.test(n.href) && !/^https:\/\/contribute\.zahrahasanaat\.org(\/|\?|$)/i.test(n.href);
      out += `<a href="${escAttr(n.href)}"${outside ? ' target="_blank" rel="noopener"' : ''}>${renderInline(n.c)}</a>`;
    } else if (INLINE_TAGS.includes(n.t)) out += `<${n.t}>${renderInline(n.c)}</${n.t}>`;
  }
  return out;
}

function splice(html, edits) {
  let out = html;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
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

/** The page with an editor's changes applied. Returns the new HTML and which changes found their place. */
export function applyChanges(html, changes) {
  const text = (changes && changes.text) || {};
  const links = (changes && changes.links) || {};
  const images = (changes && changes.images) || {};
  const edits = [];
  const applied = new Set();
  for (const p of analyse(html)) {
    if (p.kind === 'text' && text[p.key]) {
      edits.push({ start: p.start, end: p.end, text: renderInline(text[p.key]) });
      applied.add(p.key);
    } else if (p.kind === 'link' && typeof links[p.key] === 'string') {
      const a = p.tag.attrs.href;
      if (a) edits.push({ start: a.startOffset, end: a.endOffset, text: `href="${escAttr(links[p.key])}"` });
      applied.add(p.key);
    } else if (p.kind === 'img' && images[p.key]) {
      const im = images[p.key];
      const s = p.tag.attrs.src;
      if (s && typeof im.src === 'string') edits.push({ start: s.startOffset, end: s.endOffset, text: `src="${escAttr(im.src)}"` });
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
  const asked = [...Object.keys(text), ...Object.keys(links), ...Object.keys(images)];
  return { html: splice(html, edits), applied: [...applied], orphaned: asked.filter((k) => !applied.has(k)) };
}
