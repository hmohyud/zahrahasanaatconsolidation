/**
 * Changes not yet sent for approval are kept in this browser, per person and
 * document, until they are sent or thrown away. Moving between pages, closing
 * the tab or being signed out loses nothing, and nothing reaches the database
 * before it is sent. (Drafts that earlier versions of the editor saved to the
 * database still open, and can still be thrown away.)
 */
import type { SiteId } from '../backend/types';

const PREFIX = 'zh-cms-unsent|';

/** What was changed, and which version of the document's record it was changed from. */
export type Unsent = { data: any; from: number; at: number };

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
export function keepUnsent(who: string, site: SiteId, id: string, data: any, from: number): boolean {
  const s = store();
  if (!s || !who) return false;
  try {
    s.setItem(keyOf(who, site, id), JSON.stringify({ data, from, at: Date.now() }));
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

/** The documents of one site that this person has unsent changes to. */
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
