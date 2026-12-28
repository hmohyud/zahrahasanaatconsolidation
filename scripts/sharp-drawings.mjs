/**
 * Sharp gold on iPhones, iPads and Macs.
 *
 * Most drawings use a <mask>, because a leaf cuts off what lies behind it. In an SVG file Safari draws masks with one point for
 * each pixel of the page, on every screen (WebKit bugs 166750 and 255734). An iPhone has nine points there and most Macs four, so
 * the lines have steps. But a picture that stands in the file gets as many points as its size in the file says.
 *
 * So such a drawing has a second file, in which it is a picture that is larger by just as much as the screen is finer, and shown at
 * its old size. Only Safari on such a screen fetches it: safari() writes that into the stylesheet. All others have the drawing as it
 * was made (on an ordinary screen a picture with too many points would lose some of its lines).
 *
 * finish-build.mjs does this in out/. styles/art/ and public/assets/emblems/ hold the drawings as they were made.
 */
import postcss from 'postcss';

/** How wide a drawing can be shown, in steps (pixels of the page), and how many points it gets there for each pixel: three where it is
 *  as small as on a phone, a little more than two where only a tablet or a Mac shows it. (A picture can ask how wide it is shown, but
 *  not how fine the screen is; and with many more points than the screen has, it would lose some of its lines) */
const STEP = 1.3;
const SHOWN = Array.from({ length: 18 }, (_, i) => Math.round(2800 / STEP ** i));
const points = (shown) => (shown < 600 ? 3 : 2.25);
/** Safari keeps each mask in its memory, four bytes a point */
const TOO_MANY = 8e6;

const encoded = (svg) => svg.replace(/[%#<>&"\r\n]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
const short = (n) => +n.toFixed(7);

/** Where the element that begins at `from` ends */
function endOf(svg, name, from) {
  const tag = new RegExp(`<${name}\\b[^>]*?(/?)>|</${name}>`, 'g');
  tag.lastIndex = from;
  for (let open = 0, at; (at = tag.exec(svg)); ) {
    if (!at[1]) open += at[0][1] === '/' ? -1 : 1;
    if (!open) return tag.lastIndex;
  }
  throw new Error(`a <${name}> is never closed`);
}

/** Does it draw lines? A mask that only fades something out, or lays a wash over it, has no edges of its own to be seen */
const drawsLines = ([mask]) => /<use\b|\sclass='|\sstroke='(?!none)|\sstroke-width=/.test(mask);

/** The file with its drawing as a picture in it. A file whose masks draw no lines comes back as it is */
export default function sharpened(svg) {
  const masks = [...svg.matchAll(/<mask\b[^]*?<\/mask>/g)];
  if (!masks.some(drawsLines)) return svg;
  let [before] = /^\s*<svg[^>]*>/.exec(svg);
  let at = before.length;
  let after = svg.lastIndexOf('</svg>');
  const [x, y, width, height] = /\sviewBox='([^']+)'/.exec(before)[1].split(/[\s,]+/).map(Number);

  // The colours of the schemes, and the groups that have their names (scripts/ornaments.mjs). A picture doesn't see which scheme it
  // is in, so what has such a colour stays in the file, under the picture
  const schemes = /^<style>[^<]*:target[^<]*<\/style>/.exec(svg.slice(at))?.[0] || '';
  before += schemes;
  at += schemes.length;
  for (let group; (group = /^<g id='([a-z]+)'>/.exec(svg.slice(at))) && schemes.includes(`#${group[1]}:target`); at += group[0].length, after -= '</g>'.length) before += group[0];

  let css = '';
  let inside = '';
  for (let from = at, end; from < after; from = end) {
    const [open, name] = /^<([a-zA-Z]+)[^>]*>/.exec(svg.slice(from)) || [];
    if (!open) throw new Error(`something other than an element at ${from}`);
    end = endOf(svg, name, from);
    const one = svg.slice(from, end);
    if (name === 'style') css += one.slice(open.length, -'</style>'.length);
    else if (!one.includes('var(')) inside += one;
    else if (/\b(class|mask)='|url\(#|href='#/.test(one)) throw new Error('a shape in a colour of the schemes needs what is in the picture');
    else if (/<\/?(?!defs|mask|style|linear|radial|clip|pattern|symbol)[a-z]/i.test(inside.replace(/<(defs|mask|linearGradient|radialGradient|clipPath|pattern|symbol)\b[^]*<\/\1>/g, ''))) throw new Error('a shape in a colour of the schemes lies over the gold');
    else before += one;
  }

  // what the picture would not see, or see in another size
  if (css.includes('var(')) throw new Error('a rule in its <style> has a colour of the schemes');
  if (/\s(?!(?:xmlns|viewBox|width|height|preserveAspectRatio)=)[\w:-]+=/.test(/<svg[^>]*>/.exec(svg)[0])) throw new Error('its <svg> has attributes that belong on a <g>');
  if ((css + inside).includes('non-scaling-stroke')) throw new Error('its lines have the same width at every size');
  for (const [, id] of (css + inside).matchAll(/(?:url\(|href=')#([\w-]+)/g)) if (!inside.includes(` id='${id}'`)) throw new Error(`#${id} has a colour of the schemes`);

  // Some lines are heavier where the drawing is small. The picture doesn't see how large it is shown: there is one for each size
  const heavier = [...css.matchAll(/@media\(max-width:(\d+)px\)\{((?:[^{}]|\{[^{}]*\})*)\}/g)];
  const always = heavier.reduce((left, [rule]) => left.replace(rule, ''), css);
  if (always.includes('@') || heavier.some(([, w], i) => i && +w >= +heavier[i - 1][1])) throw new Error('its rules for small sizes are not in order, widest first');
  const pictures = [undefined, ...heavier].map((_, i) => {
    const rules = always + heavier.slice(0, i).map(([, , rule]) => rule).join('');
    return `<image class='at${i}' href="data:image/svg+xml,${encoded(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${x} ${y} ${width} ${height}'>${rules && `<style>${rules}</style>`}${inside}</svg>`)}"/>`;
  });
  const choice = heavier.map(([, w], i) => `@media(max-width:${w}px){.at${i}{display:none}.at${i + 1}{display:inline}}`).join('');

  const most = Math.sqrt((TOO_MANY / masks.length) * (width / height));
  const wide = SHOWN.map((shown) => Math.round(Math.min(most, (shown / Math.sqrt(STEP)) * points(shown))));
  const sizes = SHOWN.map((shown, i) => {
    if (wide[i] === wide[i - 1]) return '';
    const rule = `image{width:${wide[i]}px;height:${Math.round((wide[i] * height) / width)}px;transform:translate(${x}px,${y}px) scale(${short(width / wide[i])})}`;
    return i ? `@media(max-width:${shown}px){${rule}}` : rule;
  }).join('');
  return `${before}<style>${sizes}${heavier.length ? `${heavier.map((_, i) => `.at${i + 1}`)}{display:none}${choice}` : ''}</style>${pictures.join('')}${svg.slice(after)}`;
}

/** A screen with at least one and a half points to the pixel, and Safari: no other browser knows this property */
const SCREEN = '(-webkit-min-device-pixel-ratio:1.5)';
const SAFARI = '(hanging-punctuation:first)';
/** How the name of a second file ends */
export const SECOND = '.fine.svg';
const forSafari = (selector, lines) => `@media${SCREEN}{@supports${SAFARI}{${selector}{${lines}}}}`;

/** The stylesheet, in which every rule that shows one of these drawings is followed by the same with its second file, for Safari alone.
 *  `finer` gives the name of a drawing's second file */
export function safari(css, finer) {
  const sheet = postcss.parse(css);
  sheet.walkAtRules('media', (group) => { if (group.params === SCREEN && group.first.params === SAFARI && `${group}`.includes(SECOND)) group.remove(); });   // from an earlier time
  const second = (value) => value.replace(/[\w.-]+\.svg/g, (name) => finer.get(name) || name);
  const rules = [];
  sheet.walkRules((rule) => rules.push(rule));
  for (const rule of rules) {
    const lines = rule.nodes.filter((d) => d.type === 'decl');
    const drawn = (d) => second(d.value) !== d.value;
    const from = lines.findIndex((d) => drawn(d) && !d.prop.startsWith('--')); // a "mask" takes back the "mask-size" before it: what follows it is said again
    const again = lines.filter((d, i) => drawn(d) || (from >= 0 && i > from)).map((d) => `${d.prop}:${second(d.value)}${d.important ? '!important' : ''}`);
    if (again.length) rule.after(forSafari(rule.selector, again.join(';')));
  }
  return sheet.toString();
}

/** The same for drawings that a page names itself (components/RichBody.tsx), as rules for that page */
export function safariHere(html, finer) {
  const named = [...html.matchAll(/ class="opening-art (opening-art--[\w-]+)" style="background-image:url\(&quot;([^&]*\/)([\w.-]+)&quot;\)"/g)].filter(([, , , name]) => finer.has(name));
  return named.map(([, look, folder, name]) => forSafari(`.${look}`, `background-image:url("${folder}${finer.get(name)}")!important`)).join('');
}
