/**
 * Turns a document into plain lines a person can read, and compares two sets
 * of lines. This is what "What changed" in the editor's History shows: the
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

function hekInline(nodes) {
  let out = '';
  for (const n of nodes || []) {
    if (!n || typeof n !== 'object') continue;
    if (n.t === 'text') out += n.v;
    else if (n.t === 'br') out += ' / ';
    else if (n.t === 'a') out += `[${hekInline(n.c)}](${n.href})`;
    else out += hekInline(n.c);
  }
  return out;
}

/** A document as readable lines. */
export function describeDoc(kind, data) {
  const out = [];
  if (!data || typeof data !== 'object') return out;
  if (kind === 'hek') {
    for (const v of Object.values(data.text || {})) out.push(`Text: ${hekInline(v)}`);
    for (const v of Object.values(data.links || {})) out.push(`Link goes to: ${v}`);
    for (const v of Object.values(data.images || {})) out.push(`Picture: ${(v && v.src) || '(same picture)'}${v && v.alt ? `, "${v.alt}"` : ''}`);
    return out;
  }
  const def = KINDS[kind];
  if (def) fieldLines(def.fields, data, '', out);
  return out;
}

/**
 * Compares two lists of lines. Returns every line marked 'same', 'add' (only
 * in the newer one) or 'del' (only in the older one), in reading order.
 */
export function diffLines(older, newer) {
  const a = older.slice(0, 3000);
  const b = newer.slice(0, 3000);
  // longest common subsequence, trimmed first to the part that differs
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const x = a.slice(start, endA);
  const y = b.slice(start, endB);
  const rows = x.length + 1;
  const cols = y.length + 1;
  const table = new Uint16Array(rows * cols);
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      table[i * cols + j] = x[i] === y[j] ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  const out = a.slice(0, start).map((text) => ({ op: 'same', text }));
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
  for (const text of a.slice(endA)) out.push({ op: 'same', text });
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
