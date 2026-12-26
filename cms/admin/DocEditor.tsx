/**
 * Edits one document on the page itself. Changes are kept on this computer as
 * they are made, with undo and redo in useful steps. "Publish" checks the
 * document and, if it is sound, publishes it in the person's own name; the
 * publish step picks it up from there, and everyone on the list is emailed.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ConflictError, DocMeta, Kind, Problem, PublishAction, SiteId, storedChange } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { problemsOf, shortly } from '../shared/validate.mjs';
import { applyChange, changeProblem } from '../shared/tagging.mjs';
import { whyOf } from '../shared/why.mjs';
import { readBackProblems, render } from '../shared/format';
import { useCms } from './context';
import { Newer, Notice, NOT_KEPT, saying, Troubles, type Note, type Said, type Trouble } from './Dialog';
import { ForwardIcon, TrashIcon } from './icons';
import LeftBehind from './LeftBehind';
import { dropUnsent, keepUnsent, OLD_FILE, readUnsent, type Unsent } from './local';
import { blank } from './NewDoc';
import PageBar, { stateOf, type Tool } from './PageBar';
import Pictures from './Pictures';
import Recovery from './Recovery';
import { goesOn, useSteps, type From } from './steps';
import { BaselineEntry, checkUploads, historyKey, isSaving, loadBaselineIfAny, loadByHand, nameOf, newerStories, pendingMedia, resolveMedia, tooMuch, VIEWS } from './util';
import { hintOf } from './Unpublished';
import Versions, { type Version } from './Versions';

/** The way to something in a document: names of fields, and places in lists */
type Way = (string | number)[];
/** Where a link or a cog asks the editor to go: another document, perhaps on the other site, in a given view. */
export type OpenHow = { site?: SiteId; view?: string; menus?: boolean; focus?: string };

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
 * person who can fix a problem is told, not only the publish log. `at` is
 * where in the document it is, if that is known.
 */
export function wouldBeRefused(kind: Kind, data: any): { words: string; at: Way }[] {
  try {
    const found = problemsOf(kind, data).map((problem: any) => ({ words: shortly(problem), at: problem.at as Way }));
    if (found.length || (kind !== 'page' && kind !== 'story')) return found;
    return readBackProblems(kind, data, render(kind, data)).map((words) => ({ words: upperFirst(words), at: [] }));
  } catch (e: any) {
    // a document that cannot even be checked is not sent on
    return [{ words: `This could not be checked for publishing (${String((e && e.message) || e).slice(0, 120)})`, at: [] }];
  }
}

/**
 * Why stored content cannot be shown at all, or '' when it can. Something not
 * published yet may be unfinished, so it only has to be a document of a sane
 * size; the full check is made before it is published.
 */
function cannotShow(content: any): string {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return 'What is stored for it is not a page';
  const much = tooMuch(content);
  return much && `What is stored for it is damaged: ${much}`;
}

export default function DocEditor({
  entry,
  meta,
  newer,
  isNew,
  turn,
  view,
  menus,
  focus,
  under,
  again = false,
  onSaved,
  onOpen,
  onDirty,
  onStale,
  onReopen,
  onGone,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  /** Its record since someone changed it elsewhere, while it is open here */
  newer: DocMeta | null;
  isNew: boolean;
  /** Which opening of a page this is: what is still said about an earlier one is not meant for this one */
  turn: number;
  /** For the menus and footer: which of the site's pages to show them on. */
  view: string;
  /** Opened with a cog: the menus and footer are what is being edited, so clicking them selects them. */
  menus: boolean;
  /** With the menus: the item whose cog was clicked ('nav.2'), opened at once. For a page or a story one of its settings, or 'body' */
  focus: string;
  /** With the menus: the page they were opened from, which stays beneath them. */
  under: string;
  /** Come back to: the page's window lets it stand where it stood */
  again?: boolean;
  onSaved: (meta: DocMeta) => void;
  onOpen: (docId: string, how?: OpenHow) => void;
  /** Told whether there are changes that are not published. */
  onDirty: (dirty: boolean) => void;
  /** Told when a change was refused because someone else changed the document first. */
  onStale: () => void;
  /** Opens this document afresh, from its newest record. */
  onReopen: () => void;
  /** This page was only ever here, and has been thrown away: what it was */
  onGone: (was: Omit<Unsent, 'at'>) => void;
}) {
  const { backend, site, me, confirm, ask, media, uploaded, index, stepsOf, stage, phone, setPhone } = useCms();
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
  // what has to be put right before it can be published
  const [unready, setUnready] = useState<ReturnType<typeof wouldBeRefused>>([]);
  const [notice, setNotice] = useState<Note | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  // an earlier version, shown in place of the page
  const [looking, setLooking] = useState<Version | null>(null);
  // the menus and the homepage that pages are drawn with
  const [shared, setShared] = useState<{ site: any | null; home: any | null }>({ site: null, home: null });
  const [state, setState] = useState<DocMeta | null>(meta);
  const dataNow = useRef<any>(null);
  dataNow.current = data;
  // the document as stored or published, without this computer's changes: getting back to it means there are no changes
  const onSite = useRef('');
  // as it was when it was opened, which the page's window could perhaps never draw
  const asOpened = useRef('');
  // every change on screen is kept on this computer (false for the moment between a change and keeping it)
  const [saved, setSaved] = useState(false);
  const { steps, begin, add, go, goOn } = useSteps(stepsOf(entry.id));

  // A change that was left in the database, never published (see LeftBehind), and whether it is what is on the screen
  const leftover = storedChange(state, me);
  const onDraft = dirty && !!steps.from.isDraft;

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

  /** What the website has: what was published last, else the site as built */
  const onWebsite = useCallback(
    async (m: DocMeta | null) => {
      const isPublished = !!m && m.publishedRev > 0;
      const d = (isPublished && (await stored('published'))) || (await built());
      if (d) return d;
      // Only something that has never been on the website may start empty. A page that is, or was, on the
      // website must not open as a blank one: whatever was then typed would replace the whole page.
      if (isPublished) throw new Problem('What the website has could not be loaded', 'It is not opened, because an empty page here could replace the real one.');
      return blank(kind, entry.title);
    },
    [stored, built, kind, entry.title],
  );
  /** What to show: the changes kept on this computer, else what the website has. */
  const open = useCallback(
    async (m: DocMeta | null) => {
      // changes not published yet are kept on this computer, and shown in place of what is stored
      const kept = readUnsent(me, site, entry.id);
      const u = kept && !cannotShow(kept.data) ? kept : null;
      if (kept && !u) dropUnsent(me, site, entry.id);
      const storedVersion = await onWebsite(m).catch((e) => {
        if (!u) throw e;
        return null; // what is kept here opens all the same: it may be an older version, brought back to take its place
      });
      const d = u ? u.data : storedVersion;
      const why = cannotShow(d);
      if (why) throw new Problem(why);
      // written out only once known to be sound: a document nested without end cannot even be written out
      onSite.current = cannotShow(storedVersion) ? '' : JSON.stringify(storedVersion);
      const isSameFile = u?.file === entry.changed;
      begin(d, u ? { rev: isSameFile ? u.from : OLD_FILE, isDraft: u.draft } : { rev: m ? m.rev : 0 }, isSameFile ? u?.steps : []);
      asOpened.current = steps.now;
      await resolveMedia(backend, site, d);
      setData(d);
      setFormKey((k) => k + 1);
      setDirty(!!u);
      setSaved(!!u);
      setLoadError(null);
    },
    [backend, site, me, entry.id, entry.changed, onWebsite],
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
    if (keepUnsent(me, site, entry.id, { data: dataNow.current, from: steps.from.rev, file: entry.changed, draft: steps.from.isDraft, steps: steps.past })) setSaved(true);
    else setTrouble({ list: [NOT_KEPT] });
  }, [me, site, entry.id, entry.changed, steps]);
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

  /** Puts the version that the steps are at on screen, and keeps it on this computer unless it is just what is stored. */
  const put = useCallback(
    (next: any) => {
      dataNow.current = next;
      const same = steps.now === onSite.current;
      dirtyNow.current = !same;
      setData(next);
      setDirty(!same);
      setSaved(false);
      setNotice(null);
      if (same) forget();
      else keepSoon();
    },
    [keepSoon, forget, steps],
  );
  /** Another version of the whole page comes on screen, as a step of its own. */
  const replace = (next: any, from?: From) => {
    add(next, '', { from });
    put(next);
    setFormKey((k) => k + 1); // the page's text editor starts from what it is given, so it is drawn again
  };

  const ref = () => ({ id: entry.id, kind, title: titleOf(kind, dataNow.current, entry.title) });

  /** This is the page's record now, as far as this editor goes by it */
  const goBy = (m: DocMeta) => {
    setRev(m.rev);
    setState(m);
    onSaved(m);
  };
  /** The page is compared with what the website has by now. Answers which version of the record that is */
  const catchUp = async (): Promise<number> => {
    if (newer || !onSite.current) {
      const now = await onWebsite(newer || state);
      const why = cannotShow(now);
      if (why) throw new Problem(why);
      onSite.current = JSON.stringify(now);
    }
    if (newer) goBy(newer);
    return newer ? newer.rev : rev;
  };
  /** Carries out one action. An action that answers null was called off by the person: nothing has changed. */
  async function run(label: string, action: () => Promise<DocMeta | null>, done: Note | null): Promise<DocMeta | null> {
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
      if (e instanceof ConflictError) onStale(); // the list is read again, so that reopening really does bring the latest version
      return null;
    } finally {
      setBusy('');
    }
  }

  /** Changes the website, once the person has confirmed it is them if their sign-in is too old for that. */
  const toWebsite = async (action: PublishAction, content: any | null, over = rev): Promise<DocMeta | null> => ((await confirm()) ? backend.publish(site, ref(), action, content, over) : null);
  /** Answers whether it was published. (What it asks or refuses has its counterpart in whyLook, Unpublished.tsx) */
  const publish = async (isWithOthers = false): Promise<boolean> => {
    closeVersions();
    const sent = dataNow.current;
    // the publish step makes these same checks, but it can only tell a log; here the person who can fix it is told
    const found = wouldBeRefused(kind, sent);
    setUnready(found);
    if (found.length) {
      setNotice(null);
      setTrouble(null);
      if (found[0].at.length) lead(found[0].at);
      return false;
    }
    // nobody looks at it after them, so someone else's change is never replaced without a word
    if (isOlder && !(await ask({ title: by && by !== me ? `Replace what ${by} published?` : 'Replace the newer version?', why: 'This page was changed after you started.', yes: 'Replace', look: by ? ['Look first', () => setShowVersions(true)] : undefined }))) return false;
    if (leftover && !onDraft && !(await ask({ title: 'This also throws away the old draft', yes: 'Publish' }))) return false;
    const m = await run(
      'publish',
      async () => {
        await checkUploads(backend, site, sent, media);
        return toWebsite('publish', sent, await catchUp());
      },
      isWithOthers ? null : { words: 'Published. Online in a few minutes.', why: 'Everyone on the list gets an email about it.', hint: isOnSite ? undefined : hint },
    );
    if (!m) return false;
    onSite.current = JSON.stringify(sent);
    steps.from = { rev: m.rev };
    // anything still changed while it was on its way is not published: it is kept, like any other change
    const same = JSON.stringify(dataNow.current) === onSite.current;
    dirtyNow.current = !same;
    setDirty(!same);
    if (same) forget();
    else keepNow();
    return true;
  };
  /** The page is as the website has it again. One that is only here goes as a whole */
  const discard = async () => {
    if (isOnlyHere) {
      closeVersions();
      forget();
      setDirty(false);
      return onGone({ data: dataNow.current, from: steps.from.rev, file: entry.changed, steps: steps.past });
    }
    try {
      const now = await catchUp();
      const theirs = JSON.parse(onSite.current);
      await resolveMedia(backend, site, theirs);
      replace(theirs, { rev: now });
      closeVersions();
      setTrouble(null);
      setNotice({ words: isOlder ? 'Yours is put aside.' : 'Thrown away.', undo: () => undo() });
    } catch (e: any) {
      setTrouble({ list: [saying(e)] });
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
  /** Shows an earlier version in place of the page, or the page again */
  const lookAt = async (version: Version | null) => {
    if (version) await resolveMedia(backend, site, version.data);
    setLooking(version);
    setFormKey((k) => k + 1);
  };
  const closeVersions = () => {
    setShowVersions(false);
    if (looking) lookAt(null);
  };
  /** The pages that list others are kept with the menus and footer: what is not open stays as it is now */
  const ofThisPage = (old: any) => {
    const now = dataNow.current;
    const open = menus ? '' : VIEWS[view];
    return open ? { ...now, [open]: old[open] } : { ...old, ...Object.fromEntries(Object.values(VIEWS).map((name) => [name, now[name]])) };
  };
  /** An older version takes the place of what is on screen */
  const bringBack = async (old: any) => {
    const next = JSON.stringify(old);
    if (dirty && next === onSite.current) return discard();
    if (next === steps.now) {
      closeVersions();
      return setNotice({ words: 'The page is like this already' });
    }
    if (dirty && !(await ask({ title: 'Replace your changes with this version?', why: 'Undo brings them back.', yes: 'Replace' }))) return;
    await resolveMedia(backend, site, old);
    replace(old, { rev: steps.from.rev });
    closeVersions();
    setNotice({ words: 'Brought back. Publish it to put it on the website.' });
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
      replace(d, { rev, isDraft: true });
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
  const putBack = async (isSure = false) => {
    if (busy || !removed) return;
    if (!isSure && !(await ask({ title: `Put “${titleOf(kind, data, entry.title)}” back on the website?`, yes: 'Put back' }))) return;
    if (await run('restore', () => toWebsite('restore', null), { words: 'Back on the website in a few minutes.' })) keepNow();
  };
  /** Goes one step back (or forward again): the page is drawn afresh from that version. */
  const travel = (to: 'past' | 'future') => {
    const next = locked ? null : go(to);
    if (!next) return;
    put(next.doc);
    // (steps from another day may bring back a picture that has not been shown today)
    resolveMedia(backend, site, next.doc).then(() => setFormKey((k) => k + 1));
    if (/Phone([.]|$)/.test(next.where)) setPhone(true); // seen only as on a phone
  };
  const undo = () => travel('past');
  const redo = () => travel('future');

  /** There is no such step, but many press Ctrl+S all the same */
  const save = () => {
    keepNow();
    setNotice(dirty ? { words: 'Saved here', why: 'On this computer only, until it is published.' } : { words: 'Nothing has changed' });
  };

  // the page that lists the stories, the homepage and the end of every story show others: as they are now
  const [stories, setStories] = useState<Record<string, any> | null>(null);
  const showsStories = kind === 'home' || kind === 'story' || view === 'stories' || under === 'settings.home' || under.startsWith('story.');
  useEffect(() => {
    if (!showsStories) return;
    let cancelled = false;
    newerStories(backend, site, index).then((all) => !cancelled && setStories(all));
    return () => void (cancelled = true);
  }, [showsStories, backend, site, index]);

  /** The page's window goes to a place in the document, and opens what is changed there */
  const lead = (at: Way) => {
    if (at.some((step) => /Phone$/.test(String(step)))) setPhone(true); // seen only as on a phone
    stage.enter();
    send({ type: 'go', path: at });
  };
  // what has been put right goes from the list
  useEffect(() => {
    if (!unready.length) return;
    const timer = setTimeout(() => setUnready(wouldBeRefused(kind, dataNow.current)), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const removed = !!(state && state.deleted);
  const isOnSite = !isNew || !!(state && state.publishedRev > 0);
  const isOnlyHere = isNew && !state;
  // these changes were begun on an older version than the one they would replace
  const isOlder = dirty && (!!newer || steps.from.rev !== rev);
  // who changed it since. Nobody from here, if it was its file in the repository: Earlier versions does not have that
  const last = newer || state;
  const by = steps.from.rev === OLD_FILE && !newer ? '' : (last && (last.publishedBy || last.by)) || 'Someone else';

  /* ---- the page's own window */

  const [picking, setPicking] = useState<{ id: number; many: boolean } | null>(null);
  const [refusals, setRefusals] = useState(0);
  // the last change that came from there
  const ack = useRef(0);
  const hear = useRef<(m: any) => void>(() => undefined);
  hear.current = (m) => {
    if (m.turn !== turn) return;
    // an earlier version is only looked at
    if (looking && m.type !== 'open') {
      if (m.type !== 'broken') return;
      closeVersions();
      return setTrouble({ list: [{ words: 'That version cannot be drawn', why: String(m.why).slice(0, 160) }] });
    }
    if (m.type === 'patch' || m.type === 'list') {
      if (!Number.isInteger(m.seq)) return;
      ack.current = m.seq;
      if (!dataNow.current || changeProblem(kind, dataNow.current, m)) return setRefusals((n) => n + 1); // the document is sent back as it is, so the page shows it again
      // (an action on the page, such as moving a section, has a name of its own in `step`, and is a step of its own for undo)
      const next = applyChange(kind, dataNow.current, m);
      add(next, [...(Array.isArray(m.path) ? m.path : ['page']), ...(typeof m.step === 'string' ? [m.step.slice(0, 60)] : [])].map(String).join('.'), { isTyped: true });
      put(next);
    } else if (m.type === 'undo') undo();
    else if (m.type === 'redo') redo();
    else if (m.type === 'pick' && Number.isInteger(m.id)) setPicking({ id: m.id, many: m.many === true });
    else if (m.type === 'phone') setPhone(m.on === true);
    else if (m.type === 'take-off') takeOff();
    else if (m.type === 'put-back') putBack();
    else if (m.type === 'throw-away' && isOnlyHere && !busy) discard();
    else if (m.type === 'save') save();
    else if (m.type === 'broken') {
      const why = String(m.why).slice(0, 160);
      if (!steps.past.length || steps.now === asOpened.current) {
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
  const locked = !!busy || !!looking; // while something is on its way the page takes no changes
  const stand = removed ? 'off' : isOnSite ? 'on' : 'new';
  const toStand: Tool | undefined =
    kind !== 'page' && kind !== 'story'
      ? undefined
      : {
          on: { name: 'Take off the website', icon: <TrashIcon />, on: takeOff, off: !!busy || dirty, isDanger: true },
          off: { name: 'Put back on the website', icon: <ForwardIcon />, on: () => putBack(true), off: !!busy },
          new: { name: `Throw this ${kind} away`, icon: <TrashIcon />, on: discard, off: !!busy, isDanger: true },
        }[stand];
  useEffect(() => {
    if (!data || !started) return;
    const shown = looking ? { data: looking.data, changed: looking.changed } : { data };
    send({ type: 'doc', turn, kind, docId: entry.id, ...shown, formKey, locked, stand, dirty, view, menus, focus, under, again, phone, ack: ack.current, site: shared.site, home: shared.home, stories, index, media, uploaded, pending: pendingMedia() });
  }, [started, send, turn, kind, entry.id, data, looking, formKey, locked, stand, dirty, view, menus, focus, under, again, phone, shared, stories, index, media, uploaded, refusals]);
  // opened for one of its settings
  const isShown = !!data && !!started;
  useEffect(() => {
    if (isShown && focus && focus !== 'body' && (kind === 'page' || kind === 'story')) lead([focus]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShown]);
  const hint = hintOf(kind, data, (setting) => lead([setting]));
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
        state={looking ? { words: 'Earlier version' } : stateOf({ meta: state, dirty, saved, busy, isNew })}
        hint={hint}
        undo={undo}
        redo={redo}
        canUndo={!locked && !removed && steps.past.length > 0}
        canRedo={!locked && !removed && steps.future.length > 0}
        phone={phone}
        onPhone={setPhone}
        onVersions={() => (showVersions ? closeVersions() : setShowVersions(true))}
        isLooking={showVersions}
        onSettings={() => send({ type: 'settings' })}
        toStand={toStand}
        onPublish={publish}
        canPublish={!locked && !removed && dirty}
        isBusy={locked}
      />
      <LeftBehind id={entry.id} meta={state} opened={onDraft} busy={!!busy} onOpen={openDraft} onThrowAway={throwDraftAway} />
      {isOlder && !busy && <Newer by={by} me={me} onShow={discard} onKeep={keepMine} />}
      {unready.length > 0 && !trouble && (
        <Troubles
          title="Not published yet. Please put this right:"
          list={unready.map(({ words, at }) => ({ words, why: whyOf(words), go: at.length ? () => lead(at) : undefined }))}
          onClose={() => setUnready([])}
        />
      )}
      {trouble && <Troubles {...trouble} onClose={() => setTrouble(null)} />}
      {notice && <Notice {...notice} onGone={() => setNotice(null)} />}
      {picking && <Pictures many={picking.many} onClose={() => picked([])} onPick={(all) => picked(all.map(({ path }) => path))} />}
      {showVersions && (
        <Versions
          key={rev}
          id={entry.id}
          kind={kind}
          before={() => loadByHand(site, entry)}
          changed={entry.changed}
          part={kind === 'site' ? ofThisPage : undefined}
          onShow={lookAt}
          onThrowAway={dirty && !busy && onSite.current ? discard : undefined}
          onRestore={bringBack}
          onClose={closeVersions}
        />
      )}
    </>
  );
}
