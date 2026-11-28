/**
 * Writes the site's current content where the editor can read it, so a page
 * that has never been edited in the editor opens showing what is on the
 * website now. Run by cms/scripts/with-cms.mjs; output is not committed.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { parseMDX } from '@tinacms/mdx';
import { getHome, getPage, getSite, getStory, listPageSlugs, listStorySlugs } from '../../lib/content';
import { bodyField } from '../../tina/templates';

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

// Pages and stories that were taken off the website. The publish step keeps
// each one in content/.removed/ so it can be put back exactly as it was, and
// the editor needs them too: without its content, a removed page would open
// blank the next time the editor is built, and whatever was then typed into it
// would replace the whole page once it was put back.
let removed = 0;
for (const [folder, kind] of [
  ['pages', 'page'],
  ['stories', 'story'],
] as const) {
  const dir = path.join(root, 'content', '.removed', folder);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.mdx')) continue;
    const slug = file.slice(0, -'.mdx'.length);
    const id = `${kind}.${slug}`;
    if (index.some((entry) => entry.id === id)) continue; // it is on the website again: that copy is the one to open
    // read the way lib/content.ts reads a page that is on the website
    const { data, content } = matter(fs.readFileSync(path.join(dir, file), 'utf8'));
    const body = parseMDX(content, bodyField as any, (url: string) => url);
    const d = JSON.parse(JSON.stringify({ ...data, body }));
    write(id, kind, d.title || slug, d);
    removed++;
  }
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

console.log(`editor data: ${index.length} documents${removed ? ` (${removed} of them kept from pages taken off the website)` : ''}, ${media.length} pictures`);
