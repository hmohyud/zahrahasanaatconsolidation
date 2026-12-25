#!/usr/bin/env node
/**
 * Draws the site's gold ornaments. The small ones go to styles/ornaments.css as CSS variables, so the
 * pages load no extra files for them; the large ones to styles/art/, for the pages that show them (the
 * variable of a large one holds its address); and two to public/assets/emblems/, where the drawings for
 * a page's opening are.
 *
 *   node scripts/ornaments.mjs            writes them: run it after changing anything here
 *   node scripts/ornaments.mjs --preview <folder>   also writes each drawing as an .svg to look at
 *
 * Every other file in scripts/ornaments/ adds a group: `variables` { 'orn-name': svg } and
 * `files` { name: svg } for the styles, `emblems` { name: svg } for public/assets/emblems/.
 * The tools they draw with are in scripts/ornaments/tools.mjs.
 *
 * A picture cannot see the colour scheme of the page around it (styles/schemes.css). So a file with greens in
 * it holds them once for each scheme, and the end of its address says which: header-vine.svg#wine. The styles
 * write var(--art-header-vine) in place of the address, which is the right one for the page's scheme. After a
 * change to the schemes run this again.
 *
 * The motifs come from the arts of Fatimid Cairo, one kind for each part of the site, so no section
 * repeats another. They are drawn from scratch as geometry; where they go, and how faint, is in the
 * styles that name them.
 *
 *   keel      the ribbed shell over the entrance of the al-Aqmar mosque, 519/1125
 *   roundel   goldsmiths' filigree: rings of beads and curled wire around a star
 *   vine      a coiling stem with split leaves, as on carved wooden doors and beams  (ornaments/learning/vine.mjs)
 *   lozenge   a small lozenge between two beads, for dividers and under titles
 *
 * They carry their own gold, light on dark grounds and deep on ivory.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { colour, inScheme, isGreen, schemes } from './colours.mjs';
import { f, at, line, chords, GOLD, gold, svg, beads, bezier, curve, heart, wires } from './ornaments/tools.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------------ the ornaments */

/** A keel arch: round shoulders running up almost straight to a point */
const keelHalf = (k) => {
  const [w, h] = [300 * k, 330 * k];
  return [
    [[w, 0], [w, -h * 0.42], [w * 0.72, -h * 0.66], [w * 0.36, -h * 0.84]],
    [[w * 0.36, -h * 0.84], [w * 0.2, -h * 0.92], [w * 0.06, -h * 0.97], [0, -h]],
  ];
};
/** The ribbed shell over al-Aqmar's entrance, its ribs running from a star medallion to a scalloped rim.
 *  The drawing ends at the springing line, so it stands on whatever lies below it. */
function keel(ground) {
  const hub = 52;
  const ribs = 25;
  const rim = (i) => {
    const u = i / (ribs - 1);
    const half = u <= 0.5 ? u * 2 : (1 - u) * 2;
    const [p1, p2] = keelHalf(0.9);
    const p = half <= 0.72 ? bezier(p1, half / 0.72) : bezier(p2, (half - 0.72) / 0.28);
    return u <= 0.5 ? p : [-p[0], p[1]];
  };
  const pts = Array.from({ length: ribs }, (_, i) => rim(i));
  const lines = pts.map(([x, y]) => {
    const l = Math.hypot(x, y);
    return line([[(x * hub) / l, (y * hub) / l], [x, y]]);
  });
  const scallops = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const k = 1.02 + 16 / Math.hypot(...m);
    return `M${f(a[0])} ${f(a[1])}Q${f(m[0] * k)} ${f(m[1] * k)} ${f(b[0])} ${f(b[1])}`;
  });
  const arch = (k, w) => {
    const d = keelHalf(k).map(curve).join('');
    return `<g stroke-width='${w}'><path d='${d}'/><path d='${d}' transform='scale(-1 1)'/></g>`;
  };
  return svg(
    [-352, -388, 704, 388],
    `<defs>${gold('g', ground)}</defs><g fill='none' stroke='url(#g)' stroke-linecap='round'>${arch(1, 1.4)}${arch(1.045, 0.8)}${arch(1.13, 1.7)}` +
      `<path d='${lines.join('')}' stroke-width='1'/><path d='${scallops.join('')}' stroke-width='1.2'/>` +
      `<circle r='${hub}' stroke-width='1.5'/><circle r='${hub - 7}' stroke-width='.8'/><path d='${chords(12, 5, hub - 7)}' stroke-width='.8'/></g>`,
  );
}

/** Goldsmiths' work: rings of beads and curled wire around a star */
function roundel(ground) {
  const points = 12;
  const ray = line([[0, -84], [9, -50], [0, -30], [-9, -50]], true);
  return svg(
    [-250, -250, 500, 500],
    `<defs>${gold('g', ground)}${heart('w')}</defs><g fill='none' stroke='url(#g)' stroke-width='1.3'>` +
      `<circle r='247.5' stroke-width='.8'/>${beads(240, 144, 4.4)}<circle r='233'/>` +
      `<g stroke='${GOLD[ground][1]}' stroke-width='1.4'>${wires(11, 4, 201, 1.1, 28)}</g><circle r='197'/>${beads(191, 144, 3)}<circle r='185' stroke-width='.8'/>` +
      `<g stroke='${GOLD[ground][1]}' stroke-width='.95'>${wires(6, 2, 106, 2.55)}</g>${beads(173, 24, 3.4)}${beads(173, 12, 7)}` +
      `<circle r='98'/>${beads(92, 72, 3)}<circle r='86' stroke-width='.8'/><path id='r' d='${ray}'/>` +
      Array.from({ length: points - 1 }, (_, i) => `<use href='#r' transform='rotate(${30 * (i + 1)})'/>`).join('') +
      `<circle r='27'/>${beads(21, 20, 2.6)}<circle r='15' stroke-width='.8'/><circle r='5' fill='${GOLD[ground][1]}' stroke='none'/></g>`,
  );
}

/** A lozenge between two beads, for dividers and under titles */
const lozenge = (ground) => svg([-24, -8, 48, 16], `<g fill='${GOLD[ground][1]}'><path d='M0-7L7 0L0 7L-7 0Z'/><circle cx='-16' r='1.9'/><circle cx='16' r='1.9'/></g>`);

/* ------------------------------------------------------------------ out */

const ART = {
  'orn-lozenge': lozenge('ivory'),
  'orn-lozenge-dark': lozenge('dark'),
};

/** Beside a page's opening words (lib/looks.mjs: DRAWINGS). The groups add theirs */
const EMBLEMS = { roundel: roundel('ivory'), keel: keel('ivory') };

const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const FILES = {};
for (const group of readdirSync(path.join(here, 'ornaments')).sort()) {
  if (group === 'tools.mjs' || !group.endsWith('.mjs')) continue;
  const { variables = {}, files = {}, emblems = {} } = await import(`./ornaments/${group}`);
  Object.assign(EMBLEMS, emblems);
  for (const [name, drawing] of Object.entries({ ...variables, ...files })) {
    if (name in ART || name in FILES) throw new Error(`two drawings are called ${name}`);
    (name in files ? FILES : ART)[name] = drawing;
  }
}
const LARGE = 3000; // characters
const names = Object.keys(schemes);
const VARIABLE = {}; // the files that the styles ask for by a variable
for (const [name, drawing] of Object.entries(ART)) {
  if (drawing.length < LARGE) continue;
  FILES[name] = drawing;
  VARIABLE[name] = name;
  delete ART[name];
}
const TONED = []; // those that hold a set of greens for each scheme
for (const [name, drawing] of Object.entries(FILES)) {
  const greens = [...new Set(drawing.match(/#[0-9a-f]{6}\b/gi))].filter((c) => isGreen(colour(c)));
  if (!greens.length) continue;
  const letter = (i) => `--${String.fromCharCode(97 + i)}`;
  const set = (tone) => `{${greens.map((c, i) => `${letter(i)}:${tone(c)}`).join(';')}}`;
  const style = `<style>svg${set((c) => c)}${names.map((scheme) => `#${scheme}:target${set((c) => inScheme(c, scheme))}`).join('')}</style>`;
  FILES[name] = greens
    .reduce((s, c, i) => s.replaceAll(c, `var(${letter(i)})`), drawing)
    .replace(/^(<svg [^>]*>)([\s\S]*)(<\/svg>)$/, (_, open, body, close) => `${open}${style}${names.map((scheme) => `<g id='${scheme}'>`).join('')}${body}${'</g>'.repeat(names.length)}${close}`);
  VARIABLE[name] ??= `art-${name}`;
  TONED.push(name);
}
const addresses = (files, scheme = '') => files.map((name) => `  --${VARIABLE[name]}: url('art/${name}.svg${scheme}');\n`).join('');
const css = `/* The site's gold ornaments. Written by scripts/ornaments.mjs: change that and run it again, not this. */
:root {
${Object.entries(ART)
  .map(([name, s]) => `  --${name}: ${uri(s)};\n`)
  .join('')}${addresses(Object.keys(VARIABLE).filter((name) => !TONED.includes(name)))}}
:root, .colours--green {
${addresses(TONED)}}
${names.map((scheme) => `.colours--${scheme} {\n${addresses(TONED, `#${scheme}`)}}\n`).join('')}`;
const write = (folder, drawings) => {
  mkdirSync(folder, { recursive: true });
  for (const [name, s] of Object.entries(drawings)) writeFileSync(path.join(folder, `${name}.svg`), s);
};
writeFileSync(path.join(here, '..', 'styles', 'ornaments.css'), css);
if (Object.keys(FILES).length) write(path.join(here, '..', 'styles', 'art'), FILES);
write(path.join(here, '..', 'public', 'assets', 'emblems'), EMBLEMS);
const preview = process.argv.indexOf('--preview');
if (preview > 0) write(path.resolve(process.argv[preview + 1]), { ...ART, ...FILES });
for (const [name, s] of Object.entries({ ...ART, ...FILES })) console.log(`${name.padEnd(18)} ${(s.length / 1024).toFixed(1)} KB${name in FILES ? ' (a file of its own)' : ''}`);
console.log(`styles/ornaments.css ${(css.length / 1024).toFixed(0)} KB`);
