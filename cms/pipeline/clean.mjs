/**
 * Makes clean copies of the pictures that one document brings. Each is decoded
 * and rebuilt from its pixels alone, so no metadata, comments or trailing data
 * survive. The publish step (cms/pipeline/publish.ts) runs this in a process
 * of its own and ends it when the time is up: a picture can be made so that
 * reading it takes hours, and nothing inside a process can stop that.
 *
 *   node cms/pipeline/clean.mjs <folder>
 *
 * The folder holds the pictures as they were stored. The clean copy of each is
 * written beside it, as <name>.clean, and the answer (standard output) says
 * which one was refused, and why: ["<name>", "<why>"], or [] when none was.
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { LIMITS } from '../shared/schema.mjs';

// Only these two kinds are ever opened, whatever else is stored under a picture's name (a drawing
// can hold more work for its reader than any photo).
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: ['VipsForeignLoadJpegBuffer', 'VipsForeignLoadWebpBuffer'] });

/** Writes the clean copy of one picture; or answers why it is refused. */
async function clean(file) {
  try {
    const image = sharp(fs.readFileSync(file), { limitInputPixels: LIMITS.pictureEdge ** 2, failOn: 'error' });
    const { format, width, height, pages } = await image.metadata();
    if (!width || !height || width > LIMITS.pictureEdge || height > LIMITS.pictureEdge) return 'its size is not acceptable';
    // A moving picture is refused: the editor's screen shows it playing (and it may stop on its
    // last frame), but only its first frame would be published. The editor never makes one: it
    // redraws every upload as a still picture, so only a modified editor could store one.
    if ((pages || 1) > 1) return 'it is a moving picture (more than one frame); only still pictures can be published';
    if ((path.extname(file) === '.webp') !== (format === 'webp')) return 'its name does not match what it is';
    image.rotate(); // (upright by itself: what said how to turn it does not survive)
    fs.writeFileSync(`${file}.clean`, await (format === 'webp' ? image.webp({ quality: 88 }) : image.jpeg({ quality: 88, mozjpeg: true })).toBuffer());
    return '';
  } catch {
    return 'it could not be read as a WebP or JPEG picture';
  }
}

const folder = process.argv[2];
const names = fs.readdirSync(folder);
let refused = [];
for (let i = 0; i < names.length && !refused.length; i += 4) {
  const some = names.slice(i, i + 4);
  const why = await Promise.all(some.map((name) => clean(path.join(folder, name))));
  const bad = why.findIndex(Boolean);
  if (bad >= 0) refused = [some[bad], why[bad]];
}
process.stdout.write(JSON.stringify(refused));
