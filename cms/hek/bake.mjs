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
 */
import fs from 'fs';
import path from 'path';
import { validateDoc } from '../shared/validate.mjs';
import { HEK_PAGES, applyChanges } from './core.mjs';

const [hekDir, outDir] = process.argv.slice(2);
if (!hekDir || !outDir) {
  console.error('usage: node cms/hek/bake.mjs <humrahekhair folder> <output folder>');
  process.exit(1);
}

const SKIP = new Set(['.git', '.github', '.claude', 'cms-content', 'node_modules', '.DS_Store', 'Thumbs.db']);
fs.rmSync(outDir, { recursive: true, force: true });
(function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (SKIP.has(name)) continue;
    const a = path.join(from, name);
    if (path.resolve(a) === path.resolve(outDir)) continue;
    if (fs.statSync(a).isDirectory()) copy(a, path.join(to, name));
    else fs.copyFileSync(a, path.join(to, name));
  }
})(hekDir, outDir);

let failed = false;
for (const page of HEK_PAGES) {
  const source = path.join(hekDir, page.file);
  const stored = path.join(hekDir, 'cms-content', `${page.id}.json`);
  if (!fs.existsSync(source) || !fs.existsSync(stored)) continue;
  const changes = JSON.parse(fs.readFileSync(stored, 'utf8'));
  const problems = validateDoc('hek', changes);
  if (problems.length) {
    failed = true;
    console.log(`::error::${page.file}: changes refused, page left as it is (${problems.slice(0, 4).join('; ')})`);
    continue;
  }
  const result = applyChanges(fs.readFileSync(source, 'utf8'), changes);
  fs.writeFileSync(path.join(outDir, page.file), result.html);
  console.log(`${page.file}: ${result.applied.length} change${result.applied.length === 1 ? '' : 's'} applied` + (result.orphaned.length ? `, ${result.orphaned.length} no longer match the page and were skipped` : ''));
}
process.exitCode = failed ? 2 : 0;
