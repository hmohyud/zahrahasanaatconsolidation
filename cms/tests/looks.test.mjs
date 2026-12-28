/**
 * Every look the editor offers can really be drawn: each choice has a label of its own, and its drawing or its
 * style is there; every drawing the styles ask for exists, and none lies about unused. Run: node cms/tests/looks.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import * as looks from '../../lib/looks.mjs';
import { printed } from '../../scripts/ornaments/home/ways.mjs';

let failures = 0;
const fail = (what) => {
  failures++;
  console.log('  FAIL', what);
};
const read = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? read(p) : p.endsWith('.css') ? [fs.readFileSync(p, 'utf8')] : [];
  });
const styles = read('styles').join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const styled = (name) => new RegExp(`[.]${name}(?![\\w-])`).test(styles);

// how each list of choices reaches the page, and the choices that are drawn by leaving things as they are
const CLASSES = {
  HEADERS: ['page-hero--', 'plain'],
  HEADER_PHOTOS: ['page-hero--'],
  HEADINGS: ['medal--', 'line', 'none'],
  GROUNDS: ['part--'],
  ART: ['art--', 'none'],
  TOPICS: ['topics--', 'columns'],
  CARDS: ['highlight-card--'],
  FRAMES: ['frame--', 'none'],
  GALLERIES: ['img-gallery--', 'rows', 'feature'],
  BUTTONS: ['btn-row--', 'solid'],
  RELATED: ['related--', 'none'],
  LISTS: ['list--'],
  ENDINGS: ['ending--', 'none'],
  INITIALS: ['initial--'],
};
for (const [list, [prefix, ...asItIs]] of Object.entries(CLASSES))
  for (const { value } of looks[list]) if (!asItIs.includes(value) && !styled(prefix + value)) fail(`${list}: “${value}” has no style (.${prefix}${value})`);
for (const { value } of looks.TEXTS) if (value !== 'page' && !styled(`part--${value}`) && !styled(`prose--${value}`)) fail(`TEXTS: “${value}” has no style (.part--${value} or .prose--${value})`);
for (const [name, [, ...others]] of Object.entries(looks.SITE_LOOKS))
  for (const { value } of others) if (!styled(`${name}--${value}`)) fail(`look of the whole site, ${name}: “${value}” has no style`);

// drawings: beside a page's opening, and those the styles ask for
const whole = (file) => fs.existsSync(file) && /<svg[\s\S]*<\/svg>\s*$/.test(fs.readFileSync(file, 'utf8'));
for (const { value } of looks.DRAWINGS) if (value !== 'none' && !whole(`public/assets/emblems/${value}.svg`)) fail(`the drawing “${value}” is missing or cut short`);
const asked = new Set([...styles.matchAll(/art\/([\w-]+)[.]svg/g)].map((m) => m[1]));
for (const name of asked) if (!whole(`styles/art/${name}.svg`)) fail(`the styles ask for styles/art/${name}.svg, which is missing or cut short`);
for (const file of fs.readdirSync('styles/art')) {
  const name = file.replace(/[.]svg$/, '');
  if (!asked.has(name) && !styles.includes(`var(--art-${name})`)) fail(`styles/art/${file} is used by nothing`);
}

// the lines that public/draw.js lays are those of the drawings as they are now
if (!fs.readFileSync('public/draw.js', 'utf8').replace(/\r/g, '').includes(printed())) fail('public/draw.js has other lines than the drawings: print them anew with node scripts/ornaments/home/ways.mjs');

// the whole site: nothing chosen, the first of each choice and anything unknown leave it as it was made
const AS_MADE = [undefined, null, '', 'wine', [], {}, { colours: 'green', gold: 'full', titles: 'cormorant', spacing: 'airy' }, { colours: 'pink', gold: null, titles: 3, spacing: ['compact'] }];
for (const chosen of AS_MADE) if (looks.siteClasses(chosen) !== '' || !looks.drawsGold(chosen)) fail(`the look of the whole site changes with ${JSON.stringify(chosen)}`);
const classes = looks.siteClasses({ colours: 'wine', gold: 'none', titles: 'amiri', spacing: 'compact' });
if (classes !== 'colours--wine gold--none titles--amiri spacing--compact') fail(`the look of the whole site gives the classes “${classes}”`);

// labels: words, and no two alike in one list
const lists = [...Object.entries(looks).filter(([, l]) => Array.isArray(l) && l[0]?.label !== undefined), ...Object.entries(looks.SITE_LOOKS)];
if (lists.length < 15) fail(`only ${lists.length} lists of choices were found`);
for (const [name, list] of lists) {
  const seen = new Map();
  for (const { value, label } of list) {
    if (!/^[a-z][\w-]*$/.test(value)) fail(`${name}: “${value}” cannot be a class`);
    if (!label || !/\S/.test(label)) fail(`${name}: “${value}” has no label`);
    if (seen.has(label)) fail(`${name}: “${value}” and “${seen.get(label)}” have the same label, “${label}”`);
    seen.set(label, value);
  }
}
if (!styled('ruled')) fail('the line under a heading (.ruled) has no style');
const arts = new Set(looks.ART.map((a) => a.value));
for (const [value, side] of Object.entries(looks.WORDS_BESIDE)) {
  if (!arts.has(value)) fail(`WORDS_BESIDE names “${value}”, which is no drawing of a section`);
  if (!looks.TEXTS.some((t) => t.value === side)) fail(`WORDS_BESIDE: “${side}” is no way to set the words`);
}
for (const list of ['UNDER_WORDS', 'BESIDE_ON_TABLETS', 'ONLY_BESIDE'])
  for (const value of looks[list]) if (!looks.WORDS_BESIDE[value]) fail(`${list} names “${value}”, which is no drawing beside words`);
for (const value of looks.MOMENTS) if (!arts.has(value) || !styles.includes(`.art--${value}.arrives::after`)) fail(`MOMENTS names “${value}”, in which nothing happens (styles/looks/moments.css)`);
const medals = new Set(looks.HEADINGS.map((h) => h.value));
for (const value of looks.MEDALLIONS) if (!medals.has(value)) fail(`MEDALLIONS names “${value}”, which nobody can choose`);

console.log(failures ? `${failures} FAILURES` : `looks: ALL PASSED (${lists.reduce((n, [, l]) => n + l.length, 0)} choices, ${asked.size} drawings in the styles)`);
process.exit(failures ? 1 : 0);
