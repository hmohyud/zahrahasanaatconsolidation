/**
 * The site's colours, read from its stylesheets: for the script that checks them (check-colours.mjs) and the
 * one that draws with them (ornaments.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

/** Every declaration of a stylesheet: { selector, name, value, line } */
export function declarations(file) {
  const out = [];
  const open = [];
  let line = 1;
  // comments and what stands inside url() are blanked, so that no bracket in them counts
  const text = read(file).replace(/\/\*[\s\S]*?\*\/|url\("data:[^"]*"\)/g, (s) => s.replace(/[^\n]/g, ' '));
  for (const [piece, body, end] of text.matchAll(/([^{};]*)([{};])/g)) {
    line += piece.split('\n').length - 1;
    if (end === '{') open.push(body.trim().replace(/\s+/g, ' '));
    const [, name, value] = (end !== '{' && /^\s*([\w-]+)\s*:\s*([\s\S]+)$/.exec(body)) || [];
    if (name) out.push({ selector: open[open.length - 1] || '', name, value: value.replace(/\s+/g, ' ').trim(), line });
    if (end === '}') open.pop();
  }
  return out;
}

/** The custom properties that the rules with exactly this selector set */
export const tokens = (list, selector) => Object.fromEntries(list.filter((d) => d.selector === selector && d.name.startsWith('--')).map((d) => [d.name, d.value]));

/** "#0C6F5B", "rgba(12, 30, 25, .5)" or "12, 30, 25" as [red, green, blue, how opaque] */
export function colour(text) {
  const [, hex] = /^#([0-9a-f]{3,8})$/i.exec(text) || [];
  if (hex) {
    const full = hex.length < 6 ? hex.replace(/./g, '$&$&') : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).concat(full.length > 6 ? parseInt(full.slice(6), 16) / 255 : 1);
  }
  const numbers = (text.match(/[\d.]+%?/g) || []).map((n) => (n.endsWith('%') ? parseFloat(n) / 100 : Number(n)));
  return numbers.length < 3 ? null : [...numbers.slice(0, 3), numbers[3] ?? 1];
}
export const isGreen = ([r, g, b]) => g > r && g > b;

/** The design as it was made, and what each scheme (.colours--<name>) sets anew */
export const present = Object.assign({}, ...[':root', ':root, .colours--green'].map((selector) => tokens(declarations('styles/globals.css'), selector)));
const list = declarations('styles/schemes.css');
export const schemes = Object.fromEntries([...new Set(list.map((d) => /^\.colours--(\w+)$/.exec(d.selector)?.[1]).filter(Boolean))].map((name) => [name, tokens(list, `.colours--${name}`)]));

/* ---- a green of the design in another scheme ---- */

const times = (m, v) => m.map((row) => row.reduce((sum, k, i) => sum + k * v[i], 0));
/** As lightness and two directions of colour that the eye finds even (OKLab), and back */
function lab(rgb) {
  const linear = rgb.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const cones = times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], linear);
  return times([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], cones.map(Math.cbrt));
}
function hex(oklab) {
  const cones = times([[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.291485548]], oklab).map((v) => v ** 3);
  const linear = times([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.707614701]], cones);
  return `#${linear.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('')}`;
}
const LADDER = ['#000000', '--ground-5', '--ground-4', '--ground-3', '--ground-1', '--print-2', '--print-1', '#ffffff'];
/** A green that is no token, in another scheme: it stands between the same two steps there as here */
export function inScheme(green, scheme) {
  const at = (set) => LADDER.map((step) => lab(colour(set[step] || step)));
  const [here, there] = [at(present), at(schemes[scheme])];
  const its = lab(colour(green));
  const i = Math.max(1, here.findIndex((step) => step[0] >= its[0]));
  const u = (its[0] - here[i - 1][0]) / (here[i][0] - here[i - 1][0]);
  return hex(there[i].map((v, k) => there[i - 1][k] + (v - there[i - 1][k]) * u));
}
