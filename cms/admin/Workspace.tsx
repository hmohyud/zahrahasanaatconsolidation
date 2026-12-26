/** The editor itself, once someone is signed in: the one bar at the top, and below it the open page as visitors see it */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { clearDemoData } from '../backend/demo';
import { Access, Backend, CmsUser, DocMeta, Problem, SITES, SiteId } from '../backend/types';
import Activity from './Activity';
import { liveAddress, startOf, useClosesWithBack, useTrail } from './address';
import { CmsContext, useAgainOnline, type CmsContextValue } from './context';
import { Asking, Line, Notice, saying, type Ask, type Note, type Question } from './Dialog';
import DocEditor, { OpenHow, titleOf } from './DocEditor';
import HekEditor from './HekEditor';
import { BackIcon, ChevronDownIcon, ChevronUpIcon, DotsIcon, HomeIcon } from './icons';
import { dropUnsent, keepUnsent, readUnsent, unsentIds, type Unsent } from './local';
import NewDoc, { blank, freeName } from './NewDoc';
import NoEmail from './NoEmail';
import { IconButton } from './PageBar';
import Pages, { HOME, type Place, type Row } from './Pages';
import People, { waitingFor } from './People';
import Recovery from './Recovery';
import { ConfirmSignIn, signInProblem, type Confirming } from './SignIn';
import StageFrame, { useStage } from './Stage';
import { goesOn, noSteps, type Steps } from './steps';
import { useMedia } from './text/beside';
import { tip } from './Tip';
import { whyLook, type Other } from './Unpublished';
import { BaselineEntry, checkUploads, docIdFor, LOOK, MediaEntry, loadBaselineIndex, loadMediaList, mergeMetas, nameOf, slugOf } from './util';

// set while the bar at the top is folded away, so a new tab opens the same way
const BAR_HIDDEN = 'zh-cms-bar-hidden';
/** How often the document list is read again while the editor is in view, so that other people's changes show up. */
const REFRESH_SECONDS = 60;
/** Coming back to the editor's window reads it again too, unless it was read this recently. */
const FRESH_ENOUGH_SECONDS = 15;

/**
 * If a document's editor fails while it is being drawn, the rest of the editor
 * stays up and `fallback` is shown in its place. Without this, one document
 * that cannot be drawn would take the whole screen down, list and all.
 */
class Fence extends React.Component<{ children: React.ReactNode; fallback: (message: string) => React.ReactNode }, { failed: string | null }> {
  state = { failed: null as string | null };
  static getDerivedStateFromError(e: any) {
    return { failed: String((e && e.message) || e).slice(0, 200) };
  }
  render() {
    return this.state.failed === null ? this.props.children : this.props.fallback(this.state.failed);
  }
}

/** Behind an open menu */
function Backdrop({ onClose }: { onClose: () => void }) {
  useClosesWithBack(onClose);
  return <div className="cms-backdrop" onClick={onClose} />;
}

export default function Workspace({ backend, user, access }: { backend: Backend; user: CmsUser; access: Access }) {
  const allowed = SITES.filter((s) => access.sites.includes(s.id));
  const [start] = useState(() => {
    const place = startOf(user.email);
    return place && access.sites.includes(place.site) ? place : null;
  });
  const [site, setSite] = useState<SiteId>(start ? start.site : allowed[0].id);
  const [baseline, setBaseline] = useState<BaselineEntry[]>([]);
  const [metas, setMetas] = useState<Record<string, DocMeta>>({});
  const [created, setCreated] = useState<BaselineEntry[]>([]);
  // new pages with changes kept on this computer, not published yet (so not in the database)
  const [localOnly, setLocalOnly] = useState<BaselineEntry[]>([]);
  // every site's own list of pages, for "All pages"
  const [indexes, setIndexes] = useState<Partial<Record<SiteId, BaselineEntry[]>>>({});
  const [media, setMedia] = useState<MediaEntry[]>([]);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useAgainOnline(() => window.location.reload(), !!error);

  // what is open; `count` goes up every time a document is opened, so that opening one again loads it afresh instead of reusing what was on screen
  const [open, setOpen] = useState<{ place: Place | null; count: number }>({ place: null, count: 0 });
  const [wanted, setWanted] = useState(''); // clicked, and waiting for the list to be read again
  const pendingOpen = useRef<Place | null>(start); // where to go once the site has loaded
  const [note, setNote] = useState<Note | null>(null); // why the open document was opened again, or where the one before it went
  const leaving = useRef<(() => void) | null>(null); // what is still to be done once another page has come
  // what can be undone on every page that was open
  const steps = useRef(new Map<string, Steps>());
  const stepsOf = (id: string): Steps => {
    const key = `${site}|${id}`;
    if (!steps.current.has(key)) steps.current.set(key, noSteps());
    return steps.current.get(key)!;
  };
  const stage = useStage();
  const { listen, send, enter } = stage;
  const [drawn, setDrawn] = useState(0);

  // ('leave': what is not published is shown to somebody who wants to sign out)
  const [menu, setMenu] = useState<'pages' | 'account' | 'publish' | 'leave' | null>(null);
  const [screen, setScreen] = useState<'people' | 'activity' | 'page' | 'story' | null>(null);
  const [question, setQuestion] = useState<(Question & { done: (is: boolean) => void }) | null>(null);
  // publishing waits for this: the person signs in again, here, because their sign-in is too old for it
  const [confirming, setConfirming] = useState<(Confirming & { done: (confirmed: boolean) => void }) | null>(null);
  // where the open page puts what it has in the bar
  const [stateSlot, setStateSlot] = useState<HTMLElement | null>(null);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const [menuSlot, setMenuSlot] = useState<HTMLElement | null>(null);
  const isSmall = useMedia('(max-width: 719px)');
  const isNarrow = useMedia('(max-width: 999px)'); // (the state of the page is part of its name there, and nothing to press)
  // the page as on a phone, or as on a computer: a screen shows it its own way unless somebody wants the other
  const [isOther, setOther] = useState(false);
  const phone = isSmall !== isOther;
  const setPhone = useCallback((on: boolean) => setOther(on !== isSmall), [isSmall]);

  // the bar can be folded away to see more of the page; a small tab at the top brings it back
  const [barHidden, setBarHidden] = useState(() => {
    try {
      return window.localStorage.getItem(BAR_HIDDEN) === '1';
    } catch {
      return false;
    }
  });
  const hideButton = useRef<HTMLButtonElement>(null);
  const showTag = useRef<HTMLButtonElement>(null);
  const folded = useRef(false);
  const foldBar = (hidden: boolean) => {
    setMenu(null);
    folded.current = true;
    setBarHidden(hidden);
    try {
      if (hidden) window.localStorage.setItem(BAR_HIDDEN, '1');
      else window.localStorage.removeItem(BAR_HIDDEN);
    } catch {
      /* private browsing: folded for now only */
    }
  };
  // the keyboard goes with the button that was pressed, to where it now is
  useEffect(() => {
    if (!folded.current) return;
    folded.current = false;
    (barHidden ? showTag : hideButton).current?.focus();
  }, [barHidden]);

  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // the same list as `metas`, readable the moment a re-read comes back (state is only seen at the next draw)
  const metasNow = useRef<Record<string, DocMeta>>({});
  const siteNow = useRef(site);
  siteNow.current = site;
  const openNow = useRef(open);
  openNow.current = open;

  // one line in the activity log per visit
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('zh-cms-noted')) return;
      window.sessionStorage.setItem('zh-cms-noted', '1');
    } catch {
      /* private browsing: note it anyway */
    }
    backend.noteSignIn().catch(() => undefined);
  }, [backend]);

  /** Folds newly read records into the list. A record is only ever replaced by a newer one. */
  const take = useCallback((docs: DocMeta[]) => {
    const next = mergeMetas(metasNow.current, docs);
    if (next === metasNow.current) return;
    metasNow.current = next;
    setMetas(next);
  }, []);

  /** Shows a document (or none), always in a fresh editor that starts from the newest record the list has. */
  const show = useCallback((place: Place | null) => {
    setOpen(({ count }) => ({ place, count: count + 1 }));
    setWanted('');
    setNote(null);
    leaving.current?.();
    leaving.current = null;
  }, []);

  const reading = useRef<{ site: SiteId; done: Promise<void> } | null>(null);
  const readAt = useRef(0);
  // true while the database itself keeps the list up to date (Backend.watchDocs), so it need not be read again
  const watching = useRef(false);
  /**
   * Reads the document list again, so that what other people have done shows
   * up without reloading the page: the newer record of anything they changed
   * (without it, publishing such a document would be refused for ever). A read
   * already on its way is waited for, not doubled, and with `unlessReadWithin`
   * (milliseconds) a list read that recently is left as it is. It never
   * touches the open document: what happens to that is decided where the list
   * is drawn.
   */
  const refresh = useCallback(
    (unlessReadWithin = 0): Promise<void> => {
      const forSite = siteNow.current;
      // the database is already telling this window about every change as it happens: nothing to read
      if (watching.current) return Promise.resolve();
      if (reading.current && reading.current.site === forSite) return reading.current.done;
      if (unlessReadWithin && Date.now() - readAt.current < unlessReadWithin) return Promise.resolve();
      const mine: { site: SiteId; done: Promise<void> } = { site: forSite, done: Promise.resolve() };
      mine.done = backend
        .listDocs(forSite)
        .then((docs) => {
          if (siteNow.current !== forSite) return; // the other site was chosen meanwhile
          readAt.current = Date.now();
          take(docs);
        })
        .finally(() => {
          if (reading.current === mine) reading.current = null;
        });
      reading.current = mine;
      return mine.done;
    },
    [backend, take],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    show(null);
    setCreated([]);
    setError('');
    // nothing of the site just left may be listed, opened or mixed into this site's records
    setBaseline([]);
    metasNow.current = {};
    setMetas(metasNow.current);
    readAt.current = 0;
    watching.current = false;
    // Where the database can tell the editor about changes as they happen, it does. After the first answer that
    // costs one database read for each document that changes; reading the whole list again costs one for every
    // document every time, which, done every minute by a few people, would use up the free daily allowance.
    let stopWatching: (() => void) | null = null;
    const firstDocs: Promise<DocMeta[]> = backend.watchDocs
      ? new Promise((resolve) => {
          let first = true;
          stopWatching = backend.watchDocs!(
            site,
            (docs) => {
              if (cancelled) return;
              watching.current = true;
              readAt.current = Date.now();
              if (first) {
                first = false;
                resolve(docs);
              } else take(docs);
            },
            () => {
              // it cannot go on: back to reading the list (on opening, after each change, and every minute)
              watching.current = false;
              if (first) {
                first = false;
                resolve(backend.listDocs(site));
              }
            },
          );
        })
      : backend.listDocs(site);
    Promise.all([loadBaselineIndex(site), firstDocs, loadMediaList(site)])
      .then(([index, docs, mediaList]) => {
        if (cancelled) return;
        setBaseline(index);
        metasNow.current = Object.fromEntries(docs.map((d) => [d.id, d]));
        setMetas(metasNow.current);
        readAt.current = Date.now();
        setMedia(mediaList);
        // new pages that so far exist only as changes kept on this computer
        const known = new Set([...index.map((b) => b.id), ...docs.map((d) => d.id)]);
        const unsent = unsentIds(user.email, site);
        setLocalOnly(
          unsent
            .filter((id) => !known.has(id) && /^(page|story)[.][a-z0-9-]+$/.test(id))
            .map((id) => {
              const kind = id.startsWith('story.') ? 'story' : 'page';
              return { id, kind, title: titleOf(kind, readUnsent(user.email, site, id)?.data, slugOf(id)) } as BaselineEntry;
            }),
        );
        setLoading(false);
        const want = pendingOpen.current;
        pendingOpen.current = null;
        show(want && want.site === site && (known.has(want.id) || unsent.includes(want.id)) ? want : { site, id: HOME[site], view: '', menus: false, focus: '', under: '' });
      })
      .catch(() => {
        if (cancelled) return;
        setError('The pages could not be loaded');
        setLoading(false);
      });
    return () => {
      cancelled = true;
      watching.current = false;
      if (stopWatching) stopWatching();
    };
  }, [backend, site, show, take, user.email]);

  // The list is read again whenever the window is come back to, and every
  // minute while it is in view, so whoever keeps the editor open sees what the
  // others have published. (After everything done here, and after a refused
  // change, it is read again too: see below.)
  // "Come back to" includes every click from the page's window back onto the
  // editor's own buttons, which happens all the time while editing, so a list
  // read in the last few seconds is not read again for that alone: each read
  // costs one database read for every document in the list.
  useEffect(() => {
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const failed = () => undefined; // a failed re-read changes nothing; the next one will do
    const back = () => {
      if (visible()) refresh(FRESH_ENOUGH_SECONDS * 1000).catch(failed);
    };
    const minute = () => {
      if (visible()) refresh().catch(failed);
    };
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    const timer = setInterval(minute, REFRESH_SECONDS * 1000);
    return () => {
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', back);
      clearInterval(timer);
    };
  }, [refresh]);

  const rows = useMemo(() => {
    const known = new Set(baseline.map((b) => b.id));
    const fromStore: BaselineEntry[] = Object.values(metas)
      .filter((m) => !known.has(m.id))
      .map((m) => ({ id: m.id, kind: m.kind, title: m.title }));
    const extra = [...created, ...localOnly.filter((l) => !created.some((c) => c.id === l.id))].filter((c) => !known.has(c.id) && !metas[c.id]);
    return [...baseline.map((b) => ({ ...b, isNew: false })), ...[...fromStore, ...extra].map((b) => ({ ...b, isNew: true }))].map((b) => ({
      ...b,
      title: (metas[b.id] && metas[b.id].title) || b.title,
      meta: metas[b.id] || null,
    }));
  }, [baseline, metas, created, localOnly]);
  const rowsNow = useRef(rows);
  rowsNow.current = rows;

  const { place, count } = open;
  const trail = useTrail(user.email, (to) => {
    const isThere = access.sites.includes(to.site) && (to.site !== site || rows.some((r) => r.id === to.id));
    if (isThere) go({ ...to, again: true });
    else if (place && current) trail.arrive(place, name);
  });
  // what is to be edited at once can only be so if the keyboard is in the page's window
  useEffect(() => {
    if (place?.focus) enter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const current = rows.find((r) => r.id === place?.id) || null;
  // (which of the pages that are kept with the menus and footer it is)
  const part = !place?.menus ? place?.view || '' : place.focus === LOOK ? LOOK : '';
  const name = current ? nameOf(current, part) : 'Opening…';
  useEffect(() => {
    if (current && place) trail.arrive(place, name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const liveRev = current?.meta ? current.meta.rev : 0;
  // The version of its record the open editor is working from: the one it was
  // opened with, then each one its own changes produced. Noted as the editor
  // is first drawn, so it is exactly the record that editor was handed.
  const openFrom = useRef({ count: -1, rev: 0 });
  // What it last said about itself: whether it holds changes that are not published. `told` stays false until it has
  // said anything, so "nothing unsaved" is never merely assumed.
  const editor = useRef({ told: false, dirty: false });
  if (openFrom.current.count !== count) {
    openFrom.current = { count, rev: liveRev };
    editor.current = { told: false, dirty: false };
  }
  // the list now has a newer record than the open editor started from: what it shows is no longer the latest
  const stale = !!current && liveRev > openFrom.current.rev;
  const changedByMe = !!current?.meta && current.meta.by === user.email;
  // A newer record of the person's own is nearly always this window's own
  // change, read back a moment before its answer arrived. Only if it is still
  // newer a few seconds on was it made somewhere else.
  const [mineElsewhere, setMineElsewhere] = useState(false);
  const isElsewhere = stale && (!changedByMe || mineElsewhere);
  useEffect(() => {
    setMineElsewhere(false);
    if (!stale || !changedByMe) return;
    const later = setTimeout(() => setMineElsewhere(true), 4000);
    return () => clearTimeout(later);
  }, [stale, changedByMe, count]);

  /** What the open document's editor reports. Reports from one that has since been closed are ignored. */
  const report = useCallback((dirty: boolean) => {
    if (openNow.current.count === count) editor.current = { told: true, dirty };
  }, [count]);

  const asked = useRef(0);
  /** Reads the list again, then shows the document: nobody is ever started off from an out-of-date record. */
  const fetchAndShow = useCallback(
    (to: Place) => {
      const mine = ++asked.current;
      setWanted(to.id);
      send({ type: 'opening' });
      // a read that was already on its way may have started before someone else's change: wait for it, then read once more
      const wait = reading.current ? reading.current.done.catch(() => undefined) : Promise.resolve();
      wait
        .then(() => refresh())
        .catch(() => undefined) // offline: open it from what is known; its own loading will say what is wrong
        .then(() => {
          if (asked.current === mine && siteNow.current === to.site) show(to);
        });
    },
    [refresh, show, send],
  );
  /** Goes to a document on either site. */
  const go = useCallback(
    (to: Partial<Place> & { id: string }) => {
      const target: Place = { site: siteNow.current, view: '', menus: false, focus: '', under: '', ...to };
      if (!access.sites.includes(target.site)) return;
      if (!target.again) trail.leave(target);
      setMenu(null);
      if (target.site === siteNow.current) return fetchAndShow(target);
      // the other site's list is loaded first; then this is opened (see where each site is loaded)
      pendingOpen.current = target;
      setSite(target.site);
    },
    [access.sites, fetchAndShow, trail],
  );
  /** A link or button on the page itself, or a cog. */
  const openLinked = useCallback(
    (id: string, { site: to = siteNow.current, view = '', menus = false, focus = '' }: OpenHow = {}) => {
      const isHere = to === siteNow.current;
      if (isHere && !rowsNow.current.some((r) => r.id === id)) return setNote({ words: 'That page cannot be changed here' });
      // the menus opened from a page are shown over that page
      const here = menus && isHere ? openNow.current.place : null;
      const over = !here ? {} : here.id === 'settings.site' ? { view: here.view, under: here.under } : { under: here.id };
      go({ site: to, id, view, menus, focus, ...over });
    },
    [go],
  );
  const back = () => window.history.back();
  const reopen = useCallback(() => {
    if (openNow.current.place) fetchAndShow({ ...openNow.current.place, focus: '' });
  }, [fetchAndShow]);

  /** A page that was only ever here is thrown away: back to where one came from, and for a while it can be had again */
  const throwAway = ({ id, kind, title }: Row, was: Omit<Unsent, 'at'>) => {
    const but = (all: BaselineEntry[]) => all.filter((one) => one.id !== id);
    leaving.current = () => {
      setCreated(but);
      setLocalOnly(but);
      setNote({
        words: 'Thrown away.',
        undo: () => {
          keepUnsent(user.email, site, id, was);
          setCreated((all) => [...but(all), { id, kind, title }]);
          go({ id });
        },
      });
    };
    if (trail.isAtStart) go({ id: HOME[site] });
    else setTimeout(back); // (what is open over the page has to be closed by then: Back would close that)
  };

  const refusedAt = useRef(0);
  /** An editor's own change went through: its record is now the newest, and the list is read again to see what else has changed. */
  const saved = useCallback(
    (m: DocMeta) => {
      take([m]);
      // only the open editor's own changes move the version it works from on (not those of an editor already closed)
      if (openNow.current.count === count && m.id === openNow.current.place?.id && m.rev > openFrom.current.rev) {
        openFrom.current.rev = m.rev;
        redraw();
      }
      refusedAt.current = 0;
      setNote(null);
      refresh().catch(() => undefined);
    },
    [take, refresh, count],
  );
  /** An editor's change was refused because someone else got there first: read the list again, so the newer record is known. */
  const refused = useCallback(() => {
    refusedAt.current = Date.now();
    refresh().catch(() => undefined);
  }, [refresh]);

  // When the open document is changed elsewhere and nothing is unsaved in it,
  // it is simply opened again, so nobody starts typing into an old copy.
  // Unsaved changes are never touched: then a line above the document says
  // what happened, and the person decides (`newer` in its editor). Done before
  // the screen is painted, so the line does not flash up first.
  useLayoutEffect(() => {
    if (!isElsewhere || !place || editor.current.dirty) return;
    const justRefused = Date.now() - refusedAt.current < 15000;
    refusedAt.current = 0;
    show({ ...place, focus: '' });
    const words = changedByMe ? 'You changed this page in another window' : `${current?.meta?.by || 'Someone else'} has just changed this page`;
    setNote({ words: justRefused ? `Not done. ${words}` : words, why: 'It was opened again, as it is now.' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isElsewhere, place]);

  // every site's own list of pages, for "All pages" (this site's also comes with its records, read above)
  const siteIds = allowed.map((s) => s.id).join(',');
  useEffect(() => {
    let cancelled = false;
    Promise.all(allowed.map((s) => loadBaselineIndex(s.id).then((ix) => [s.id, ix] as const).catch(() => [s.id, [] as BaselineEntry[]] as const))).then((pairs) => {
      if (!cancelled) setIndexes(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteIds]);

  /** Whether this person may publish, or change the list of people, now. If their sign-in is too old for it, they are asked to sign in again, here (see ConfirmSignIn). */
  const confirmFor = useCallback(
    async (what: Confirming['what']): Promise<boolean> => {
      let how: Awaited<ReturnType<Backend['mustConfirm']>>;
      try {
        how = await backend.mustConfirm();
      } catch (e: any) {
        const said = signInProblem(e);
        throw said ? new Problem(said.words, said.why) : e;
      }
      if (how === null) return true;
      const by = how;
      return new Promise((done) => setConfirming({ how: by, what, done }));
    },
    [backend],
  );
  // one at a time: what someone is about to say yes to is never exchanged for something else
  const isAsking = useRef(false);
  const ask: Ask = useCallback(async (q) => {
    if (isAsking.current) return false;
    isAsking.current = true;
    const is = await new Promise<boolean>((done) => setQuestion({ ...q, done }));
    isAsking.current = false;
    return is;
  }, []);
  useEffect(
    () =>
      listen((m) => {
        if (m.type === 'drawn' && Number.isInteger(m.turn)) setDrawn(m.turn);
        else if (m.type === 'find') setMenu('pages');
        else if (m.type === 'new-story' && siteNow.current === 'zh') setScreen('story'); // its window comes up, no more
      }),
    [listen],
  );

  // everything else that was changed and not published, on either site. (What the page before this one still had to keep, it keeps as it goes)
  useEffect(redraw, [count]);
  const waiting = allowed.map((s) => unsentIds(user.email, s.id).filter((id) => s.id !== site || id !== place?.id));
  const others: Other[] = useMemo(
    () => allowed.flatMap((s, i) => waiting[i].flatMap((id) => ((s.id === site ? rows : indexes[s.id]) || []).filter((row) => row.id === id).map((row) => ({ site: s.id, row })))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(waiting), rows, indexes, site],
  );
  const publishOthers = async (ids: string[], many: number) => {
    for (const id of ids) {
      const row = rowsNow.current.find((r) => r.id === id);
      const kept = readUnsent(user.email, site, id);
      if (!row || !kept) continue; // published in another window meanwhile
      try {
        const why = whyLook(row, kept, user.email);
        if (why) throw new Problem(why);
        await checkUploads(backend, site, kept.data, media);
        if (!(await confirmFor('publish'))) return setMenu(null);
        const meta = await backend.publish(site, { id, kind: row.kind, title: titleOf(row.kind, kept.data, row.title) }, 'publish', kept.data, kept.from);
        if (readUnsent(user.email, site, id)?.at === kept.at) dropUnsent(user.email, site, id);
        goesOn(stepsOf(id), kept.from, meta.rev);
        take([meta]);
      } catch (e: any) {
        refresh().catch(() => undefined);
        throw new Problem(`${nameOf(row)}: ${e?.message || 'that did not work'}`, e?.more);
      }
    }
    refresh().catch(() => undefined);
    setMenu(null);
    setNote({ words: `${many > 1 ? `${many} pages published` : 'Published'}. Online in a few minutes.`, why: 'Everyone on the list gets an email about each.' });
  };

  const ctx: CmsContextValue = useMemo(
    () => ({
      backend,
      site,
      me: user.email,
      live: place ? liveAddress(place) : '',
      confirm: () => confirmFor('publish'),
      ask,
      index: rows,
      stepsOf,
      media,
      uploaded,
      addUploaded: (path) => setUploaded((all) => (all.includes(path) ? all : [path, ...all])),
      stage,
      phone,
      setPhone,
      slots: { state: stateSlot, bar: barSlot, menu: menuSlot },
      closeMenus: () => setMenu(null),
      others: {
        list: others,
        isOpen: menu === 'publish' || menu === 'leave',
        toggle: () => setMenu((now) => (now === 'publish' || now === 'leave' ? null : 'publish')),
        open: ({ site: of, row }, setting = '') => go({ site: of, id: row.id, menus: row.kind === 'site', focus: setting }),
        signOut: menu === 'leave' ? () => backend.signOut() : undefined,
        publish: publishOthers,
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backend, site, user.email, place, confirmFor, ask, rows, media, uploaded, stage, phone, setPhone, stateSlot, barSlot, menuSlot, others, menu, go],
  );

  /** From the list: a page that was taken off comes back as it was, and opens */
  const putBack = async ({ id, kind, title, meta }: Row) => {
    setMenu(null);
    try {
      if (!(await confirmFor('publish'))) return;
      take([await backend.publish(site, { id, kind, title }, 'restore', null, meta!.rev)]);
      leaving.current = () => setNote({ words: 'Back on the website in a few minutes.' });
      go({ id });
    } catch (e) {
      refresh().catch(() => undefined);
      setNote(saying(e));
    }
  };

  /** Whoever has something that is not published sees it first */
  const leave = () => ((others.length || editor.current.dirty) && barSlot?.childElementCount ? setMenu('leave') : backend.signOut());

  const isOwner = access.role === 'owner';
  // requests about the People list that wait for this owner: looked at when the editor opens, and after that window closes
  const [requests, setRequests] = useState(0);
  const isPeople = screen === 'people';
  useEffect(() => {
    if (isOwner && !isPeople) backend.listPersonRequests().then((all) => setRequests(waitingFor(user.email, all).length), () => undefined);
  }, [backend, isOwner, isPeople, user.email]);
  const toggle = (which: 'pages' | 'account') => setMenu((now) => (now === which ? null : which));
  const item = (label: string, on: () => void, off = false, count = 0) => (
    <button type="button" role="menuitem" className="cms-menu-item" disabled={off} onClick={() => (setMenu(null), on())}>
      {label} {count > 0 && <span className="cms-badge">{count}</span>}
    </button>
  );
  const editorProps = current && { entry: current, meta: current.meta, newer: isElsewhere ? current.meta : null, onSaved: saved, onStale: refused, onReopen: reopen };
  const isHek = current?.kind === 'hek';

  return (
    <CmsContext.Provider value={ctx}>
      {/* (a click on anything else in the bar puts the open menu away) */}
      <header
        className={`cms-top${barHidden ? ' cms-top--hidden' : ''}`}
        onKeyDown={(e) => e.key === 'Escape' && setMenu(null)}
        onClick={(e) => menu && !(e.target as Element).closest('.cms-drop, [aria-expanded]') && setMenu(null)}
      >
        <div className="cms-btn-group cms-roomy" role="group" aria-label="Where to go">
          <IconButton name="Back" more="To where you were" icon={<BackIcon />} on={back} off={trail.isAtStart} />
          <IconButton name="Homepage" icon={<HomeIcon />} on={() => go({ site: allowed[0].id, id: HOME[allowed[0].id] })} />
        </div>
        <div className="cms-here">
          <button type="button" className="cms-btn cms-loc" {...tip('All pages', 'Go to any page, or add one')} aria-expanded={menu === 'pages'} onClick={() => toggle('pages')}>
            <b className="cms-where">{name}</b>
            <ChevronDownIcon />
          </button>
          <span className="cms-state" ref={setStateSlot} />
        </div>
        <div className="cms-tools" ref={setBarSlot} />
        <button type="button" className={`cms-avatar${requests ? ' cms-avatar--asked' : ''}`} {...tip(isSmall ? 'More' : 'Your account', requests ? 'A request about people waits for you' : isSmall ? '' : user.email)} aria-expanded={menu === 'account'} onClick={() => toggle('account')}>
          {isSmall ? <DotsIcon /> : (user.name || user.email || '?').trim().charAt(0).toUpperCase()}
        </button>
        <button ref={hideButton} type="button" className="cms-btn cms-btn--icon cms-btn--ghost cms-roomy" {...tip('Hide the bar')} onClick={() => foldBar(true)}>
          <ChevronUpIcon />
        </button>
        {menu && <Backdrop onClose={() => setMenu(null)} />}
        {menu === 'account' && (
          <div className="cms-drop cms-menu" role="menu" aria-label={isSmall ? 'More' : 'Your account'}>
            {isSmall && (
              <>
                <div className="cms-menu-part" ref={setMenuSlot} />
                <div className="cms-menu-part">
                  {item('Back', back, trail.isAtStart)}
                  {item('Hide the bar', () => foldBar(true))}
                </div>
              </>
            )}
            {isNarrow && ctx.live && current && !current.meta?.deleted && (!current.isNew || !!current.meta?.publishedRev) && (
              <a className="cms-menu-item" role="menuitem" href={ctx.live} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(null)}>
                See it on the website
              </a>
            )}
            <div className="cms-menu-who">{user.email}</div>
            {isOwner && item('Activity', () => setScreen('activity'))}
            {isOwner && item('People', () => setScreen('people'), false, requests)}
            {item('Sign out', leave)}
          </div>
        )}
        {menu === 'pages' && (
          <div className="cms-drop cms-pages" role="dialog" aria-label="All pages">
            <Pages
              me={user.email}
              lists={allowed.map((s) => ({ ...s, rows: s.id === site ? rows : (indexes[s.id] as Row[]) || [], changed: unsentIds(user.email, s.id) }))}
              here={{ site, id: wanted || place?.id || null, view: part }}
              isLoading={loading}
              onGo={go}
              onNew={(kind) => (setMenu(null), setScreen(kind))}
              onPutBack={putBack}
            />
          </div>
        )}
      </header>
      {barHidden && (
        <button ref={showTag} type="button" className="cms-tag" {...tip('Show the bar')} onClick={() => foldBar(false)}>
          <span>
            <ChevronDownIcon />
          </span>
        </button>
      )}
      {backend.mode === 'demo' && !barHidden && (
        <Line name="demo" why="Everything stays on this computer. The other person is another owner, for trying what takes two.">
          Demo: nothing is saved{' '}
          <button type="button" className="cms-link" data-tip={`Now you are ${user.name}`} onClick={() => (backend as any).switchPerson()}>
            Switch person
          </button>{' '}
          <button
            type="button"
            className="cms-link"
            onClick={async () => {
              if (!(await ask({ title: 'Clear everything in this demo?', yes: 'Clear' }))) return;
              clearDemoData();
              window.location.reload();
            }}
          >
            Clear
          </button>
        </Line>
      )}
      {isOwner && <NoEmail backend={backend} sites={allowed} onActivity={() => setScreen('activity')} />}
      <main className="cms-main">
        {note && !stale && <Notice {...note} onGone={() => setNote(null)} />}
        {error && (
          <p className="cms-error cms-pad" role="alert">
            {error}{' '}
            <button type="button" className="cms-link" onClick={() => window.location.reload()}>
              Try again
            </button>
          </p>
        )}
        {!isHek && current && <StageFrame stage={stage} phone={phone} isWaiting={!!wanted || drawn !== count} />}
        {editorProps && place && (
          <Fence key={`${site}:${place.id}:${count}`} fallback={(message) => <Recovery {...editorProps} trouble={{ words: 'It cannot be drawn', why: message }} />}>
            {isHek ? (
              <HekEditor {...editorProps} onOpen={openLinked} onDirty={report} />
            ) : (
              <DocEditor {...editorProps} {...place} isNew={!!current.isNew} turn={count} onOpen={openLinked} onDirty={report} onGone={(was) => throwAway(current, was)} />
            )}
          </Fence>
        )}
      </main>
      {(screen === 'page' || screen === 'story') && (
        <NewDoc
          kind={screen}
          onClose={() => setScreen(null)}
          onCreate={async (title, photos) => {
            setScreen(null);
            // (someone else may have made one of that name a moment ago)
            await refresh().catch(() => undefined);
            const id = docIdFor(screen, freeName(screen, title, [...rowsNow.current.map((r) => r.id), ...Object.keys(metasNow.current)]));
            setCreated((c) => [...c, { id, kind: screen, title }]);
            keepUnsent(user.email, site, id, { data: blank(screen, title, photos), from: 0 });
            go({ id, focus: 'body' });
          }}
        />
      )}
      {screen === 'people' && <People backend={backend} me={user.email} confirm={() => confirmFor('people')} onClose={() => setScreen(null)} />}
      {screen === 'activity' && <Activity backend={backend} onOpen={(of, id) => (setScreen(null), go({ site: of, id, menus: id === 'settings.site' }))} onClose={() => setScreen(null)} />}
      {/* on top of whatever asks: closing one of these closes only that */}
      {question && <Asking {...question} onAnswer={(is) => (setQuestion(null), question.done(is))} />}
      {confirming && <ConfirmSignIn {...confirming} backend={backend} email={user.email} onDone={(is) => (setConfirming(null), confirming.done(is))} />}
    </CmsContext.Provider>
  );
}
