/**
 * Converts page content between the two shapes it lives in:
 *
 *   the stored form    the site's own content tree (the same one the pages are
 *                      built from and the .mdx files are written from)
 *   the editing form   the document the text editor works on
 *
 * Both directions are exact: storedToEditor then editorToStored returns the
 * same content, which cms/tests/content.test.mjs proves against every page and
 * story on the site. Nothing here ever produces or reads HTML.
 *
 * The editor can hold a few things the site's files cannot (bold that ends on
 * a space, an empty table cell, a line break at the end of a line, ...). Those
 * are stored in the nearest form that the files do hold, so that what someone
 * publishes is what the publish step can write out and read back unchanged.
 */
import { BLOCKS } from './schema.mjs';

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const emptyText = () => [{ type: 'text', text: '' }];
const editorName = (block) => block[0].toLowerCase() + block.slice(1);
const blockName = (editor) => editor[0].toUpperCase() + editor.slice(1);
const isSet = (v) => v !== undefined && v !== null && v !== '';

/* ============================================================ stored → editor */

export function storedToEditor(root) {
  const content = blocks(root && Array.isArray(root.children) ? root.children : []);
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

const withContent = (node, content) => (content.length ? { ...node, content } : node);
const orEmptyParagraph = (content) => (content.length ? content : [{ type: 'paragraph' }]);

function blocks(nodes) {
  return nodes.map(block);
}

function block(n) {
  if (HEADINGS.includes(n.type)) return withContent({ type: 'heading', attrs: { level: Number(n.type[1]) } }, inline(n.children));
  switch (n.type) {
    case 'p':
      return withContent({ type: 'paragraph' }, inline(n.children));
    case 'ul':
    case 'ol':
      return { type: n.type === 'ul' ? 'bulletList' : 'orderedList', content: n.children.map(listItem) };
    case 'blockquote':
      return { type: 'blockquote', content: [withContent({ type: 'paragraph' }, inline(n.children))] };
    case 'hr':
      return { type: 'horizontalRule' };
    case 'table':
      return {
        type: 'table',
        attrs: { tableProps: n.props ?? null },
        content: n.children.map((tr) => ({
          type: 'tableRow',
          content: tr.children.map((td) => ({ type: 'tableCell', content: orEmptyParagraph(blocks(td.children)) })),
        })),
      };
    case 'mdxJsxFlowElement':
      return customBlock(n);
    default:
      throw new Error(`This content has a part the editor cannot show ("${n.type}")`);
  }
}

function listItem(li) {
  const [first, ...rest] = li.children;
  const content = [withContent({ type: 'paragraph' }, inline(first && first.type === 'lic' ? first.children : []))];
  for (const child of first && first.type === 'lic' ? rest : li.children) {
    if (child.type === 'ul' || child.type === 'ol') content.push(block(child));
  }
  return { type: 'listItem', content };
}

function inline(nodes, link) {
  const out = [];
  for (const n of nodes || []) {
    if (n.type === 'text') {
      if (n.text === '') continue;
      const marks = [];
      if (n.bold) marks.push({ type: 'bold' });
      if (n.italic) marks.push({ type: 'italic' });
      if (link) marks.push(link);
      out.push(marks.length ? { type: 'text', text: n.text, marks } : { type: 'text', text: n.text });
    } else if (n.type === 'a') {
      out.push(...inline(n.children, { type: 'link', attrs: { href: n.url, title: n.title ?? null } }));
    } else if (n.type === 'img') {
      const node = { type: 'image', attrs: { src: n.url, alt: n.alt ?? null, title: n.caption ?? null } };
      out.push(link ? { ...node, marks: [link] } : node);
    } else if (n.type === 'break') {
      out.push({ type: 'hardBreak' });
    } else {
      throw new Error(`This content has a part the editor cannot show ("${n.type}")`);
    }
  }
  return out;
}

function customBlock(n) {
  const def = BLOCKS[n.name];
  if (!def) throw new Error(`This content has a block the editor cannot show ("${n.name}")`);
  const props = n.props || {};
  const attrs = {};
  for (const field of def.fields) if (field.type !== 'richtext') attrs[field.name] = props[field.name] ?? null;
  const kids = props.children && Array.isArray(props.children.children) ? props.children.children : [];

  if (def.nest) return { type: editorName(n.name), attrs, content: orEmptyParagraph(blocks(kids)) };

  if (def.images) {
    attrs.images = [];
    for (const p of kids) {
      for (const c of p.children || []) {
        if (c.type === 'img') attrs.images.push({ url: c.url, alt: c.alt ?? '', caption: c.caption ?? '' });
      }
    }
  }
  if (def.buttons) {
    attrs.buttons = [];
    attrs.oneLine = false;
    for (const p of kids) {
      const links = (p.children || []).filter((c) => c.type === 'a');
      if (links.length > 1) attrs.oneLine = true;
      for (const a of links) {
        attrs.buttons.push({ label: (a.children || []).map((t) => (t.type === 'text' ? t.text : '')).join(''), url: a.url, title: a.title ?? '' });
      }
    }
  }
  return { type: editorName(n.name), attrs };
}

/* ============================================================ editor → stored */

export function editorToStored(doc) {
  return { type: 'root', children: fromBlocks(doc && Array.isArray(doc.content) ? doc.content : []) };
}

function fromBlocks(nodes) {
  const out = [];
  for (const n of nodes) addBlock(out, fromBlock(n));
  return out;
}

/**
 * Adds a stored block to a list of them. Two lists of the same kind, one
 * straight after the other, cannot be kept apart in the site's files (the file
 * writer puts an HTML comment between them, and that is refused when the file
 * is read back), so they are stored as one list.
 */
function addBlock(out, b) {
  if (!b) return;
  const last = out[out.length - 1];
  if (last && (b.type === 'ul' || b.type === 'ol') && last.type === b.type) last.children.push(...b.children);
  else out.push(b);
}

function fromBlock(n) {
  switch (n.type) {
    case 'paragraph': {
      const children = fromLines([n]);
      return children.length ? { type: 'p', children } : null; // an empty line is not content
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(n.attrs && n.attrs.level) || 2));
      // only the two largest headings can be written with a line break inside; in the others it becomes a space
      const children = fromLines([n], level > 2, true);
      return children.length ? { type: `h${level}`, children } : null;
    }
    case 'bulletList':
    case 'orderedList': {
      const items = (n.content || []).flatMap(fromListItem);
      return items.length ? { type: n.type === 'bulletList' ? 'ul' : 'ol', children: items } : null;
    }
    case 'blockquote': {
      // the stored form of a quote is a single run of text with line breaks
      const children = fromLines((n.content || []).filter((p) => p.type === 'paragraph'));
      return children.length ? { type: 'blockquote', children } : null;
    }
    case 'horizontalRule':
      return { type: 'hr', children: emptyText() };
    case 'table': {
      // A cell is one line of text in the site's files: several paragraphs or a
      // line break inside one are joined with spaces, and an empty cell is
      // stored the way it reads back, as one empty paragraph.
      const cell = (td) => ({ type: 'td', children: [{ type: 'p', children: fromLines((td.content || []).filter((p) => p.type === 'paragraph'), true) }] });
      const rows = (n.content || []).map((tr) => ({ type: 'tr', children: (tr.content || []).map(cell) }));
      const columns = Math.max(0, ...rows.map((r) => r.children.length));
      // every row has the same number of cells (a short row would otherwise be read back padded, or cut off)
      for (const r of rows) while (r.children.length < columns) r.children.push(cell({}));
      const table = { type: 'table', children: rows };
      const props = n.attrs && n.attrs.tableProps;
      if (props) {
        // column alignment follows the columns: trimmed or padded if any were removed or added
        const align = Array.isArray(props.align) && props.align.length ? props.align.slice(0, columns) : null;
        if (align) while (align.length < columns) align.push(null);
        table.props = align ? { ...props, align } : props;
      }
      return rows.length && columns ? table : null;
    }
    default:
      return fromCustomBlock(n);
  }
}

/** The stored list items for one item in the editor: usually one; none if it is empty; the items of the list inside it if it has no words of its own. */
function fromListItem(li) {
  const lines = [];
  const nested = [];
  for (const c of li.content || []) {
    if (c.type === 'paragraph') lines.push(c);
    else if (c.type === 'bulletList' || c.type === 'orderedList') addBlock(nested, fromBlock(c));
  }
  const text = fromLines(lines);
  if (text.length) return [{ type: 'li', children: [{ type: 'lic', children: text }, ...nested] }];
  // An item with no words of its own, only a list inside it, cannot be written
  // in the site's files (it reads back as something else). The items inside it
  // move up and take its place.
  return nested.flatMap((list) => list.children);
}

const linkOf = (n) => (n.marks || []).find((m) => m.type === 'link') || null;
const sameLink = (a, b) => (!a && !b) || (a && b && a.attrs.href === b.attrs.href && (a.attrs.title ?? null) === (b.attrs.title ?? null));

/*
 * A line of text is worked on as a list of pieces before it is stored:
 *   { text, bold, italic, link }   some words, with their formatting
 *   { node, link }                 a picture or a line break
 *
 * Only what the site's files can hold, and read back the same, is stored. The
 * files are Markdown, where **bold** and *italic* cannot start or end on a
 * space, nor on punctuation that touches a letter outside them ("**Note:**Bring"
 * reads back as plain text with the asterisks showing). The editor allows
 * both, so here the formatting is taken off those few characters. The words
 * themselves are never changed: cms/tests/content.test.mjs checks that, and
 * that everything stored here can be published, on hundreds of random lines.
 */

const BACKSLASH = String.fromCharCode(92);
// what the file format counts as a space and as punctuation when it decides where formatting may start and end
const SPACE = new RegExp(`${BACKSLASH}s`);
const PUNCTUATION = new RegExp('[!-/:-@[-`{-~' + `${BACKSLASH}p{P}]`, 'u');
const LINE_ENDS = new RegExp(`[${String.fromCharCode(10)}${String.fromCharCode(13)}]+`, 'g');
/** One character as the file format sees it: 's' a space, 'p' punctuation, 'w' a letter, digit or anything else. */
const kindOf = (ch) => (ch === '' || SPACE.test(ch) ? 's' : PUNCTUATION.test(ch) ? 'p' : 'w');
const isText = (p) => p.text !== undefined;
const isBreak = (p) => !isText(p) && p.node.type === 'break';
// How many ordinary spaces a piece of text starts or ends with. Ordinary spaces are what the file
// format drops, or misreads as layout, at the two ends of a line. (A tab or a non-breaking space
// there is written in a way that survives, so those are left alone.)
const spacesAtStart = (text) => {
  let i = 0;
  while (i < text.length && text.charAt(i) === ' ') i += 1;
  return i;
};
const spacesAtEnd = (text) => {
  let i = 0;
  while (i < text.length && text.charAt(text.length - 1 - i) === ' ') i += 1;
  return i;
};
// (Spaces inside a link are another matter: the link's brackets keep them, so they are never touched.)
const looseText = (p) => isText(p) && !p.link;
/** A line with nothing in it but line breaks and ordinary spaces: in the site's files it would not be there at all. */
const isEmptyLine = (list) => list.every((p) => (looseText(p) ? spacesAtStart(p.text) === p.text.length : isBreak(p)));
// a space the conversion itself puts in, where the files cannot hold a line break
const joiningSpace = () => ({ text: ' ', bold: false, italic: false, link: null, changed: true });

/** The pieces of one line in the editor. With `flat`, a line break becomes a space (for where the files cannot hold one). */
function toPieces(nodes, flat) {
  const out = [];
  for (const n of nodes || []) {
    const link = linkOf(n);
    if (n.type === 'text') {
      if (!n.text) continue;
      const marks = n.marks || [];
      out.push({ text: flat ? n.text.replace(LINE_ENDS, ' ') : n.text, bold: marks.some((m) => m.type === 'bold'), italic: marks.some((m) => m.type === 'italic'), link });
    } else if (n.type === 'image') {
      if (!n.attrs || !isSet(n.attrs.src)) continue;
      const img = { type: 'img', url: n.attrs.src };
      if (isSet(n.attrs.alt)) img.alt = n.attrs.alt;
      img.caption = isSet(n.attrs.title) ? n.attrs.title : null;
      img.children = emptyText();
      out.push({ node: img, link });
    } else if (n.type === 'hardBreak') {
      out.push(flat ? joiningSpace() : { node: { type: 'break', children: emptyText() }, link: null });
    }
  }
  return out;
}

/**
 * A line without what cannot be kept at its two ends:
 *   - line breaks at the end (a line break that ends a line cannot be written
 *     in the site's files: it would be read back as a "\" character);
 *   - ordinary spaces at the end, which the files drop;
 *   - ordinary spaces at the start, which the files drop too, but only after
 *     reading them as layout: a paragraph that begins with spaces can be taken
 *     for part of the list above it, and a list item that begins with one
 *     loses the list inside it. (`keepStart` is for headings, where a space at
 *     the start is written in a way that survives.)
 */
function tidyEnds(list, keepStart = false) {
  const out = list.slice();
  while (out.length) {
    const last = out[out.length - 1];
    if (isBreak(last)) out.pop();
    else if (looseText(last) && spacesAtEnd(last.text)) {
      const kept = last.text.slice(0, last.text.length - spacesAtEnd(last.text));
      if (kept) out[out.length - 1] = { ...last, text: kept };
      else out.pop();
    } else break;
  }
  while (!keepStart && out.length && looseText(out[0]) && spacesAtStart(out[0].text)) {
    const kept = out[0].text.slice(spacesAtStart(out[0].text));
    if (kept) out[0] = { ...out[0], text: kept };
    else out.shift();
  }
  return out;
}

/**
 * Joins a piece of text that this conversion changed (formatting taken off
 * part of it, or a space put in) to a neighbour with the same formatting and
 * link, as the files would hold them. Pieces that arrive separate and are not
 * changed stay separate: the file writer treats two pieces differently from
 * one, and a page read from its file must come through here exactly as it is.
 */
function joinChanged(list) {
  const out = [];
  for (const p of list) {
    const last = out[out.length - 1];
    const alike = last && isText(last) && isText(p) && last.bold === p.bold && last.italic === p.italic && (last.link || p.link ? !!last.link && !!p.link && sameLink(last.link, p.link) : true);
    if (alike && (last.changed || p.changed)) out[out.length - 1] = { ...last, text: last.text + p.text, changed: true, lost: last.lost || p.lost ? { ...last.lost, ...p.lost } : undefined };
    else out.push(p);
  }
  return out;
}

const BOLD = 1;
const ITALIC = 2;

/**
 * The line as the site's file writer sees it, in rows: the line itself, and
 * the inside of each link that holds more than one piece. Formatting inside
 * such a link is written inside its brackets. A link that is a single piece of
 * text is different: its formatting is written around the whole link
 * ("**[words](address)**"), so in its row it counts as a piece of text whose
 * first and last characters are the link's own brackets.
 *
 * Each row is a list of units: { piece, marks, alone, starts, ends }, where
 * `starts` and `ends` say what kind of character the unit begins and ends with
 * in the file ('s' a space, 'p' punctuation, 'w' anything else).
 */
function rowsOf(list) {
  const marksOf = (p) => (p.bold ? BOLD : 0) + (p.italic ? ITALIC : 0);
  const textUnit = (k) => ({ piece: k, marks: marksOf(list[k]), alone: false, starts: kindOf(list[k].text.charAt(0)), ends: kindOf(list[k].text.charAt(list[k].text.length - 1)) });
  // a picture is written "![...](...)"; a line break as "\" and a new line
  const other = (k) => ({ piece: k, marks: 0, alone: false, starts: 'p', ends: isBreak(list[k]) ? 's' : 'p' });
  const line = { units: [], starts: 's', ends: 's' };
  const rows = [line];
  let k = 0;
  while (k < list.length) {
    if (!list[k].link) {
      line.units.push(isText(list[k]) ? textUnit(k) : other(k));
      k += 1;
      continue;
    }
    let end = k;
    while (end + 1 < list.length && list[end + 1].link && sameLink(list[k].link, list[end + 1].link)) end += 1;
    if (end === k && isText(list[k])) {
      line.units.push({ piece: k, marks: marksOf(list[k]), alone: true, starts: 'p', ends: 'p' });
    } else {
      const inside = { units: [], starts: 'p', ends: 'p' }; // between the link's "[" and "]"
      for (let x = k; x <= end; x++) inside.units.push(isText(list[x]) ? textUnit(x) : other(x));
      rows.push(inside);
      line.units.push({ piece: -1, marks: 0, alone: false, starts: 'p', ends: 'p' });
    }
    k = end + 1;
  }
  return rows;
}

/**
 * Where the file writer puts each stretch of bold and italic in a row: it
 * starts at the first formatted piece, carries on through every following
 * piece that shares any of that piece's formatting, wraps the lot in one of
 * its kinds (the one that carries on through more of them; bold when equal),
 * and then does the same again inside. This repeats that reasoning, so that
 * the ends of each stretch are known exactly.
 */
function stretches(units, from, to, done, out) {
  let k = from;
  while (k < to) {
    const mine = units[k].marks & ~done;
    if (!mine) {
      k += 1;
      continue;
    }
    let end = k;
    while (end + 1 < to && units[end + 1].marks & ~done & mine) end += 1;
    let mark = mine;
    if (mine === BOLD + ITALIC) {
      let bold = 0;
      while (k + bold < end && units[k + bold + 1].marks & BOLD) bold += 1;
      let italic = 0;
      while (k + italic < end && units[k + italic + 1].marks & ITALIC) italic += 1;
      mark = Math.max(1, italic) > Math.max(1, bold) ? ITALIC : BOLD;
    }
    out.push({ mark, from: k, to: end });
    stretches(units, k, end + 1, done | mark, out);
    k = end + 1;
  }
  return out;
}

/** How many characters at the start of `text` cannot begin a stretch of formatting, given what comes before it. */
function badStart(text, before) {
  let glued = before === 'w'; // still on punctuation that touches a letter outside
  let i = 0;
  while (i < text.length) {
    const c = kindOf(text.charAt(i));
    if (c === 's') glued = false;
    else if (!(c === 'p' && glued)) break;
    i += 1;
  }
  return i;
}
/** The same from the end of `text`, given what comes after it. */
function badEnd(text, after) {
  let glued = after === 'w';
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(text.length - 1 - i);
    const c = kindOf(ch);
    if (c === 's') glued = false;
    // (a stretch can always end straight after a "*" or "_" that is part of the text: the file format's own exception)
    else if (!(c === 'p' && glued) || ch === '*' || ch === '_') break;
    i += 1;
  }
  return i;
}

/**
 * One round of settling bold and italic: finds every stretch that could not
 * start or end where it does, and takes the formatting off the characters in
 * the way; and finds every piece that the file writer would format along with
 * its neighbours, and either parts them at a space or stores the piece as it
 * will be published. Returns the new list, or null if there was nothing to do.
 */
function trimFormatting(list) {
  const spread = []; // [piece number, kind of formatting]: pieces the file writer formats along with their neighbours
  const cuts = new Map(); // piece number -> how many characters lose each kind of formatting, from its start and from its end
  const cut = (k, name, side, count) => {
    if (!count) return;
    const c = cuts.get(k) || { bold: [0, 0], italic: [0, 0] };
    c[name][side] = Math.max(c[name][side], count);
    cuts.set(k, c);
  };
  for (const row of rowsOf(list)) {
    const last = row.units.length - 1;
    for (const s of stretches(row.units, 0, row.units.length, 0, [])) {
      const name = s.mark === BOLD ? 'bold' : 'italic';
      // In the file a stretch may not begin with a space, nor with punctuation straight after a letter;
      // and it may not end on a space, nor on punctuation with a letter straight after.
      const first = row.units[s.from];
      const before = s.from === 0 ? row.starts : row.units[s.from - 1].ends;
      if (first.starts === 's' || (first.starts === 'p' && before === 'w')) {
        const text = list[first.piece].text;
        // a link that is one piece of text: move the formatting inside it if a space or punctuation there allows, else take it off the link
        if (first.alone) cut(first.piece, name, 0, badStart(text, 'w') || text.length);
        else cut(first.piece, name, 0, badStart(text, before));
      }
      const end = row.units[s.to];
      const after = s.to === last ? row.ends : row.units[s.to + 1].starts;
      // (the writer can carry a stretch on over a piece that has only the other kind of formatting; that piece is dealt with under its own kind)
      if (list[end.piece][name] && (end.ends === 's' || (end.ends === 'p' && after === 'w'))) {
        const text = list[end.piece].text;
        if (end.alone) cut(end.piece, name, 1, badEnd(text, 'w') || text.length);
        else cut(end.piece, name, 1, badEnd(text, after)); // (nothing, if the text ends on a "*" or "_")
      }
      // The writer wraps a whole stretch in one kind of formatting, even a piece inside it that has only
      // the other kind: bold "Note:" at the start of an italic sentence comes out with the whole sentence
      // bold. A space with no formatting ends a stretch, so where such a piece is joined to the one before
      // it by a space, the formatting is taken off that space. Nobody can see the difference, and each
      // piece then keeps exactly its own formatting.
      for (let u = s.from + 1; u <= s.to; u++) {
        if (row.units[u].marks & s.mark) continue;
        const here = row.units[u].piece;
        const lead = badStart(list[here].text, 's');
        const tail = lead ? 0 : badEnd(list[row.units[u - 1].piece].text, 's');
        for (const kind of ['bold', 'italic']) {
          cut(here, kind, 0, lead);
          cut(row.units[u - 1].piece, kind, 1, tail);
        }
        if (lead || tail) break;
        // Where the two touch with no space between them, the files cannot keep them apart at all: the
        // piece will be published with the stretch's formatting. It is stored that way, so that what the
        // editor shows is what the website shows. The one exception is a piece this formatting has already
        // been taken off because it could not end there: giving it back would only go round in a
        // circle, so that piece loses the rest of its formatting instead, which ends the stretch.
        if (list[here].lost && list[here].lost[name]) for (const kind of ['bold', 'italic']) cut(here, kind, 0, list[here].text.length);
        else spread.push([here, name]);
        break;
      }
    }
  }
  if (spread.length) {
    const out = list.slice();
    for (const [k, name] of spread) out[k] = { ...out[k], [name]: true, changed: true };
    return out;
  }
  if (!cuts.size) return null;
  const out = [];
  list.forEach((p, k) => {
    const c = cuts.get(k);
    if (!c) return out.push(p);
    const size = p.text.length;
    // the part of the piece that keeps each kind of formatting (from, to); none of it if the cuts meet
    const keep = (name) => (p[name] && c[name][0] + c[name][1] < size ? [c[name][0], size - c[name][1]] : [0, 0]);
    const bold = keep('bold');
    const italic = keep('italic');
    const edges = [...new Set([0, size, ...bold, ...italic])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < edges.length; i++) {
      const from = edges[i];
      const to = edges[i + 1];
      const part = { ...p, text: p.text.slice(from, to), bold: from >= bold[0] && to <= bold[1], italic: from >= italic[0] && to <= italic[1], changed: true };
      // (what was taken off is remembered, so that it is never given back: see above)
      if ((p.bold && !part.bold) || (p.italic && !part.italic)) part.lost = { ...p.lost, ...(p.bold && !part.bold ? { bold: true } : {}), ...(p.italic && !part.italic ? { italic: true } : {}) };
      out.push(part);
    }
  });
  return out;
}

/** Bold and italic settled into a form the site's files can hold (see the note above). */
function settleFormatting(list) {
  if (!list.some((p) => isText(p) && (p.bold || p.italic))) return list;
  // One change can uncover the next case (a link that is no longer a single piece of text, for one),
  // so this repeats until nothing changes. It always ends: formatting taken off a character is never
  // given back to it. Two or three rounds are nearly always enough; the limit only keeps an
  // extraordinary line from taking long.
  for (let round = 0; round < 40; round++) {
    const next = trimFormatting(list);
    if (!next) break;
    list = joinChanged(next);
  }
  return list;
}

/** The pieces as stored content: text, pictures and line breaks, with each link gathered into one. */
function toStored(list) {
  const out = [];
  let run = null; // the link currently being collected
  for (const p of list) {
    let node = p.node;
    if (isText(p)) {
      node = { type: 'text', text: p.text };
      if (p.bold) node.bold = true;
      if (p.italic) node.italic = true;
    }
    if (p.link) {
      if (!run || !sameLink(run.link, p.link)) {
        run = { link: p.link, node: { type: 'a', url: p.link.attrs.href, title: p.link.attrs.title ?? null, children: [] } };
        out.push(run.node);
      }
      run.node.children.push(node);
    } else {
      run = null;
      out.push(node);
    }
  }
  return out;
}

/**
 * The stored text of one or more paragraphs in the editor, as a single line.
 * Paragraphs are joined by line breaks; with `flat` (table cells, small
 * headings: places where the files cannot hold a line break) by spaces.
 * `keepStart` leaves spaces at the very start alone (headings).
 */
function fromLines(paragraphs, flat = false, keepStart = false) {
  let list = [];
  for (const p of paragraphs) {
    const line = tidyEnds(toPieces(p.content, flat), keepStart);
    if (isEmptyLine(line)) continue; // an empty line, or one of nothing but spaces, is not content
    if (list.length) list.push(flat ? joiningSpace() : { node: { type: 'break', children: emptyText() }, link: null });
    list.push(...line);
  }
  // (formatting taken off a space at either end leaves an ordinary space there, so the ends are tidied once more)
  list = tidyEnds(settleFormatting(joinChanged(list)), keepStart);
  return isEmptyLine(list) ? [] : toStored(joinChanged(list));
}

function fromCustomBlock(n) {
  const name = typeof n.type === 'string' && n.type ? blockName(n.type) : '';
  const def = Object.prototype.hasOwnProperty.call(BLOCKS, name) ? BLOCKS[name] : null;
  if (!def) return null;
  const attrs = n.attrs || {};
  const props = {};
  // what is inside comes last, as it does when a file is read: a page that is changed back is the same again, to the letter
  for (const field of [...def.fields].sort((a, b) => (a.type === 'richtext' ? 1 : 0) - (b.type === 'richtext' ? 1 : 0))) {
    if (field.type === 'richtext') {
      if (def.nest) props.children = { type: 'root', children: fromBlocks(n.content || []) };
      else if (def.images) {
        props.children = {
          type: 'root',
          children: (attrs.images || [])
            .filter((im) => im && isSet(im.url))
            .map((im) => {
              const img = { type: 'img', url: im.url };
              if (isSet(im.alt)) img.alt = im.alt;
              img.caption = isSet(im.caption) ? im.caption : null;
              img.children = emptyText();
              return { type: 'p', children: [img] };
            }),
        };
      } else if (def.buttons) {
        const links = (attrs.buttons || [])
          .filter((b) => b && isSet(b.label)) // (one without a link is refused when the page is checked, and not lost)
          .map((b) => ({ type: 'a', url: isSet(b.url) ? b.url : '', title: isSet(b.title) ? b.title : null, children: [{ type: 'text', text: b.label }] }));
        if (attrs.oneLine && links.length > 1) {
          const line = [];
          links.forEach((a, i) => {
            if (i) line.push({ type: 'text', text: ' ' });
            line.push(a);
          });
          props.children = { type: 'root', children: [{ type: 'p', children: line }] };
        } else {
          props.children = { type: 'root', children: links.map((a) => ({ type: 'p', children: [a] })) };
        }
      }
      continue;
    }
    const v = attrs[field.name];
    if (field.type === 'boolean') {
      if (v === true) props[field.name] = true;
    } else if (field.type === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) props[field.name] = v;
    } else if (v !== undefined && v !== null) {
      // an empty value is kept as it was stored; the block form clears a field by removing it
      props[field.name] = v;
    }
  }
  return { type: 'mdxJsxFlowElement', name, children: emptyText(), props };
}
