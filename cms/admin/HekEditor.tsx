/**
 * Editing for the Humrahe Khair pages, which are hand-written HTML. The page
 * itself is shown (a working copy, at the page frame's separate address) and
 * the editor types straight onto it. What is stored is a list of changes as
 * plain data, never HTML; the publish step applies them to a copy of the page.
 *
 * Three rules hold this screen together:
 *   - Nothing is published that the page does not show exactly as it is
 *     stored. Afterwards the screen is loaded again, from what was published.
 *   - Every change belongs to a known piece of the page and is stored with
 *     the fingerprint of the copy of the page it was made on. Changes made on
 *     another copy are shown on the page as it is now, to be checked there
 *     and published again.
 *   - The page frame is listened to only for what a person does on the page:
 *     which piece was clicked, and what was typed into a piece of text.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConflictError, DocMeta, Problem, storedChange } from '../backend/types';
import { describeChanges } from '../shared/describe.mjs';
import { HEK_BASE, HEK_KEY } from '../shared/schema.mjs';
import { urlProblem } from '../shared/urls.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { whyOf } from '../shared/why.mjs';
import { useCms } from './context';
import { Dialog, Line, Newer, Notice, NOT_KEPT, saying, Troubles, type Note, type Said, type Trouble } from './Dialog';
import { OpenHow } from './DocEditor';
import { FieldForm, Forms, type FormContext } from './FieldForm';
import { CloseIcon, PictureIcon, UndoIcon } from './icons';
import LeftBehind from './LeftBehind';
import { dropUnsent, keepUnsent, readUnsent } from './local';
import PageBar, { stateOf } from './PageBar';
import Pictures from './Pictures';
import Recovery from './Recovery';
import { goesOn, useSteps, type From } from './steps';
import { tip, Why } from './Tip';
import { BaselineEntry, checkUploads, destination, historyKey, loadBaseline, previewOrigin, tooMuch } from './util';
import Versions, { type Version } from './Versions';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const FILES: Record<string, string> = { 'page.index': 'index.html', 'page.atlas': 'atlas.html' };
const UPLOADED = /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;
const toStorePath = (p: string) => p.replace(/^images[/]cms[/]/, 'assets/uploads/cms/');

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
  if (tooMuch(data)) return ['What is stored for this page is damaged'];
  // the same allow-list as everywhere else: the changes, and the form of the fingerprint
  try {
    return validateDoc('hek', data);
  } catch {
    return ['The page: is damaged'];
  }
}

/** What is kept and what is published: the changes, and the copy of the page they were made on. */
export function toStore(changes: Changes, page: Page): Changes {
  return { ...onlyChanges(changes), base: page.base };
}

/** The changes the page does not show exactly as they are stored. */
export const notShown = (shown: Shown | null): string[] => (shown ? [...shown.missing, ...shown.refused] : []);

const OUT_OF_STEP = 'The editor and its copy of this page do not match';
const REBUILD = 'Build the editor again and put it online (npm run cms:build).';

const hiddenWords = (n: number) => (n === 1 ? 'One change is not shown on the page' : `${n} changes are not shown on the page`);
/** Why a set of changes cannot be published yet, in plain words; empty when it can. `shown` is what the page reported after putting them on show. */
export function publishProblems(content: any, page: Page, shown: Shown | null): string[] {
  const found = storedProblems(content);
  if (!shown) found.push('The page has not finished loading. Try again in a moment.');
  else if (shown.base !== page.base) found.push(OUT_OF_STEP);
  const hidden = notShown(shown).length;
  if (hidden) found.push(hiddenWords(hidden));
  return found;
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
 * steer an edit onto another button. While the page is locked (something is
 * being published) no edit is taken at all. Anything else is dropped (null).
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
    if (!Array.isArray(m.nodes) || tooMuch(m.nodes, 40)) return null;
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

export default function HekEditor({
  entry,
  meta,
  newer,
  onSaved,
  onOpen,
  onDirty,
  onStale,
  onReopen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  /** Its record since someone changed it elsewhere, while it is open here */
  newer: DocMeta | null;
  onSaved: (meta: DocMeta) => void;
  /** Goes to the page a link leads to */
  onOpen: (docId: string, how?: OpenHow) => void;
  /** Told whether there are changes that are not published. */
  onDirty: (dirty: boolean) => void;
  /** Told when a change was refused because someone else changed the page first. */
  onStale: () => void;
  /** Opens this page afresh, from its newest record. */
  onReopen: () => void;
}) {
  const { backend, site, me, confirm, ask, index, media: onWebsite, stepsOf, phone, setPhone } = useCms();
  const origin = useMemo(() => previewOrigin(), []);
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<Page | null>(null);
  const pageRef = useRef<Page | null>(null);
  const [changes, setChanges] = useState<Changes | null>(null);
  const changesRef = useRef<Changes>({});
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
  const [rev, setRev] = useState(meta ? meta.rev : 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [notice, setNotice] = useState<Note | null>(null);
  const [loadError, setLoadError] = useState<Said | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  // an earlier version, shown in place of the page
  const [looking, setLooking] = useState<Version | null>(null);
  const lookingNow = useRef<Version | null>(null);
  lookingNow.current = looking;
  const [showHidden, setShowHidden] = useState(false);
  const [picking, setPicking] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  // the changes as stored, without this computer's: getting back to them means there are no changes
  const onSite = useRef('');
  // every change on screen is kept on this computer (false for the moment between a change and keeping it)
  const [saved, setSaved] = useState(false);
  const { steps, begin, add, go, goOn } = useSteps(stepsOf(entry.id));
  const historyNow = useRef<{ undo: () => void; redo: () => void }>({ undo: () => undefined, redo: () => undefined });
  const file = FILES[entry.id];
  // A change that was left in the database, never published (see LeftBehind), and whether it is what is on the screen
  const leftover = storedChange(state, me);
  const onDraft = dirty && !!steps.from.isDraft;
  // while something is on its way the page takes no changes
  const lockedRef = useRef(false);
  lockedRef.current = !!busy || !!looking;

  const post = useCallback(
    (msg: any) => {
      if (origin && frame.current && frame.current.contentWindow) frame.current.contentWindow.postMessage({ source: 'hek-editor', ...msg }, origin);
    },
    [origin],
  );

  /** The page is to show exactly the changes that are on the screen, or those of an earlier version */
  const showNow = useCallback(() => {
    const changes = lookingNow.current ? onlyChanges(lookingNow.current.data) : changesRef.current;
    post({ type: 'init', changes, media: media.current, locked: lockedRef.current });
  }, [post]);
  /** The page starts again as written */
  const startAgain = useCallback(() => {
    setSelected(null);
    setTyped(null);
    setShown(null);
    setReady(false);
    setFrameKey((k) => k + 1);
  }, []);
  const findPictures = useCallback(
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
    },
    [backend, site],
  );
  /** Puts a stored set of changes on the screen: the page starts again as written, then shows exactly these. */
  const load = useCallback(
    async (data: any) => {
      await findPictures(data);
      changesRef.current = onlyChanges(data);
      setChanges(changesRef.current);
      setStoredBase(typeof data.base === 'string' ? data.base : '');
      startAgain();
    },
    [findPictures, startAgain],
  );

  /** What the database has for this page. */
  const read = useCallback(
    async (which: 'draft' | 'published' | 'pending') => {
      try {
        return await backend.loadContent(site, entry.id, which);
      } catch (e: any) {
        throw new Problem(`The ${which === 'published' ? 'published version' : 'draft'} could not be read`, String((e && e.message) || e).slice(0, 120));
      }
    },
    [backend, site, entry.id],
  );

  /** What to show: the changes kept on this computer, else what is published, else the page as written.
   *  `isStep`: what is published, in place of the changes on the screen, which Undo brings back */
  const open = useCallback(
    async (m: DocMeta | null, isStep = false) => {
      // the page as the editor was built with it: every piece a change may belong to, and the page's fingerprint
      let built: Page | null = pageRef.current;
      if (!built) {
        built = readPage(await loadBaseline(site, entry.id).catch(() => null));
        if (!built) throw new Problem('What the website has could not be loaded', `Check your connection and try again. If it stays like this: ${REBUILD}`);
        pageRef.current = built;
        setPage(built);
      }
      // changes not published yet are kept on this computer, and shown in place of what is stored
      const kept = isStep ? null : readUnsent(me, site, entry.id);
      const u = kept && !tooMuch(kept.data) ? kept : null;
      if (kept && !u) dropUnsent(me, site, entry.id);
      let d: any = {};
      const published = !!m && m.publishedRev > 0;
      if (published) {
        d = await read('published').catch((e) => {
          if (!u) throw e;
          return null; // what is kept here opens all the same: it may be an older version, brought back to take its place
        });
        // not opened as "no changes": publishing from there would quietly drop everything that is published
        if (!d && !u) throw new Problem('What the website has could not be loaded', 'It is not opened, because starting from nothing here could replace it all.');
      }
      const storedVersion = d;
      if (u) d = u.data;
      // changes not published yet may be unfinished: they only have to be of a sane shape (the full check is made before publishing)
      if (!d || typeof d !== 'object' || Array.isArray(d) || tooMuch(d)) throw new Problem('What is stored for this page is damaged');
      // written out only once known to be sound: changes nested without end cannot even be written out
      onSite.current = storedVersion && typeof storedVersion === 'object' && !tooMuch(storedVersion) ? JSON.stringify(onlyChanges(storedVersion)) : '';
      await load(d);
      const from = u ? { rev: u.from, isDraft: u.draft } : { rev: m ? m.rev : 0 };
      if (isStep) add(changesRef.current, '', { from });
      else begin(changesRef.current, from, u?.steps);
      setLoadError(null);
      // made on an earlier copy of the page: shown on the page as it is now, and to be published again
      setDirty(!!u || (count(d) > 0 && d.base !== built.base));
      setSaved(!!u);
    },
    [backend, site, me, entry.id, read, load],
  );
  /**
   * Loads the page again after its record changed, from what is stored. Nothing
   * can be edited or published while that is under way, so nothing is typed onto
   * a version that is about to be replaced. If it fails, the recovery view takes over.
   */
  const reload = async (m: DocMeta | null) => {
    setBusy('load');
    try {
      await open(m);
    } catch (e: any) {
      setLoadError(saying(e));
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    let cancelled = false;
    open(meta).catch((e: any) => {
      if (!cancelled) setLoadError(saying(e));
    });
    return () => {
      cancelled = true;
    };
    // a page is loaded once, when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, entry.id]);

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
    const ok = keepUnsent(me, site, entry.id, { data: toStore(changesRef.current, built), from: steps.from.rev, draft: steps.from.isDraft, steps: steps.past });
    if (ok) setSaved(true);
    else setTrouble({ list: [NOT_KEPT] });
    return ok;
  }, [me, site, entry.id, steps]);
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
  /** Forgets the changes kept on this computer: they were published, or thrown away. */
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

  /** Puts the set of changes that the steps are at in place, and keeps it on this computer unless it is just what is stored. */
  const put = useCallback(
    (next: Changes) => {
      changesRef.current = next;
      const same = steps.now === onSite.current;
      dirtyNow.current = !same;
      setChanges(next);
      setDirty(!same);
      setSaved(false);
      setNotice(null);
      if (same) forget();
      else keepSoon();
    },
    [keepSoon, forget, steps],
  );

  const update = (changed: Changes, where = 'panel') => {
    if (lockedRef.current) return; // nothing is edited while something is on its way
    const next = onlyChanges(changed);
    add(next, where, { isTyped: true });
    put(next);
  };
  const updateNow = useRef(update);
  updateNow.current = update;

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
        showNow();
      } else if (says.type === 'applied') {
        if (says.shown.base !== built.base) {
          // the page on screen is not the copy the editor's list describes: nothing is edited or published on it
          pageRef.current = null; // "Try again" reads the list afresh
          setLoadError({ words: OUT_OF_STEP, why: REBUILD });
        }
        if (!lookingNow.current) setShown(says.shown);
      } else if (lookingNow.current) {
        return; // an earlier version is only looked at
      } else if (says.type === 'shown') {
        noteShown(says.key, says.how);
      } else if (says.type === 'text') {
        const c = changesRef.current;
        updateNow.current({ ...c, text: withEntry(c.text, says.key, says.nodes) }, `text:${says.key}`);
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
  }, [origin, showNow, noteShown]);

  // The page itself is told too when it is locked and when it is open again: what is typed while a version
  // is on its way would be on the screen and in no version.
  useEffect(() => {
    if (ready) showNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  // the workspace is told, for when someone else changes this page
  useEffect(() => {
    onDirty(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  const ref = () => ({ id: entry.id, kind: 'hek' as const, title: entry.title });
  /** This is the page's record now, as far as this editor goes by it */
  const goBy = (m: DocMeta) => {
    setRev(m.rev);
    setState(m);
    onSaved(m);
  };
  /** The page is compared with what is published by now. Answers which version of the record that is */
  const catchUp = async (): Promise<number> => {
    if (!newer) return rev;
    const now = newer.publishedRev > 0 ? await read('published') : {};
    if (!now || typeof now !== 'object' || tooMuch(now)) throw new Problem('What is stored for this page is damaged');
    onSite.current = JSON.stringify(onlyChanges(now));
    goBy(newer);
    return newer.rev;
  };
  /** Carries out one action. An action that answers null was called off by the person: nothing has changed. */
  async function run(label: string, action: () => Promise<DocMeta | null>, done: Said | null): Promise<DocMeta | null> {
    setBusy(label);
    setTrouble(null);
    setNotice(null);
    try {
      const next = await action();
      if (!next) return null;
      goBy(next);
      goesOn(steps, rev, next.rev);
      setNotice(done);
      return next;
    } catch (e: any) {
      setTrouble({ list: [saying(e)] });
      if (e instanceof ConflictError) onStale();
      return null;
    } finally {
      setBusy('');
    }
  }

  if (!origin) return <p className="cms-pad">The view of the page is not set up for this copy of the editor (see CMS-SETUP.md)</p>;
  if (!file) return <p className="cms-pad">This page cannot be changed here</p>;
  // one bad draft must never lock the page for everyone
  if (loadError) return <Recovery entry={entry} meta={state} trouble={loadError} onSaved={onSaved} onStale={onStale} onReopen={onReopen} />;
  if (!changes || !page) return <div className="cms-wait" role="status" aria-label="Opening" />;

  // these changes were begun on an older version than the one they would replace
  const isOlder = dirty && (!!newer || steps.from.rev !== rev);
  const last = newer || state;
  const by = (last && (last.publishedBy || last.by)) || 'Someone else';
  /** Answers whether it was published */
  const publish = async (isWithOthers = false): Promise<boolean> => {
    // what is published is the change set as it stands, with the copy of the page it was made on
    const sent = toStore(changesRef.current, page);
    const found = publishProblems(sent, page, shownRef.current);
    if (found.length) {
      setNotice(null);
      setTrouble({ title: 'Not published yet. Please put this right:', list: found.map((words) => ({ words, why: words === OUT_OF_STEP ? REBUILD : whyOf(words) })) });
      return false;
    }
    // nobody looks at it after them, so someone else's change is never replaced without a word
    if (isOlder && !(await ask({ title: by === me ? 'Replace the newer version?' : `Replace what ${by} published?`, why: 'This page was changed after you started.', yes: 'Replace', look: ['Look first', () => setShowVersions(true)] }))) return false;
    if (leftover && !onDraft && !(await ask({ title: 'This also throws away the old draft', yes: 'Publish' }))) return false;
    const m = await run(
      'publish',
      async () => {
        await checkUploads(backend, site, sent, onWebsite);
        const over = await catchUp();
        return (await confirm()) ? backend.publish(site, ref(), 'publish', sent, over) : null;
      },
      isWithOthers ? null : { words: 'Published. Online with its next update.', why: 'Everyone on the list gets an email about it.' },
    );
    if (!m) return false;
    forget(); // what was kept here is now published
    setDirty(false);
    await reload(m); // the screen then shows what was really published
    return true;
  };
  /** Shows an earlier version in place of the page, or the page again */
  const lookAt = async (version: Version | null) => {
    if (version) await findPictures(version.data);
    setLooking(version);
    startAgain();
  };
  const closeVersions = () => {
    setShowVersions(false);
    if (looking) lookAt(null);
  };
  /** The page is as the website has it again */
  const discard = async () => {
    closeVersions();
    setBusy('load');
    try {
      await open(newer || state, true);
      forget();
      if (newer) goBy(newer);
      setTrouble(null);
      setNotice({ words: isOlder ? 'Yours is put aside.' : 'Thrown away.', undo: () => undo() });
    } catch (e: any) {
      setTrouble({ list: [saying(e)] });
    } finally {
      setBusy('');
    }
  };
  /** What was changed elsewhere has been noticed: these changes are to take its place */
  const keepMine = async () => {
    try {
      goOn(await catchUp());
      setTrouble(null);
      keepSoon();
    } catch (e: any) {
      setTrouble({ list: [saying(e)] });
    }
  };
  /** Starts the page again from another set of changes, as a change made here: Undo brings back what was on screen. */
  const swapFor = async (data: any, from?: From) => {
    await load(data);
    add(changesRef.current, '', { from });
    dirtyNow.current = true;
    setDirty(true);
    setNotice(null);
    keepSoon();
  };
  /** Takes out every change the page does not show. */
  const takeOut = async () => {
    setShowHidden(false);
    if (lockedRef.current) return;
    await swapFor({ ...without(changesRef.current, notShown(shownRef.current)), base: storedBase });
  };
  /** Shows the draft left in the database. */
  const openDraft = async () => {
    if (dirty && !(await ask({ title: 'Replace your changes with that draft?', why: 'Undo brings them back.', yes: 'Replace' }))) return;
    setBusy('draft');
    setTrouble(null);
    try {
      const d = await read(leftover!);
      if (!d || typeof d !== 'object' || Array.isArray(d) || tooMuch(d)) throw new Problem('What is stored for it is damaged');
      await swapFor(d, { rev, isDraft: true });
    } catch (e: any) {
      const { words, why } = saying(e);
      setTrouble({ list: [{ words: 'This draft cannot be opened', why: [`${words}.`, why, 'The website keeps what it has.'].filter(Boolean).join(' ') }] });
    } finally {
      setBusy('');
    }
  };
  const throwDraftAway = async () => {
    if (!(await ask({ title: onDraft ? 'Throw this draft away, with what you changed in it?' : 'Throw this draft away?', why: 'The website stays as it is. This cannot be undone.', yes: 'Throw away' }))) return;
    const m = await run('discard', () => backend.discardDraft(site, ref(), rev), { words: 'The draft is gone.' });
    if (!m) return;
    if (!onDraft) return keepSoon(); // changes of their own stay, now made on the newest version
    forget();
    return reload(m);
  };

  /** Goes one step back (or forward again): the pieces that are different are put back where they stand, and the first of them is in sight. */
  const travel = (to: 'past' | 'future') => {
    const next = lockedRef.current || busy ? null : go(to);
    if (!next) return;
    const [before, now] = [changesRef.current, next.doc];
    put(now);
    setSelected(null);
    setTyped(null);
    let see = true;
    for (const [group, kind] of [['text', 'text'], ['links', 'link'], ['images', 'img']] as const) {
      const [old, own] = [before[group] || {}, now[group] || {}] as Record<string, unknown>[];
      for (const key of Object.keys({ ...old, ...own })) {
        if (JSON.stringify(old[key]) === JSON.stringify(own[key])) continue;
        post({ type: 'set', kind, key, value: own[key] ?? null, see });
        see = false;
      }
    }
  };
  const undo = () => travel('past');
  const redo = () => travel('future');
  historyNow.current = { undo, redo };

  /* ---- the link or the picture that was clicked */

  const piece = selected ? pieceOf(page, selected.kind, selected.key) : undefined;
  const linkNow = selected?.kind === 'link' ? changes.links?.[selected.key] ?? piece?.was ?? '' : '';
  const pictureNow = (selected?.kind === 'img' && changes.images?.[selected.key]) || {};
  const isChanged = !!selected && (selected.kind === 'link' ? changes.links : changes.images)?.[selected.key] !== undefined;
  const isTyping = !!selected && typed?.key === selected.key;
  /** Another address, picture or description; none: what the page was written with */
  const setLink = (key: string, href?: string) => {
    update({ ...changesRef.current, links: withEntry(changesRef.current.links, key, href) });
    post({ type: 'set', kind: 'link', key, value: href ?? null });
  };
  const setPicture = (key: string, value?: { src?: string; alt?: string }, file?: { path: string; url: string }) => {
    update({ ...changesRef.current, images: withEntry(changesRef.current.images, key, value) });
    post({ type: 'set', kind: 'img', key, value: value ?? null, media: file });
  };
  const typeLink = (key: string, href = '') => {
    if (lockedRef.current) return;
    if (href && !urlProblem(href, 'link')) {
      setTyped(null);
      return setLink(key, href);
    }
    // Not usable (yet): none of it is kept. The link goes back to what it was when it was
    // clicked, so half an address is never left stored as if it were a whole one.
    setTyped({ key, href });
    const was = linkBefore.current?.key === key ? linkBefore.current.href : undefined;
    if (changesRef.current.links?.[key] !== was) setLink(key, was);
  };
  const close = () => {
    setSelected(null);
    setTyped(null);
  };
  const putBack = () => {
    if (lockedRef.current || !selected) return;
    if (selected.kind === 'link') setLink(selected.key);
    else setPicture(selected.key);
    close();
  };
  const forms: FormContext = {
    index,
    pick: async () => [],
    photoAt: () => null,
    way(href) {
      const to = destination(href, 'hek');
      return to ? () => onOpen(to.docId, { site: to.site, view: to.view }) : undefined;
    },
  };

  const hidden = notShown(shown);
  // the hidden changes in words, so that nothing is taken out unseen
  const hiddenLines: string[] = hidden.length ? describeChanges({ ...without(changes, hidden, true), base: page.base }, page) : [];
  const isMoved = dirty && !!storedBase && storedBase !== page.base;

  return (
    <>
      <PageBar
        name={entry.title}
        state={looking ? { words: 'Earlier version' } : stateOf({ meta: state, dirty, saved, busy, later: true })}
        undo={undo}
        redo={redo}
        canUndo={!lockedRef.current && steps.past.length > 0}
        canRedo={!lockedRef.current && steps.future.length > 0}
        phone={phone}
        onPhone={setPhone}
        onVersions={() => (showVersions ? closeVersions() : setShowVersions(true))}
        isLooking={showVersions}
        onPublish={publish}
        canPublish={!lockedRef.current && dirty}
        isBusy={lockedRef.current}
      />
      <LeftBehind id={entry.id} meta={state} opened={onDraft} busy={!!busy} onOpen={openDraft} onThrowAway={throwDraftAway} />
      {isOlder && !busy && <Newer by={by} me={me} onShow={discard} onKeep={keepMine} />}
      {isMoved && (
        <Line name="moved" why="Your changes are shown on the page as it is now. Check that each is in its place, then publish: until then the website leaves them out.">
          This page was changed by hand
        </Line>
      )}
      {hidden.length > 0 && (
        <Line name="hidden" why="That part of the page is not there any more, or cannot show it. It cannot be published like this.">
          {hiddenWords(hidden.length)}{' '}
          <button type="button" className="cms-link" onClick={() => setShowHidden(true)}>
            Look
          </button>
        </Line>
      )}
      {trouble && <Troubles {...trouble} onClose={() => setTrouble(null)} />}
      {notice && <Notice {...notice} onGone={() => setNotice(null)} />}
      <div className={`cms-stage${phone ? ' cms-stage--phone' : ''}`}>
        <iframe key={frameKey} ref={frame} title="The page" src={`${origin}${BASE}/cms-data/hek/site/${file}`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
        {!ready && <div className="cms-wait" role="status" aria-label="Opening" />}
      </div>
      {selected && (
        <div className="cms-foot" role="region" aria-label={selected.kind === 'link' ? 'Link' : 'Picture'} onKeyDown={(e) => e.key === 'Escape' && close()}>
          <Forms.Provider value={forms}>
            {selected.kind === 'link' ? (
              <FieldForm key={selected.key} fields={[{ type: 'link', name: 'href', label: piece?.label || 'Link' }]} value={{ href: isTyping ? typed!.href : linkNow }} onChange={(v) => typeLink(selected.key, v.href)} />
            ) : (
              <>
                <button type="button" className="cms-btn" onClick={() => setPicking(true)}>
                  <PictureIcon /> Replace
                </button>
                <FieldForm
                  key={selected.key}
                  fields={[{ type: 'string', name: 'alt', label: 'Description (read aloud to people who cannot see the picture)' }]}
                  value={{ alt: pictureNow.alt ?? piece?.label ?? '' }}
                  onChange={(v) => lockedRef.current || setPicture(selected.key, { ...changesRef.current.images?.[selected.key], alt: v.alt || '' })}
                />
              </>
            )}
          </Forms.Provider>
          {isTyping && <Why>Until this is an address that works, the link goes where it went before.</Why>}
          <div className="cms-foot-tools">
            {isChanged && (
              <button type="button" className="cms-icon" {...tip('Back to how it was')} onClick={putBack}>
                <UndoIcon />
              </button>
            )}
            <button type="button" className="cms-icon" {...tip('Close')} onClick={close}>
              <CloseIcon />
            </button>
          </div>
        </div>
      )}
      {picking && selected?.kind === 'img' && (
        <Pictures
          onClose={() => setPicking(false)}
          onPick={([{ path, url }]) => {
            setPicking(false);
            if (lockedRef.current) return;
            if (url) media.current = { ...media.current, [path]: url };
            setPicture(selected.key, { ...changesRef.current.images?.[selected.key], src: path }, url ? { path, url } : undefined);
          }}
        />
      )}
      {showHidden && hidden.length > 0 && (
        <Dialog title={hiddenWords(hidden.length)} onClose={() => setShowHidden(false)}>
          <ul className="cms-hidden">
            {hiddenLines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <div className="cms-row">
            <button type="button" className="cms-btn cms-btn--danger" disabled={!!busy} onClick={takeOut}>
              {hidden.length === 1 ? 'Take it out' : 'Take them out'}
            </button>
          </div>
        </Dialog>
      )}
      {showVersions && (
        <Versions
          key={rev}
          id={entry.id}
          kind="hek"
          before={() => Promise.resolve({})}
          onShow={lookAt}
          onThrowAway={dirty && !busy ? discard : undefined}
          onRestore={async (old) => {
            if (busy) return;
            if (dirty && !(await ask({ title: 'Replace your changes with this version?', why: 'Undo brings them back.', yes: 'Replace' }))) return;
            setShowVersions(false);
            setLooking(null);
            await swapFor(old, { rev: steps.from.rev });
            setNotice({ words: 'Brought back. Publish it to put it on the website.' });
          }}
          onClose={closeVersions}
        />
      )}
    </>
  );
}
