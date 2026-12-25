/** Reads the site's content, the files in content/, when the site is built. */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { parseMDX } from '@tinacms/mdx';
import { bodyField } from './blocks.mjs';
import { textOf } from './compose';
import { ornamentFor, type Ornament } from './ornament';
import { photoOf } from './photo.mjs';
import type { Picture } from './picture';
import type { StoryMeta } from './stories';
import { summary } from './summary';

const ROOT = process.cwd();
const PAGES_DIR = path.join(ROOT, 'content', 'pages');
const STORIES_DIR = path.join(ROOT, 'content', 'stories');
const SETTINGS_DIR = path.join(ROOT, 'content', 'settings');

const imageCallback = (url: string) => url;

/** The notes scripts/photos.mjs makes before a build, by the photo's address; there are none under `npm run dev` */
let notes: Record<string, Picture> | undefined;
function pictureOf(src: string): Picture | null {
  if (process.env.NEXT_PUBLIC_CMS_BUILD === '1') return null; // the editor shows the photos themselves
  if (!notes) {
    const file = path.join(ROOT, 'public', 'assets', 'light', 'photos.json');
    notes = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  }
  return notes![`/${src.replace(/^\//, '')}`] || null;
}

/**
 * Puts next to every photo in a page its size and its lighter copies (see picture.ts), for drawing it. And a line
 * may break at the spaces which the old site's editor kept from breaking, except before a dot (Thane · 2025).
 * Only the pages themselves call this. The editor and the publish step read content with the same
 * getPage, getStory and getHome, and must find in it nothing but what the files say.
 */
export function withPictures(node: any): any {
  if (typeof node === 'string') return node.replace(/\u00a0(?!·)/g, ' ');
  if (Array.isArray(node)) return node.map(withPictures);
  if (!node || typeof node !== 'object') return node;
  const out = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withPictures(value)]));
  const src = node.type === 'img' ? node.url : node.image || node.poster;
  const picture = typeof src === 'string' && pictureOf(src);
  const heroPicture = typeof node.heroImage === 'string' && pictureOf(node.heroImage);
  return { ...out, ...(picture ? { picture } : {}), ...(heroPicture ? { heroPicture } : {}) };
}

function readMdx(dir: string, slug: string) {
  const file = path.join(dir, `${slug}.mdx`);
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const { data, content } = matter(raw);
  const body = parseMDX(content, bodyField as any, imageCallback);
  // JSON round-trip drops `undefined` leaves (Next refuses to serialize them)
  return JSON.parse(JSON.stringify({ ...data, body, _sys: { filename: slug } }));
}

function listSlugs(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => f.replace(/\.mdx$/, ''));
}

export function listPageSlugs() {
  return listSlugs(PAGES_DIR);
}
export function listStorySlugs() {
  return listSlugs(STORIES_DIR);
}
export function getPage(slug: string) {
  return readMdx(PAGES_DIR, slug);
}
export function getStory(slug: string) {
  return readMdx(STORIES_DIR, slug);
}

export function getSite() {
  return JSON.parse(fs.readFileSync(path.join(SETTINGS_DIR, 'site.json'), 'utf8'));
}
export function getHome() {
  return JSON.parse(fs.readFileSync(path.join(SETTINGS_DIR, 'home.json'), 'utf8'));
}

export type Photo = { src: string; focus: string | null; zoom: string | null };

/** What stands for a page on a card or beside a link to it: its photo, or its gold motif where it has none */
export type Tile = { photo: (Photo & { picture: Picture | null }) | null; ornament: Ornament };

/** The tiles for these links, by address. Links that leave the site have none. */
export function tilesFor(hrefs: string[]): Record<string, Tile> {
  const tiles: Record<string, Tile> = {};
  for (const href of new Set(hrefs)) {
    const slug = /^([a-z0-9-]+)\.html$/.exec(href || '')?.[1];
    if (!slug) continue;
    const kind = fs.existsSync(path.join(PAGES_DIR, `${slug}.mdx`)) ? 'page' : 'story';
    const file = path.join(kind === 'page' ? PAGES_DIR : STORIES_DIR, `${slug}.mdx`);
    if (!fs.existsSync(file)) {
      tiles[href] = { photo: null, ornament: slug === 'stories' ? 'vine' : 'lattice' };
      continue;
    }
    const { data, content } = matter(fs.readFileSync(file, 'utf8'));
    const photo = photoOf(data, content);
    const ornament = ornamentFor(kind, data);
    // a title that is one with the opening has no drawing of its own: the opening's stands for the page
    const drawn = ornament === 'joined' && /<Section [^>]*\bart="([a-z-]+)"/.exec(content)?.[1];
    tiles[href] = { photo: photo && { ...photo, picture: pictureOf(photo.src) }, ornament: drawn || ornament };
  }
  return tiles;
}

/** The pages and stories that visitors may be led to. What is public is decided in one place, for the search:
 *  scripts/build-search-index.mjs */
export function publicPages(): { u: string; t: string }[] {
  const searched = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'search-index.json'), 'utf8'));
  return searched.filter(({ u }) => !/^https?:/.test(u));
}

const LONG = 1500; // characters: more than a minute's reading

/** What a card shows of a story */
export const cardOf = (slug: string, { title, date, tags, heroImage, heroFocus, body }: any): StoryMeta => ({
  slug,
  title: title || slug,
  date: String(date || ''),
  tags: tags || [],
  heroImage: heroImage || null,
  heroFocus: heroFocus || null,
  heroPicture: heroImage ? pictureOf(heroImage) : null,
  opening: summary(null, body, 240),
  long: textOf(body).length > LONG,
});

let cards: StoryMeta[] | undefined;
/** The cards of all stories, by title (lib/stories.ts puts the newest first). A build reads the stories once: nearly every page asks for them */
export function listStoriesMeta(): StoryMeta[] {
  if (!cards || process.env.NODE_ENV !== 'production')
    cards = listStorySlugs()
      .map((slug) => cardOf(slug, getStory(slug)))
      .sort((a, b) => a.title.localeCompare(b.title));
  return cards;
}
