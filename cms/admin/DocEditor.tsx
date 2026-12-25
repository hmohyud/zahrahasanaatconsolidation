/**
 * Edits one document on the page itself. Changes are kept on this computer as
 * they are made, with undo and redo in useful steps. "Publish" checks the
 * document and, if it is sound, publishes it in the person's own name; the
 * publish step picks it up from there, and everyone on the list is emailed.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ConflictError, DocMeta, Kind, Problem, PublishAction, SiteId, storedChange } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { applyChange, changeProblem } from '../shared/tagging.mjs';
import { whyOf } from '../shared/why.mjs';
import { readBackProblems, render } from '../shared/format';
import { useCms } from './context';
import { Line, Notice, NOT_KEPT, saying, Troubles, type Said, type Trouble } from './Dialog';
import LeftBehind from './LeftBehind';
import { dropUnsent, keepUnsent, OLD_FILE, readUnsent } from './local';
import { blank } from './NewDoc';
import PageBar, { stateOf } from './PageBar';
import Pictures from './Pictures';
import Recovery from './Recovery';
import { BaselineEntry, checkUploads, historyKey, isSaving, loadBaselineIfAny, nameOf, pendingMedia, resolveMedia, tooDeep } from './util';
import Versions from './Versions';

/** Where a link or a cog asks the editor to go: another document, perhaps on the other site, in a given view. */
export type OpenHow = { site?: SiteId; view?: string; menus?: boolean; focus?: string };

/** Undo steps: typing in one place is one step until a pause this long, the end of a sentence, or work somewhere else. */
export const STEP_PAUSE_MS = 1500;
const STEPS_KEPT = 100;
/** Ends of sentences and paragraphs in a document: a step of typing ends once one more of them appears. */
export function sentenceEnds(data: any): number {
  const s = JSON.stringify(data) || '';
  let n = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const c = s[i];
    if ((c === '.' || c === '!' || c === '?') && (s[i + 1] === ' ' || s[i + 1] === '"')) n++;
  }
  return n + (s.split('"type":"p"').length - 1) + (s.split('"type":"li"').length - 1);
}

// What is stored is not trusted to have the right shape: a title that is not
// text must not be able to stop the document from opening.
export const titleOf = (kind: Kind, data: any, fallback: string): string => {
  if (kind !== 'page' && kind !== 'story') return (KINDS as any)[kind].label;
  const t = data && data.title;
  return typeof t === 'string' && t ? t.slice(0, 300) : fallback;
};

const upperFirst = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

/**
 * Why a document cannot go to the website as it stands, in plain words; empty
 * when it can. These are the same two checks the publish step makes: the
 * allow-list, and (for pages and stories, which become text files) that the
 * file written for it reads back as the same thing. Run here too, so the
 * person who can fix a problem is told, not only the publish log.
 */
export function wouldBeRefused(kind: Kind, data: any): string[] {
  try {
    const found: string[] = validateDoc(kind, data);
    if (found.length || (kind !== 'page' && kind !== 'story')) return found;
    return readBackProblems(kind, data, render(kind, data)).map(upperFirst);
  } catch (e: any) {
    // a document that cannot even be checked is not sent on
    return [`This could not be checked for publishing (${String((e && e.message) || e).slice(0, 120)})`];
  }
}

/**
 * Why stored content cannot be shown at all, or '' when it can. Something not
 * published yet may be unfinished, so it only has to be a document of a sane
 * depth; the full check is made before it is published.
 */
function cannotShow(content: any): string {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return 'What is stored for it is not a page';
  return tooDeep(content) ? 'What is stored for it is damaged: it is nested too deeply' : '';
}

export default function DocEditor({
  entry,
  meta,
  isNew,
  turn,
  view,
  menus,
  focus,
  under,
  onSaved,
  onOpen,
  onDirty,
  onStale,
  onReopen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  isNew: boolean;
  /** Which opening of a page this is: what is still said about an earlier one is not meant for this one */
  turn: number;
  /** For the menus and footer: which of the site's pages to show them on. */
  view: string;
  /** Opened with a cog: the menus and footer are what is being edited, so clicking them selects them. */
  menus: boolean;
  /** With the menus: the item whose cog was clicked ('nav.2'), opened at once. */
  focus: string;
  /** With the menus: the page they were opened from, which stays beneath them. */
  under: string;
  onSaved: (meta: DocMeta) => void;
  onOpen: (docId: string, how?: OpenHow) => void;
  /** Told whether there are changes that are not published. */
  onDirty: (dirty: boolean) => void;
  /** Told when a change was refused because someone else changed the document first. */
  onStale: () => void;
  /** Opens this document afresh, from its newest record. */
  onReopen: () => void;
}) {
  const { backend, site, me, confirm, ask, media, uploaded, index, stage, phone, setPhone } = useCms();
  const kind = entry.kind;
  /** What was published of a document; null when nothing was, or when its file in the repository is newer: that is then what the website has. */
  const published = (id: string) => backend.loadContent(site, id, 'published', index.find((e) => e.id === id)?.changed);
  const [data, setData] = useState<any>(null);
  const [loadError, setLoadError] = useState<Said | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [rev, setRev] = useState(meta ? meta.rev : 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [notice, setNotice] = useState<Said | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  // the menus and the homepage that pages are drawn with
  const [shared, setShared] = useState<{ site: any | null; home: any | null }>({ site: null, home: null });
  const [state, setState] = useState<DocMeta | null>(meta);
  const dataNow = useRef<any>(null);
  dataNow.current = data;
  // the version of the record that the changes kept on this computer were made from
  const fromRev = useRef(meta ? meta.rev : 0);
  // the document as stored or published, without this computer's changes: getting back to it means there are no changes
  const onSite = useRef('');
  // every change on screen is kept on this computer (false for the moment between a change and keeping it)
  const [saved, setSaved] = useState(false);
  // Undo and redo. Each step is the document as it was before a group of changes (see STEP_PAUSE_MS).
  const past = useRef<any[]>([]);
  const future = useRef<any[]>([]);
  const step = useRef<{ where: string; at: number; ends: number; done: boolean } | null>(null);
  const [steps, setSteps] = useState({ back: 0, forward: 0 });

  // A change that was left in the database, never published (see LeftBehind), and every version on screen that was made from it.
  const leftover = storedChange(state, me);
  const ofDraft = useRef(new WeakSet<object>());
  const onDraft = dirty && ofDraft.current.has(data);

  /** The page as the website was built with it. Null only when the website never had it. */
  const built = useCallback(async () => {
    let page: any = null;
    try {
      page = await loadBaselineIfAny(site, entry.id);
    } catch {
      throw new Problem('What the website has could not be loaded', 'Check your connection and try again.');
    }
    if (!page && !isNew) throw new Problem('What the website has is missing here', 'This copy of the editor was made without it.');
    return page;
  }, [site, entry.id, isNew]);

  /** What the database has for this document. */
  const stored = useCallback(
    async (which: 'draft' | 'published' | 'pending') => {
      try {
        return await (which === 'published' ? published(entry.id) : backend.loadContent(site, entry.id, which));
      } catch (e: any) {
        throw new Problem(`The ${which === 'published' ? 'published version' : 'draft'} could not be read`, String((e && e.message) || e).slice(0, 120));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backend, site, entry.id, index],
  );

  /** What to show: the changes kept on this computer, else what is published, else the site as built. */
  const open = useCallback(
    async (m: DocMeta | null) => {
      // changes not published yet are kept on this computer, and shown in place of what is stored
      const kept = readUnsent(me, site, entry.id);
      const u = kept && !cannotShow(kept.data) ? kept : null;
      if (kept && !u) dropUnsent(me, site, entry.id);
      let d: any = null;
      let unread = false;
      if (m && m.publishedRev > 0) {
        try {
          d = await stored('published');
        } catch (e) {
          if (!u) throw e;
          unread = true; // what is kept here opens all the same: it may be an older version, brought back to take its place
        }
      }
      if (!d && !unread) d = await built();
      if (!d && !unread) {
        // Only something that has never been on the website may start empty. A page that is, or was, on the
        // website must not open as a blank one: whatever was then typed would replace the whole page.
        if (m && m.publishedRev > 0) throw new Problem('What the website has could not be loaded', 'It is not opened, because an empty page here could replace the real one.');
        d = blank(kind, entry.title);
      }
      fromRev.current = m ? m.rev : 0;
      const storedVersion = d;
      past.current = [];
      future.current = [];
      step.current = null;
      setSteps({ back: 0, forward: 0 });
      if (u) {
        d = u.data;
        fromRev.current = u.file === entry.changed ? u.from : OLD_FILE;
        if (u.draft) ofDraft.current.add(d);
      }
      const why = cannotShow(d);
      if (why) throw new Problem(why);
      // written out only once known to be sound: a document nested without end cannot even be written out
      onSite.current = cannotShow(storedVersion) ? '' : JSON.stringify(storedVersion);
      await resolveMedia(backend, site, d);
      setData(d);
      setFormKey((k) => k + 1);
      setDirty(!!u);
      setSaved(!!u);
      setLoadError(null);
    },
    [backend, site, me, entry.id, entry.title, entry.changed, stored, built, kind],
  );
  /** Loads the document again after its record changed. If that fails, the recovery view takes over. */
  const reload = (m: DocMeta | null) => open(m).catch((e: any) => setLoadError(saying(e)));

  useEffect(() => {
    let cancelled = false;
    open(meta).catch((e: any) => {
      if (!cancelled) setLoadError(saying(e));
    });
    // Every page is drawn with the menus and footer as this person has them, or as they are on the website (and the
    // homepage with the homepage). A version the website would refuse is not used: it could keep every page from being drawn.
    const latest = async (id: string, of: Kind) => {
      const mine = readUnsent(me, site, id)?.data;
      for (const d of [mine, await published(id).catch(() => null)]) if (d && !wouldBeRefused(of, d).length) return d;
      return loadBaselineIfAny(site, id).catch(() => null);
    };
    Promise.all([kind === 'site' ? null : latest('settings.site', 'site'), kind === 'home' ? null : latest('settings.home', 'home')]).then(async ([s, h]) => {
      if (h) await resolveMedia(backend, site, h);
      if (!cancelled) setShared({ site: s, home: h });
    });
    return () => {
      cancelled = true;
    };
    // a document is loaded once, when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, entry.id]);

  // Changes are kept on this computer as they are made (a moment after the last one), and at once when the
  // document is closed or the tab is hidden, so nothing is lost by moving away and nobody is asked first.
  const keepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyNow = useRef(false);
  dirtyNow.current = dirty;
  const keepNow = useCallback(() => {
    if (keepTimer.current) {
      clearTimeout(keepTimer.current);
      keepTimer.current = null;
    }
    if (!dirtyNow.current || !dataNow.current) return;
    if (keepUnsent(me, site, entry.id, dataNow.current, fromRev.current, ofDraft.current.has(dataNow.current), entry.changed)) setSaved(true);
    else setTrouble({ list: [NOT_KEPT] });
  }, [me, site, entry.id, entry.changed]);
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
  /** Forgets the changes kept on this computer: they were published, thrown away, or undone back to what is stored. */
  const forget = useCallback(() => {
    if (keepTimer.current) clearTimeout(keepTimer.current);
    keepTimer.current = null;
    dirtyNow.current = false;
    dropUnsent(me, site, entry.id);
  }, [me, site, entry.id]);

  // the workspace is told, for when someone else changes this document
  useEffect(() => {
    onDirty(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  /** Puts a version of the document on screen, and keeps it on this computer unless it is just what is stored. */
  const put = useCallback(
    (next: any) => {
      dataNow.current = next;
      const same = JSON.stringify(next) === onSite.current;
      dirtyNow.current = !same;
      setData(next);
      setDirty(!same);
      setSaved(false);
      setNotice(null);
      if (same) forget();
      else keepSoon();
    },
    [keepSoon, forget],
  );
  /** What is on screen becomes a step of its own, for Undo */
  const mark = () => {
    past.current = [...past.current.slice(-(STEPS_KEPT - 1)), dataNow.current];
    future.current = [];
    setSteps({ back: past.current.length, forward: 0 });
  };

  /** A change made on the page. It joins the step under way, or starts a new one. */
  const change = (next: any, where: string) => {
    const now = Date.now();
    const s = step.current;
    const ends = sentenceEnds(next);
    if (!s || s.done || s.where !== where || now - s.at > STEP_PAUSE_MS) {
      mark();
      step.current = { where, at: now, ends, done: false };
    } else {
      s.at = now;
      if (ends > s.ends) s.done = true; // a sentence or paragraph has just been finished: what comes next is a new step
      s.ends = ends;
      future.current = [];
      setSteps({ back: past.current.length, forward: 0 });
    }
    if (ofDraft.current.has(dataNow.current)) ofDraft.current.add(next);
    put(next);
  };

  const ref = () => ({ id: entry.id, kind, title: titleOf(kind, dataNow.current, entry.title) });

  /** Carries out one action. An action that answers null was called off by the person: nothing has changed. */
  async function run(label: string, action: () => Promise<DocMeta | null>, done: Said | null): Promise<DocMeta | null> {
    setBusy(label);
    setTrouble(null);
    setNotice(null);
    try {
      const next = await action();
      if (!next) return null;
      setRev(next.rev);
      setState(next);
      if (fromRev.current === rev) fromRev.current = next.rev; // this was done here: changes made here still start from the newest version
      setNotice(done);
      onSaved(next);
      return next;
    } catch (e: any) {
      setTrouble({ list: [saying(e)] });
      if (e instanceof ConflictError) onStale(); // the list is read again, so that reopening really does bring the latest version
      return null;
    } finally {
      setBusy('');
    }
  }

  /** Changes the website, once the person has confirmed it is them if their sign-in is too old for that. */
  const toWebsite = async (action: PublishAction, content: any | null): Promise<DocMeta | null> => ((await confirm()) ? backend.publish(site, ref(), action, content, rev) : null);
  /** Answers whether it was published. (What it asks or refuses has its counterpart in whyLook, Unpublished.tsx) */
  const publish = async (isWithOthers = false): Promise<boolean> => {
    const sent = dataNow.current;
    // the publish step makes these same checks, but it can only tell a log; here the person who can fix it is told
    const found = wouldBeRefused(kind, sent);
    if (found.length) {
      setNotice(null);
      setTrouble({ title: 'Not published yet. Please put this right:', list: found.map((words) => ({ words, why: whyOf(words) })) });
      return false;
    }
    // nobody looks at it after them, so someone else's change is never replaced without a word
    if (isOldFile && !(await ask({ title: 'Replace the newer version?', why: "The page's file was changed after you started.", yes: 'Replace' }))) return false;
    if (isOlder && !isOldFile && !(await ask({ title: `Replace what ${changer} published?`, why: 'This page was changed after you started.', yes: 'Replace', look: ['Look first', () => setShowVersions(true)] }))) return false;
    if (leftover && !onDraft && !(await ask({ title: 'This also throws away the old draft', yes: 'Publish' }))) return false;
    const m = await run(
      'publish',
      async () => {
        await checkUploads(backend, site, sent, media);
        return toWebsite('publish', sent);
      },
      isWithOthers ? null : { words: 'Published. Online in a few minutes.', why: 'Everyone on the list gets an email about it.' },
    );
    if (!m) return false;
    onSite.current = JSON.stringify(sent);
    fromRev.current = m.rev;
    // anything still changed while it was on its way is not published: it is kept, like any other change
    const same = JSON.stringify(dataNow.current) === onSite.current;
    dirtyNow.current = !same;
    setDirty(!same);
    if (same) forget();
    else keepNow();
    return true;
  };
  const discard = async () => {
    if (!(await ask({ title: 'Throw away your changes?', why: 'The website stays as it is. This cannot be undone.', yes: 'Throw away' }))) return;
    setShowVersions(false);
    forget();
    return reload(state);
  };
  /** Shows the draft left in the database, as a change made here: Undo brings back what was on screen. */
  const openDraft = async () => {
    if (dirty && !(await ask({ title: 'Replace your changes with that draft?', why: 'Undo brings them back.', yes: 'Replace' }))) return;
    setBusy('draft');
    setTrouble(null);
    try {
      const d = await stored(leftover!);
      const why = cannotShow(d);
      if (why) throw new Problem(why);
      await resolveMedia(backend, site, d);
      fromRev.current = rev;
      ofDraft.current.add(d);
      change(d, 'draft');
      setFormKey((k) => k + 1);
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
  // The buttons for these two are in the page's window. All it can do is to bring up the question: nothing that is said
  // there changes the website without a click in this window.
  const takeOff = async () => {
    if (dirty || busy || removed) return;
    if (!(await ask({ title: `Take “${titleOf(kind, data, entry.title)}” off the website?`, why: 'It can be put back later.', yes: 'Take off' }))) return;
    return run('remove', () => toWebsite('remove', null), { words: 'Off the website in a few minutes.' });
  };
  // (what was changed here while the page was off is still kept, and still to be published)
  const putBack = async () => {
    if (busy || !removed) return;
    if (!(await ask({ title: `Put “${titleOf(kind, data, entry.title)}” back on the website?`, yes: 'Put back' }))) return;
    if (await run('restore', () => toWebsite('restore', null), { words: 'Back on the website in a few minutes.' })) keepNow();
  };
  /** Goes one step back (or forward again): the page is drawn afresh from that version. */
  const travel = (from: React.MutableRefObject<any[]>, to: React.MutableRefObject<any[]>) => {
    if (!from.current.length || busy) return;
    const version = from.current[from.current.length - 1];
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, dataNow.current];
    step.current = null;
    setSteps({ back: past.current.length, forward: future.current.length });
    put(version);
    setFormKey((k) => k + 1); // the page's text editor starts from what it is given, so it is drawn again
  };
  const undo = () => travel(past, future);
  const redo = () => travel(future, past);

  /** There is no such step, but many press Ctrl+S all the same */
  const save = () => {
    keepNow();
    setNotice(dirty ? { words: 'Saved here', why: 'On this computer only, until it is published.' } : { words: 'Nothing has changed' });
  };

  const removed = !!(state && state.deleted);
  const isOnSite = !isNew || !!(state && state.publishedRev > 0);
  // these changes were begun on an older version than the one they would replace
  const isOlder = dirty && fromRev.current !== rev;
  // (its file was changed in the repository: nobody published that from here, and Earlier versions does not have it)
  const isOldFile = isOlder && fromRev.current === OLD_FILE;
  const changer = (state && (state.publishedBy || state.by)) || 'someone else';

  /* ---- the page's own window */

  const [picking, setPicking] = useState<{ id: number; many: boolean } | null>(null);
  const [refusals, setRefusals] = useState(0);
  // the last change that came from there
  const ack = useRef(0);
  const hear = useRef<(m: any) => void>(() => undefined);
  hear.current = (m) => {
    if (m.turn !== turn) return;
    if (m.type === 'patch' || m.type === 'list') {
      if (!Number.isInteger(m.seq)) return;
      ack.current = m.seq;
      if (!dataNow.current || changeProblem(kind, dataNow.current, m)) return setRefusals((n) => n + 1); // the document is sent back as it is, so the page shows it again
      // (an action on the page, such as moving a section, has a name of its own in `step`, and is a step of its own for undo)
      change(applyChange(kind, dataNow.current, m), [...(Array.isArray(m.path) ? m.path : ['page']), ...(typeof m.step === 'string' ? [m.step.slice(0, 60)] : [])].map(String).join('.'));
    } else if (m.type === 'undo') undo();
    else if (m.type === 'redo') redo();
    else if (m.type === 'pick' && Number.isInteger(m.id)) setPicking({ id: m.id, many: m.many === true });
    else if (m.type === 'take-off') takeOff();
    else if (m.type === 'put-back') putBack();
    else if (m.type === 'save') save();
    else if (m.type === 'broken') {
      const why = String(m.why).slice(0, 160);
      if (!past.current.length) {
        keepNow(); // what becomes of it is decided there
        setDirty(false);
        return setLoadError({ words: 'It cannot be drawn', why });
      }
      undo();
      setTrouble({ list: [{ words: 'That could not be drawn, and was undone', why }] });
    } else if (m.type === 'open' && typeof m.docId === 'string') {
      onOpen(m.docId, {
        site: m.site === 'zh' || m.site === 'hek' ? m.site : undefined,
        view: typeof m.view === 'string' ? m.view : undefined,
        menus: m.menus === true,
        focus: typeof m.focus === 'string' ? m.focus : undefined,
      });
    }
  };
  const { started, send, listen } = stage;
  useEffect(() => listen((m) => hear.current(m)), [listen]);
  const locked = !!busy; // while something is on its way the page takes no changes
  const stand = removed ? 'off' : isOnSite ? 'on' : 'new';
  useEffect(() => {
    if (!data || !started) return;
    send({ type: 'doc', turn, kind, docId: entry.id, data, formKey, locked, stand, dirty, view, menus, focus, under, ack: ack.current, site: shared.site, home: shared.home, index, media, uploaded, pending: pendingMedia() });
  }, [started, send, turn, kind, entry.id, data, formKey, locked, stand, dirty, view, menus, focus, under, shared, index, media, uploaded, refusals]);
  const picked = (paths: string[]) => {
    send({ type: 'picked', id: picking!.id, paths, pending: pendingMedia() });
    setPicking(null);
  };

  // the same keys in the editor's own window. A box of the editor's own keeps its own undo.
  const keys = useRef({ undo, redo, save });
  keys.current = { undo, redo, save };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const which = isSaving(e) ? 'save' : (e.target as Element | null)?.closest?.('input, textarea, select') ? null : historyKey(e);
      if (!which) return;
      e.preventDefault();
      keys.current[which]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loadError) return <Recovery entry={entry} meta={state} trouble={loadError} onSaved={onSaved} onStale={onStale} onReopen={onReopen} />;
  if (!data) return <div className="cms-wait" role="status" aria-label="Opening" />;
  return (
    <>
      <PageBar
        name={nameOf({ kind, title: titleOf(kind, data, entry.title) })}
        state={stateOf({ meta: state, dirty, saved, busy, isNew })}
        undo={undo}
        redo={redo}
        canUndo={!busy && !removed && steps.back > 0}
        canRedo={!busy && !removed && steps.forward > 0}
        phone={phone}
        onPhone={setPhone}
        onVersions={() => setShowVersions(true)}
        onSettings={() => send({ type: 'settings' })}
        onPublish={publish}
        canPublish={!busy && !removed && dirty}
        isBusy={!!busy}
      />
      <LeftBehind id={entry.id} meta={state} opened={onDraft} busy={!!busy} onOpen={openDraft} onThrowAway={throwDraftAway} />
      {isOldFile && (
        <Line name="older" why="Its file was changed after you started. Your changes are kept. Publishing them replaces what was changed there; throw them away to see it.">
          The website has a newer version of this page
        </Line>
      )}
      {isOlder && !isOldFile && (
        <Line name="older" why={`Your changes are kept. Publishing them replaces what ${changer} did.`}>
          {changer} changed this page after you started{' '}
          <button type="button" className="cms-link" onClick={() => setShowVersions(true)}>
            Look
          </button>
        </Line>
      )}
      {trouble && <Troubles {...trouble} onClose={() => setTrouble(null)} />}
      {notice && <Notice {...notice} onGone={() => setNotice(null)} />}
      {picking && <Pictures many={picking.many} onClose={() => picked([])} onPick={(all) => picked(all.map(({ path }) => path))} />}
      {showVersions && (
        <Versions
          id={entry.id}
          kind={kind}
          before={built}
          onClose={() => setShowVersions(false)}
          onThrowAway={dirty && !busy ? discard : undefined}
          onRestore={async (old) => {
            if (!dirty && JSON.stringify(old) === onSite.current) {
              setShowVersions(false);
              return setNotice({ words: 'This is what is on the website.' });
            }
            // the older version takes the place of what is on screen: not over unpublished work without asking
            if (dirty && !(await ask({ title: 'Replace your changes with this version?', why: 'Undo brings them back.', yes: 'Replace' }))) return;
            await resolveMedia(backend, site, old);
            mark();
            step.current = null;
            put(old);
            setFormKey((k) => k + 1);
            setShowVersions(false);
            setNotice({ words: 'Brought back. Publish it to put it on the website.' });
          }}
        />
      )}
    </>
  );
}
