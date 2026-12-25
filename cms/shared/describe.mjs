/**
 * Turns a document into plain lines a person can read, and compares two sets
 * of lines. This is what "What changed" among the editor's "Earlier versions" shows: the
 * words, links and pictures that were added or taken away between versions.
 */
import { BLOCKS, KINDS } from './schema.mjs';

const HEADINGS = { h1: '#', h2: '##', h3: '###', h4: '####', h5: '#####', h6: '######' };

function inlineText(nodes) {
  let out = '';
  for (const n of nodes || []) {
    if (!n || typeof n !== 'object') continue;
    if (n.type === 'text') out += n.bold ? `**${n.text}**` : n.italic ? `_${n.text}_` : n.text;
    else if (n.type === 'break') out += ' / ';
    else if (n.type === 'a') out += `[${inlineText(n.children)}](${n.url})`;
    else if (n.type === 'img') out += `[picture: ${n.url}${n.alt ? `, "${n.alt}"` : ''}]`;
  }
  return out;
}

function richLines(root, indent, out) {
  for (const n of (root && root.children) || []) {
    if (!n || typeof n !== 'object') continue;
    if (n.type === 'p' || n.type === 'blockquote') out.push(indent + (n.type === 'blockquote' ? '> ' : '') + inlineText(n.children));
    else if (HEADINGS[n.type]) out.push(`${indent}${HEADINGS[n.type]} ${inlineText(n.children)}`);
    else if (n.type === 'hr') out.push(`${indent}(divider)`);
    else if (n.type === 'ul' || n.type === 'ol') listLines(n, indent, out);
    else if (n.type === 'table') {
      for (const tr of n.children || []) out.push(`${indent}| ${(tr.children || []).map((td) => (td.children || []).map((p) => inlineText(p.children)).join(' ')).join(' | ')} |`);
    } else if (n.type === 'mdxJsxFlowElement') {
      const def = BLOCKS[n.name];
      out.push(`${indent}[${def ? def.label : n.name}]`);
      const props = n.props || {};
      for (const field of (def && def.fields) || []) {
        const v = props[field.name];
        if (v === undefined || v === null || v === '') continue;
        if (field.type === 'richtext') richLines(v, `${indent}    `, out);
        else out.push(`${indent}    ${field.label.split(' (')[0]}: ${v}`);
      }
    }
  }
}

function listLines(list, indent, out) {
  (list.children || []).forEach((li, i) => {
    const [first, ...rest] = li.children || [];
    out.push(`${indent}${list.type === 'ol' ? `${i + 1}.` : '•'} ${inlineText(first && first.children)}`);
    for (const nested of rest) if (nested.type === 'ul' || nested.type === 'ol') listLines(nested, `${indent}    `, out);
  });
}

function fieldLines(fields, value, label, out) {
  for (const field of fields) {
    const v = value ? value[field.name] : undefined;
    if (v === undefined || v === null || v === '') continue;
    const name = label ? `${label} › ${field.label.split(' (')[0]}` : field.label.split(' (')[0];
    if (field.type === 'object') fieldLines(field.fields, v, name, out);
    else if (field.type === 'list') (Array.isArray(v) ? v : []).forEach((item, i) => fieldLines(field.fields, item, `${name} ${i + 1}`, out));
    else if (field.type === 'richtext') {
      out.push(`${name}:`);
      richLines(v, '    ', out);
    } else if (Array.isArray(v)) out.push(`${name}: ${v.join(', ')}`);
    else out.push(`${name}: ${v}`);
  }
}

/* --------------------------------------------------- Humrahe Khair pages */

function hekInline(nodes) {
  let out = '';
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n || typeof n !== 'object') continue;
    if (n.t === 'text') out += n.v;
    else if (n.t === 'br') out += ' / ';
    else if (n.t === 'a') out += `[${hekInline(n.c)}](${n.href})`;
    else out += hekInline(n.c);
  }
  return out;
}

// The Humrahe Khair page a comparison is about: its fingerprint and every piece of it, with what each
// says in the hand-written page (made by cms/hek/export.mjs). The editor sets this when it opens a
// page and clears it when the page is closed, so that every line can say what a change is attached to.
let hekPage = null;
export function setHekPage(page) {
  hekPage = page && Array.isArray(page.pieces) ? page : null;
}

const clip = (s) => (String(s).length > 80 ? `${String(s).slice(0, 80)}…` : String(s));
const HEK_GROUPS = [
  ['text', 'text'],
  ['links', 'link'],
  ['images', 'img'],
];
const HEK_VALUE = {
  text: (v) => hekInline(v) || '(nothing)',
  link: (v) => String(v),
  img: (v) => `${(v && v.src) || '(same picture)'}${v && typeof v.alt === 'string' ? (v.alt ? `, "${v.alt}"` : ', with no description') : ''}`,
};

/** A name for every piece of a page, by key: what it says today, and which one it is if several say the same. */
function hekNames(page) {
  const names = new Map();
  const total = new Map();
  for (const p of page.pieces) {
    if (!p || typeof p.key !== 'string') continue;
    const label = clip(p.label || '');
    const name =
      p.kind === 'text'
        ? `Text "${label}"`
        : p.kind === 'link'
          ? `Link ${label ? `on "${label}"` : 'without words'} (${p.was || 'no address'})`
          : `Picture ${p.was || ''}${label ? ` ("${label}")` : ''}`;
    names.set(`${p.kind} ${p.key}`, name);
    total.set(name, (total.get(name) || 0) + 1);
  }
  const nth = new Map();
  for (const [id, name] of names) {
    if (total.get(name) < 2) continue;
    nth.set(name, (nth.get(name) || 0) + 1);
    names.set(id, `${name} (${nth.get(name)} of ${total.get(name)})`);
  }
  return names;
}

/**
 * The changes to a Humrahe Khair page, one line each. Every line says what
 * the change is attached to, so the same change on another button reads as a
 * different line, and the lines follow the page, not the order they were
 * stored in. Without a page to go by, each line carries the change's own
 * label instead; it is never left out.
 */
function hekLines(data, page, out) {
  const own = (set, key) => Object.prototype.hasOwnProperty.call(set, key);
  const sets = {};
  let count = 0;
  for (const [group, kind] of HEK_GROUPS) {
    sets[kind] = data[group] && typeof data[group] === 'object' && !Array.isArray(data[group]) ? data[group] : {};
    count += Object.keys(sets[kind]).length;
  }
  if (!count) return;
  const words = { text: 'now reads:', link: 'now goes to:', img: 'becomes:' };
  const plain = { text: ['Text', ':'], link: ['Link', ' goes to:'], img: ['Picture', ':'] };
  if (!page) {
    for (const [, kind] of HEK_GROUPS) for (const key of Object.keys(sets[kind]).sort()) out.push(`${plain[kind][0]} ${key}${plain[kind][1]} ${HEK_VALUE[kind](sets[kind][key])}`);
    return;
  }
  // changes are only ever applied to the copy of the page they were made on
  if (data.base !== page.base) out.push('Not made on the page as it is now. The website leaves all of these changes out until they are checked on this page and published again.');
  const names = hekNames(page);
  for (const p of page.pieces) {
    if (!p || !own(sets, p.kind) || !names.has(`${p.kind} ${p.key}`) || !own(sets[p.kind], p.key)) continue;
    out.push(`${names.get(`${p.kind} ${p.key}`)} ${words[p.kind]} ${HEK_VALUE[p.kind](sets[p.kind][p.key])}`);
  }
  for (const [, kind] of HEK_GROUPS) {
    for (const key of Object.keys(sets[kind]).sort()) {
      if (!names.has(`${kind} ${key}`)) out.push(`${plain[kind][0]} ${key} (no such part on this page; it will be left out)${plain[kind][1]} ${HEK_VALUE[kind](sets[kind][key])}`);
    }
  }
}

/**
 * A document as readable lines. For a Humrahe Khair page, `page` is the page
 * the changes belong to (by default the one the editor has open).
 */
export function describeDoc(kind, data, page = hekPage) {
  const out = [];
  if (!data || typeof data !== 'object') return out;
  if (kind === 'hek') {
    hekLines(data, page && Array.isArray(page.pieces) ? page : null, out);
    return out;
  }
  const def = KINDS[kind];
  if (def) fieldLines(def.fields, data, '', out);
  return out;
}

// Two stretches are lined up exactly while the work stays within this many steps
// (about 4000 changed lines against 4000). Longer ones are first cut into shorter
// stretches at lines both versions have exactly once.
const EXACT_STEPS = 16_000_000;
const MAX_DEPTH = 40;

/** Lines up two stretches exactly (longest common subsequence). */
function exact(x, y, out) {
  const rows = x.length + 1;
  const cols = y.length + 1;
  const table = new Uint16Array(rows * cols);
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      table[i * cols + j] = x[i] === y[j] ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      out.push({ op: 'same', text: x[i] });
      i++;
      j++;
    } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) out.push({ op: 'del', text: x[i++] });
    else out.push({ op: 'add', text: y[j++] });
  }
  while (i < x.length) out.push({ op: 'del', text: x[i++] });
  while (j < y.length) out.push({ op: 'add', text: y[j++] });
}

/** Lines found exactly once in each stretch, as many as keep their order in both: fixed points to line the rest up around. */
function anchors(x, y) {
  const seen = new Map();
  x.forEach((line, i) => {
    const s = seen.get(line);
    if (s) s.x += 1;
    else seen.set(line, { x: 1, y: 0, i, j: -1 });
  });
  y.forEach((line, j) => {
    const s = seen.get(line);
    if (s) {
      s.y += 1;
      s.j = j;
    }
  });
  const pairs = [...seen.values()].filter((s) => s.x === 1 && s.y === 1).sort((p, q) => p.i - q.i);
  // the longest run of them that also rises in the newer version
  const tails = [];
  const before = pairs.map(() => -1);
  pairs.forEach((p, k) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pairs[tails[mid]].j < p.j) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) before[k] = tails[lo - 1];
    tails[lo] = k;
  });
  const chain = [];
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = before[k]) chain.unshift(pairs[k]);
  return chain;
}

/**
 * Every line of both stretches as taken out and put in, under a line that says
 * so. Nothing is hidden this way; it is only harder to read.
 */
function unaligned(x, y, out) {
  out.push({
    op: 'gap',
    text: `TOO LONG TO LINE UP: the next ${x.length} earlier line${x.length === 1 ? '' : 's'} and ${y.length} new line${y.length === 1 ? '' : 's'} are all shown as taken out and put in, even where they say the same. Check every one, or send it back.`,
  });
  for (const text of x) out.push({ op: 'del', text });
  for (const text of y) out.push({ op: 'add', text });
}

function compare(a, b, out, depth) {
  // what the two have in common at the start and the end needs no comparing
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  for (let i = 0; i < start; i++) out.push({ op: 'same', text: a[i] });
  const x = a.slice(start, endA);
  const y = b.slice(start, endB);
  if ((x.length + 1) * (y.length + 1) <= EXACT_STEPS) exact(x, y, out);
  else {
    const fixed = depth < MAX_DEPTH ? anchors(x, y) : [];
    if (!fixed.length) unaligned(x, y, out);
    else {
      let i = 0;
      let j = 0;
      for (const f of fixed) {
        compare(x.slice(i, f.i), y.slice(j, f.j), out, depth + 1);
        out.push({ op: 'same', text: x[f.i] });
        i = f.i + 1;
        j = f.j + 1;
      }
      compare(x.slice(i), y.slice(j), out, depth + 1);
    }
  }
  for (let i = endA; i < a.length; i++) out.push({ op: 'same', text: a[i] });
}

/** True when the marked lines, without those marked `skip`, are exactly `lines`. */
function rebuilds(diff, lines, skip) {
  let at = 0;
  for (const d of diff) {
    if (d.op === skip || d.op === 'gap') continue;
    if (at >= lines.length || lines[at] !== d.text) return false;
    at += 1;
  }
  return at === lines.length;
}

/**
 * Compares two lists of lines. Returns every line marked 'same', 'add' (only
 * in the newer one) or 'del' (only in the older one), in reading order.
 *
 * Every line of both versions is compared, however long they are. Where a
 * stretch is too long and too jumbled to line up, all of it is shown as taken
 * out and put in, under a line (marked 'gap', which the screens show in the
 * list like the "unchanged lines" notes) that says so in capitals. The result
 * is checked before it is returned: without the additions it must read as the
 * older version and without the removals as the newer one, so a line can
 * never be passed off as unchanged.
 */
export function diffLines(older, newer) {
  const a = Array.isArray(older) ? older : [];
  const b = Array.isArray(newer) ? newer : [];
  let out = [];
  try {
    compare(a, b, out, 0);
    if (!rebuilds(out, a, 'add') || !rebuilds(out, b, 'del')) out = null;
  } catch {
    out = null;
  }
  if (!out) {
    out = [];
    unaligned(a, b, out);
  }
  return out;
}

/** The comparison with long unchanged stretches folded away. */
export function summariseDiff(diff, context = 1) {
  const keep = new Array(diff.length).fill(false);
  diff.forEach((d, i) => {
    if (d.op !== 'same') for (let k = Math.max(0, i - context); k <= Math.min(diff.length - 1, i + context); k++) keep[k] = true;
  });
  const out = [];
  let skipped = 0;
  diff.forEach((d, i) => {
    if (keep[i]) {
      if (skipped) out.push({ op: 'gap', text: `${skipped} unchanged line${skipped === 1 ? '' : 's'}` });
      skipped = 0;
      out.push(d);
    } else skipped++;
  });
  return out;
}
