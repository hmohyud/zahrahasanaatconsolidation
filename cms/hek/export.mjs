/**
 * Makes the editor's working copy of the Humrahe Khair pages.
 *
 *   node cms/hek/export.mjs <humrahekhair folder> <output folder>
 *
 * The copy has each editable piece labelled, the analytics tags removed (so
 * editing is never counted as a visit) and the small editing script added.
 * The real pages are only read, never changed.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { HEK_PAGES, annotate } from './core.mjs';

const [hekDir, outDir] = process.argv.slice(2);
if (!hekDir || !outDir) {
  console.error('usage: node cms/hek/export.mjs <humrahekhair folder> <output folder>');
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(outDir, 'site');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });

// the addresses the editor may be opened at; the editing script talks to no one else
const port = process.env.PORT || '3100';
const origins = process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN
  ? [process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN.replace(/[/]$/, '')]
  : [`http://localhost:${port}`, `http://127.0.0.1:${port}`];

const withoutAnalytics = (html) =>
  html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (tag) => (/googletagmanager|gtag\(|google-analytics/i.test(tag) ? '' : tag));

const index = [];
for (const page of HEK_PAGES) {
  const file = path.join(hekDir, page.file);
  if (!fs.existsSync(file)) continue;
  let html = annotate(withoutAnalytics(fs.readFileSync(file, 'utf8')));
  const inject = `<script>window.__CMS_EDITOR_ORIGINS=${JSON.stringify(origins)};</script><script src="../frame.js"></script>`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${inject}</body>`) : html + inject;
  fs.writeFileSync(path.join(site, page.file), html);
  fs.writeFileSync(path.join(outDir, `${page.id}.json`), '{}');
  index.push({ id: page.id, kind: 'hek', title: page.title });
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index));
fs.copyFileSync(path.join(here, 'frame.js'), path.join(outDir, 'frame.js'));

// the pages' pictures, and a list of them for the picture chooser
const media = [];
(function copy(from, to, rel) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const a = path.join(from, name);
    const stat = fs.statSync(a);
    if (stat.isDirectory()) copy(a, path.join(to, name), `${rel}/${name}`);
    else {
      fs.copyFileSync(a, path.join(to, name));
      if (/\.(jpe?g|png|webp|gif|avif)$/i.test(name)) media.push({ path: `${rel}/${name}`, bytes: stat.size });
    }
  }
})(path.join(hekDir, 'images'), path.join(site, 'images'), 'images');
fs.writeFileSync(path.join(outDir, 'media.json'), JSON.stringify(media));

console.log(`editor data: ${index.length} Humrahe Khair pages, ${media.length} pictures`);
