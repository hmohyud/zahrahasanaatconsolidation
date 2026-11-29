/**
 * Editing for the Humrahe Khair pages, which are hand-written HTML. The page
 * itself is shown (a working copy, at the page frame's separate address) and
 * the editor types straight onto it. What is stored is a list of changes as
 * plain data, never HTML; the publish step applies them to a copy of the page.
 *
 * Three rules hold this screen together:
 *   - While a change is waiting for approval the page is locked for everyone.
 *     What an approver is shown, on the page and in "What would change", is
 *     built from the stored request and nothing else, and after an approval
 *     or a send-back the screen is loaded again from what is stored.
 *   - Every change belongs to a known piece of the page and is stored with
 *     the fingerprint of the copy of the page it was made on. A request made
 *     on another copy, or holding anything the page cannot show exactly as it
 *     is stored, cannot be approved from here.
 *   - The page frame is listened to only for what a person does on the page:
 *     which piece was clicked, and what was typed into a piece of text.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Backend, ConflictError, DocMeta, SiteId } from '../backend/types';
import { describeDoc, setHekPage } from '../shared/describe.mjs';
import { HEK_BASE, HEK_KEY } from '../shared/schema.mjs';
import { urlProblem } from '../shared/urls.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { History, OpenHow, Recovery, ReviewBar, STEP_PAUSE_MS, sentenceEnds } from './DocEditor';
import { DesktopIcon, PhoneIcon, RedoIcon, UndoIcon } from './icons';
import { dropUnsent, keepUnsent, readUnsent } from './local';
import { Dialog, FieldForm, useCms } from './FieldForm';
import { BaselineEntry, IMAGE_ACCEPT, MediaEntry, destination, historyKey, loadBaseline, prepareImage, previewOrigin, timeAgo, tooDeep } from './util';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const FILES: Record<string, string> = { 'page.index': 'index.html', 'page.atlas': 'atlas.html' };
const UPLOADED = /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;
const toStorePath = (p: string) => p.replace(/^images[/]cms[/]/, 'assets/uploads/cms/');
const toHekPath = (p: string) => p.replace(/^[/]?assets[/]uploads[/]cms[/]/, 'images/cms/');

/** A set of changes as it is stored. `base` is the fingerprint of the copy of the page they were made on. */
export type Changes = { text?: Record<string, any[]>; links?: Record<string, string>; images?: Record<string, { src?: string; alt?: string }>; base?: string };
/** One editable piece of the page as it is written: what it says, and for a link or picture where it points. */
export type Piece = { key: string; kind: 'text' | 'link' | 'img'; label: string; was?: string };
/** The page the editor has a copy of (made by cms/hek/export.mjs, served from the editor's own address). */
export type Page = { base: string; pieces: Piece[] };
/** What the page frame reports once it has put the stored changes on the page. */
export type Shown = { base: string; missing: string[]; refused: string[] };
type Selected = null | { kind: 'link' | 'img'; key: string };

// the three lists a set of changes is made of: text by piece, where links go, and pictures
const GROUPS = ['text', 'links', 'images'] as const;
const groupOf = (c: any, name: string): Record<string, any> => (c && c[name] && typeof c[name] === 'object' && !Array.isArray(c[name]) ? c[name] : {});

/** How many changes a set holds. */
export const count = (c: any): number => GROUPS.reduce((n, g) => n + Object.keys(groupOf(c, g)).length, 0);

/** The three lists of changes and nothing else: not the fingerprint, and nothing unknown. */
export function onlyChanges(data: any): Changes {
  const out: any = {};
  for (const g of GROUPS) if (Object.keys(groupOf(data, g)).length) out[g] = groupOf(data, g);
  return out;
}

function withEntry<T>(group: Record<string, T> | undefined, key: string, value: T | undefined): Record<string, T> | undefined {
  const next = { ...(group || {}) };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length ? next : undefined;
}

/** The changes with the named ones taken out (or, with `keep`, only the named ones). */
export function without(changes: Changes, keys: string[], keep = false): Changes {
  const out: any = {};
  for (const g of GROUPS) {
    const kept = Object.entries(groupOf(changes, g)).filter(([k]) => keys.includes(k) === keep);
    if (kept.length) out[g] = Object.fromEntries(kept);
  }
  return out;
}

/** The list of a page's pieces as the editor's build wrote it, checked before it is relied on; null when it cannot be. */
export function readPage(raw: any): Page | null {
  if (!raw || typeof raw !== 'object' || typeof raw.base !== 'string' || !HEK_BASE.test(raw.base) || !Array.isArray(raw.pieces)) return null;
  const pieces: Piece[] = [];
  for (const p of raw.pieces) {
    if (!p || typeof p.key !== 'string' || !HEK_KEY.test(p.key) || !['text', 'link', 'img'].includes(p.kind) || p.key[0] !== p.kind[0]) return null;
    pieces.push({ key: p.key, kind: p.kind, label: typeof p.label === 'string' ? p.label : '', ...(typeof p.was === 'string' ? { was: p.was } : {}) });
  }
  return { base: raw.base, pieces };
}

const indexes = new WeakMap<Page, Map<string, Piece>>();
/** The piece of the page a change of this kind and key belongs to, if the page has one. */
export function pieceOf(page: Page, kind: string, key: unknown): Piece | undefined {
  let index = indexes.get(page);
  if (!index) {
    index = new Map(page.pieces.map((p) => [`${p.kind} ${p.key}`, p]));
    indexes.set(page, index);
  }
  return typeof key === 'string' ? index.get(`${kind} ${key}`) : undefined;
}

/** Everything wrong with a stored set of changes, in plain words; an empty list means it is sound. */
export function storedProblems(data: any): string[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['What is stored for this page is not a set of changes'];
  if (tooDeep(data)) return ['What is stored for this page is damaged (it is nested too deeply to be real)'];
  // the same allow-list as everywhere else: the changes, and the form of the fingerprint
  try {
    return validateDoc('hek', data);
  } catch {
    return ['The page: is damaged'];
  }
}

/** What is stored when a draft is saved or a request is made: the changes, and the copy of the page they were made on. */
export function toStore(changes: Changes, page: Page): Changes {
  return { ...onlyChanges(changes), base: page.base };
}

/** The changes the page does not show exactly as they are stored. */
export const notShown = (shown: Shown | null): string[] => (shown ? [...shown.missing, ...shown.refused] : []);

const OUT_OF_STEP = "The editor's copy of this page was not made together with the editor itself, so the two do not match. Build and deploy the editor again (npm run cms:build).";

/** Why a set of changes cannot be sent for approval yet, in plain words; empty when it can. */
export function sendProblems(content: any, page: Page, shown: Shown | null): string[] {
  const found = storedProblems(content);
  if (!shown) found.push('The page has not finished loading. Wait a moment and try again.');
  else if (shown.base !== page.base) found.push(OUT_OF_STEP);
  const hidden = notShown(shown).length;
  if (hidden) found.push(`${hidden === 1 ? 'One of the changes is' : `${hidden} of the changes are`} not shown on the page, so nobody could check ${hidden === 1 ? 'it' : 'them'} there. Change ${hidden === 1 ? 'it' : 'them'} or take ${hidden === 1 ? 'it' : 'them'} out (see the note beside the page), then send it again.`);
  return found;
}

/**
 * Why a waiting request must not be approved from this screen, or '' when it
 * may be. `pending` is the request exactly as it is stored; `shown` is what
 * the page frame reported after putting that same request on the page.
 */
export function approvalProblem(pending: any, page: Page, shown: Shown | null): string {
  const found = storedProblems(pending);
  if (found.length) return `The request does not pass the editor's checks (${found.slice(0, 3).join('; ')}). It cannot be approved as it is. Send it back so that it can be corrected.`;
  if (!shown) return 'The page has not finished loading, so the request cannot have been checked on it yet. Wait a moment and try again.';
  if (shown.base !== page.base) return OUT_OF_STEP;
  if (count(pending) && pending.base !== page.base) {
    return 'This request was made on an earlier copy of the page: the page has been edited by hand since. The website would leave it out, and it may no longer sit where it was meant to. It cannot be approved as it is. Send it back; it then has to be checked on the page as it is now and sent for approval again.';
  }
  const hidden = notShown(shown).length;
  if (hidden) {
    return `${hidden === 1 ? 'One of the changes in this request is' : `${hidden} of the changes in this request are`} not shown on the page (see the note beside the page), so ${hidden === 1 ? 'it' : 'they'} cannot be checked here. It cannot be approved as it is. Send it back.`;
  }
  return '';
}

/**
 * Where "What would change" gets its two sides. Both are read from storage
 * every time: the request exactly as an approval would publish it, and what
 * the website has now. Nothing on the screen is passed in, so nothing typed
 * or clicked there can ever show up in (or drop out of) the comparison.
 */
export function reviewSources(backend: Pick<Backend, 'loadContent'>, site: SiteId, id: string, publishedRev: number) {
  return {
    loadWaiting: () => backend.loadContent(site, id, 'pending'),
    loadCurrent: async () => {
      if (publishedRev <= 0) return {}; // the page as written, with no changes from the editor
      const published = await backend.loadContent(site, id, 'published');
      // a version that exists but cannot be loaded is a failure, not "nothing there"
      if (!published) throw new Error('The version on the website could not be loaded.');
      return published;
    },
  };
}

export type FrameSays =
  | { type: 'ready' }
  | { type: 'active' }
  | { type: 'applied'; shown: Shown }
  | { type: 'shown'; key: string; how: 'ok' | 'missing' | 'refused' }
  | { type: 'text'; key: string; nodes: any[] | undefined }
  | { type: 'select'; kind: 'link' | 'img' | null; key: string }
  | { type: 'undo' }
  | { type: 'redo' };

/**
 * What a message from the page frame may do. Only the messages the editing
 * script sends (cms/hek/frame.js) are taken, each in its exact shape, and a
 * change only for a piece this page really has: a made-up label can never
 * steer an edit onto another button. While the page is locked no edit is
 * taken at all. Anything else is dropped (null).
 */
export function fromFrame(m: any, page: Page, locked: boolean): FrameSays | null {
  if (!m || typeof m !== 'object' || m.source !== 'hek-frame') return null;
  const keys = (list: any): string[] => (Array.isArray(list) ? [...new Set(list.filter((k: any) => typeof k === 'string' && HEK_KEY.test(k)) as string[])].slice(0, 3000) : []);
  if (m.type === 'ready' || m.type === 'active' || m.type === 'undo' || m.type === 'redo') return { type: m.type };
  if (m.type === 'applied') return { type: 'applied', shown: { base: typeof m.base === 'string' && HEK_BASE.test(m.base) ? m.base : '', missing: keys(m.missing), refused: keys(m.refused) } };
  if (m.type === 'shown') return typeof m.key === 'string' && HEK_KEY.test(m.key) && ['ok', 'missing', 'refused'].includes(m.how) ? { type: 'shown', key: m.key, how: m.how } : null;
  if (m.type === 'text') {
    if (locked || !pieceOf(page, 'text', m.key) || typeof m.changed !== 'boolean') return null;
    if (!m.changed) return { type: 'text', key: m.key, nodes: undefined };
    if (!Array.isArray(m.nodes) || tooDeep(m.nodes, 40)) return null;
    try {
      // kept as plain data, whatever kind of object the message carried
      return { type: 'text', key: m.key, nodes: JSON.parse(JSON.stringify(m.nodes)) };
    } catch {
      return null;
    }
  }
  if (m.type === 'select') {
    return (m.kind === 'link' || m.kind === 'img') && pieceOf(page, m.kind, m.key) ? { type: 'select', kind: m.kind, key: m.key } : { type: 'select', kind: null, key: '' };
  }
  return null;
}

function PicturePicker({ onPick, onClose }: { onPick: (path: string, url?: string) => void; onClose: () => void }) {
  const { backend, site } = useCms();
  const [list, setList] = useState<MediaEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    fetch(`${BASE}/cms-data/hek/media.json`)
      .then((r) => r.json())
      .then(setList, () => setList([]));
  }, []);
  async function upload(file?: File | null) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const result = await backend.uploadImage(site, await prepareImage(file));
      onPick(toHekPath(result.path), result.url);
    } catch (e: any) {
      setError(e?.message || 'The picture could not be uploaded.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Choose a picture" onClose={onClose} wide>
      <div className="cms-drop">
        <input ref={input} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => upload(e.target.files && e.target.files[0])} />
        <button type="button" className="cms-btn cms-btn--primary" disabled={busy} onClick={() => input.current && input.current.click()}>
          {busy ? 'Uploading…' : 'Upload a new picture'}
        </button>
        <span className="cms-hint">It is resized for the web automatically.</span>
      </div>
      {error && <p className="cms-error">{error}</p>}
      <div className="cms-media-grid">
        {list.map((m) => (
          <button type="button" key={m.path} className="cms-media-item" title={m.path} onClick={() => onPick(m.path)}>
            <img src={`${BASE}/cms-data/hek/site/${m.path}`} alt="" loading="lazy" />
            <span>{m.path.split('/').pop()}</span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

export default function HekEditor({
  entry,
  meta,
  onSaved,
  onOpen,
  onDirty,
  onStale,
  onReopen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  onSaved: (meta: DocMeta) => void;
  /** Goes to another page (from a link's "Go to this page"). */
  onOpen?: (docId: string, how?: OpenHow) => void;
  /** Told whether there are unsaved changes, with a way to save them as a draft (true when that worked). */
  onDirty?: (dirty: boolean, saveDraft?: () => Promise<boolean>) => void;
  /** Told when a change was refused because someone else changed the page first. */
  onStale?: () => void;
  /** Opens this page afresh, from its newest record. */
  onReopen?: () => void;
}) {
  const { backend, site, me, solo, barSlot } = useCms();
  // the page at the width of a computer, or of a phone
  const [phone, setPhone] = useState(false);
  const origin = useMemo(() => previewOrigin(), []);
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<Page | null>(null);
  const pageRef = useRef<Page | null>(null);
  const [changes, setChanges] = useState<Changes | null>(null);
  const changesRef = useRef<Changes>({});
  // what was loaded from storage, exactly as stored (while a request waits: the request an approver is
  // deciding on), and which request of the page's record it was loaded for (0 = not a request)
  const stored = useRef<any>({});
  const storedFor = useRef(0);
  const [storedBase, setStoredBase] = useState('');
  const media = useRef<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);
  shownRef.current = shown;
  const [selected, setSelected] = useState<Selected>(null);
  // an address being typed that is not usable yet: shown in its field, never stored
  const [typed, setTyped] = useState<{ key: string; href: string } | null>(null);
  // the change the selected link had when it was clicked (none = as written), to go back to while what is typed is not usable
  const linkBefore = useRef<{ key: string; href: string | undefined } | null>(null);
  const [state, setState] = useState<DocMeta | null>(meta);
  const stateRef = useRef<DocMeta | null>(meta);
  const [rev, setRev] = useState(meta ? meta.rev : 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [picking, setPicking] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  // every change made here is counted, so an action can tell whether anything was changed while it was on its way
  const edits = useRef(0);
  // the version of the record that the changes kept on this computer were made from
  const fromRev = useRef(meta ? meta.rev : 0);
  // the changes as stored, without this computer's: getting back to them means there are no changes
  const onSite = useRef('');
  // every change on screen is kept on this computer (false for the moment between a change and keeping it)
  const [saved, setSaved] = useState(false);
  // Undo and redo, in steps (see STEP_PAUSE_MS): each step is the set of changes as it was before it
  const past = useRef<Changes[]>([]);
  const future = useRef<Changes[]>([]);
  const step = useRef<{ where: string; at: number; ends: number; done: boolean } | null>(null);
  const [steps, setSteps] = useState({ back: 0, forward: 0 });
  const historyNow = useRef<{ undo: () => void; redo: () => void }>({ undo: () => undefined, redo: () => undefined });
  const file = FILES[entry.id];
  const waiting = !!(state && state.pendingRev > 0);
  // while a request, an approval or a discard is on its way nothing is taken either (saving a draft does not stop the typing)
  const frozen = !!busy && busy !== 'save';
  const waitingRef = useRef(false);
  waitingRef.current = waiting;
  const lockedRef = useRef(false);
  lockedRef.current = waiting || frozen;

  const post = useCallback(
    (msg: any) => {
      if (origin && frame.current && frame.current.contentWindow) frame.current.contentWindow.postMessage({ source: 'hek-editor', ...msg }, origin);
    },
    [origin],
  );

  /** Puts a stored set of changes on the screen: the page starts again as written, then shows exactly these. */
  const load = useCallback(
    async (data: any) => {
      const found: Record<string, string> = {};
      await Promise.all(
        Object.values(groupOf(data, 'images'))
          .map((im: any) => (im && typeof im.src === 'string' ? im.src : ''))
          .filter((src) => UPLOADED.test(src))
          .map(async (src) => {
            const url = await backend.imageUrl(site, toStorePath(src)).catch(() => null);
            if (url) found[src] = url;
          }),
      );
      media.current = { ...media.current, ...found };
      stored.current = data;
      changesRef.current = onlyChanges(data);
      setChanges(changesRef.current);
      setStoredBase(typeof data.base === 'string' ? data.base : '');
      setSelected(null);
      setTyped(null);
      setShown(null);
      setReady(false);
      setFrameKey((k) => k + 1);
    },
    [backend, site],
  );

  /** What to show: a waiting request first, then unpublished changes, then what is published, then the page as written. */
  const open = useCallback(
    async (m: DocMeta | null) => {
      const read = async (which: 'draft' | 'published' | 'pending') => {
        try {
          return await backend.loadContent(site, entry.id, which);
        } catch (e: any) {
          const what = which === 'pending' ? 'waiting request' : which === 'draft' ? 'draft' : 'published version';
          throw new Error(`The ${what} could not be read (${String((e && e.message) || e).slice(0, 120)}).`);
        }
      };
      // the page as the editor was built with it: every piece a change may belong to, and the page's fingerprint
      let built: Page | null = pageRef.current;
      if (!built) {
        built = readPage(await loadBaseline(site, entry.id).catch(() => null));
        if (!built) throw new Error("The editor's own list of this page's pieces could not be loaded. Check your connection and try again; if it stays like this, build and deploy the editor again (npm run cms:build).");
        pageRef.current = built;
        setPage(built);
      }
      let d: any = null;
      let what = '';
      const asked = !!(m && m.pendingRev > 0 && m.pendingAction === 'publish');
      if (asked) {
        d = await read('pending');
        // the bar above the page says "asked to publish these changes": nothing else may ever be shown under it
        if (!d) throw new Error('The waiting request could not be loaded.');
        what = 'request';
      }
      if (!d && m && m.hasDraft) {
        d = await read('draft');
        if (d) what = 'draft';
      }
      if (!d && m && m.publishedRev > 0) {
        d = await read('published');
        // not opened as "no changes": saving from there would quietly drop everything that is published
        if (!d) throw new Error('The changes the website has for this page could not be loaded, so it is not opened: starting from none here could replace them all.');
        what = 'published';
      }
      if (!d) d = {};
      // changes not sent yet are kept on this computer and shown in place of what is stored (never over a waiting request)
      let local = false;
      fromRev.current = m ? m.rev : 0;
      const storedVersion = d;
      past.current = [];
      future.current = [];
      step.current = null;
      setSteps({ back: 0, forward: 0 });
      if (!asked) {
        const u = readUnsent(me, site, entry.id);
        if (u && !tooDeep(u.data)) {
          d = u.data;
          local = true;
          fromRev.current = u.from;
        } else if (u) dropUnsent(me, site, entry.id);
      }
      const found = storedProblems(d);
      // A request passed the full check when it was sent, so one that fails now did not come from the editor
      // and is not drawn. A draft may be unfinished: it only has to be a set of changes of a sane shape.
      if (asked && found.length) throw new Error(`The waiting request does not pass the editor's checks, so it is not shown (${found.slice(0, 3).join('; ')}).`);
      if (!d || typeof d !== 'object' || Array.isArray(d) || tooDeep(d)) throw new Error('What is stored for this page is damaged.');
      // written out only once known to be sound: changes nested without end cannot even be written out
      onSite.current = storedVersion && typeof storedVersion === 'object' && !tooDeep(storedVersion) ? JSON.stringify(onlyChanges(storedVersion)) : '';
      storedFor.current = 0; // nothing can be approved while the screen is between two versions
      await load(d);
      storedFor.current = asked && m ? m.pendingRev : 0;
      setLoadError('');
      const waitingNow = !!(m && m.pendingRev > 0);
      // made on an earlier copy of the page: shown on the page as it is now, and it has to be sent again
      const moved = count(d) > 0 && d.base !== built.base && !waitingNow;
      setDirty(moved || local);
      setSaved(local);
      if (moved) {
        edits.current += 1;
        setNotice(
          `The page has been edited by hand since these changes were made. They are shown here on the page as it is now: check that each one is still in the right place, then send them for approval again.${what === 'published' ? ' Until that is done the website leaves them out.' : ''}`,
        );
      }
    },
    [backend, site, me, entry.id, load],
  );
  /**
   * Loads the page again after its record changed, from what is stored. Nothing
   * can be edited or sent while that is under way, so nothing is typed onto a
   * version that is about to be replaced. If it fails, the recovery view takes over.
   */
  const reload = async (m: DocMeta | null) => {
    setBusy('load');
    try {
      await open(m);
    } catch (e: any) {
      setLoadError(e?.message || 'This page could not be opened.');
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    let cancelled = false;
    open(meta).catch((e: any) => {
      if (!cancelled) setLoadError(e?.message || 'This page could not be opened.');
    });
    return () => {
      cancelled = true;
    };
    // a page is loaded once, when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, entry.id]);

  // "What would change" and History name each change by the piece of this page it is attached to
  useEffect(() => {
    setHekPage(page);
    return () => setHekPage(null);
  }, [page]);

  // Changes are kept on this computer as they are made (a moment after the last one), and at once when the
  // page is closed or the tab is hidden, so nothing is lost by moving away and nobody is asked first.
  const keepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyNow = useRef(false);
  dirtyNow.current = dirty;
  const keepNow = useCallback((): boolean => {
    if (keepTimer.current) {
      clearTimeout(keepTimer.current);
      keepTimer.current = null;
    }
    const built = pageRef.current;
    if (!dirtyNow.current || !built) return true;
    const ok = keepUnsent(me, site, entry.id, toStore(changesRef.current, built), fromRev.current);
    if (ok) setSaved(true);
    else setErrors(['Your changes could not be kept on this computer (its storage is full or switched off). Send them for approval before you leave this page.']);
    return ok;
  }, [me, site, entry.id]);
  const keepSoon = useCallback(() => {
    if (keepTimer.current) clearTimeout(keepTimer.current);
    keepTimer.current = setTimeout(keepNow, 400);
  }, [keepNow]);
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') keepNow();
    };
    window.addEventListener('pagehide', keepNow);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', keepNow);
      document.removeEventListener('visibilitychange', hidden);
      keepNow(); // closed, for another page: its changes are kept too
    };
  }, [keepNow]);
  /** Forgets the changes kept on this computer: they were sent, or thrown away. */
  const forget = useCallback(() => {
    if (keepTimer.current) clearTimeout(keepTimer.current);
    keepTimer.current = null;
    dirtyNow.current = false;
    dropUnsent(me, site, entry.id);
  }, [me, site, entry.id]);

  // Ctrl+Z and Ctrl+Y (Cmd on a Mac) in the editor's own window. A box of the editor's own keeps its own undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const which = historyKey(e);
      if (!which) return;
      const t = e.target as Element | null;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      historyNow.current[which]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Puts a set of changes in place, and keeps it on this computer unless it is just what is stored. */
  const put = useCallback(
    (next: Changes) => {
      edits.current += 1;
      changesRef.current = next;
      const same = JSON.stringify(next) === onSite.current;
      dirtyNow.current = !same;
      setChanges(next);
      setDirty(!same);
      setSaved(false);
      setNotice('');
      if (same) forget();
      else keepSoon();
    },
    [keepSoon, forget],
  );

  const update = useCallback(
    (next: Changes, where = 'panel') => {
      if (lockedRef.current) return; // nothing is edited while a change waits for approval
      const now = Date.now();
      const s = step.current;
      const ends = sentenceEnds(next);
      if (!s || s.done || s.where !== where || now - s.at > STEP_PAUSE_MS) {
        past.current = [...past.current.slice(-99), changesRef.current];
        step.current = { where, at: now, ends, done: false };
      } else {
        s.at = now;
        if (ends > s.ends) s.done = true; // a sentence has just been finished: what comes next is a new step
        s.ends = ends;
      }
      future.current = [];
      setSteps({ back: past.current.length, forward: 0 });
      put(next);
    },
    [put],
  );

  /** Notes whether the page now shows the stored value of one change. */
  const noteShown = useCallback((key: string, how: 'ok' | 'missing' | 'refused') => {
    setShown((s) => {
      if (!s) return s;
      const missing = s.missing.filter((k) => k !== key);
      const refused = s.refused.filter((k) => k !== key);
      if (how === 'missing') missing.push(key);
      if (how === 'refused') refused.push(key);
      return { ...s, missing, refused };
    });
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!origin || e.origin !== origin || !frame.current || e.source !== frame.current.contentWindow) return;
      const built = pageRef.current;
      const says = built ? fromFrame(e.data, built, lockedRef.current) : null;
      if (!says || !built) return;
      // Work on the page counts as activity: clicks and key presses inside the frame never reach this
      // window. ("ready" and "applied" do not count: they are sent when the page loads, with nobody there.)
      if (says.type !== 'ready' && says.type !== 'applied') window.dispatchEvent(new Event('cms-activity'));
      if (says.type === 'ready') {
        setReady(true);
        // the page is told to show exactly what is stored (or, while editing, what has been changed since), and whether it is locked
        post({ type: 'init', changes: changesRef.current, media: media.current, locked: waitingRef.current });
      } else if (says.type === 'applied') {
        if (says.shown.base !== built.base) {
          // the page on screen is not the copy the editor's list describes: nothing is edited or approved on it
          pageRef.current = null; // "Try again" reads the list afresh
          setLoadError(OUT_OF_STEP);
        }
        setShown(says.shown);
      } else if (says.type === 'shown') {
        noteShown(says.key, says.how);
      } else if (says.type === 'text') {
        const c = changesRef.current;
        update({ ...c, text: withEntry(c.text, says.key, says.nodes) }, `text:${says.key}`);
        noteShown(says.key, 'ok'); // it was read from the page, so the page shows it
      } else if (says.type === 'undo' || says.type === 'redo') {
        historyNow.current[says.type]();
      } else if (says.type === 'select') {
        setSelected(says.kind ? { kind: says.kind, key: says.key } : null);
        setTyped(null);
        linkBefore.current = says.kind === 'link' ? { key: says.key, href: (changesRef.current.links || {})[says.key] } : null;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin, post, update, noteShown]);

  // The workspace is kept told (when it asks to be), so that it knows about unsent changes and an idle
  // sign-out keeps them first.
  const saveNow = useRef<() => Promise<boolean>>(async () => false);
  saveNow.current = async () => false; // until the page is open and drawn (set further down)
  useEffect(() => {
    if (onDirty) onDirty(dirty, () => saveNow.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);
  useEffect(
    () => () => {
      if (onDirty) onDirty(false);
    },
    // only when this page is closed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const ref = () => ({ id: entry.id, kind: 'hek' as const, title: entry.title });
  async function run(label: string, action: () => Promise<DocMeta>, done: string): Promise<DocMeta | null> {
    setBusy(label);
    setErrors([]);
    setNotice('');
    const before = edits.current;
    try {
      const next = await action();
      setRev(next.rev);
      setState(next);
      stateRef.current = next;
      // anything changed while this was on its way was not part of it, and is still unsaved
      setDirty(edits.current !== before);
      setNotice(done);
      onSaved(next);
      return next;
    } catch (e: any) {
      if (e instanceof ConflictError) {
        setErrors(['Someone else changed this page after you opened it. Your changes are kept: use "Reload, keeping my changes" above the page, check them, then send them again.']);
        if (onStale) onStale();
      } else {
        setErrors([e?.message || 'That did not work. Check your connection and try again.']);
      }
      return null;
    } finally {
      setBusy('');
    }
  }

  if (!origin) return <p className="cms-preview-note cms-pad">Editing these pages needs the preview address to be set up (see CMS-SETUP.md).</p>;
  if (!file) return <p className="cms-error cms-pad">This page cannot be edited here.</p>;
  if (loadError) {
    // one bad draft or request must never lock the page for everyone: sending back, discarding and History still work
    return (
      <Recovery
        entry={entry}
        meta={state}
        message={loadError}
        onSaved={(m) => {
          setRev(m.rev);
          setState(m);
          stateRef.current = m;
          onSaved(m);
        }}
        onStale={() => (onStale ? onStale() : undefined)}
        onReopen={() => (onReopen ? onReopen() : reload(stateRef.current))}
      />
    );
  }
  if (!changes || !page) return <p className="cms-hint cms-pad">Opening…</p>;

  saveNow.current = async () => keepNow();
  const publish = () => {
    // what is sent is the change set as it stands, with the copy of the page it was made on
    const sent = toStore(changesRef.current, page);
    const found = sendProblems(sent, page, shownRef.current);
    if (found.length) {
      setErrors(found);
      setNotice('');
      return;
    }
    // afterwards the screen shows the stored request itself, not what happened to be on it
    return run('publish', () => backend.request(site, ref(), 'publish', sent, rev), solo ? 'Sent. You can approve it yourself (testing mode).' : 'Sent for approval. It will be published as soon as another owner approves it.').then((m) => {
      if (!m) return;
      forget(); // what was kept here is now the request
      return reload(m);
    });
  };
  const approve = () => {
    // decided on the request as it is stored and as the page showed it: never on anything typed here
    const loaded = !!state && state.pendingRev > 0 && storedFor.current === state.pendingRev;
    const problem = loaded ? approvalProblem(stored.current, page, shownRef.current) : 'The request has not finished loading. Wait a moment and try again.';
    if (problem) {
      setErrors([problem]);
      setNotice('');
      return;
    }
    // then the screen is loaded again, so that it shows what was really published
    return run('approve', () => backend.approve(site, ref(), rev), 'Approved and published. It will be on the website after the next publish run.').then((m) => m && reload(m));
  };
  const sendBack = () => run('back', () => backend.sendBack(site, ref(), rev), 'It is a draft again and can be edited.').then((m) => m && reload(m));
  const discard = () => {
    if (!window.confirm('Throw away your changes to this page? The website keeps what it has now.')) return;
    forget();
    // a draft an earlier version of the editor saved to the database goes too
    if (state && state.hasDraft) return run('discard', () => backend.discardDraft(site, ref(), rev), 'Your changes were thrown away.').then((m) => m && reload(m));
    setNotice('Your changes were thrown away.');
    return reload(state);
  };
  /** Takes out every change the page does not show, and starts the page again from what is left. */
  const takeOut = async () => {
    if (lockedRef.current) return;
    const left = without(changesRef.current, notShown(shownRef.current));
    past.current = [...past.current.slice(-99), changesRef.current];
    future.current = [];
    step.current = null;
    setSteps({ back: past.current.length, forward: 0 });
    edits.current += 1;
    await load({ ...left, base: storedBase });
    dirtyNow.current = true;
    setDirty(true);
    setNotice('');
    keepSoon();
  };

  /** Goes one step back (or forward again): the page is drawn afresh with exactly that set of changes. */
  const travel = (from: React.MutableRefObject<Changes[]>, to: React.MutableRefObject<Changes[]>) => {
    if (!from.current.length || lockedRef.current || busy) return;
    const version = from.current[from.current.length - 1];
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, changesRef.current];
    step.current = null;
    setSteps({ back: past.current.length, forward: future.current.length });
    put(version);
    setSelected(null);
    setTyped(null);
    setShown(null);
    setReady(false);
    setFrameKey((k) => k + 1);
  };
  const undo = () => travel(past, future);
  const redo = () => travel(future, past);
  historyNow.current = { undo, redo };

  const locked = waiting || frozen;
  const piece = selected ? pieceOf(page, selected.kind, selected.key) : undefined;
  const linkNow = selected && selected.kind === 'link' ? (changes.links && changes.links[selected.key] !== undefined ? changes.links[selected.key] : (piece && piece.was) || '') : '';
  const linkShown = selected && typed && typed.key === selected.key ? typed.href : linkNow;
  const pictureNow = selected && selected.kind === 'img' ? (changes.images && changes.images[selected.key]) || {} : {};
  const hidden = notShown(shown);
  // the request on screen was made on an earlier copy of the page (it cannot be approved: see approvalProblem)
  const outdated = waiting && count(changes) > 0 && storedBase !== page.base;
  // the hidden changes in words, so that nothing is taken out (or sent back) unseen
  const hiddenLines: string[] = hidden.length ? describeDoc('hek', { ...without(changes, hidden, true), base: page.base }, page) : [];
  const status = waiting
    ? 'Waiting for approval'
    : dirty
      ? saved
        ? 'Saved on this computer · not sent yet'
        : 'Saving…'
      : state && state.hasDraft
        ? `Draft saved ${timeAgo(state.at)} · not sent yet`
        : 'Same as the website';
  const detail = !dirty && !waiting && state && state.publishedRev > 0 ? `Published ${timeAgo(state.publishedAt)}${state.publishedBy ? `, approved by ${state.publishedBy}` : ''}` : '';

  // the open page's tools, in the one bar at the top of the editor
  const bar = (
    <>
      <span className={`cms-status${dirty ? ' cms-status--changed' : ''}`} title={detail || undefined}>
        {status}
      </span>
      <span className="cms-fill" />
      {!waiting && (
        <div className="cms-btn-group" role="group" aria-label="Undo and redo">
          <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!!busy || steps.back === 0} onClick={undo}>
            <UndoIcon />
          </button>
          <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!!busy || steps.forward === 0} onClick={redo}>
            <RedoIcon />
          </button>
        </div>
      )}
      <div className="cms-btn-group" role="group" aria-label="Page width">
        <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Desktop" title="As on a computer" aria-pressed={!phone} onClick={() => setPhone(false)}>
          <DesktopIcon />
        </button>
        <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Phone" title="As on a phone" aria-pressed={phone} onClick={() => setPhone(true)}>
          <PhoneIcon />
        </button>
      </div>
      <button type="button" className="cms-btn cms-btn--small cms-btn--ghost" onClick={() => setShowHistory(true)} title="Every published version">
        History
      </button>
      {!waiting && (dirty || (state && state.hasDraft)) && (
        <button type="button" className="cms-btn cms-btn--small cms-btn--quiet" disabled={!!busy} onClick={discard} title="Throw away the changes you have not sent">
          Discard
        </button>
      )}
      {!waiting && (
        <button type="button" className="cms-btn cms-btn--small cms-btn--primary" disabled={!!busy || (!dirty && !(state && state.hasDraft))} onClick={publish}>
          {busy === 'publish' ? 'Sending…' : 'Send for approval'}
        </button>
      )}
    </>
  );

  return (
    <div className="cms-hek">
      {barSlot ? createPortal(bar, barSlot) : <div className="cms-actions cms-bar">{bar}</div>}
      {(waiting || notice || errors.length > 0) && (
        <div className="cms-actions">
          {waiting && state && (
            <>
              {/* both sides of the comparison come from storage, never from this screen */}
              <ReviewBar meta={state} kind="hek" busy={!!busy} {...reviewSources(backend, site, entry.id, state.publishedRev)} onApprove={approve} onSendBack={sendBack} />
              <p className="cms-help">The page shows the request as it is stored, with each changed piece outlined in blue. Nothing can be edited until it is approved or sent back.</p>
            </>
          )}
          {notice && <p className="cms-notice">{notice}</p>}
          {errors.length > 0 && (
            <div className="cms-problems" role="alert">
              <strong>{errors.length === 1 ? 'This needs fixing first:' : 'These need fixing first:'}</strong>
              <ul>
                {errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className={`cms-hek-stage${phone ? ' cms-hek-stage--phone' : ''}`}>
        <iframe key={frameKey} ref={frame} title={entry.title} src={`${origin}${BASE}/cms-data/hek/site/${file}`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
        <div className="cms-hek-panel" role="complementary">
          {!ready && <p className="cms-hint">Loading the page…</p>}
          {!selected && !locked && (
            <>
              <p>
                <strong>Click any text on the page and type.</strong>
              </p>
              <p className="cms-hint">Click a button or link to change where it goes. Click a picture to replace it. Ctrl+B and Ctrl+I make text bold or italic.</p>
            </>
          )}
          {!selected && waiting && (
            <>
              <p>
                <strong>Waiting for approval.</strong>
              </p>
              <p className="cms-hint">Click a button, link or picture on the page to see what this request says about it.</p>
            </>
          )}
          {selected && selected.kind === 'link' && locked && (
            // looking only: every word here comes from the stored request and the page as written, not from the page on screen
            <>
              <p>
                <strong>Link:</strong> {(piece && piece.label) || '(no text)'}
              </p>
              <p className="cms-hint">{changes.links && changes.links[selected.key] !== undefined ? 'With this change it goes to:' : 'Not changed. It goes to:'}</p>
              <p style={{ wordBreak: 'break-all' }}>{linkNow || '(nowhere)'}</p>
              {changes.links && changes.links[selected.key] !== undefined && (
                <p className="cms-hint" style={{ wordBreak: 'break-all' }}>
                  On the page as written: {(piece && piece.was) || '(nowhere)'}
                </p>
              )}
            </>
          )}
          {selected && selected.kind === 'link' && !locked && (
            <>
              <p>
                <strong>Link:</strong> {(piece && piece.label) || '(no text)'}
              </p>
              {onOpen && destination(linkNow, 'hek') && (
                <button
                  type="button"
                  className="cms-btn cms-btn--small"
                  onClick={() => {
                    const to = destination(linkNow, 'hek');
                    if (to) onOpen(to.docId, { site: to.site, view: to.view });
                  }}
                >
                  Go to this page
                </button>
              )}
              <FieldForm
                key={selected.key}
                fields={[{ type: 'link', name: 'href', label: 'Where it goes' }]}
                value={{ href: linkShown }}
                onChange={(v) => {
                  if (lockedRef.current) return;
                  const href = v.href || '';
                  if (href && !urlProblem(href, 'link')) {
                    setTyped(null);
                    update({ ...changesRef.current, links: withEntry(changesRef.current.links, selected.key, href) });
                    post({ type: 'set', kind: 'link', key: selected.key, value: href });
                    return;
                  }
                  // Not usable (yet): none of it is kept. The link goes back to what it was when it was
                  // clicked, so half an address is never left stored as if it were a whole one.
                  setTyped({ key: selected.key, href });
                  const was = linkBefore.current && linkBefore.current.key === selected.key ? linkBefore.current.href : undefined;
                  if ((changesRef.current.links || {})[selected.key] !== was) {
                    update({ ...changesRef.current, links: withEntry(changesRef.current.links, selected.key, was) });
                    post({ type: 'set', kind: 'link', key: selected.key, value: was === undefined ? null : was });
                  }
                }}
              />
              {typed && typed.key === selected.key && !typed.href && <span className="cms-error">A link needs somewhere to go.</span>}
              {typed && typed.key === selected.key && <p className="cms-hint">Not stored yet: the link still goes to {linkNow || '(nowhere)'}.</p>}
              {changes.links && changes.links[selected.key] !== undefined && (
                <button
                  type="button"
                  className="cms-btn cms-btn--small"
                  onClick={() => {
                    if (lockedRef.current) return;
                    update({ ...changesRef.current, links: withEntry(changesRef.current.links, selected.key, undefined) });
                    post({ type: 'set', kind: 'link', key: selected.key, value: null });
                    setSelected(null);
                    setTyped(null);
                  }}
                >
                  Put back the original
                </button>
              )}
            </>
          )}
          {selected && selected.kind === 'img' && locked && (
            <>
              <p>
                <strong>Picture</strong>
              </p>
              <p className="cms-hint">{changes.images && changes.images[selected.key] ? 'With this change:' : 'Not changed:'}</p>
              <p style={{ wordBreak: 'break-all' }}>{pictureNow.src || (piece && piece.was) || ''}</p>
              <p className="cms-hint">Description: {pictureNow.alt !== undefined ? pictureNow.alt || '(none)' : (piece && piece.label) || '(none)'}</p>
              {changes.images && changes.images[selected.key] && (
                <p className="cms-hint" style={{ wordBreak: 'break-all' }}>
                  On the page as written: {(piece && piece.was) || ''}
                  {piece && piece.label ? `, "${piece.label}"` : ''}
                </p>
              )}
            </>
          )}
          {selected && selected.kind === 'img' && !locked && (
            <>
              <p>
                <strong>Picture</strong>
              </p>
              <button type="button" className="cms-btn" onClick={() => setPicking(true)}>
                Replace picture
              </button>
              <div className="cms-field" style={{ marginTop: 12 }}>
                <label className="cms-label">Description (read aloud by screen readers)</label>
                <textarea
                  className="cms-input"
                  rows={3}
                  value={pictureNow.alt !== undefined ? pictureNow.alt : (piece && piece.label) || ''}
                  onChange={(e) => {
                    if (lockedRef.current) return;
                    const alt = e.target.value;
                    const cur = (changesRef.current.images || {})[selected.key] || {};
                    update({ ...changesRef.current, images: withEntry(changesRef.current.images, selected.key, { ...cur, alt }) });
                    post({ type: 'set', kind: 'img', key: selected.key, value: { ...cur, alt } });
                  }}
                />
              </div>
              {changes.images && changes.images[selected.key] && (
                <button
                  type="button"
                  className="cms-btn cms-btn--small"
                  onClick={() => {
                    if (lockedRef.current) return;
                    update({ ...changesRef.current, images: withEntry(changesRef.current.images, selected.key, undefined) });
                    post({ type: 'set', kind: 'img', key: selected.key, value: null });
                    setSelected(null);
                  }}
                >
                  Put back the original
                </button>
              )}
            </>
          )}
          <hr style={{ margin: '16px 0', border: 0, borderTop: '1px solid #d9ddd6' }} />
          <p className="cms-hint">{count(changes) === 0 ? 'No changes to this page yet.' : `${count(changes)} change${count(changes) === 1 ? '' : 's'} to this page.`}</p>
          {outdated && <p className="cms-error">This request was made on an earlier copy of the page, which has been edited by hand since. It cannot be approved as it is: send it back.</p>}
          {hidden.length > 0 && (
            <div className="cms-problems" role="alert">
              <strong>{hidden.length === 1 ? 'One change is not shown on the page:' : `${hidden.length} changes are not shown on the page:`}</strong>
              <ul>
                {hiddenLines.slice(0, 12).map((line, i) => (
                  <li key={i} style={{ wordBreak: 'break-word' }}>
                    {line}
                  </li>
                ))}
                {hiddenLines.length > 12 && <li>and {hiddenLines.length - 12} more</li>}
              </ul>
              <p className="cms-hint">
                That part of the page is no longer there as it was (it may have been edited by hand since), or the page cannot show what is stored for it.{' '}
                {waiting ? 'What cannot be seen cannot be approved: send the request back.' : 'It cannot be sent for approval like this: change it on the page, or take it out.'}
              </p>
              {!waiting && (
                <button type="button" className="cms-btn cms-btn--small" disabled={!!busy} onClick={takeOut}>
                  {hidden.length === 1 ? 'Take it out' : 'Take them out'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {picking && selected && selected.kind === 'img' && !locked && (
        <PicturePicker
          onClose={() => setPicking(false)}
          onPick={(path, url) => {
            setPicking(false);
            if (lockedRef.current) return;
            if (url) media.current = { ...media.current, [path]: url };
            const cur = (changesRef.current.images || {})[selected.key] || {};
            const value = { ...cur, src: path };
            update({ ...changesRef.current, images: withEntry(changesRef.current.images, selected.key, value) });
            post({ type: 'set', kind: 'img', key: selected.key, value, media: url ? { path, url } : undefined });
          }}
        />
      )}
      {showHistory && (
        <History
          id={entry.id}
          kind="hek"
          before={() => Promise.resolve({})}
          onClose={() => setShowHistory(false)}
          onRestore={
            waiting
              ? undefined // nothing is brought back while a change waits for approval
              : async (old) => {
                  if (lockedRef.current) return;
                  if (!old || typeof old !== 'object' || Array.isArray(old) || tooDeep(old)) return;
                  edits.current += 1;
                  await load(old);
                  setDirty(true);
                  setShowHistory(false);
                  setNotice('That version is loaded as a draft. Send it for approval to put it on the website.');
                }
          }
        />
      )}
    </div>
  );
}
