/**
 * How the editor knows which words on a page came from which field, on ANY
 * page, without the page's own code being told anything.
 *
 * Before a page is drawn inside the editor, a short invisible marker is added
 * to the end of every piece of editable text. The page is then drawn by the
 * website's real components, exactly as visitors get it. Afterwards the editor
 * looks through what was drawn, finds the markers, and so knows that "this
 * heading is the homepage's hero title" or "this link is the third item of the
 * second dropdown", however deeply it is nested.
 *
 * The markers exist only inside the editor's own view. They are removed from
 * anything that is typed back, never stored, and the publish check refuses
 * them outright (see chars.mjs), so they cannot reach a website.
 */
import { KINDS } from './schema.mjs';

// Four "invisible operator" characters. They draw nothing, take no space and
// do not occur in ordinary writing in any language.
const ALPHABET = [0x2061, 0x2062, 0x2063, 0x2064].map((n) => String.fromCharCode(n));
const DIGITS = 7; // base 4, so up to 16384 fields on one page
const ANY = new RegExp(`[${ALPHABET.join('')}]`, 'g');
const MARKER = new RegExp(`[${ALPHABET.join('')}]{${DIGITS}}`, 'g');

export function marker(id) {
  let out = '';
  for (let i = DIGITS - 1; i >= 0; i--) out += ALPHABET[(id >> (2 * i)) & 3];
  return out;
}

/** The ids of every marker in a piece of text, in order. */
export function markersIn(text) {
  const ids = [];
  for (const m of String(text).matchAll(MARKER)) {
    let id = 0;
    for (const ch of m[0]) id = id * 4 + ALPHABET.indexOf(ch);
    ids.push(id);
  }
  return ids;
}

/** Text with every marker character removed. */
export const unmarked = (text) => (typeof text === 'string' ? text.replace(ANY, '') : text);
export const hasMarker = (text) => typeof text === 'string' && text.search(ANY) >= 0;

/** Which field types hold words a visitor reads (and so get a marker). */
const WORDS = new Set(['string', 'text']);

/**
 * Returns a copy of a document with markers added, and a description of every
 * field in it:
 *   fields  every leaf, with its path, type, label and the object it belongs to
 *   lists   every repeatable group, with its path and what an item contains
 * `path` is an array such as ['nav', 2, 'children', 0, 'label'].
 */
export function markDocument(kind, data) {
  const def = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;
  const fields = [];
  const lists = [];
  if (!def || !data || typeof data !== 'object') return { data, fields, lists };

  const leaf = (field, value, path, owner) => {
    const entry = { id: fields.length, path, type: field.type, label: field.label, owner, marked: false };
    fields.push(entry);
    return entry;
  };

  function walk(defs, value, path) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const out = { ...value };
    for (const field of defs) {
      const v = value[field.name];
      const here = [...path, field.name];
      if (field.type === 'object') {
        if (v && typeof v === 'object') out[field.name] = walk(field.fields, v, here);
        else leaf(field, v, here, path); // an empty group: reachable from the settings panel
      } else if (field.type === 'list') {
        lists.push({ path: here, label: field.label, itemLabel: field.itemLabel || null, fields: field.fields, length: Array.isArray(v) ? v.length : 0 });
        if (Array.isArray(v)) out[field.name] = v.map((item, i) => walk(field.fields, item, [...here, i]));
      } else if (field.type === 'tags') {
        lists.push({ path: here, label: field.label, itemLabel: null, fields: null, length: Array.isArray(v) ? v.length : 0 });
        if (Array.isArray(v)) {
          out[field.name] = v.map((item, i) => {
            const entry = leaf({ type: 'string', label: field.label }, item, [...here, i], here);
            if (typeof item !== 'string' || item === '') return item;
            entry.marked = true;
            return item + marker(entry.id);
          });
        }
      } else if (field.type === 'richtext') {
        leaf(field, undefined, here, path); // edited in place by the text editor, not through markers
      } else {
        const entry = leaf(field, v, here, path);
        if (WORDS.has(field.type) && typeof v === 'string' && v !== '') {
          entry.marked = true;
          out[field.name] = v + marker(entry.id);
        }
      }
    }
    return out;
  }

  return { data: walk(def.fields, data, []), fields, lists };
}

/* --------------------------------------------------------- reading and changing by path */

export function valueAt(data, path) {
  let v = data;
  for (const key of path) {
    if (v === null || v === undefined) return undefined;
    v = v[key];
  }
  return v;
}

/** A copy of `data` with the value at `path` replaced (or removed, when `value` is undefined). */
export function withValueAt(data, path, value) {
  if (!path.length) return value;
  const [key, ...rest] = path;
  if (typeof key === 'number') {
    const list = Array.isArray(data) ? data.slice() : [];
    list[key] = withValueAt(list[key], rest, value);
    return list;
  }
  const obj = data && typeof data === 'object' && !Array.isArray(data) ? { ...data } : {};
  const next = withValueAt(obj[key], rest, value);
  if (next === undefined && !rest.length) delete obj[key];
  else obj[key] = next;
  return obj;
}

/** A copy of `data` with one item of the list at `path` added, removed or moved. */
export function withListChange(data, path, op, index, item) {
  const current = valueAt(data, path);
  const list = Array.isArray(current) ? current.slice() : [];
  if (op === 'add') list.splice(Math.max(0, Math.min(index, list.length)), 0, item);
  else if (op === 'remove') list.splice(index, 1);
  else if (op === 'up' && index > 0) list.splice(index - 1, 0, list.splice(index, 1)[0]);
  else if (op === 'down' && index < list.length - 1) list.splice(index + 1, 0, list.splice(index, 1)[0]);
  return withValueAt(data, path, list.length ? list : undefined);
}

/** A sensible new item for a list, so that it shows up on the page and can be clicked. */
export function blankItem(fields) {
  if (!fields) return 'New';
  const item = {};
  const first = fields.find((f) => WORDS.has(f.type));
  if (first) item[first.name] = first.type === 'text' ? 'New text' : `New ${String(first.label || 'item').split(' (')[0].toLowerCase()}`;
  return item;
}

/** Is `path` a safe, well-formed path into a document? (Messages from the page frame are not trusted.) */
export function validPath(path) {
  return (
    Array.isArray(path) &&
    path.length > 0 &&
    path.length <= 14 &&
    path.every((k) => (typeof k === 'number' ? Number.isInteger(k) && k >= 0 && k < 1000 : typeof k === 'string' && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(k) && k !== 'constructor' && k !== 'prototype'))
  );
}

/* --------------------------------------------------------- looking things up in the description of a document */

/**
 * The description of whatever sits at `path`: `field` is its own definition
 * (null for the document itself) and `fields` are the definitions of what it
 * contains, if it is a group or a list.
 */
export function fieldsAt(kind, path) {
  const def = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;
  let fields = def ? def.fields : null;
  let field = null;
  for (const key of path) {
    if (typeof key === 'number') continue; // an item of a list has the list's own description
    field = fields ? fields.find((f) => f.name === key) || null : null;
    if (!field) return { field: null, fields: null };
    fields = field.fields || null;
  }
  return { field, fields };
}

/** Where something is, in words: "Main menu › 2 › Dropdown items › 1 › Label". */
export function pathInWords(kind, path) {
  const out = [];
  for (let i = 0; i < path.length; i++) {
    if (typeof path[i] === 'number') out.push(String(path[i] + 1));
    else {
      const { field } = fieldsAt(kind, path.slice(0, i + 1));
      out.push(field ? String(field.label).split(' (')[0] : String(path[i]));
    }
  }
  return out.join(' › ');
}

const LINKS = { link: 'link', image: 'image', video: 'video', iframe: 'iframe' };

/**
 * A copy of a document that is safe to draw: any link, picture or video
 * address that would not pass the publish check is blanked, so a half-typed
 * or hostile address is never handed to the page. Everything else on a page
 * is drawn as plain text.
 */
export function harmless(kind, data, urlProblem) {
  const def = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;
  if (!def || !data || typeof data !== 'object') return data;
  function walk(defs, value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const out = { ...value };
    for (const field of defs) {
      const v = value[field.name];
      if (v === undefined || v === null) continue;
      if (LINKS[field.type]) {
        if (typeof v !== 'string' || (v !== '' && urlProblem(v, field.type))) out[field.name] = field.type === 'link' ? '#' : '';
      } else if (field.type === 'object') out[field.name] = walk(field.fields, v);
      else if (field.type === 'list') out[field.name] = Array.isArray(v) ? v.map((item) => walk(field.fields, item)) : [];
      else if (field.type === 'tags' || field.type === 'slugs') out[field.name] = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
      else if (field.type === 'string' || field.type === 'text' || field.type === 'select' || field.type === 'focus') out[field.name] = typeof v === 'string' ? v : '';
    }
    return out;
  }
  return walk(def.fields, data);
}

/** Every marker character removed from every piece of text inside a value. */
export function deepUnmarked(value) {
  if (typeof value === 'string') return unmarked(value);
  if (Array.isArray(value)) return value.map(deepUnmarked);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepUnmarked(v)]));
  return value;
}

/* --------------------------------------------------------- changes sent from the page */

/**
 * Why a change sent from the page cannot be applied, or null if it can. The
 * page frame is not trusted: everything it asks for is checked against the
 * description of the document before the editor applies it (and the whole
 * document is checked again before it is saved).
 */
export function changeProblem(kind, data, change) {
  if (!change || (change.type !== 'patch' && change.type !== 'list')) return 'unknown change';
  if (!validPath(change.path)) return 'not a place in this document';
  const path = change.path;
  // every list item on the way must exist
  for (let i = 0; i < path.length - 1; i++) {
    if (typeof path[i] !== 'number') continue;
    const list = valueAt(data, path.slice(0, i));
    if (!Array.isArray(list) || path[i] >= list.length) return 'no such item';
  }
  if (change.type === 'list') {
    const { field } = fieldsAt(kind, path);
    if (!field || (field.type !== 'list' && field.type !== 'tags') || typeof path[path.length - 1] === 'number') return 'not a list';
    if (!['add', 'remove', 'up', 'down'].includes(change.op)) return 'unknown list change';
    const length = (valueAt(data, path) || []).length;
    const lowest = change.op === 'add' ? -1 : 0;
    if (!Number.isInteger(change.index) || change.index < lowest || change.index > length - 1) return 'no such item';
    return null;
  }
  const last = path[path.length - 1];
  if (typeof last === 'number') {
    // one word in a list of words (a story's themes)
    const { field } = fieldsAt(kind, path.slice(0, -1));
    if (!field || field.type !== 'tags') return 'not a list of words';
    if (!Array.isArray(valueAt(data, path.slice(0, -1))) || last >= valueAt(data, path.slice(0, -1)).length) return 'no such item';
    return change.remove || typeof change.value === 'string' ? null : 'must be text';
  }
  const { field } = fieldsAt(kind, path);
  if (!field) return 'no such field';
  if (change.remove) return null;
  const v = change.value;
  const wanted = { string: 'string', text: 'string', link: 'string', image: 'string', video: 'string', iframe: 'string', select: 'string', focus: 'string', boolean: 'boolean', number: 'number' }[field.type];
  if (wanted && typeof v !== wanted) return 'wrong kind of value';
  if (['list', 'tags', 'slugs'].includes(field.type) && !Array.isArray(v)) return 'wrong kind of value';
  if ((field.type === 'object' || field.type === 'richtext') && (!v || typeof v !== 'object' || Array.isArray(v))) return 'wrong kind of value';
  return null;
}

/** The document with a change from the page applied (the same on both sides). */
export function applyChange(kind, data, change) {
  if (change.type === 'patch') return withValueAt(data, change.path, change.remove ? undefined : deepUnmarked(change.value));
  if (change.type === 'list') {
    const { field } = fieldsAt(kind, change.path);
    const item = field && field.type === 'list' ? blankItem(field.fields) : 'New';
    return withListChange(data, change.path, change.op, change.op === 'add' ? change.index + 1 : change.index, item);
  }
  return data;
}
