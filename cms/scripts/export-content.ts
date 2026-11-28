/**
 * Writes the site's current content where the editor can read it, so a page
 * that has never been edited in the editor opens showing what is on the
 * website now. Run by cms/scripts/with-cms.mjs; output is not committed.
 */
import fs from 'fs';
import path from 'path';
import { getHome, getPage, getSite, getStory, listPageSlugs, listStorySlugs } from '../../lib/content';

const root = process.cwd();
const outRoot = path.join(root, 'public', 'cms-data');
const out = path.join(outRoot, 'zh');
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const index: { id: string; kind: string; title: string }[] = [];
function write(id: string, kind: string, title: string, data: any) {
  delete data._sys;
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(data));
  index.push({ id, kind, title });
}

for (const slug of listPageSlugs()) {
  const d = getPage(slug);
  write(`page.${slug}`, 'page', d.title || slug, d);
}
for (const slug of listStorySlugs()) {
  const d = getStory(slug);
  write(`story.${slug}`, 'story', d.title || slug, d);
}
write('settings.home', 'home', 'Homepage', getHome());
write('settings.site', 'site', 'Menus & footer', getSite());
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index));

// pictures already on the website, newest first, for the picture chooser
const media: { path: string; bytes: number; at: number }[] = [];
const uploads = path.join(root, 'public', 'assets', 'uploads');
(function walk(dir: string) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full);
    else if (/\.(jpe?g|png|webp|gif|avif)$/i.test(name)) {
      media.push({ path: '/' + path.relative(path.join(root, 'public'), full).split(path.sep).join('/'), bytes: stat.size, at: stat.mtimeMs });
    }
  }
})(uploads);
media.sort((a, b) => b.at - a.at);
fs.writeFileSync(path.join(out, 'media.json'), JSON.stringify(media.map(({ path: p, bytes }) => ({ path: p, bytes }))));

console.log(`editor data: ${index.length} documents, ${media.length} pictures`);
