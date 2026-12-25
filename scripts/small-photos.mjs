/**
 * Runs before `next build` (npm "prebuild"): makes a small copy of each photo
 * that stands for a page or story on a card, so that a list of cards does not
 * load full-size photos. They land in public/assets/small, which is not kept in
 * git; without them (npm run dev) the pages use the photos themselves.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import sharp from 'sharp';
import { photoOf, smallCopy } from '../lib/photo.mjs';

const PUBLIC = path.join(process.cwd(), 'public');
const ASSETS = path.join(PUBLIC, 'assets') + path.sep;
const photos = new Set();
for (const dir of ['pages', 'stories']) {
  const folder = path.join(process.cwd(), 'content', dir);
  for (const f of fs.readdirSync(folder).filter((f) => f.endsWith('.mdx'))) {
    const { data, content } = matter(fs.readFileSync(path.join(folder, f), 'utf8'));
    const photo = photoOf(data, content);
    if (photo && photo.src.startsWith('/assets/')) photos.add(photo.src);
  }
}

fs.rmSync(path.join(PUBLIC, 'assets', 'small'), { recursive: true, force: true });
fs.mkdirSync(path.join(PUBLIC, 'assets', 'small'), { recursive: true });
let made = 0;
const queue = [...photos];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let src; (src = queue.shift()); ) {
      try {
        const from = path.join(PUBLIC, decodeURIComponent(src));
        if (!from.startsWith(ASSETS)) throw new Error('not one of the site’s own pictures');
        const small = await sharp(fs.readFileSync(from))
          .rotate()
          .resize({ width: 760, height: 570, fit: 'outside', withoutEnlargement: true })
          .webp({ quality: 76 })
          .toBuffer();
        fs.writeFileSync(path.join(PUBLIC, smallCopy(src)), small);
        made++;
      } catch (e) {
        console.warn(`  no small copy of ${src} (${e.message}); its cards use the photo itself`);
      }
    }
  })
);
console.log(`small photos: ${made} -> public/assets/small`);
