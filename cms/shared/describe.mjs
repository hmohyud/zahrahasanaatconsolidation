/**
 * The changes to a Humrahe Khair page in plain words, one line each. Every line says what the change is attached to, so
 * the same change on another button reads as a different line, and the lines follow the page, not the order they were
 * stored in. `page`: its fingerprint and every piece of it, with what each says in the hand-written page (made by
 * cms/hek/export.mjs). Without it, each line has the change's own label instead; none is ever left out.
 */
export function describeChanges(data, page = null) {
  const out = [];
  const own = (set, key) => Object.prototype.hasOwnProperty.call(set, key);
  const sets = {};
  let count = 0;
  for (const [group, kind] of HEK_GROUPS) {
    sets[kind] = data[group] && typeof data[group] === 'object' && !Array.isArray(data[group]) ? data[group] : {};
    count += Object.keys(sets[kind]).length;
  }
  if (!count) return out;
  const words = { text: 'now reads:', link: 'now goes to:', img: 'becomes:' };
  const plain = { text: ['Text', ':'], link: ['Link', ' goes to:'], img: ['Picture', ':'] };
  if (!page) {
    for (const [, kind] of HEK_GROUPS) for (const key of Object.keys(sets[kind]).sort()) out.push(`${plain[kind][0]} ${key}${plain[kind][1]} ${HEK_VALUE[kind](sets[kind][key])}`);
    return out;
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
  return out;
}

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
