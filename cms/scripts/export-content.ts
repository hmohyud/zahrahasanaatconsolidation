/**
 * Writes the site's current content where the editor can read it, so a page
 * that has never been edited in the editor opens showing what is on the
 * website now. Run by cms/scripts/with-cms.mjs; output is not committed.
 */
import fs from 'fs';
import path from 'path';
import { listPageSlugs, listStorySlugs } from '../../lib/content';
import { changedByHand } from '../pipeline/by-hand';
import { readBack } from '../shared/format';

const root = process.cwd();
const outRoot = path.join(root, 'public', 'cms-data');
const out = path.join(outRoot, 'zh');
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const index: { id: string; kind: string; title: string; changed?: number }[] = [];
const byHand = changedByHand(root, 'content');
/** When somebody last changed a document's file in the repository, wherever it stood then: on the website, or taken off it. */
const changed = (place: string) => Math.max(...['content/', 'content/.removed/'].map((folder) => byHand.get(folder + place) || 0)) || undefined;
/**
 * Writes out one document exactly as its file has it, and notes when somebody
 * last changed that file in the repository. The file is read
 * directly, not through getPage() and its like in lib/content.ts: what the
 * website adds there to show a page (the sizes of its photos, say) is no part
 * of the page, and the checks would refuse to publish a page that has it.
 */
function write(id: string, kind: string, name: string, ...file: string[]) {
  const data = readBack(kind, fs.readFileSync(path.join(root, 'content', ...file), 'utf8'));
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(data));
  index.push({ id, kind, title: (kind === 'page' || kind === 'story') && data.title ? data.title : name, changed: changed(file.filter((part) => part !== '.removed').join('/')) });
}

for (const slug of listPageSlugs()) write(`page.${slug}`, 'page', slug, 'pages', `${slug}.mdx`);
for (const slug of listStorySlugs()) write(`story.${slug}`, 'story', slug, 'stories', `${slug}.mdx`);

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
    write(id, kind, slug, '.removed', folder, file);
    removed++;
  }
}

write('settings.home', 'home', 'Homepage', 'settings', 'home.json');
write('settings.site', 'site', 'Menus & footer', 'settings', 'site.json');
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
