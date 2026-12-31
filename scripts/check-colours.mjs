/**
 * The site's colours are tokens: styles/globals.css names them, styles/schemes.css sets them anew for each
 * colour scheme, and nothing else writes a colour out. A colour written anywhere else stays green in the
 * wine-red scheme.
 *
 *   node scripts/check-colours.mjs
 *
 * lists the colours written out elsewhere, each with the token nearest to it, and the drawings that a site
 * with little gold would keep, and computes the contrast of every pair of words and ground that is in use, in
 * every scheme: words need 4.5 to 1, large figures and lines 3 to 1, and for whoever asks for more contrast every word
 * 7 to 1. Ends with an error if anything needs work.
 * What may stand anywhere: black, white, grey, ink and the tints of paper, the same in every scheme; a breath
 * of light on a dark ground; and the gold of a drawing, whether it is cut out of it by a mask or lies in a
 * section that has it (.art--…).
 */
import fs from 'node:fs';
import path from 'node:path';
import { colour, declarations, isGreen, present, root, schemes, tokens } from './colours.mjs';

const list = (dir, kind) => fs.readdirSync(path.join(root, dir)).filter((f) => kind.test(f)).map((f) => `${dir}/${f}`);
const text = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sheets = ['styles', 'styles/looks'].flatMap((dir) => list(dir, /\.css$/)).filter((f) => !/(ornaments|print)\.css$/.test(f)); // drawn, like the files below; and always the same ink on white paper
const styles = Object.fromEntries(sheets.map((f) => [f, declarations(f)]));
/** The parts of a selector, and all that one with :is(…) in it stands for */
const each = (selector) => selector.split(/,\s*(?![^(]*\))/);
const spread = (one) => {
  const [, before, some, after] = /^(.*?):is\(([^()]*)\)(.*)$/.exec(one) || [];
  return some ? some.split(/,\s*/).flatMap((s) => spread(before + s + after)) : [one];
};
let problems = 0;

/* ---- colours written outside the tokens ---- */

const COLOUR = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\(\s*\d[^)]*\)/gi;
const known = Object.entries(present).flatMap(([name, value]) => {
  if (/^#[0-9a-f]+$/i.test(value)) return [{ rgb: colour(value), write: (a) => (a < 1 ? `color-mix(in srgb, var(${name}) ${Math.round(a * 100)}%, transparent)` : `var(${name})`) }];
  if (/^\d+, \d+, \d+$/.test(value)) return [{ rgb: colour(value), write: (a) => (a < 1 ? `rgba(var(${name}), ${a})` : `rgb(var(${name}))`) }];
  return [];
});
const free = ([r, g, b, a]) => Math.max(r, g, b) - Math.min(r, g, b) < (Math.min(r, g, b) > 180 ? 50 : isGreen([r, g, b]) ? 1 : 12) || (a < 0.1 && r > g);
const away = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i])));

const greens = [];
const golds = [];
function look(where, value, drawing) {
  for (const [found] of value.matchAll(COLOUR)) {
    const c = colour(found);
    if (!c || free(c) || (drawing && !isGreen(c))) continue;
    // of two tokens as near, the one written the shorter way
    const [near] = known.map((t) => ({ by: away(c, t.rgb), as: t.write(c[3]) })).sort((a, b) => a.by - b.by || a.as.length - b.as.length);
    (isGreen(c) ? greens : golds).push(`${where}\n    ${found}  ->  ${near.as}${near.by ? `  (off by ${near.by})` : ''}`);
  }
}
for (const [file, all] of Object.entries(styles)) {
  const cut = new Set(all.filter((d) => /^(-webkit-)?mask(-image)?$/.test(d.name) && d.value.includes('url(')).flatMap((d) => each(d.selector)));
  for (const d of all) {
    if (d.name in present) continue; // a token may be set anew: for the dark sections, and for a scheme
    const where = `${file}:${d.line}  ${d.selector} { ${d.name} }`;
    look(where, /^\d+, \d+, \d+$/.test(d.value) ? `rgb(${d.value})` : d.value, each(d.selector).every((s) => cut.has(s) || s.includes('.art--')));
    for (const [, name] of d.value.matchAll(/art\/([\w-]+)\.svg/g)) if (text(`styles/art/${name}.svg`).includes(':target')) greens.push(`${where}\n    the drawing ${name}  ->  var(--art-${name})`);
  }
}
for (const file of ['components', 'components/blocks', 'pages'].flatMap((dir) => list(dir, /\.tsx$/))) {
  text(file).split(/\r?\n/).forEach((line, i) => look(`${file}:${i + 1}`, (line.match(/(["'`])(?:(?!\1).)*#[0-9a-f]{6}\b(?:(?!\1).)*\1/gi) || []).join(' ')));
}
// a drawing carries its gold; its greens it must hold for every scheme, as scripts/ornaments.mjs does it
const svg = Object.fromEntries([...text('styles/ornaments.css').matchAll(/--([\w-]+): url\("(data:[^"]*)"\)/g)].map(([, name, data]) => [name, data.replaceAll('%23', '#')]));
for (const file of [...list('styles/art', /\.svg$/), ...list('public/assets/emblems', /\.svg$/)]) svg[file.replace(/^styles\/art\/|\.svg$/g, '')] = text(file);
for (const [name, drawing] of Object.entries(svg)) if (!drawing.includes(':target')) look(`the drawing ${name}`, [...new Set(drawing.match(/#[0-9a-f]{6}\b/gi))].join(' '), true);

/* ---- drawings that the choice of little gold, or none, forgets ---- */

// What was chosen for a section, for the top of a page, its first letter, its links and the end of a story is left out in the code (lib/looks.mjs: drawsGold).
// Anything else that draws is named in a rule for .gold--…, which hides it or gives it another drawing; but for the lines, dividers,
// frames and medallions, which "quiet" keeps, and the homepage's signs, without which their tiles would be empty;
// "none" keeps of them what has no gold of its own, or is set anew there.
const CHOSEN = /\.(art|page-hero|tile|medal|ending|initial)--|\.home--drawn/;
const STAYS = /^(orn-(lozenge|name-arch|hem|window|mark|numeral|thread|strand|twist|twig|knot|sprig)|medal-|home-signs$)/;
const GROUND = /^(ground-grain|orn-marble)$/;
const WANTED = /\.story-card--vine\b/; // the owner asked for the vine on stories without a photo
const gilt = (name) => (svg[name.replace(/^art-/, '')]?.match(/#[0-9a-f]{6}\b/gi) || []).some((c) => !free(colour(c)));
const kept = [];
for (const gold of ['quiet', 'none']) {
  const rules = Object.values(styles).flat().filter((d) => d.selector.includes(`.gold--${gold}`));
  const named = (d) => each(d.selector).flatMap(spread).map((s) => s.replace(`.gold--${gold} `, ''));
  const hidden = rules.filter((d) => d.value === 'none').flatMap(named);
  const anew = (name) => (name.startsWith('--') ? rules.filter((d) => d.name === name).flatMap(named) : []);
  for (const [file, all] of Object.entries(styles)) for (const d of all) for (const [, name] of d.value.matchAll(/(?:var\(--|art\/)((?:orn|art)-[\w-]+|[\w-]+(?=\.svg))/g)) {
    if (d.name.startsWith('-webkit') || GROUND.test(name) || (gold === 'quiet' && WANTED.test(d.selector))) continue;
    if (STAYS.test(name) && (gold === 'quiet' || !gilt(name) || rules.some((r) => r.name === `--${name}`))) continue;
    // where a variable holds the drawing, it may be drawn by a ::before or ::after of the element
    const covers = (rule, s) => (d.name.startsWith('--') ? rule.replace(/::\w+/, '') : rule).split(' ').every((part) => s.includes(part));
    if (!each(d.selector).every((s) => CHOSEN.test(s) || [...hidden, ...anew(d.name)].some((rule) => covers(rule, s)))) kept.push(`${file}:${d.line}  ${d.selector}\n    ${name}, with .gold--${gold}`);
  }
}

const LISTS = [
  [greens, 'Greens, which every other scheme would keep green'],
  [golds, 'Golds and others, which a site without gold would keep'],
  [kept, 'Drawings that a site with little gold would keep'],
];
for (const [found, title] of LISTS) {
  if (found.length) console.log(`${title}: ${found.length}\n${found.join('\n')}\n`);
  problems += found.length;
}

/* ---- contrast ---- */

const LIGHT = ['--color-background', '--color-light-gray', '--color-surface', '--color-accent-light', '--color-primary-light'];
const DARK = ['--ground-1', '--ground-2', '--ground-3', '--ground-4', '--ground-5', '--color-secondary', '--color-dark-lighter', '--color-dark'];
const HEAD = ['--head-1', '--head-2', '--head-3'];
const SECTION = ['--green-1', '--green-2', '--green-3', '--night-1', '--night-2', '--night-3'];
const onDark = tokens(styles['styles/looks/grounds.css'], '.on-dark');
const onPhoto = { ...onDark, ...tokens(styles['styles/looks/grounds.css'], '.part--photo.on-dark') };
const inks = ({ '--color-foreground': words, '--color-muted': muted, '--color-secondary': small, '--color-primary-dark': link }) => [words, muted, small, link];
/** [words or lines, what they stand on, the least contrast]. "68% --film" is a wash over the brightest photo there can be,
 *  "87% 247, 240, 226 over black" one of paper over the darkest */
const PAIRS = [
  [['--color-foreground', '--color-muted', '--color-primary', '--color-primary-dark', '--color-secondary', '--color-accent-deep'], LIGHT, 4.5],
  [['#ffffff', 'rgba(255, 255, 255, 0.8)', '--color-accent-pale'], DARK, 4.5],
  [[...inks(onDark), '--color-accent-pale'], SECTION, 4.5],
  [inks(onPhoto), ['87% --green-wash', '87% --night-wash'], 4.5],
  [['#fdf7e8'], ['70% --green-wash', '70% --night-wash'], 3], // the heading, where the photo is clearer
  [['--color-foreground', '--color-secondary', '#4c4437', '#5e470a'], ['87% 247, 240, 226 over black', '87% 239, 229, 209 over black'], 4.5],
  [['--color-accent'], ['--color-dark', '--color-dark-lighter'], 4.5], // the small headings of the footer
  [['--color-accent'], DARK, 3], // gold lines and large figures
  [['rgba(255, 255, 255, 0.55)'], ['--color-dark'], 4.5], // the footer's last line
  [['#ffffff'], ['--color-primary', '--color-primary-dark'], 4.5], // buttons
  [['#ffffff', '--color-accent-pale'], ['78% --wash'], 4.5],
  [['--color-accent-bright'], ['64% --film'], 4.5], // the small line over the homepage's title, where the wash is thinnest
  [['#ffffff', 'rgba(255, 255, 255, 0.86)', '--color-accent-pale', '--color-accent-bright'], HEAD, 4.5], // the top of a page
  [['--color-accent'], HEAD, 3],
];

/** The same for whoever asks for more contrast: styles/view.css sets the tokens anew */
const MORE = [
  [['--color-foreground', '--color-muted', '--color-primary', '--color-primary-dark', '--color-secondary', '--color-accent-deep'], ['--color-background', '--color-light-gray', '--color-surface'], 7],
  [['#ffffff', '--color-accent-pale'], [...HEAD, ...SECTION, ...DARK.slice(3), '80% --film', '85% --wash'], 7],
  [['#14110c'], ['--color-accent'], 7],
  [['--color-border'], ['--color-background', '--color-surface'], 3],
];

const light = (rgb) => rgb.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const over = (top, ground) => top.slice(0, 3).map((v, i) => v * top[3] + ground[i] * (1 - top[3]));
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const every = tokens(styles['styles/schemes.css'], "[class*='colours--']:not(.colours--green)");
const ungilt = tokens(styles['styles/schemes.css'], '.gold--none');
const darker = ['', ':not(.gold--none)', '.gold--none'].map((gold) => tokens(styles['styles/view.css'], gold === '.gold--none' ? ':root.gold--none' : `:root:root${gold}`));
const designed = {}; // what the design as it was made has: a scheme need not do better where that falls short
let count = 0;
for (const [scheme, own] of [['', null], ...Object.entries(schemes)]) for (const gold of ['', 'none']) for (const more of ['', 'more contrast']) {
  const set = { ...present, ...(own && every), ...own, ...(gold && ungilt), ...(more && { ...darker[0], ...darker[gold ? 2 : 1] }) };
  const written = (text) => (text.includes('var(') ? written(text.replace(/var\((--[\w-]+)\)/g, (_, name) => set[name])) : text);
  const value = (name) => {
    const [, share, wash, black] = /^(\d+)% (.+?)( over black)?$/.exec(name) || [];
    if (wash) return over([...value(wash).slice(0, 3), share / 100], black ? [0, 0, 0] : [255, 255, 255]);
    return colour(written(set[name] || name));
  };
  for (const [words, grounds, need] of more ? MORE : PAIRS) for (const w of words) for (const g of grounds) {
    const pair = `${w} on ${g}${more && `, ${more}`}`;
    const is = contrast(over(value(w), value(g)), value(g));
    designed[pair] ??= is;
    count++;
    if (is >= need) continue;
    const asDesigned = !more && is >= designed[pair] - 0.005;
    if (!asDesigned) problems++;
    if (!asDesigned || !(scheme || gold)) console.log(`${is.toFixed(2)} to 1 where ${need} is needed: ${pair}, ${[scheme && `colours ${scheme}`, gold && 'no gold'].filter(Boolean).join(', ') || 'as designed'}`);
  }
}
console.log(`${count} pairs of words and ground compared`);
process.exitCode = problems ? 1 : 0;
