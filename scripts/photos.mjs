/**
 * Runs before `next build` (npm "prebuild"). The content keeps photos as they
 * were uploaded, some of them over 1 MB. For the pages this makes two lighter
 * copies of each, one for phones and cards and one for wide screens, and notes
 * every photo's size, so that a page keeps its place for it while it loads.
 *
 * Copies and notes land in public/assets/light, which is not kept in git.
 * Without them (npm run dev, the editor) the site uses the photos themselves.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import sharp from 'sharp';

const PHONE = 860;
const TEXT = 1600;
const HEADER = 2000; // a header photo fills the whole window

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');
const ASSETS = path.join(PUBLIC, 'assets') + path.sep;
const LIGHT = path.join(PUBLIC, 'assets', 'light');

/* ---- which photos the pages use, and how wide each may need to be ---- */

const photos = new Map();
const use = (src, width, drawing = false) => {
  if (!/^\/?assets\/.+\.(jpe?g|png|webp)$/i.test(src || '')) return;
  const key = `/${src.replace(/^\//, '')}`;
  const known = photos.get(key) || { width: 0, drawing: false };
  photos.set(key, { width: Math.max(known.width, width), drawing: known.drawing || drawing });
};
for (const dir of ['pages', 'stories']) {
  const folder = path.join(ROOT, 'content', dir);
  for (const f of fs.readdirSync(folder).filter((f) => f.endsWith('.mdx'))) {
    const { data, content } = matter(fs.readFileSync(path.join(folder, f), 'utf8'));
    use(data.heroImage, HEADER);
    for (const [, src] of content.matchAll(/!\[(?:[^\]\\]|\\.)*\]\(<?([^)\s>]+)/g)) use(src, TEXT);
    for (const [tag, src] of content.matchAll(/<MediaText\b[^>]*? image="([^"]+)"[^>]*>/g)) use(src, TEXT, /illustration=\{true\}/.test(tag));
  }
}
const home = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'settings', 'home.json'), 'utf8'));
use(home.hero?.image, HEADER);
use(home.feature?.image, TEXT);

/* ---- the copies ---- */

fs.rmSync(LIGHT, { recursive: true, force: true });
fs.mkdirSync(LIGHT, { recursive: true });

async function lighten(src, { width, drawing }) {
  const from = path.join(PUBLIC, decodeURIComponent(src));
  if (!from.startsWith(ASSETS)) throw new Error('not one of the site’s own pictures');
  const original = fs.readFileSync(from);
  const { data, info } = await sharp(original).rotate().toBuffer({ resolveWithObject: true });
  const name = src.replace(/^\/assets\/(uploads\/)?/, '').replace(/\.[a-z]+$/i, '').replace(/[^A-Za-z0-9_-]+/g, '-');
  const copies = [];
  for (const w of new Set([PHONE, width].map((n) => Math.min(n, info.width)))) {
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
  return { w: info.width, h: info.height, copies };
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
