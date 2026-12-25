/**
 * Changes not yet published are kept in this browser, per person and
 * document, until they are published or thrown away. Moving between pages,
 * closing the tab or being signed out loses nothing, and nothing reaches the
 * database before it is published. (For drafts that earlier versions of the
 * editor saved to the database, see LeftBehind.tsx.)
 */
import type { SiteId } from '../backend/types';

const PREFIX = 'zh-cms-unsent|';

/**
 * What was changed, and what it was changed from: which version of the
 * document's record, and which of its file in the repository (`changed` in
 * the list of pages; changes kept by an earlier editor do not say). And
 * whether it began as a draft left in the database.
 */
export type Unsent = { data: any; from: number; file?: number; at: number; draft?: boolean };
/** In place of that version, when the file in the repository is no longer the one they were made from. */
export const OLD_FILE = -1;

const keyOf = (who: string, site: SiteId, id: string) => `${PREFIX}${who}|${site}|${id}`;

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // storage switched off
  }
}

export function readUnsent(who: string, site: SiteId, id: string): Unsent | null {
  const s = store();
  if (!s || !who) return null;
  try {
    const raw = s.getItem(keyOf(who, site, id));
    if (!raw) return null;
    const u = JSON.parse(raw);
    return u && typeof u === 'object' && u.data && typeof u.data === 'object' && !Array.isArray(u.data) && Number.isInteger(u.from) ? (u as Unsent) : null;
  } catch {
    return null;
  }
}

/** False when the changes could not be kept (storage full or switched off), so the person can be told. */
export function keepUnsent(who: string, site: SiteId, id: string, data: any, from: number, draft = false, file?: number): boolean {
  const s = store();
  if (!s || !who) return false;
  try {
    s.setItem(keyOf(who, site, id), JSON.stringify({ data, from, file, at: Date.now(), ...(draft ? { draft } : {}) }));
    return true;
  } catch {
    return false;
  }
}

export function dropUnsent(who: string, site: SiteId, id: string): void {
  const s = store();
  if (!s || !who) return;
  try {
    s.removeItem(keyOf(who, site, id));
  } catch {
    /* nothing was kept */
  }
}

/** The documents of one site that this person has unpublished changes to. */
export function unsentIds(who: string, site: SiteId): string[] {
  const s = store();
  if (!s || !who) return [];
  const start = `${PREFIX}${who}|${site}|`;
  const out: string[] = [];
  try {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(start)) out.push(k.slice(start.length));
    }
  } catch {
    /* none readable */
  }
  return out;
}
