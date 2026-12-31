/**
 * What a visitor chooses under the cog in the bar (public/view.js, public/settings.js), in a stand-in for the browser:
 *   1. larger letters move every condition of the styles for the width of the window by the same share, and leave no width out;
 *   2. more contrast and no animations answer the questions that the styles ask of the device;
 *   3. a reset puts every condition, class and photo back as it was;
 *   4. what the browser remembered counts only if it is one of the words that are known;
 *   5. everything that can be chosen has its words, in the panel, in the settings of the site and in its editor.
 * Run: node cms/tests/view.test.mjs
 */
import fs from 'node:fs';
import vm from 'node:vm';
import postcss from 'postcss';
import { SITE_LOOKS } from '../../lib/looks.mjs';
import { KINDS } from '../shared/schema.mjs';

let failures = 0;
const check = (ok, what) => {
  if (ok) return;
  failures++;
  console.log('  FAIL', what);
};
const read = (file) => fs.readFileSync(file, 'utf8');

// every condition that stands anywhere in the site's styles
const sheets = ['styles', 'styles/looks'].flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'ornaments.css').map((f) => `${dir}/${f}`));
const written = new Set();
for (const file of sheets) postcss.parse(read(file)).walkAtRules('media', (rule) => written.add(rule.params));
const CONDITIONS = [...written, '(max-width: 767px) and (orientation: portrait) and (prefers-reduced-motion: no-preference)'];
check(CONDITIONS.length > 60, `the conditions of the styles are found (${CONDITIONS.length})`);

/** A page with those conditions, a photo and the looks of the site, on which view.js runs */
function visit(stored, look = '') {
  const rules = CONDITIONS.map((mediaText) => ({ media: { mediaText }, cssRules: [] }));
  const classes = new Set(look.split(' ').filter(Boolean));
  const classList = {
    toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    add: (name) => classes.add(name),
    [Symbol.iterator]: () => classes.values(),
    get length() { return classes.size; },
  };
  const style = {};
  const photo = { sizes: '(min-width: 960px) 44vw, 100vw' };
  const kept = new Map(stored === undefined ? [] : [['zahra-hasanaat:view', stored]]);
  const told = [];
  const document = {
    documentElement: { classList: Object.assign([...classes], classList), style: { setProperty: (name, value) => (style[name] = String(value)), removeProperty: (name) => delete style[name] } },
    styleSheets: [{ cssRules: [{ cssRules: rules, media: { mediaText: 'screen' } }] }, { get cssRules() { throw new Error('from another site'); } }],
    querySelectorAll: () => [photo],
    createElement: () => ({}),
    head: { appendChild() {} },
    dispatchEvent: (e) => told.push(e.type),
  };
  const localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const window = { addEventListener() {} };
  vm.runInNewContext(read('public/view.js'), { window, document, localStorage, Event: class { constructor(type) { this.type = type; } } });
  return { view: window.zhView, conditions: () => rules.map((rule) => rule.media.mediaText), classes, style, photo, kept, told };
}

// 1. larger letters
const plain = visit();
check(plain.conditions().join() === CONDITIONS.join() && !plain.classes.size && !Object.keys(plain.style).length && !plain.told.length, 'who has chosen nothing gets the page as it was made');
const SIZES = { large: 1.15, larger: 1.3, largest: 1.5 };
const lengths = (query, end) => Array.from(query.matchAll(new RegExp(`${end}-width: ([\\d.]+)(px|em)`, 'g')), ([, n, unit]) => (unit === 'em' ? n * 16 : +n));
for (const [size, by] of Object.entries(SIZES)) {
  const page = visit(size);
  check(page.style['--larger'] === String(by), `${size}: the letters are ${by} times as large (${page.style['--larger']})`);
  const now = page.conditions();
  const begins = [...new Set(CONDITIONS.flatMap((q) => lengths(q, 'min')))];
  CONDITIONS.forEach((was, i) => {
    const [from, to] = [lengths(was, 'min'), lengths(now[i], 'min')];
    check(from.every((n, k) => Math.abs(n * by - to[k]) < 0.01), `${size}: "${was}" became "${now[i]}"`);
    // up to 959 and from 960 on: still beside each other, with no room between them
    lengths(was, 'max').forEach((n, k) => {
      const next = begins.find((b) => b > n && b - n <= 1.001);
      const end = lengths(now[i], 'max')[k];
      // (Chrome counts a window as narrow enough that is wider by 1/64)
      check(next === undefined || (end + 1 / 64 < next * by && next * by - end < 0.35), `${size}: between "${was}" and what begins at ${next} lie ${(next * by - end).toFixed(3)} pixels`);
    });
  });
  check(page.photo.sizes === `(min-width: ${960 * by}px) 44vw, 100vw`, `${size}: the copy of a photo is chosen for the page as it is laid out (${page.photo.sizes})`);
}

// 2. the wishes of a device
const wishes = visit('contrast still').conditions();
check(!wishes.some((q) => /prefers-(contrast|reduced-motion)/.test(q)), 'nobody asks the device any more');
CONDITIONS.forEach((was, i) => {
  const answered = was.replace(/prefers-contrast: more|prefers-reduced-motion: reduce/g, 'min-width: 0').replace(/prefers-(contrast|reduced-motion): no-preference/g, 'max-width: 0');
  check(wishes[i] === answered, `more contrast, no animations: "${was}" became "${wishes[i]}"`);
});

// 3. there and back
for (const look of ['', 'colours--wine titles--amiri spacing--compact', 'colours--indigo titles--inter']) {
  const page = visit('largest contrast colours plain still', look);
  check(page.view.any(), 'the rest of the page can ask whether anything was chosen');
  check(page.classes.has('colours--indigo') && page.classes.has('titles--inter') && page.classes.size === new Set(['colours--indigo', 'titles--inter', 'letters--plain', ...look.split(' ').filter((one) => one && !/^(colours|titles)--/.test(one))]).size, `one scheme and one typeface (${[...page.classes].join(' ')})`);
  page.view.set([]);
  check(page.conditions().join() === CONDITIONS.join() && [...page.classes].sort().join(' ') === look.split(' ').sort().join(' ').trim() && page.photo.sizes === '(min-width: 960px) 44vw, 100vw' && page.style['--larger'] === '1', `a reset leaves nothing of it (${[...page.classes].join(' ') || 'no look'})`);
  check(!page.view.any() && !page.kept.size && page.told.join() === 'view,view', 'the browser forgets it, and the rest of the page is told');
}

// 4. what was remembered
const odd = visit('largest <img src=x> constructor contrast');
check(odd.view.has('largest') && odd.view.has('contrast') && !odd.view.has('constructor') && !odd.view.has('<img'), 'only words that are known count');
odd.view.set(['larger', 'nonsense']);
check(odd.kept.get('zahra-hasanaat:view') === 'larger', `and only those are remembered (${odd.kept.get('zahra-hasanaat:view')})`);

// 5. its words
const known = /WORDS = \/\^\(([\w|]+)\)\$\//.exec(read('public/view.js'))[1].split('|');
const panel = read('public/settings.js');
const offered = [...Array.from(panel.matchAll(/\['(\w+)', '\w+'\]/g), ([, size]) => size), ...Array.from(/SWITCHES = \{([^}]*)\}/.exec(panel)[1].matchAll(/(\w+): '/g), ([, name]) => name)];
check(known.sort().join() === offered.sort().join(), `the panel offers what the page knows (${known} / ${offered})`);
const switches = offered.filter((name) => !(name in SIZES));
const words = ['title', 'letters', ...switches, 'reset'].sort().join();
const [given] = [JSON.parse(read('content/settings/site.json')).view];
const inEditor = KINDS.site.fields.find(({ name }) => name === 'view').fields.map(({ name }) => name);
const own = Object.keys(vm.runInNewContext(`(${/WORDS = (\{[^}]*\})/.exec(read('components/ViewSettings.tsx'))[1]})`));
for (const [where, names] of [['the settings of the site', Object.keys(given)], ['the editor', inEditor], ['the component', own]]) check(names.sort().join() === words, `${where} has the words of all of them (${names})`);
for (const name of Array.from(/LOOKS = \{([^}]*)\}/.exec(read('public/view.js'))[1].matchAll(/'(\w+)--(\w+)'/g))) check(SITE_LOOKS[name[1]]?.some(({ value }) => value === name[2]), `${name[0]} is one of the looks of the site`);

console.log(failures ? `${failures} failed` : `ok: a visitor's own settings, in ${CONDITIONS.length} conditions`);
process.exit(failures ? 1 : 0);
