/**
 * The publish step for the Zahra Hasanaat site.
 *
 * It copies what editors have published in the editor's database into this
 * repository's content/ folder, from where the normal site build takes over.
 * It is the one place content crosses from "typed by a person" to "on the
 * website", so it trusts nothing:
 *
 *   - every document is checked again with the same validator the editor uses;
 *     one that fails is left out and reported, and the site keeps what it had;
 *   - a document can only ever be written to its own file under content/;
 *   - every uploaded picture is matched against its fingerprint, decoded, and
 *     re-encoded from its pixels before it is saved, so only real pictures get
 *     through and nothing rides along inside them.
 *
 * It never sees the database: cms/pipeline/fetch.mjs reads what was published
 * (with a read-only account) into a file, and this step works from that file.
 * That way none of the packages this step needs ever runs with database access.
 *
 *   node cms/pipeline/fetch.mjs --out published.json
 *   npx tsx cms/pipeline/publish.ts --from published.json [--site zh|hek] [--root <site folder>]
 *   add --dry-run to report without writing anything
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { slugProblem, validateDoc } from '../shared/validate.mjs';
import { readBackProblems, render } from './format';

type Published = { id: string; kind: string; publishedRev: number; deleted: boolean; unreadable: boolean; load: () => Promise<any> };
type Source = { project: string; seq: number; list: () => Promise<Published[]>; media: (hash: string) => Promise<{ type: string; bytes: Buffer } | null> };
// What has already been applied, and from which database. If the editor is ever
// moved to another Firebase project, the record starts afresh rather than
// being mistaken for the new project's.
type Manifest = { project?: string; seq: number; docs: Record<string, number> };

const args = process.argv.slice(2);
const siteId = args.includes('--site') ? args[args.indexOf('--site') + 1] : 'zh';
if (siteId !== 'zh' && siteId !== 'hek') {
  console.error('--site must be zh or hek');
  process.exit(1);
}
// the folder of the site being published: this project for Zahra Hasanaat, the humrahekhair folder for Humrahe Khair
const root = args.includes('--root') ? path.resolve(args[args.indexOf('--root') + 1]) : process.cwd();
const CONTENT = path.join(root, siteId === 'zh' ? 'content' : 'cms-content');
const dryRun = args.includes('--dry-run');
const fromFile = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
if (!fromFile) {
  console.error('--from <file> is required: run cms/pipeline/fetch.mjs first to read what was published');
  process.exit(1);
}
const MANIFEST = path.join(CONTENT, '.cms-manifest.json');
const UPLOAD_DIR = siteId === 'zh' ? path.join(root, 'public', 'assets', 'uploads', 'cms') : path.join(root, 'images', 'cms');
const UPLOAD_REF = siteId === 'zh' ? /^[/]?assets[/]uploads[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/ : /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;

/* ------------------------------------------------------------------ source */

/** What cms/pipeline/fetch.mjs read from the database (or a test's made-up equivalent). */
function readSource(file: string): Source {
  const fx = JSON.parse(fs.readFileSync(file, 'utf8'));
  const media = fx.media && typeof fx.media === 'object' ? fx.media : {};
  return {
    project: typeof fx.project === 'string' && fx.project ? fx.project : 'test-file',
    seq: Number(fx.seq) || 0,
    list: async () =>
      (Array.isArray(fx.docs) ? fx.docs : []).map((d: any) => ({
        id: String(d.id),
        kind: String(d.kind),
        publishedRev: Number(d.publishedRev) || 0,
        deleted: d.deleted === true,
        unreadable: d.unreadable === true,
        load: async () => d.data ?? null,
      })),
    media: async (hash) => {
      const m = Object.prototype.hasOwnProperty.call(media, hash) ? media[hash] : null;
      return m && typeof m.base64 === 'string' ? { type: String(m.type), bytes: Buffer.from(m.base64, 'base64') } : null;
    },
  };
}

/* ------------------------------------------------------------ file targets */

/** The one file a document may be written to, or null if its name or kind is not acceptable. */
function target(id: string, kind: string): string | null {
  const dot = id.indexOf('.');
  const prefix = id.slice(0, dot);
  const name = id.slice(dot + 1);
  let file: string | null = null;
  if (siteId === 'hek') {
    // Humrahe Khair: a list of changes per page, kept beside the hand-written pages
    if ((id === 'page.index' || id === 'page.atlas') && kind === 'hek') file = path.join(CONTENT, `${id}.json`);
  } else {
    if (prefix === 'page' && kind === 'page' && !slugProblem(name)) file = path.join(CONTENT, 'pages', `${name}.mdx`);
    if (prefix === 'story' && kind === 'story' && !slugProblem(name)) file = path.join(CONTENT, 'stories', `${name}.mdx`);
    if (id === 'settings.home' && kind === 'home') file = path.join(CONTENT, 'settings', 'home.json');
    if (id === 'settings.site' && kind === 'site') file = path.join(CONTENT, 'settings', 'site.json');
  }
  if (!file) return null;
  const inside = path.relative(CONTENT, file);
  return inside.startsWith('..') || path.isAbsolute(inside) ? null : file;
}

/** Where a removed page is kept, so that it can be put back exactly as it was. */
function keptCopy(file: string): string {
  return path.join(CONTENT, '.removed', path.relative(CONTENT, file));
}

/* ------------------------------------------------------------------ images */

function pictureRefs(data: any, found = new Set<string>()): Set<string> {
  if (typeof data === 'string') {
    const m = UPLOAD_REF.exec(data);
    if (m) found.add(`${m[1]}.${m[2]}`);
  } else if (Array.isArray(data)) data.forEach((v) => pictureRefs(v, found));
  else if (data && typeof data === 'object') Object.values(data).forEach((v) => pictureRefs(v, found));
  return found;
}

/** A clean copy of an uploaded picture, or a reason it was refused. */
async function cleanPicture(source: Source, name: string): Promise<{ bytes: Buffer } | { refused: string }> {
  const [hash, ext] = name.split('.');
  const stored = await source.media(hash);
  if (!stored) return { refused: 'the picture is not in the database' };
  if (stored.bytes.length > 1_000_000) return { refused: 'the picture is too large' };
  if (crypto.createHash('sha256').update(stored.bytes).digest('hex').slice(0, 40) !== hash) return { refused: 'the picture does not match its fingerprint' };
  try {
    const image = sharp(stored.bytes, { limitInputPixels: 40_000_000, failOn: 'error' });
    const meta = await image.metadata();
    if (!meta.format || !['webp', 'jpeg'].includes(meta.format)) return { refused: `it is not a WebP or JPEG picture (${meta.format})` };
    if (!meta.width || !meta.height || meta.width > 6000 || meta.height > 6000) return { refused: 'its size is not acceptable' };
    if ((ext === 'webp') !== (meta.format === 'webp')) return { refused: 'its name does not match what it is' };
    // rebuilt from the pixels alone: no metadata, comments or trailing data survive
    const rebuilt = ext === 'webp' ? await image.rotate().webp({ quality: 88 }).toBuffer() : await image.rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    return { bytes: rebuilt };
  } catch {
    return { refused: 'it could not be read as a picture' };
  }
}

/* -------------------------------------------------------------------- main */

async function main() {
  const source: Source = readSource(String(fromFile));
  const project = source.project;
  let manifest: Manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { seq: 0, docs: {} };
  if (manifest.project && manifest.project !== project) {
    console.log(`The editor's database has changed (${manifest.project} to ${project}); everything published there will be applied again.`);
    manifest = { seq: -1, docs: {} };
  }
  manifest.project = project;

  if (source.seq === manifest.seq) {
    console.log('Nothing has been published since the last run.');
    setOutput(false);
    return;
  }
  const docs = await source.list();

  const written: string[] = [];
  const removed: string[] = [];
  const refused: string[] = [];

  for (const doc of docs) {
    if (doc.publishedRev <= 0 || manifest.docs[doc.id] === doc.publishedRev) continue;
    const file = target(doc.id, doc.kind);
    if (!file) {
      refused.push(`${doc.id}: not a document this site has a place for`);
      continue;
    }
    const shown = path.relative(root, file).split(path.sep).join('/');

    if (doc.deleted) {
      if (doc.kind !== 'page' && doc.kind !== 'story') {
        refused.push(`${doc.id}: this document cannot be removed`);
        continue;
      }
      // taken off the website, but kept out of the site's folders so it can be put back
      if (fs.existsSync(file) && !dryRun) {
        fs.mkdirSync(path.dirname(keptCopy(file)), { recursive: true });
        fs.renameSync(file, keptCopy(file));
      }
      removed.push(shown);
      manifest.docs[doc.id] = doc.publishedRev;
      continue;
    }

    if (doc.unreadable) {
      refused.push(`${doc.id}: the published copy could not be read`);
      continue;
    }
    const data = await doc.load();
    if (!data) {
      // put back without new content: the page returns exactly as it was before it was removed
      if (fs.existsSync(keptCopy(file))) {
        if (!dryRun) fs.renameSync(keptCopy(file), file);
        written.push(`${shown} (put back)`);
        manifest.docs[doc.id] = doc.publishedRev;
        continue;
      }
      if (fs.existsSync(file)) {
        manifest.docs[doc.id] = doc.publishedRev; // already on the website as it is
        continue;
      }
    }
    const problems = data ? validateDoc(doc.kind, data) : ['the published copy is missing'];
    if (problems.length) {
      refused.push(`${doc.id}: ${problems.slice(0, 5).join('; ')}`);
      continue;
    }

    // pictures first: a document is only written once everything it shows is safely on disk
    const pictures: { name: string; bytes: Buffer }[] = [];
    let pictureProblem = '';
    for (const name of pictureRefs(data)) {
      if (fs.existsSync(path.join(UPLOAD_DIR, name))) continue;
      const result = await cleanPicture(source, name);
      if ('refused' in result) {
        pictureProblem = `picture ${name}: ${result.refused}`;
        break;
      }
      pictures.push({ name, bytes: result.bytes });
    }
    if (pictureProblem) {
      refused.push(`${doc.id}: ${pictureProblem}`);
      continue;
    }

    let text: string;
    try {
      text = render(doc.kind, data);
    } catch (e: any) {
      refused.push(`${doc.id}: could not be written out (${e?.message || e})`);
      continue;
    }
    // the site builds from the file, not from the approved document: it must read back the same
    const misread = readBackProblems(doc.kind, data, text);
    if (misread.length) {
      refused.push(`${doc.id}: ${misread.slice(0, 4).join('; ')}`);
      continue;
    }
    if (!dryRun) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      for (const p of pictures) fs.writeFileSync(path.join(UPLOAD_DIR, p.name), p.bytes);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
      if (fs.existsSync(keptCopy(file))) fs.rmSync(keptCopy(file)); // an older removed copy is out of date now
    }
    written.push(shown + (pictures.length ? ` (+${pictures.length} picture${pictures.length === 1 ? '' : 's'})` : ''));
    manifest.docs[doc.id] = doc.publishedRev;
  }

  manifest.seq = source.seq;
  const changed = written.length + removed.length > 0;
  if (!dryRun) fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

  console.log(`${dryRun ? '[dry run] ' : ''}written: ${written.length}, removed: ${removed.length}, refused: ${refused.length}`);
  written.forEach((w) => console.log('  +', w));
  removed.forEach((w) => console.log('  -', w));
  refused.forEach((w) => console.log(`::error::Refused ${w}`));
  setOutput(changed);
  if (refused.length) process.exitCode = 2; // the run is marked failed so someone looks, but everything sound was still published
}

function setOutput(changed: boolean) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
