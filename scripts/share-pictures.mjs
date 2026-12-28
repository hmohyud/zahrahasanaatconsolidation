/**
 * The pictures that a shared link shows for a page without a header photo (scripts/finish-build.mjs): the
 * page's own gold on one of the site's grounds. A page shows the drawing behind its title, or that of the
 * section its title is one with; a story what it ends with.
 *
 * Which drawing that is stands in the finished page itself, as the classes that its styles go by. So a page or
 * a story made in the site editor has its picture without anything being written down here. Only a new drawing
 * needs its place in PLACES: without it a page has the common picture.
 *
 * WhatsApp shows a picture whole, or only a small square out of its middle: what a drawing is about lies in there.
 */
import fs from 'fs';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { drawsGold } from '../lib/looks.mjs';

export const WIDE = 1200;
export const HIGH = 630;
const HEAVIEST = 118 * 1024;

/** Where each drawing (styles/art/) lies: the point of it that comes to the middle of the picture, and how much larger
 *  it is. `runs`: between these two x of the drawing it runs out into the ground, where its sheet ends in the open.
 *  `wall`: from this x on stands the wall that a lamp's bracket is fixed to: on its page that is the edge of the window */
const PLACES = {
  'ending-almond': { at: [-262, -45], by: 2.2 },
  'ending-cane': { at: [-192, -22], by: 2.9 },
  'ending-cart': { at: [-103, -17], by: 1.72 },
  'ending-citron': { at: [-268, -10], by: 2.1 },
  'ending-comb': { at: [-208, -28], by: 2.7 },
  'ending-dates': { at: [-238, 18], by: 2.4 },
  'ending-globe': { at: [438, 201], by: 1.53 },
  'ending-jasmine': { at: [-288, 0], by: 2 },
  'ending-key': { at: [346, 205], by: 1.96 },
  'ending-lantern': { at: [520, 203], by: 1.72, wall: 663 },
  'ending-letters': { at: [450, 185], by: 1.85 },
  'ending-miswak': { at: [-222, 5], by: 2.55 },
  'ending-needle': { at: [330, 212], by: 1.85 },
  'ending-nigella': { at: [-244, -16], by: 2.36 },
  'ending-olive': { at: [-250, -30], by: 2.3 },
  'ending-optics': { at: [430, 188], by: 1.8, runs: [588, 650] },
  'ending-parasol': { at: [428, 200], by: 1.78 },
  'ending-pen': { at: [342, 205], by: 1.94 },
  'ending-pomegranate': { at: [-295, 13], by: 1.95 },
  'ending-rice': { at: [-278, -17], by: 2.05 },
  'ending-rivers': { at: [-232, -15], by: 2.46 },
  'ending-star': { at: [440, 225], by: 1.65 },
  'header-arcade': { at: [112, -138], by: 2.3, tiled: 'x' },
  'header-arches': { at: [250, 196], by: 2.1 },
  'header-bough': { at: [492, 128], by: 2.1 },
  'header-colonnade': { at: [560, 190], by: 1.75 },
  'header-courtyard': { at: [326, 258], by: 2.45 },
  'header-crystal': { at: [236, 192], by: 1.6 },
  'header-dish': { at: [-343, -60], by: 1.75 },
  'header-dome': { at: [548, 215], by: 1.75, runs: [690, 780] },
  'header-door': { at: [560, 215], by: 1.75, runs: [700, 772] },
  'header-keel': { at: [0, -330], by: 0.96 },
  'header-knocker': { at: [-16, 44], by: 1.75, runs: [130, 215] },
  'header-lattice': { at: [89, 89], by: 2.6, tiled: 'xy' },
  'header-niche': { at: [-80, 205], by: 1.76 },
  'header-palmettes': { at: [92, 120], by: 2.45, tiled: 'xy' },
  'header-rosette': { at: [-60, 10], by: 1 },
  'header-roundel': { at: [-30, 0], by: 1.66 },
  'header-stair': { at: [312, 170], by: 1.76 },
  'header-tent': { at: [232, 116], by: 1.9 },
  'header-tree': { at: [345, 190], by: 1.75, runs: [535, 610] },
  'header-vine': { at: [205, 172], by: 2 },
  'header-wheel': { at: [-50, -20], by: 1.3 },
  bridge: { at: [1060, 270], by: 1.55 },
  ears: { at: [548, 462], by: 1.01 },
  rope: { at: [322, -110], by: 1.16 },
  'story-tree': { at: [0, -243], by: 1.28 },
  'index-branches': { at: [610, 180], by: 1.72 },
  'plant-climber': { at: [1593, 650], by: 0.55 },
  'plant-meadow': { at: [4560, 1120], by: 0.42 },
  canopy: { at: [-54, -325], by: 0.95 },
};
/** Two pages that have a drawing of their own, by the name of their file */
const OWN = { stories: ['story-tree', 'ivory'], sitemap: ['index-branches', 'ivory'] };
/** Light that falls through a row of windows, strands that become a rope: cut out of its section nobody would know it. The page's
 *  next drawing is taken */
const UNCLEAR = ['sunlight', 'rope'];
/** The drawings of the sections (styles/looks/) have these names, some with what they belong to before it */
const GROUPS = ['', 'plant-', 'gather-', 'girih-', 'ground-'];

const GOLD = ['#d3b264', '#b08a34', '#8a6a16'];        // on paper, as the endings are drawn
const GOLD_ON_DARK = ['#f6e2b0', '#cfae58', '#9d7c33'];
/** Whether a drawing has no gold of its own: the page's gold is seen through it, in its styles and here too */
const isBare = (art, svg) => art === 'header-lattice' || !(art.startsWith('header-') || /#(d3b264|f6e2b0|cfae58)/.test(svg));

const only = (html, pattern) => pattern.exec(html)?.[1];

/** What a finished page is drawn with: the name of its drawing, and the ground it stands on where that is given */
export function drawnWith(file, html) {
  const name = file.replace(/\.html$/, '');
  if (OWN[name]) return { art: OWN[name][0], ground: OWN[name][1] };
  const body = html.slice(html.indexOf('<body'));
  const ending = only(body, /<article class="[^"]*\bending--([a-z-]+)/);
  if (ending) return { art: `ending-${ending}`, story: true };
  const header = only(body, /class="page-hero page-hero--orn page-hero--([a-z-]+)/);
  if (header === 'joined') {
    const parts = [...body.matchAll(/class="(part [^"]*\bart--[^"]*)"/g)].map(([, part]) => ({ art: only(part, /\bart--([a-z-]+)/), ground: only(part, /\bpart--(ivory|sand|marble|green|night)\b/) }));
    return parts.find(({ art }) => !UNCLEAR.includes(art)) || {};
  }
  return header && header !== 'plain' ? { art: `header-${header}` } : {};
}

/** Of pages with the same drawing every other one has it from the other side.
 *  The grounds of the stories, in the order the list of all stories has them. Neighbours stand on different ones, and
 *  stories that end alike differ in their ground or in the side their drawing comes from. It counts from the oldest, so
 *  that a new story changes none of the others */
export function takeTurns(stories, pages = []) {
  pages.forEach((page, i) => { page.turned = pages.slice(0, i).filter(({ art }) => art && art === page.art).length % 2 === 1; });
  const grounds = ['green', 'ivory', 'night'];
  const used = {};
  let last = '';
  for (const story of [...stories].reverse()) {
    const before = (used[story.art] ||= []);
    const times = (g) => before.filter((b) => b.ground === g).length;
    const [next] = grounds.filter((g) => g !== last).sort((a, b) => times(a) - times(b) || ((grounds.indexOf(a) - grounds.indexOf(last) + 3) % 3) - ((grounds.indexOf(b) - grounds.indexOf(last) + 3) % 3));
    story.ground = next;
    const same = before.filter((b) => b.ground === next).pop();
    story.turned = same ? !same.turned : before.length % 2 === 1;
    before.push(story);
    last = next;
  }
}

/** Of the project itself, wherever the build is started */
const at = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const read = (file) => fs.readFileSync(at(file), 'utf8');

/** `look`: that of the whole site (content/settings/site.json) */
export default function sharePictures(look) {
  const colours = look?.colours && look.colours !== 'green' ? look.colours : '';

  /* the site's colours, with those of its scheme */
  const tokens = {};
  const take = (css) => { for (const [, name, value] of css.matchAll(/--([\w-]+):\s*([^;}]+)/g)) tokens[name] = value.trim(); };
  take(read('styles/globals.css').split(/^body \{/m)[0]);
  if (colours) {
    const css = read('styles/schemes.css');
    take(only(css, new RegExp(`^\\.colours--${colours} \\{([^}]*)\\}`, 'm')) || '');
    take(only(css, /^\[class\*='colours--'\][^{]*\{([^}]*)\}/m) || '');
  }
  const colour = (name) => tokens[name].replace(/var\(--([\w-]+)\)/g, (_, other) => colour(other)).replace(/rgb\(var\(--([\w-]+)\)\)/, (_, other) => `rgb(${tokens[other]})`);
  const lit = (top, from, to) => `<radialGradient id='lit' gradientUnits='userSpaceOnUse' cx='600' cy='0' r='600' gradientTransform='translate(600 0)scale(1.8 1.36)translate(-600 0)'><stop stop-color='${colour(top)}'/><stop offset='1' stop-color='${colour(top)}' stop-opacity='0'/></radialGradient><linearGradient id='ground' x2='0' y2='1'><stop stop-color='${colour(from)}'/><stop offset='1' stop-color='${colour(to)}'/></linearGradient>`;
  const GROUNDS = {
    green: lit('head-1', 'head-2', 'head-3'),
    night: lit('night-1', 'night-2', 'night-3'),
    ivory: lit('color-background', 'color-background', 'color-light-gray'),
  };
  const groundOf = (name) => ({ sand: 'ivory', marble: 'ivory' })[name] || (GROUNDS[name] ? name : 'green');
  const ground = (name) => `<defs>${GROUNDS[name]}</defs><rect width='${WIDE}' height='${HIGH}' fill='url(#ground)'/><rect width='${WIDE}' height='${HIGH}' fill='url(#lit)'/>`;
  const sheet = (inside) => Buffer.from(`<svg xmlns='http://www.w3.org/2000/svg' width='${WIDE}' height='${HIGH}'>${inside}</svg>`);

  const fileOf = (art) => (/^[a-z][a-z-]*$/.test(art || '') ? GROUPS.map((group) => `${group}${art}`).find((name) => fs.existsSync(at(`styles/art/${name}.svg`))) : undefined);

  /** A drawing at its place, as the inside of a picture. The sheet it was cut to for its page is made wider: what lies
   *  beyond the edge is drawn too, and it comes in from another edge here */
  function drawing(art, { turned, dark }) {
    let svg = read(`styles/art/${art}.svg`);
    const [x, y, w, h] = only(svg, /viewBox='([^']+)'/).split(/[\s,]+/).map(Number);
    const own = {};
    const setTo = (css) => { for (const [, name, value] of (css || '').matchAll(/(--[\w-]+):([^;}]+)/g)) own[name] = value; };
    setTo(only(svg, /svg\{([^}]*)\}/));
    if (colours) setTo(only(svg, new RegExp(`#${colours}:target\\{([^}]*)\\}`)));
    svg = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/var\((--[\w-]+)[^)]*\)/g, (_, name) => own[name] || '#000');

    const { by, runs, tiled, wall, at: [cx, cy] } = PLACES[art];
    const seen = `x='${cx - WIDE / by / 2}' y='${cy - HIGH / by / 2}' width='${WIDE / by}' height='${HIGH / by}'`;
    if (!tiled) {
      const wider = art.startsWith('ending-') ? seen : `x='${x}' y='${y - h}' width='${w * 2}' height='${h * 3}'`;
      svg = svg
        .replace(/<mask id='m'[^>]*>/, `<mask id='m' maskUnits='userSpaceOnUse' ${wider}>`)
        .replace(/<(?:rect|path) (?:x='[^']*' y='[^']*' width='[^']*' height='[^']*'|d='[^']*')( fill='url\(#g\)')?(?= mask='url\(#m\)')/, `<rect ${wider}$1`);
    }
    if (wall) {
      let joints = '';
      for (let row = -1; row < 12; row++) joints += `M${wall} ${row * 34 + 13}h400${[0, 1, 2, 3].map((i) => `M${wall + 36 + (row % 2 ? 0 : 38) + i * 76} ${row * 34 + 13}v34`).join('')}`;
      svg = svg.replace('</mask>', `<path d='M${wall} -40h400v560h-400z' fill='#1e1e1e'/><path d='${joints}' fill='none' stroke='#5a5a5a' stroke-width='.8'/><path d='M${wall} -40v560' fill='none' stroke='#fff' stroke-width='1.4'/></mask>`);
    }
    // thin lines are for a page: a phone shows this picture at a quarter of its size
    svg = svg.replace(/stroke-width(='|:)([\d.]+)/g, (_, is, wide) => `stroke-width${is}${+(wide * 1.25).toFixed(2)}`);
    if (dark) GOLD.forEach((gold, i) => { svg = svg.replaceAll(gold, GOLD_ON_DARK[i]); });
    svg = `<g>${svg}</g>`;
    if (tiled) {
      const all = [];
      for (let i = -4; i <= 4; i++) for (let j = tiled === 'xy' ? -3 : 0; j <= (tiled === 'xy' ? 3 : 0); j++) all.push(`<use href='#tile' x='${i * w}' y='${j * h}'/>`);
      svg = `<defs><clipPath id='one'><rect x='${x}' y='${y}' width='${w}' height='${h}'/></clipPath><g id='tile' clip-path='url(#one)'>${svg}</g></defs>${all.join('')}`;
    }
    if (runs) svg = `<defs><linearGradient id='runs' gradientUnits='userSpaceOnUse' x1='${runs[0]}' x2='${runs[1]}'><stop stop-color='#fff'/><stop offset='1'/></linearGradient><mask id='out' maskUnits='userSpaceOnUse' ${seen}><rect ${seen} fill='url(#runs)'/></mask></defs><g mask='url(#out)'>${svg}</g>`;
    return `<g transform='translate(${WIDE / 2} ${HIGH / 2})scale(${turned ? -by : by} ${by})translate(${-cx} ${-cy})'>${svg}</g>`;
  }

  /** The page's gold, seen through a drawing that has none */
  async function goldThrough(inside, dark) {
    const [light, middle, deep] = dark ? GOLD_ON_DARK : GOLD;
    const gold = `<defs><linearGradient id='gold' x1='.05' y1='.1' x2='.95' y2='.9'><stop stop-color='${light}'/><stop offset='.28' stop-color='${middle}'/><stop offset='.5' stop-color='${light}'/><stop offset='.74' stop-color='${deep}'/><stop offset='1' stop-color='${middle}'/></linearGradient></defs><rect width='${WIDE}' height='${HIGH}' fill='url(#gold)'/>`;
    return sharp(sheet(gold)).composite([{ input: await sharp(sheet(inside)).png({ compressionLevel: 1 }).toBuffer(), blend: 'dest-in' }]).png({ compressionLevel: 1 }).toBuffer();
  }

  /** As good as it can be and still light enough to be sent by phone: a drawing with very many lines is made a little coarser.
   *  Its colours are saved at half its size (4:2:0): at the full one the soft light of the ground would show rings */
  async function jpeg(picture) {
    const { data, info } = await picture.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let quality = 86; ; quality -= 4) {
      const jpg = await sharp(data, { raw: info }).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
      if (jpg.length <= HEAVIEST || quality < 60) return jpg;
    }
  }

  async function lay(art, on, turned, over = '') {
    const dark = on !== 'ivory';
    const inside = art ? drawing(art, { turned, dark }) : '';
    if (!inside || !isBare(art, inside)) return jpeg(sharp(sheet(ground(on) + inside + over)));
    return jpeg(sharp(sheet(ground(on))).composite([{ input: await goldThrough(inside, dark) }, ...(over ? [{ input: sheet(over) }] : [])]));
  }

  return {
    /** The picture of a page that is drawn with something, or nothing */
    async page({ art, ground: on, turned }) {
      const file = drawsGold(look) ? fileOf(art) : undefined;
      return file && PLACES[file] && lay(file, groundOf(on), turned);
    },
    /** The picture of every page that has none of its own */
    common() {
      const name = read('scripts/share-name.svg').replace(/^[\s\S]*?<\/title>|<\/svg>\s*$/g, '');
      const gold = drawsGold(look);
      // under the bough of the tree; alone, in the middle
      return lay(gold ? 'canopy' : '', 'green', false, `<g transform='translate(${gold ? '380 318' : '364 255'})scale(.13)' fill='#fff'>${name}</g>`);
    },
  };
}
