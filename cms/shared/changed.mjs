/** What differs between two versions of a page, for "Earlier versions": where it is marked on the page, and in a few words. */
import { KINDS } from './schema.mjs';

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => isObject(v) && v.type === 'root' && Array.isArray(v.children);
const isNothing = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
/** Something as one line that can be compared: whatever holds nothing is left out, and no order of the names matters */
function line(v) {
  if (isNothing(v)) return '';
  if (Array.isArray(v)) return `[${v.map(line).join()}]`;
  if (!isObject(v)) return JSON.stringify(v);
  const names = Object.keys(v).filter((name) => !isNothing(v[name]));
  return `{${names.sort().map((name) => `${JSON.stringify(name)}:${line(v[name])}`).join()}}`;
}

// lists of more than about 2000 by 2000 entries are not lined up, only held against each other place by place
const MOST = 4_000_000;
/** For every entry of `b` where it stands in `a`, for as many as keep their order in both; -1 for the others */
function placesIn(a, b) {
  const found = new Array(b.length).fill(-1);
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  for (; start < endA && start < endB && a[start] === b[start]; start++) found[start] = start;
  for (; endA > start && endB > start && a[endA - 1] === b[endB - 1]; endA--, endB--) found[endB - 1] = endA - 1;
  if ((endA - start) * (endB - start) > MOST) {
    for (let i = start; i < endA && i < endB; i++) if (a[i] === b[i]) found[i] = i;
    return found;
  }
  // the longest that both have from here on, for every pair of places
  const best = Array.from({ length: endA - start + 1 }, () => new Uint16Array(endB - start + 1));
  const from = (i, j) => best[i - start][j - start];
  for (let i = endA - 1; i >= start; i--) for (let j = endB - 1; j >= start; j--) best[i - start][j - start] = a[i] === b[j] ? from(i + 1, j + 1) + 1 : Math.max(from(i + 1, j), from(i, j + 1));
  for (let i = start, j = start; i < endA && j < endB; ) {
    if (a[i] === b[j]) found[j++] = i++;
    else if (from(i + 1, j) >= from(i, j + 1)) i++;
    else j++;
  }
  return found;
}

/**
 * The places in the newer version that are new or read otherwise than before: a field (['title']), one in a list
 * (['programs', 2, 'title']) or a whole entry of it, or a part of a text (['body', 'children', 3]). What was only taken
 * out has no place any more.
 */
export function changedPlaces(older, newer, at = []) {
  if (isNothing(newer) || line(older) === line(newer)) return [];
  if (isText(newer)) return inList(isText(older) ? older.children : [], newer.children, [...at, 'children'], true);
  if (Array.isArray(newer)) return inList(Array.isArray(older) ? older : [], newer, at, false);
  if (isObject(newer)) return Object.keys(newer).flatMap((name) => changedPlaces(isObject(older) ? older[name] : undefined, newer[name], [...at, name]));
  return [at];
}
function inList(older, newer, at, isOfText) {
  const found = placesIn(older.map(line), newer.map(line));
  const isThere = new Set(found);
  // an entry that is not in the older list is held against the one that stood in its place there, if there was one
  let next = 0;
  return newer.flatMap((entry, i) => {
    if (found[i] >= 0) {
      next = found[i] + 1;
      return [];
    }
    const was = next < older.length && !isThere.has(next) ? older[next++] : undefined;
    return isOfText || was === undefined ? [[...at, i]] : changedPlaces(was, entry, [...at, i]);
  });
}

/** What differs, as the editor calls it: "Title", "Page content". Of a Humrahe Khair page only in how many places */
export function changedParts(kind, older, newer) {
  const differ = (name, a, b) => line(a?.[name]) !== line(b?.[name]);
  if (kind !== 'hek') return KINDS[kind].fields.filter(({ name }) => differ(name, older, newer)).map(({ label }) => label.split(' (')[0]);
  const count = ['text', 'links', 'images'].reduce((sum, group) => {
    const [a, b] = [older?.[group], newer?.[group]];
    return sum + [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter((key) => differ(key, a, b)).length;
  }, 0);
  return count ? [count === 1 ? 'one place' : `${count} places`] : [];
}
