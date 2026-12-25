/**
 * The publish step for the Zahra Hasanaat site.
 *
 * It copies what editors have published in the editor's database into this
 * repository's content/ folder, from where the normal site build takes over.
 * It is the one place content crosses from "typed by a person" to "on the
 * website", so it trusts nothing:
 *
 *   - every document is checked again with the same validator the editor uses,
 *     and then for all that the check of the whole site asks of it
 *     (cms/pipeline/judge.ts). One that fails, whatever is wrong with it, is
 *     left out and reported, and the site keeps what it had. The record says
 *     so, and that version is not tried again: publishing the page once more
 *     in the editor makes a new one;
 *   - a document can only ever be written to its own file under content/, and
 *     never at a web address something else on the site already has;
 *   - every uploaded picture is matched against its fingerprint, decoded, and
 *     re-encoded from its pixels before it is saved (cms/pipeline/clean.mjs),
 *     so only real pictures get through and nothing rides along inside them;
 *   - both of these happen in processes of their own, which are ended when the
 *     document has had its minute: none can hold up the others;
 *   - a document may only show an uploaded picture that was in the database
 *     before the document was published, so that whoever published it saw it,
 *     and nothing can appear on the website later without a publish of its own
 *     (everyone is told of each one);
 *   - a file that someone changed in the repository after the document was
 *     published stays as it is there, and one brought back there after it was
 *     taken off the website stays on it.
 *
 * It never sees the database: cms/pipeline/fetch.mjs reads what was published
 * (with a read-only account) into a file, and this step works from that file.
 * That way none of the packages this step needs ever runs with database access.
 *
 *   node cms/pipeline/fetch.mjs --out published.json
 *   npx tsx cms/pipeline/publish.ts --from published.json [--site zh|hek] [--root <site folder>] [--seconds <for one document>]
 *   add --dry-run to report without writing anything
 */
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { slugProblem, validateDoc } from '../shared/validate.mjs';
import { changedByHand } from './by-hand';

// publishedAt is when the document was published, and added() when a picture was put in the database: the
// database's own times, as text ("2026-11-28T11:58:44.983123Z"), or '' when the file does not say. added() is
// null for a picture the file knows nothing about. (Of a picture the website already has, the file carries
// only that time; media() gives the pictures it carries whole.)
// unreadable is why cms/pipeline/fetch.mjs could not use what was published, or ''.
type Published = { id: string; kind: string; publishedRev: number; publishedAt: string; deleted: boolean; unreadable: string; data: any };
type Source = {
  project: string;
  seq: number;
  docs: Published[];
  media: (hash: string) => { type: string; bytes: Buffer } | null;
  added: (hash: string) => string | null;
};
// What has already been applied, what was refused, and from which database. If
// the editor is ever moved to another Firebase project, the record starts
// afresh rather than being mistaken for the new project's.
type Manifest = { project?: string; seq: number; docs: Record<string, number>; refused?: Record<string, number> };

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
// For its words and its pictures together: a document as awkward as the validator allows takes some fifteen seconds,
// a hundred ordinary photos about as long. fetch.mjs hands on so many documents at a time that all of them together
// stay within what the workflow gives this step, whatever they are.
const seconds = Number(args.includes('--seconds') ? args[args.indexOf('--seconds') + 1] : '60');
if (!(seconds > 0)) {
  console.error('--seconds must be a number of seconds');
  process.exit(1);
}
/** What a process may still take until then, in milliseconds. (Never nothing: that would mean without limit.) */
const until = (end: number) => Math.max(1, Math.round(end - Date.now()));
const tookTooLong = (error?: Error) => (error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT';
const MANIFEST = path.join(CONTENT, '.cms-manifest.json');
const UPLOAD_DIR = siteId === 'zh' ? path.join(root, 'public', 'assets', 'uploads', 'cms') : path.join(root, 'images', 'cms');
// GitHub serves a website of up to 1 GB. Past this, pages with new pictures are refused, before the whole website is.
const MAX_UPLOADS = 300_000_000;
const UPLOAD_REF = siteId === 'zh' ? /^[/]?assets[/]uploads[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/ : /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;

/* ------------------------------------------------------------------ source */

/** What cms/pipeline/fetch.mjs read from the database (or a test's made-up equivalent). */
function readSource(file: string): Source {
  const fx = JSON.parse(fs.readFileSync(file, 'utf8'));
  const media = fx.media && typeof fx.media === 'object' ? fx.media : {};
  return {
    project: typeof fx.project === 'string' && fx.project ? fx.project : 'test-file',
    seq: Number(fx.seq) || 0,
    docs: (Array.isArray(fx.docs) ? fx.docs : []).map((d: any) => ({
      id: String(d.id),
      kind: String(d.kind),
      publishedRev: Number(d.publishedRev) || 0,
      publishedAt: typeof d.publishedAt === 'string' ? d.publishedAt : '',
      deleted: d.deleted === true,
      unreadable: typeof d.unreadable === 'string' ? d.unreadable : '',
      data: d.data ?? null,
    })),
    media: (hash) => {
      const m = Object.prototype.hasOwnProperty.call(media, hash) ? media[hash] : null;
      return m && typeof m.base64 === 'string' ? { type: String(m.type), bytes: Buffer.from(m.base64, 'base64') } : null;
    },
    added: (hash) => {
      const m = Object.prototype.hasOwnProperty.call(media, hash) ? media[hash] : null;
      if (!m || typeof m !== 'object') return null;
      return typeof m.at === 'string' ? m.at : '';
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
    if (prefix === 'page' && kind === 'page' && !slugProblem(name, 'page')) file = path.join(CONTENT, 'pages', `${name}.mdx`);
    if (prefix === 'story' && kind === 'story' && !slugProblem(name, 'story')) file = path.join(CONTENT, 'stories', `${name}.mdx`);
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

/**
 * What already has the web address a page or story would get, or '' when the
 * address is free. Pages, stories and the site's hand-written files in public/
 * all become <name>.html in one folder, and the build quietly keeps only one of
 * two that share a name. Only this step can tell: the editor and the database
 * do not see the site's files.
 */
function addressTaken(file: string, kind: string): string {
  if (siteId !== 'zh' || (kind !== 'page' && kind !== 'story')) return '';
  const name = path.basename(file, '.mdx');
  if (fs.existsSync(path.join(root, 'public', `${name}.html`))) return `${name}.html is one of the site's own files`;
  const other = kind === 'page' ? 'stories' : 'pages';
  if (fs.existsSync(path.join(CONTENT, other, `${name}.mdx`))) return `${name}.html is already the address of a ${kind === 'page' ? 'story' : 'page'}`;
  return '';
}

/** When someone last changed one of these files in the repository, or added one (with only: 'added'); 0 when nobody but this step ever did. */
let byHand: (files: string[], only?: 'added') => number = () => 0;
/** Reads that from the repository's history. (Not on Humrahe Khair: there the files hold the editor's own changes and nothing else.) */
function readHistory(): void {
  const times = { changed: changedByHand(root, 'content'), added: changedByHand(root, 'content', 'added') };
  byHand = (files, only) => Math.max(...files.map((file) => times[only || 'changed'].get(path.relative(root, file).split(path.sep).join('/')) || 0));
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

/**
 * A database time ("2026-11-28T11:58:44.983123Z") in a form that sorts in time
 * order as plain text, or '' when it is not one. Nothing is rounded: a picture
 * added a moment after a page was published must not pass for one added before.
 */
function instant(time: string): string {
  const m = /^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(?:[.]([0-9]{1,9}))?Z$/.exec(time);
  return m ? `${m[1]}.${(m[2] || '').padEnd(9, '0')}` : '';
}

/**
 * Why a picture added to the database at one time may not be shown by a
 * document published at another, or '' when it may. The picture has to have
 * been there before, or the person who published the document cannot have seen
 * it: anyone who may edit can add a picture at any moment, also just after a
 * document that already names it was published. That would put something on the
 * website that no publish, and so no email to everyone, tells of.
 */
function tooLate(addedAt: string, publishedAt: string): string {
  const added = instant(addedAt);
  const published = instant(publishedAt);
  if (!added || !published) return 'it is not known whether the picture was added before this change was published (a time is missing)';
  return added < published ? '' : 'a picture was added after this change was published; publish the change again';
}

type Picture = { name: string; bytes: Buffer };
/** Clean copies of uploaded pictures, made in a process of its own, or why one of them is refused. */
function cleanPictures(source: Source, names: string[], end: number): Picture[] | { refused: string } {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-pictures-'));
  const file = (name: string) => path.join(folder, name);
  const refused = (name: string, why: string) => ({ refused: `picture ${name}: ${why}` });
  try {
    for (const name of names) {
      const hash = name.split('.')[0];
      const stored = source.media(hash);
      if (!stored) return refused(name, 'the picture is not in the database');
      if (stored.bytes.length > 1_000_000) return refused(name, 'the picture is too large');
      if (crypto.createHash('sha256').update(stored.bytes).digest('hex').slice(0, 40) !== hash) return refused(name, 'the picture does not match its fingerprint');
      fs.writeFileSync(file(name), stored.bytes);
    }
    // (an ordinary picture takes well under a second, so one that never ends need not have the whole minute)
    const timeout = Math.min(until(end), (15 + 2 * names.length) * 1000);
    const { status, error, stdout } = spawnSync(process.execPath, [path.join(__dirname, 'clean.mjs'), folder], { encoding: 'utf8', timeout, killSignal: 'SIGKILL' });
    if (status !== 0) {
      const at = names.find((name) => !fs.existsSync(file(`${name}.clean`))) || names[0];
      return refused(at, tookTooLong(error) ? 'reading it took too long' : 'the code that reads it broke off');
    }
    const [bad, why] = JSON.parse(stdout);
    return bad ? refused(bad, why) : names.map((name) => ({ name, bytes: fs.readFileSync(file(`${name}.clean`)) }));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** How much the editor's pictures on the website take up. */
const uploaded = (): number => (fs.existsSync(UPLOAD_DIR) ? fs.readdirSync(UPLOAD_DIR).reduce((sum, name) => sum + fs.statSync(path.join(UPLOAD_DIR, name)).size, 0) : 0);

/** The pictures a document shows that the website does not have yet, ready to be saved; or why it cannot show one of them. */
function newPictures(source: Source, doc: Published, end: number): Picture[] | { refused: string } {
  const names = [...pictureRefs(doc.data)];
  for (const name of names) {
    // Every picture the database has is held to the time THIS document was published, for each document
    // that shows it: also when another document in this run has saved it already, and also when the
    // website had it before. Only a picture the file knows nothing about, which the website must then
    // have already, is not asked for its time.
    const added = source.added(name.split('.')[0]);
    const late = added === null ? '' : tooLate(added, doc.publishedAt);
    if (late) return { refused: `picture ${name}: ${late}` };
  }
  const missing = names.filter((name) => !fs.existsSync(path.join(UPLOAD_DIR, name)));
  const pictures = missing.length ? cleanPictures(source, missing, end) : [];
  if ('refused' in pictures) return pictures;
  if (pictures.length && pictures.reduce((sum, p) => sum + p.bytes.length, uploaded()) > MAX_UPLOADS) {
    return { refused: `the website has no room for more pictures (they may take up ${MAX_UPLOADS / 1_000_000} MB together); see "The website is full" in CMS-SETUP.md` };
  }
  return pictures;
}

/* ------------------------------------------------------------ one document */

/** The file a document makes, or the file that was kept of it, and why it may not go on the website: cms/pipeline/judge.ts says. */
function judge(kind: string, name: string, from: { data: any } | { text: string }, end: number): { text: string; problems: string[] } {
  const { status, error, stdout } = spawnSync(process.execPath, [...process.execArgv, path.join(__dirname, 'judge.ts')], {
    input: JSON.stringify({ kind, name, ...from }),
    encoding: 'utf8',
    timeout: until(end),
    killSignal: 'SIGKILL',
    maxBuffer: 50_000_000,
  });
  if (status === 0) return JSON.parse(stdout);
  return { text: '', problems: [tookTooLong(error) ? `reading and drawing it took longer than ${seconds} seconds` : 'the code that reads and draws it broke off'] };
}

/** What became of a document: which file was written, taken off the website or left as it was; or why the document was refused. */
type Outcome = { written: string } | { removed: string } | { kept: string } | { refused: string };

function publishOne(source: Source, doc: Published): Outcome {
  const end = Date.now() + seconds * 1000;
  const file = target(doc.id, doc.kind);
  if (!file) return { refused: 'not a document this site has a place for' };
  const shown = path.relative(root, file).split(path.sep).join('/');
  const name = path.basename(file, '.mdx');
  const isPage = doc.kind === 'page' || doc.kind === 'story';

  const publishedAt = Date.parse(doc.publishedAt);

  if (doc.deleted) {
    if (!isPage) return { refused: 'this document cannot be removed' };
    if (byHand([file], 'added') > publishedAt) return { kept: `${shown} (brought back in the repository after it was taken off)` };
    // taken off the website, but kept out of the site's folders so it can be put back
    if (fs.existsSync(file) && !dryRun) {
      fs.mkdirSync(path.dirname(keptCopy(file)), { recursive: true });
      fs.renameSync(file, keptCopy(file));
    }
    return { removed: shown };
  }

  // one web address, one thing (a removal, above, is always let through: it frees an address)
  const taken = addressTaken(file, doc.kind);
  if (taken) return { refused: taken };

  const older = byHand([file, keptCopy(file)]) > publishedAt;
  if (older || (!doc.data && !doc.unreadable)) {
    // Without words of its own, or with words older than those in the repository, the document only says
    // that this page is on the website.
    if (fs.existsSync(file)) return { kept: older ? `${shown} (changed in the repository after it was published)` : shown };
    if (fs.existsSync(keptCopy(file))) {
      // Put back: the page returns exactly as it was before it was removed. But only if the kept copy still
      // passes every check. It has sat in the repository since, and nothing that goes onto the website is
      // taken on trust.
      const { problems } = judge(doc.kind, name, { text: fs.readFileSync(keptCopy(file), 'utf8') }, end);
      if (problems.length) return { refused: `the copy kept when this page was removed can no longer be put back: ${problems.slice(0, 3).join('; ')}` };
      if (!dryRun) {
        // the folder may be gone when every page of this kind was taken off the site (git keeps no empty folders)
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.renameSync(keptCopy(file), file);
      }
      return { written: `${shown} (put back)` };
    }
    if (older) return { kept: `${shown} (removed in the repository after it was published)` };
  }

  if (doc.unreadable) return { refused: doc.unreadable };
  if (!doc.data) return { refused: 'the published copy is missing' };
  const invalid = validateDoc(doc.kind, doc.data);
  if (invalid.length) return { refused: invalid.slice(0, 5).join('; ') };
  const pictures = newPictures(source, doc, end);
  if ('refused' in pictures) return pictures;
  const { text, problems } = judge(doc.kind, name, { data: doc.data }, end);
  if (problems.length) return { refused: problems.slice(0, 4).join('; ') };

  if (!dryRun) {
    // pictures first: a document is only written once everything it shows is safely on disk
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    for (const p of pictures) fs.writeFileSync(path.join(UPLOAD_DIR, p.name), p.bytes);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    if (fs.existsSync(keptCopy(file))) fs.rmSync(keptCopy(file)); // an older removed copy is out of date now
  }
  return { written: shown + (pictures.length ? ` (+${pictures.length} picture${pictures.length === 1 ? '' : 's'})` : '') };
}

/* -------------------------------------------------------------------- main */

function main() {
  const source: Source = readSource(String(fromFile));
  const project = source.project;
  let manifest: Manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { seq: 0, docs: {} };
  if (manifest.project && manifest.project !== project) {
    console.log(`The editor's database has changed (${manifest.project} to ${project}); everything published there will be applied again.`);
    manifest = { seq: -1, docs: {} };
  }
  manifest.project = project;
  const refused = { ...manifest.refused };

  const docs = source.docs.filter((d) => d.publishedRev > 0 && manifest.docs[d.id] !== d.publishedRev && refused[d.id] !== d.publishedRev);
  // (fetch.mjs hands on part of what is waiting when there is much of it, and then under the publish count of the record)
  if (source.seq === manifest.seq && !docs.length) {
    console.log('Nothing has been published since the last run.');
    setOutput(false);
    return;
  }

  if (siteId === 'zh') readHistory();

  const written: string[] = [];
  const removed: string[] = [];
  const kept: string[] = [];
  const reasons: string[] = [];
  for (const doc of docs) {
    console.log('Reading', doc.id.replace(/\s+/g, ' ')); // so that the log names the one it broke off at, if it ever does
    let outcome: Outcome;
    try {
      outcome = publishOne(source, doc);
    } catch (e: any) {
      outcome = { refused: `this step could not deal with it (${String(e?.message || e).slice(0, 200)})` };
    }
    if ('refused' in outcome) {
      // (on one line: a reason may quote the document, and GitHub takes orders from lines of a log that begin with "::")
      reasons.push(`${doc.id}: ${outcome.refused}`.replace(/\s+/g, ' '));
      refused[doc.id] = doc.publishedRev;
      continue;
    }
    if ('written' in outcome) written.push(outcome.written);
    else if ('removed' in outcome) removed.push(outcome.removed);
    else kept.push(outcome.kept);
    manifest.docs[doc.id] = doc.publishedRev;
    delete refused[doc.id];
  }

  manifest.seq = source.seq;
  manifest.refused = Object.keys(refused).length ? refused : undefined; // (undefined: left out of the file)
  if (!dryRun) {
    fs.mkdirSync(CONTENT, { recursive: true }); // a run that wrote nothing may be the first to need the folder
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  }

  console.log(`${dryRun ? '[dry run] ' : ''}written: ${written.length}, removed: ${removed.length}, left as it was: ${kept.length}, refused: ${reasons.length}`);
  written.forEach((w) => console.log('  +', w));
  removed.forEach((w) => console.log('  -', w));
  kept.forEach((w) => console.log('  =', w));
  reasons.forEach((w) => console.log(`::error::Refused ${w}`));
  if (Object.keys(refused).length) console.log(`Not on the website as last published, until each is published again in the editor: ${Object.keys(refused).join(', ')}`);
  setOutput(written.length + removed.length > 0);
  if (reasons.length) process.exitCode = 2; // the run is marked failed so someone looks, but everything sound was still published
}

function setOutput(changed: boolean) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

main();
