/**
 * Runs before `next build` (npm "prebuild"). The content keeps photos as they
 * were uploaded, some of them over 1 MB. For the pages this makes lighter
 * copies of each, for the browser to choose from (lib/picture.ts), and notes
 * every photo's size, so that a page keeps its place for it while it loads, and
 * whether a drawing is only black lines. A picture that moves stays the file it
 * is: its copies would stand still.
 *
 * Copies and notes land in public/assets/light, which is not kept in git.
 * Without them (npm run dev, the editor) the site uses the photos themselves.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import sharp from 'sharp';
import { isInk } from '../lib/photo.mjs';

/* for a small picture, for a phone, for a part of a wide screen and for all of it. The widest is no wider than the photo */
const WIDTHS = [540, 860, 1600, 2560];

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');
const ASSETS = path.join(PUBLIC, 'assets') + path.sep;
const LIGHT = path.join(PUBLIC, 'assets', 'light');

/* ---- which photos the pages use, and which of them are drawings ---- */

const photos = new Map();
const use = (src, drawing = false) => {
  if (!/^\/?assets\/.+\.(jpe?g|png|webp|gif|avif)$/i.test(src || '')) return;
  const key = `/${src.replace(/^\//, '')}`;
  photos.set(key, photos.get(key) || drawing);
};
for (const dir of ['pages', 'stories']) {
  const folder = path.join(ROOT, 'content', dir);
  if (!fs.existsSync(folder)) continue; // every page in it was taken off the website
  for (const f of fs.readdirSync(folder).filter((f) => f.endsWith('.mdx'))) {
    const { data, content } = matter(fs.readFileSync(path.join(folder, f), 'utf8'));
    use(data.heroImage);
    for (const [, src] of content.matchAll(/!\[(?:[^\]\\]|\\.)*\]\(<?([^)\s>]+)/g)) use(src);
    // (the tag first, then what is in it: words in a page that look like the beginning of many tags would otherwise be gone through for minutes)
    for (const [tag] of content.matchAll(/<MediaText\b[^<>]*>/g)) use(/ image="([^"]+)"/.exec(tag)?.[1], /illustration=\{true\}/.test(tag));
    for (const [, src] of content.matchAll(/ poster="([^"]+)"/g)) use(src);
  }
}
const home = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'settings', 'home.json'), 'utf8'));
use(home.hero?.image);
use(home.feature?.image);

/* ---- the copies ---- */

fs.rmSync(LIGHT, { recursive: true, force: true });
fs.mkdirSync(LIGHT, { recursive: true });

async function lighten(src, drawing) {
  const from = path.join(PUBLIC, decodeURIComponent(src));
  if (!from.startsWith(ASSETS)) throw new Error('not one of the site’s own pictures');
  const original = fs.readFileSync(from);
  const { pages, width, height } = await sharp(original).metadata(); // of the first frame: the others are only counted, however many they are
  if (pages > 1) return { w: width, h: height, copies: [[src, width]] };
  const { data, info } = await sharp(original).rotate().toBuffer({ resolveWithObject: true });
  const name = src.replace(/^\/assets\/(uploads\/)?/, '').replace(/[^A-Za-z0-9_-]+/g, '-');
  const widest = Math.min(info.width, ...WIDTHS.slice(-1));
  const copies = [];
  for (const w of [...WIDTHS.filter((w) => w < 0.9 * widest), widest]) {
    const copy = await sharp(data).resize({ width: w }).webp({ quality: drawing ? 90 : 78, smartSubsample: true }).toBuffer();
    // the photo itself does, where a copy would hardly be lighter
    if (copy.length > original.length * 0.85) {
      copies.push([src, info.width]);
      break;
    }
    const file = `${name}-${w}.webp`;
    fs.writeFileSync(path.join(LIGHT, file), copy);
    copies.push([`/assets/light/${file}`, w]);
  }
  const ink = drawing && isInk(await sharp(data).resize(300, 300, { fit: 'inside' }).toColourspace('srgb').ensureAlpha().raw().toBuffer());
  return { w: info.width, h: info.height, copies, ...(ink && { ink }) };
}

const notes = {};
const queue = [...photos];
const total = queue.length;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next; (next = queue.shift()); ) {
      try {
        notes[next[0]] = await lighten(...next);
      } catch (e) {
        console.warn(`  no lighter copy of ${next[0]} (${e.message}); the pages use the photo itself`);
      }
    }
  })
);
fs.writeFileSync(path.join(LIGHT, 'photos.json'), JSON.stringify(notes));
console.log(`photos: ${total} -> lighter copies in public/assets/light`);
