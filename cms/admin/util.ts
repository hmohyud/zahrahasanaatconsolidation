/** Small helpers shared by the editor screens. */
import { useEffect, useState } from 'react';
import { asset } from '../../lib/url';
import { Backend, DocMeta, Kind, SiteId, UPLOAD_PATH } from '../backend/types';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

async function fetchJson(path: string): Promise<any> {
  const res = await fetch(`${BASE}${path}`, { cache: 'no-store' });
  // "it is not there" (404) and "it could not be fetched" are told apart: only the first may be read as "nothing"
  if (!res.ok) throw Object.assign(new Error(`Could not load ${path}`), { missing: res.status === 404 });
  return res.json();
}
/** Stands in `nothing` for a file the server says does not exist; any other failure stays a failure. */
const unlessMissing =
  <T,>(nothing: T) =>
  (e: any): T => {
    if (e && e.missing === true) return nothing;
    throw e;
  };

/** The site as it stood when this editor was built: the starting point for anything not yet edited here. */
export type BaselineEntry = { id: string; kind: Kind; title: string };
// A list that cannot be fetched is an error, not an empty site: with an empty
// list every page would look new, and a "new" page opens blank.
export const loadBaselineIndex = (site: SiteId): Promise<BaselineEntry[]> => fetchJson(`/cms-data/${site}/index.json`).catch(unlessMissing<BaselineEntry[]>([]));
export const loadBaseline = (site: SiteId, id: string): Promise<any> => fetchJson(`/cms-data/${site}/${id}.json`);
/** The same, for a document that may never have been on the website: null only when it certainly is not there. */
export const loadBaselineIfAny = (site: SiteId, id: string): Promise<any | null> => loadBaseline(site, id).catch(unlessMissing<any>(null));
export type MediaEntry = { path: string; bytes: number };
export const loadMediaList = (site: SiteId): Promise<MediaEntry[]> => fetchJson(`/cms-data/${site}/media.json`).catch(() => []);

/* ----------------------------------------------------------------- origins */

/**
 * The preview is served from a different address than the editor, so the
 * browser itself keeps the two apart: nothing shown in the preview can reach
 * the editor, its sign-in or the database. On a developer's machine the pair
 * is localhost and 127.0.0.1, which browsers treat as two separate sites.
 */
function counterpart(configured: string | undefined): string | null {
  if (configured) return configured.endsWith('/') ? configured.slice(0, -1) : configured;
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production') return null;
  const { protocol, hostname, port } = window.location;
  const other = hostname === 'localhost' ? '127.0.0.1' : hostname === '127.0.0.1' ? 'localhost' : null;
  return other ? `${protocol}//${other}${port ? `:${port}` : ''}` : null;
}
/** Called in the editor: the address of the preview. Null means the preview is not set up. */
export const previewOrigin = () => counterpart(process.env.NEXT_PUBLIC_CMS_PREVIEW_ORIGIN);
/** Called in the preview: the only address it will take content from. */
export const editorOrigin = () => counterpart(process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN);

/* ------------------------------------------------------------------ images */

/** Pictures uploaded in the editor that the website does not have yet: path → address that works now. */
export function pendingMedia(): Record<string, string> {
  const w = window as any;
  if (!w.__cmsMedia) w.__cmsMedia = {};
  return w.__cmsMedia;
}

// How a Humrahe Khair page names an uploaded picture (the store keeps it under assets/uploads/cms/ like any other).
const HEK_UPLOAD = /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;
/** An uploaded picture's address in the form the store uses, whichever site's form it was written in. */
const storePath = (path: string) => {
  const p = path.startsWith('/') ? path.slice(1) : path;
  return p.startsWith('images/cms/') ? `assets/uploads/cms/${p.slice('images/cms/'.length)}` : p;
};

/**
 * Every editor-uploaded picture a document mentions, each once, as the store
 * names it. Walked with a list instead of a function calling itself, so that a
 * document nested thousands of levels deep cannot bring the editor down.
 */
export function uploadsIn(data: any, site: SiteId): string[] {
  const form = site === 'hek' ? HEK_UPLOAD : UPLOAD_PATH;
  const found = new Set<string>();
  const todo: any[] = [data];
  while (todo.length) {
    const v = todo.pop();
    if (typeof v === 'string') {
      if (form.test(v)) found.add(storePath(v));
    } else if (v && typeof v === 'object') {
      for (const child of Array.isArray(v) ? v : Object.values(v)) todo.push(child);
    }
  }
  return [...found].sort();
}

/** True when a value is nested more deeply than any real document is (checked without recursion, for the same reason). */
export function tooDeep(value: any, limit = 200): boolean {
  const todo: { v: any; depth: number }[] = [{ v: value, depth: 1 }];
  while (todo.length) {
    const { v, depth } = todo.pop()!;
    if (!v || typeof v !== 'object') continue;
    if (depth > limit) return true;
    for (const child of Array.isArray(v) ? v : Object.values(v)) {
      if (child && typeof child === 'object') todo.push({ v: child, depth: depth + 1 });
    }
  }
  return false;
}

/** Makes sure every editor-uploaded picture mentioned in a document can be shown. */
export async function resolveMedia(backend: Backend, site: SiteId, data: any): Promise<void> {
  const pending = pendingMedia();
  await Promise.all(
    uploadsIn(data, site)
      .filter((p) => !pending[p])
      .map(async (p) => {
        const url = await backend.imageUrl(site, p).catch(() => null);
        if (url) pending[p] = url;
      }),
  );
}

/**
 * The uploaded pictures a waiting change would bring with it, for the person
 * approving it: `fresh` are in this site's store and not yet on the website
 * (each comes with an address it can be shown from), `missing` are in neither,
 * so nobody can see them. A picture that cannot be looked up counts as missing.
 */
export async function checkUploads(backend: Backend, site: SiteId, data: any, onWebsite: MediaEntry[]): Promise<{ missing: string[]; fresh: { path: string; url: string }[] }> {
  const published = new Set(onWebsite.map((m) => storePath(m.path)));
  const missing: string[] = [];
  const fresh: { path: string; url: string }[] = [];
  await Promise.all(
    uploadsIn(data, site).map(async (path) => {
      if (published.has(path)) return;
      const url = await backend.imageUrl(site, path).catch(() => null);
      if (url) fresh.push({ path, url });
      else missing.push(path);
    }),
  );
  return { missing: missing.sort(), fresh: fresh.sort((a, b) => (a.path < b.path ? -1 : 1)) };
}

/** The address to show a picture from, inside the editor. */
export function imageSrc(path?: string | null): string | undefined {
  if (!path) return undefined;
  return asset(path);
}

const MAX_EDGE = 2400;
const MAX_BYTES = 900_000;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
export const IMAGE_ACCEPT = ACCEPTED.join(',');

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Turns a chosen file into a web-sized picture. The file is decoded and drawn
 * afresh, so nothing but pixels survives: no hidden data, no location tags, and
 * a file that is not really a picture simply fails here.
 */
export async function prepareImage(file: File): Promise<{ bytes: Uint8Array; type: 'image/webp' | 'image/jpeg'; width: number; height: number; name: string }> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Choose a JPG, PNG, WebP, GIF or AVIF picture.');
  if (file.size > 40_000_000) throw new Error('That picture is over 40 MB. Choose a smaller one.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('That file could not be read as a picture.');
  }
  let scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 8; attempt++) {
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot prepare pictures.');
    ctx.drawImage(bitmap, 0, 0, width, height);
    const quality = attempt < 3 ? 0.86 - attempt * 0.08 : 0.7;
    let blob = await canvasBlob(canvas, 'image/webp', quality);
    if (!blob || blob.type !== 'image/webp') {
      // browsers that cannot write WebP: flatten onto white and write a JPEG
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      blob = await canvasBlob(canvas, 'image/jpeg', quality);
    }
    if (!blob) throw new Error('This browser cannot prepare pictures.');
    if (blob.size <= MAX_BYTES) {
      bitmap.close();
      return {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        type: blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
        width,
        height,
        name: file.name,
      };
    }
    if (attempt >= 2) scale *= 0.8;
  }
  bitmap.close();
  throw new Error('That picture is too detailed to shrink to a web size. Try a smaller one.');
}

/* ------------------------------------------------------------------- misc */

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

export function timeAgo(ms?: number): string {
  if (!ms) return '';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Re-renders when the value settles, so the preview is not rebuilt on every keystroke. */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return settled;
}

export const docIdFor = (kind: Kind, slug: string) => (kind === 'page' || kind === 'story' ? `${kind}.${slug}` : `settings.${slug}`);
export const slugOf = (id: string) => id.slice(id.indexOf('.') + 1);

/**
 * The document list with newly read records folded in. A record is only ever
 * replaced by a newer one, so a slow re-read that started before the person's
 * own save cannot put the older state back. Returns the same object when
 * nothing changed.
 */
export function mergeMetas(now: Record<string, DocMeta>, read: DocMeta[]): Record<string, DocMeta> {
  let next = now;
  for (const d of read) {
    const have = now[d.id];
    if (have && have.rev >= d.rev) continue;
    if (next === now) next = { ...now };
    next[d.id] = d;
  }
  return next;
}

/**
 * Tells `tell` that a person is working in this window: on real clicks, key
 * presses and wheel turns (not ones a script made up), and at most once every
 * `everyMs`. Used by the page frame, whose input the editor's own window
 * never sees. Returns a function that stops listening.
 */
export function reportActivity(target: Pick<Window, 'addEventListener' | 'removeEventListener'>, tell: () => void, everyMs = 5000): () => void {
  let last = 0;
  const seen = (e: Event) => {
    if (!e.isTrusted) return;
    const now = Date.now();
    if (now - last < everyMs) return;
    last = now;
    tell();
  };
  const events = ['pointerdown', 'keydown', 'wheel'];
  events.forEach((name) => target.addEventListener(name, seen, { passive: true, capture: true }));
  return () => events.forEach((name) => target.removeEventListener(name, seen, { capture: true }));
}

/**
 * Where a link takes the editor, from a page of either site: a page or story,
 * the homepage, one of the site's listing pages, or a Humrahe Khair page.
 * Relative links stay on the site they are on. Null for anywhere else.
 */
export function destination(href: string | null, from: SiteId = 'zh'): { site: SiteId; docId: string; view?: string } | null {
  if (!href) return null;
  const h = href.trim();
  if (!h || h.startsWith('#')) return null;
  const hek = /^https?:[/][/]humrahekhair[.]zahrahasanaat[.]org(?:[/](?:([a-z0-9-]+)[.]html)?)?(?:[?#].*)?$/i.exec(h);
  if (hek) return { site: 'hek', docId: hek[1] && hek[1].toLowerCase() === 'atlas' ? 'page.atlas' : 'page.index' };
  const local = h.replace(/^https?:[/][/](www[.])?zahrahasanaat[.]org(?=[/?#]|$)/i, '').replace(/^https?:[/][/]hmohyud[.]github[.]io[/]zahrahasanaatconsolidation(?=[/?#]|$)/i, '');
  const site: SiteId = local !== h ? 'zh' : from;
  if (/^[a-z][a-z0-9+.-]*:/i.test(local) || local.startsWith('//')) return null; // another website, mail, phone
  if (local === '' || local === '/' || local === './') return site === 'zh' ? { site, docId: 'settings.home' } : { site, docId: 'page.index' };
  const m = /^(?:[.]?[/])?([a-z0-9-]+)[.]html(?:[?#].*)?$/.exec(local);
  if (!m) return null;
  const slug = m[1];
  if (site === 'hek') return slug === 'index' || slug === 'atlas' ? { site, docId: `page.${slug}` } : null;
  if (slug === 'index') return { site, docId: 'settings.home' };
  if (slug === 'stories' || slug === 'sitemap' || slug === 'search') return { site, docId: 'settings.site', view: slug };
  if (slug === '404') return { site, docId: 'settings.site', view: 'notfound' };
  return { site, docId: slug.startsWith('story-') ? `story.${slug}` : `page.${slug}` };
}

/** Ctrl+Z (Cmd+Z on a Mac) is undo; Ctrl+Shift+Z and Ctrl+Y are redo. Anything else is not a history key. */
export function historyKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = String(e.key || '').toLowerCase();
  if (k === 'y') return 'redo';
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  return null;
}
