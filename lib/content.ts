/** Reads the site's content, the files in content/, when the site is built. */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { parseMDX } from '@tinacms/mdx';
import { bodyField } from '../tina/templates';
import { ornamentFor, type Ornament } from './ornament';
import { photoOf } from './photo.mjs';
import type { Picture } from './picture';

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
/** The lightest copy of a photo, for a card */
const small = (src: string) => pictureOf(src)?.copies[0][0] || src;

/**
 * Puts next to every photo in a page its size and its lighter copies (see picture.ts), for drawing it.
 * Only the pages themselves call this. The editor and the publish step read content with the same
 * getPage, getStory and getHome, and must find in it nothing but what the files say.
 */
export function withPictures(node: any): any {
  if (Array.isArray(node)) return node.map(withPictures);
  if (!node || typeof node !== 'object') return node;
  const out = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withPictures(value)]));
  const src = node.type === 'img' ? node.url : node.image;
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

export type Photo = { src: string; focus: string | null };

/** What stands for a page on a card or beside a link to it: its photo, or its gold motif where it has none */
export type Tile = { photo: Photo | null; ornament: Ornament };

/** The tiles for these links, by address. Links that leave the site have none. */
export function tilesFor(hrefs: string[]): Record<string, Tile> {
  const tiles: Record<string, Tile> = {};
  for (const href of hrefs) {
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
    tiles[href] = { photo: photo && { ...photo, src: small(photo.src) }, ornament: ornamentFor(kind, data) };
  }
  return tiles;
}

/** Story card metadata for index/preview grids (no body parse). */
export function listStoriesMeta() {
  return listStorySlugs()
    .map((slug) => {
      const raw = fs.readFileSync(path.join(STORIES_DIR, `${slug}.mdx`), 'utf8');
      const { data } = matter(raw);
      return {
        slug,
        title: (data.title as string) || slug,
        date: (data.date as string) || '',
        tags: (data.tags as string[]) || [],
        heroImage: data.heroImage ? small(data.heroImage as string) : null,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
