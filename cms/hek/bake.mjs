/**
 * Builds the Humrahe Khair site with editors' published changes applied.
 *
 *   node cms/hek/bake.mjs <humrahekhair folder> <output folder>
 *
 * Reads the hand-written pages and the published changes kept beside them in
 * cms-content/ (put there by the publish step), and writes a complete copy of
 * the site, ready to upload. The source pages are never changed. Every change
 * is checked again here; a page whose changes do not pass is written out
 * exactly as it is in the source, and the run is marked as failed.
 *
 * Three things keep a slip of the hand from doing damage:
 *   - the output folder is emptied first, so it may not be the source folder,
 *     a folder inside or around it, a folder holding a Git repository, a home
 *     folder or a whole drive, nor a folder of other things (anything that is
 *     not empty and has no index.html of an earlier build);
 *   - only the files a website is made of are copied: pages, styles, scripts,
 *     pictures, fonts, sound, video and PDFs. Nothing whose name starts with
 *     a dot, no tooling folders, no notes or settings files;
 *   - a page's changes are applied only to the very copy of the page they
 *     were made on (see core.mjs), and only if every picture they use is there.
 */
import fs from 'fs';
import path from 'path';
import { validateDoc } from '../shared/validate.mjs';
import { HEK_PAGES, applyChanges, outputProblem, realFolder, within } from './core.mjs';

const [hekArg, outArg] = process.argv.slice(2);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!hekArg || !outArg) stop('usage: node cms/hek/bake.mjs <humrahekhair folder> <output folder>');
if (!fs.existsSync(hekArg) || !fs.statSync(hekArg).isDirectory()) stop(`The Humrahe Khair folder was not found: ${hekArg}`);
const hekDir = realFolder(hekArg);
const outDir = realFolder(outArg);
if (!fs.existsSync(path.join(hekDir, HEK_PAGES[0].file))) stop(`${hekDir} is not the Humrahe Khair folder: it has no ${HEK_PAGES[0].file}.`);

// The output folder is deleted and made again, so it must be a folder of its own
// (every earlier build has the main page in it, which is how one is recognised).
const unsafe = outputProblem(hekDir, outDir, HEK_PAGES[0].file);
if (unsafe) stop(`Nothing was built or deleted. The output folder ${outDir} ${unsafe}. Give a separate folder, for example one next to the site called humrahekhair-upload.`);

// What a website is made of. A file of any other kind is left out and named at the end.
const SITE_FILE = /[.](html?|css|js|mjs|svg|png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3|ogg|wav|m4a|pdf|xml|webmanifest)$/i;
const SITE_NAMES = new Set(['robots.txt', 'ads.txt', 'humans.txt']);
// Never part of the site: the stored changes, installed packages, and what file managers leave behind.
const PRIVATE = new Set(['cms-content', 'node_modules', 'thumbs.db', 'desktop.ini']);
let hidden = 0;
const leftOut = [];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
// the main page goes in first: it is how a later run knows this folder as an earlier build, even if this one stops half-way
fs.copyFileSync(path.join(hekDir, HEK_PAGES[0].file), path.join(outDir, HEK_PAGES[0].file));
(function copy(from, to, rel) {
  for (const name of fs.readdirSync(from)) {
    const a = path.join(from, name);
    const shown = rel ? `${rel}/${name}` : name;
    // anything starting with a dot (.git, .github, .claude, .env, .DS_Store ...) is private or tooling
    if (name.startsWith('.') || PRIVATE.has(name.toLowerCase())) {
      hidden += 1;
      continue;
    }
    const stat = fs.lstatSync(a);
    if (stat.isSymbolicLink()) leftOut.push(`${shown} (a link to somewhere else)`);
    else if (stat.isDirectory()) copy(a, path.join(to, name), shown);
    else if (stat.isFile() && (SITE_FILE.test(name) || SITE_NAMES.has(name.toLowerCase()))) {
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(a, path.join(to, name));
    } else leftOut.push(shown);
  }
})(hekDir, outDir, '');

/** Pictures a set of changes points at that the built site does not have. */
function missingPictures(changes) {
  const lost = [];
  for (const picture of Object.values(changes.images || {})) {
    const src = picture && typeof picture.src === 'string' ? picture.src : '';
    if (!src.startsWith('images/')) continue;
    let name = src;
    try {
      name = decodeURIComponent(src);
    } catch {
      /* not an encoded name: look for it as written */
    }
    const file = path.join(outDir, ...name.split('/'));
    if (!within(file, path.join(outDir, 'images')) || !fs.existsSync(file) || !fs.statSync(file).isFile()) lost.push(src);
  }
  return lost;
}

let failed = false;
for (const page of HEK_PAGES) {
  const source = path.join(hekDir, page.file);
  const stored = path.join(hekDir, 'cms-content', `${page.id}.json`);
  if (!fs.existsSync(source) || !fs.existsSync(stored)) continue;
  // a refused page stays in the output exactly as it is written in the source (it was copied above)
  const refuse = (why) => {
    failed = true;
    console.log(`::error::${page.file}: changes refused, page left as it is (${why})`);
  };
  let changes;
  try {
    changes = JSON.parse(fs.readFileSync(stored, 'utf8'));
  } catch {
    refuse('the stored changes could not be read');
    continue;
  }
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    refuse('the stored changes are damaged');
    continue;
  }
  const problems = validateDoc('hek', changes);
  if (problems.length) {
    refuse(problems.slice(0, 4).join('; '));
    continue;
  }
  const lost = missingPictures(changes);
  if (lost.length) {
    refuse(`${lost.length === 1 ? 'a picture it uses is' : 'pictures it uses are'} not in the folder: ${lost.slice(0, 4).join(', ')}. Bring images/cms back from the repository, or publish the page again from the editor`);
    continue;
  }
  const result = applyChanges(fs.readFileSync(source, 'utf8'), changes);
  if (result.refused) {
    refuse(`${result.refused}. Build and deploy the editor again (npm run cms:build) so that it has the page as it is now; then open the page in the editor, check each change on it and send it for approval again`);
    continue;
  }
  fs.writeFileSync(path.join(outDir, page.file), result.html);
  console.log(`${page.file}: ${result.applied.length} change${result.applied.length === 1 ? '' : 's'} applied` + (result.orphaned.length ? `, ${result.orphaned.length} that belong to no part of the page skipped` : ''));
}

if (hidden) console.log(`Not copied: ${hidden} private or tooling item${hidden === 1 ? '' : 's'} (names starting with a dot, cms-content, node_modules and the like).`);
if (leftOut.length) {
  console.log(`Not copied, because only website files are (pages, styles, scripts, pictures, fonts, sound, video, PDFs): ${leftOut.slice(0, 20).join(', ')}${leftOut.length > 20 ? ` and ${leftOut.length - 20} more` : ''}.`);
  console.log('If the site needs one of these, add its kind to SITE_FILE in cms/hek/bake.mjs.');
}

// what has to be kept in the Humrahe Khair repository: without it the next run does not know what was
// applied, and a fresh copy of the repository would build pages whose published pictures are missing
const count = (folder) => (fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => fs.statSync(path.join(folder, n)).isFile()).length : 0);
const kept = [];
const changeFiles = count(path.join(hekDir, 'cms-content'));
const pictures = count(path.join(hekDir, 'images', 'cms'));
if (changeFiles) kept.push(`cms-content/ (the published changes and the record of what was applied: ${changeFiles} file${changeFiles === 1 ? '' : 's'})`);
if (pictures) kept.push(`images/cms/ (pictures published from the editor: ${pictures})`);
console.log(`Built in ${outDir}${failed ? ', with the problems above' : ''}.`);
if (kept.length) {
  console.log('Commit these in the Humrahe Khair repository now, if they have changed:');
  for (const line of kept) console.log(`  ${line}`);
  console.log(`  git add ${changeFiles ? 'cms-content' : ''}${changeFiles && pictures ? ' ' : ''}${pictures ? 'images/cms' : ''}`);
}
process.exitCode = failed ? 2 : 0;
