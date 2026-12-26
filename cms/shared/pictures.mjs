/**
 * What is said of a picture where it is used, so that it can be found by that and not only by the name of its file. For the
 * lists the editor is built with (cms/scripts/export-content.ts, cms/hek/export.mjs) and for what is newer than those
 * (cms/admin/Pictures.tsx).
 */
const PICTURE = /^[/]?(assets[/]uploads|images)[/].+[.](jpe?g|png|webp|gif|avif)$/i;
const SAYS = /(alt|caption|title|heading|name|label|text)$/i;

/** Adds to `found` every picture of a document: its address, and the words beside it, with the title of the document. (Walked with a list, not by a function calling itself: a document can be nested without end) */
export function saidOf(title, data, found = new Map()) {
  const todo = [data];
  while (todo.length) {
    const part = todo.pop();
    if (!part || typeof part !== 'object') continue;
    const said = Object.entries(part).flatMap(([field, v]) => (SAYS.test(field) && v && typeof v === 'string' && v.length <= 300 && !PICTURE.test(v) ? [v] : []));
    for (const v of Object.values(part)) {
      if (typeof v !== 'string') todo.push(v);
      else if (PICTURE.test(v)) found.set(v, [...new Set([...(found.get(v) || []), ...said, title])]);
    }
  }
  return found;
}

/** The year and month in an address: ".../2023/04/...", "images/hek2026/...". What was uploaded with the editor has none, and is newer than all of those */
function monthOf(path) {
  if (path.includes('/cms/')) return Infinity;
  const [, year = 0, month = 0] = /[/](\d{4})[/](\d\d)[/]/.exec(path) || /[/][a-z]+(\d{4})[/]/.exec(path) || [];
  return year * 100 + +month;
}
/** The list that the editor offers to choose from: the newest first, and what belongs together side by side */
export const pictureList = (files, found) =>
  files
    .map(({ path, bytes }) => ({ path, bytes, month: monthOf(path), ...(found.has(path) && { said: found.get(path).join(' · ').slice(0, 400) }) }))
    .sort((a, b) => (a.month === b.month ? a.path.localeCompare(b.path, 'en', { numeric: true }) : b.month > a.month ? 1 : -1))
    .map(({ month, ...picture }) => picture);
