/**
 * The editor: sign in, pick a site, pick a document, edit it.
 * Nothing on this screen is reachable without a signed-in Google account that
 * is on the editors list, and that is enforced by the database, not by this page.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { getBackend } from '../backend';
import { clearDemoData } from '../backend/demo';
import { Access, ActivityEntry, Backend, CmsUser, DocMeta, EditorRecord, Kind, PersonRequest, SITES, SiteId, TwoStep } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { slugProblem } from '../shared/validate.mjs';
import DocEditor, { OpenHow, Recovery, titleOf } from './DocEditor';
import { readUnsent, unsentIds } from './local';
import { CmsContext, Dialog } from './FieldForm';
import HekEditor from './HekEditor';
import { BackIcon, ChevronDownIcon, ChevronUpIcon, HomeIcon } from './icons';
import { css } from './styles';
import { BaselineEntry, MediaEntry, docIdFor, editorOrigin, loadBaselineIndex, loadMediaList, mergeMetas, slugify, slugOf, timeAgo } from './util';

/** A sign-in is remembered on this computer for this long; then Google and the authenticator code are asked for again. */
const REMEMBER_DAYS = 30;
// set while the bar at the top is folded away, so a new tab opens the same way
const BAR_HIDDEN = 'zh-cms-bar-hidden';
/** How often the document list is read again while the editor is in view, so that other people's changes show up. */
const REFRESH_SECONDS = 60;
/** Coming back to the editor's window reads it again too, unless it was read this recently. */
const FRESH_ENOUGH_SECONDS = 15;

/* ----------------------------------------------------------------- people */

function People({ backend, me, onClose }: { backend: Backend; me: string; onClose: () => void }) {
  const [list, setList] = useState<EditorRecord[] | null>(null);
  const [requests, setRequests] = useState<PersonRequest[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState<EditorRecord>({ email: '', name: '', role: 'editor', sites: ['zh', 'hek'] });
  const load = useCallback(() => {
    backend.listEditors().then(setList, () => setError('The list could not be loaded.'));
    backend.listPersonRequests().then(setRequests, () => setRequests([]));
  }, [backend]);
  useEffect(() => {
    load();
  }, [load]);
  const attempt = async (action: () => Promise<void>) => {
    setError('');
    try {
      await action();
    } catch (e: any) {
      setError(e?.message || 'That did not work.');
    }
    load();
  };
  // the database refuses a request about oneself and an over-long address; say so before it is sent
  const address = form.email.trim().toLowerCase();
  const valid = /^[^@ /]+@[^@ /]+[.][^@ /]+$/.test(address) && address.length <= 150 && address !== me.toLowerCase() && form.sites.length > 0;
  const owners = list ? list.filter((p) => p.role === 'owner').length : 0;
  const siteNames = (sites: SiteId[]) => sites.map((s) => SITES.find((x) => x.id === s)?.label).join(', ');
  return (
    <Dialog title="People who can edit" onClose={onClose}>
      <p className="cms-hint">
        Only the Google accounts listed here can open the editor. Changing the list takes two owners: one asks, a different one approves, and nobody can ask for or approve a change to their own access. Removing someone takes
        effect the moment it is approved.
      </p>
      {list && owners < 3 && (
        <p className="cms-hint">
          <strong>Add a third owner soon.</strong> With {owners === 2 ? 'only two owners' : 'fewer than three owners'}, an owner can never be removed (it takes two other owners), and if one of you loses access nobody can
          change this list.
        </p>
      )}
      {error && <p className="cms-error">{error}</p>}
      {requests.length > 0 && (
        <div className="cms-review">
          <strong>Waiting for a second owner</strong>
          {requests.map((r) => (
            <div className="cms-history-row" key={r.email}>
              <div>
                <strong>{r.action === 'add' ? `Add ${r.name || r.email}` : `Remove ${r.email}`}</strong>
                <div className="cms-hint">
                  {r.action === 'add' ? `${r.email} · ${r.role === 'owner' ? 'Owner' : 'Editor'} · ${siteNames(r.sites)} · ` : ''}asked by {r.by === me ? 'you' : r.by}, {timeAgo(r.at)}
                </div>
              </div>
              <div className="cms-row">
                {r.by !== me && r.email !== me && (
                  <button type="button" className="cms-btn cms-btn--small cms-btn--primary" onClick={() => attempt(() => backend.approvePerson(r))}>
                    Approve
                  </button>
                )}
                {r.email !== me && (
                  <button type="button" className="cms-btn cms-btn--small" onClick={() => attempt(() => backend.declinePerson(r.email))}>
                    {r.by === me ? 'Withdraw' : 'Decline'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {list &&
        list
          .slice()
          .sort((a, b) => a.email.localeCompare(b.email))
          .map((p) => (
            <div className="cms-history-row" key={p.email}>
              <div>
                <strong>{p.name || p.email}</strong>
                <div className="cms-hint">
                  {p.email} · {p.role === 'owner' ? 'Owner (can approve changes and manage people)' : 'Editor (can write and ask to publish)'} · {siteNames(p.sites)}
                </div>
              </div>
              {p.email !== me && !requests.some((r) => r.email === p.email) && (
                <button
                  type="button"
                  className="cms-btn cms-btn--small cms-btn--danger"
                  onClick={() => {
                    if (!window.confirm(`Ask to remove ${p.email}? Another owner has to approve it.`)) return;
                    attempt(() => backend.requestPerson({ email: p.email, name: p.name, role: p.role, sites: p.sites, action: 'remove' }));
                  }}
                >
                  Ask to remove
                </button>
              )}
            </div>
          ))}
      <div className="cms-group-body">
        <strong>Ask to add someone</strong>
        <div className="cms-field">
          <label className="cms-label">Google account email</label>
          <input className="cms-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@gmail.com" />
        </div>
        <div className="cms-field">
          <label className="cms-label">Name</label>
          <input className="cms-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="cms-row">
          {SITES.map((s) => (
            <label className="cms-check" key={s.id}>
              <input
                type="checkbox"
                checked={form.sites.includes(s.id)}
                onChange={(e) => setForm({ ...form, sites: e.target.checked ? [...form.sites, s.id] : form.sites.filter((x) => x !== s.id) })}
              />{' '}
              {s.label}
            </label>
          ))}
          <label className="cms-check">
            <input type="checkbox" checked={form.role === 'owner'} onChange={(e) => setForm({ ...form, role: e.target.checked ? 'owner' : 'editor' })} /> Owner
          </label>
        </div>
        <button
          type="button"
          className="cms-btn cms-btn--primary"
          disabled={!valid}
          onClick={() =>
            attempt(async () => {
              await backend.requestPerson({ ...form, email: form.email.trim().toLowerCase(), name: form.name.trim(), action: 'add' });
              setForm({ email: '', name: '', role: 'editor', sites: ['zh', 'hek'] });
            })
          }
        >
          Ask to add
        </button>
      </div>
    </Dialog>
  );
}

/* --------------------------------------------------------------- new page */

/**
 * Why a new page or story cannot be created under this name, or null when it
 * can. Pages and stories share one set of web addresses (name.html), so a name
 * is taken if EITHER kind already has it: two documents at one address would
 * leave only one of them on the website, without any error.
 */
export function newDocProblem(kind: 'page' | 'story', title: string, name: string, taken: string[]): string | null {
  if (!title.trim()) return 'Give it a title';
  const refused = slugProblem(name, kind);
  if (refused) return refused;
  return taken.includes(docIdFor('page', name)) || taken.includes(docIdFor('story', name)) ? 'That web address is already used' : null;
}

function NewDoc({ kind, taken, onCreate, onClose }: { kind: 'page' | 'story'; taken: string[]; onCreate: (entry: BaselineEntry) => void; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [touched, setTouched] = useState(false);
  const name = touched ? slug : (kind === 'story' ? 'story-' : '') + slugify(title);
  const id = docIdFor(kind, name);
  const problem = newDocProblem(kind, title, name, taken);
  return (
    <Dialog title={kind === 'page' ? 'New page' : 'New story'} onClose={onClose}>
      <div className="cms-field">
        <label className="cms-label">Title</label>
        <input className="cms-input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="cms-field">
        <label className="cms-label">Web address</label>
        <div className="cms-row">
          <input
            className="cms-input"
            value={name}
            onChange={(e) => {
              setTouched(true);
              setSlug(e.target.value);
            }}
            spellCheck={false}
          />
          <span className="cms-hint">.html</span>
        </div>
        {title && problem && <span className="cms-error">{problem}.</span>}
        <span className="cms-hint">This cannot be changed later, because other pages link to it.</span>
      </div>
      <button type="button" className="cms-btn cms-btn--primary" disabled={!!problem} onClick={() => onCreate({ id, kind, title: title.trim() })}>
        Create
      </button>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ shell */

type Row = BaselineEntry & { meta: DocMeta | null; isNew: boolean };

/**
 * What the open document's editor last said about itself: whether it holds
 * unsaved changes, and how to save them as a draft. `told` stays false until
 * an editor has said anything, so "nothing unsaved" is never merely assumed.
 */
export type OpenEditor = { told: boolean; dirty: boolean; save: null | (() => Promise<boolean>) };
const NOTHING_OPEN: OpenEditor = { told: false, dirty: false, save: null };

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

/** Where the editor is: a document of one site, and for the menus and footer, which page they are shown on and whether they are being edited (the cog). */
type Place = { site: SiteId; id: string; view: string; menus: boolean; focus?: string; under?: string };
/** The site's own listing pages, which are parts of the menus-and-footer settings. */
const LISTINGS = [
  { view: 'stories', title: 'Stories page' },
  { view: 'sitemap', title: 'Site index' },
  { view: 'search', title: 'Search page' },
  { view: 'notfound', title: 'Page not found' },
];
/** Where each site opens: its homepage. */
const HOME: Record<SiteId, string> = { zh: 'settings.home', hek: 'page.index' };
const placeTitle = (kind: Kind, title: string): string => (kind === 'home' ? 'Homepage' : kind === 'site' ? 'Menus and footer' : title);
const VIEW_NAMES: Record<string, string> = { stories: 'Stories', sitemap: 'Site index', search: 'Search', notfound: 'Page not found' };

function Workspace({ backend, user, access, openEditor }: { backend: Backend; user: CmsUser; access: Access; openEditor: React.MutableRefObject<OpenEditor> }) {
  const allowed = SITES.filter((s) => access.sites.includes(s.id));
  const [site, setSite] = useState<SiteId>(allowed[0].id);
  const [baseline, setBaseline] = useState<BaselineEntry[]>([]);
  const [metas, setMetas] = useState<Record<string, DocMeta>>({});
  const [created, setCreated] = useState<BaselineEntry[]>([]);
  const [media, setMedia] = useState<MediaEntry[]>([]);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  // goes up every time a document is opened, so that opening one again loads it afresh instead of reusing what was on screen
  const [openCount, setOpenCount] = useState(0);
  const [wanted, setWanted] = useState<string | null>(null); // clicked, and waiting for the list to be read again
  const [note, setNote] = useState(''); // one line above the open document, when it was reopened for the person
  const [filter, setFilter] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  const [creating, setCreating] = useState<'page' | 'story' | null>(null);
  const [people, setPeople] = useState(false);
  const [activity, setActivity] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // where the editor has been, for Back
  const [trail, setTrail] = useState<Place[]>([]);
  // for the menus and footer: which listing page they are shown on ('' = the homepage), and whether the cog opened them
  const [view, setView] = useState('');
  const [menus, setMenus] = useState(false);
  // with the menus: the item whose cog was clicked, and the page it was clicked on
  const [focus, setFocus] = useState('');
  const [under, setUnder] = useState('');
  // where the open page puts its tools: the one bar at the top
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const [picker, setPicker] = useState(false);
  const [approvals, setApprovals] = useState(false);
  const [account, setAccount] = useState(false);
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
    setPicker(false);
    setApprovals(false);
    setAccount(false);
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
    const to = barHidden ? showTag.current : hideButton.current;
    if (to) to.focus();
  }, [barHidden]);
  // requests waiting on the other site (this site's are in the list itself)
  const [elsewhere, setElsewhere] = useState<{ site: SiteId; meta: DocMeta }[]>([]);
  // every site's own list of pages, for "All pages"
  const [indexes, setIndexes] = useState<Partial<Record<SiteId, BaselineEntry[]>>>({});
  // new pages with changes kept on this computer, not sent yet (so not in the database)
  const [localOnly, setLocalOnly] = useState<BaselineEntry[]>([]);
  // where to go once the other site has loaded
  const pendingOpen = useRef<Place | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  // the same list as `metas`, readable the moment a re-read comes back (state is only seen at the next draw)
  const metasNow = useRef<Record<string, DocMeta>>({});
  const siteNow = useRef(site);
  siteNow.current = site;
  const openNow = useRef(openId);
  openNow.current = openId;
  const countNow = useRef(openCount);
  countNow.current = openCount;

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
  const show = useCallback((id: string | null) => {
    setOpenId(id);
    setOpenCount((n) => n + 1);
    setWanted(null);
    setNote('');
  }, []);

  const reading = useRef<{ site: SiteId; done: Promise<void> } | null>(null);
  const readAt = useRef(0);
  // true while the database itself keeps the list up to date (Backend.watchDocs), so it need not be read again
  const watching = useRef(false);
  /**
   * Reads the document list again, so that what other people have done shows
   * up without reloading the page: new requests to approve, and the newer
   * record of anything they changed (without it, every save on such a document
   * would be refused for ever). A read already on its way is waited for, not
   * doubled, and with `unlessReadWithin` (milliseconds) a list read that
   * recently is left as it is. It never touches the open document: what
   * happens to that is decided where the list is drawn.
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
          if (siteNow.current !== forSite) return; // the other site's tab was chosen meanwhile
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
        setLocalOnly(
          unsentIds(user.email, site)
            .filter((id) => !known.has(id) && /^(page|story)[.][a-z0-9-]+$/.test(id))
            .map((id) => {
              const kind = id.startsWith('story.') ? 'story' : 'page';
              const u = readUnsent(user.email, site, id);
              return { id, kind, title: titleOf(kind, u && u.data, slugOf(id)) } as BaselineEntry;
            }),
        );
        setLoading(false);
        // the editor opens on the homepage, or on the page it was on its way to from the other site
        const want = pendingOpen.current;
        pendingOpen.current = null;
        const target = want && want.site === site && (known.has(want.id) || unsentIds(user.email, site).includes(want.id)) ? want : { site, id: HOME[site], view: '', menus: false };
        setView(target.view);
        setMenus(target.menus);
        setFocus(target.focus || '');
        setUnder(target.under || '');
        show(target.id);
      })
      .catch(() => {
        if (!cancelled) {
          setError('The documents could not be loaded. Check your connection and reload the page.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      watching.current = false;
      if (stopWatching) stopWatching();
    };
  }, [backend, site, show, take, user.email]);

  // The list is read again whenever the window is come back to, and every
  // minute while it is in view, so an owner who keeps the editor open sees new
  // requests arrive. (After every save, request, approval, send-back and
  // discard, and after a refused change, it is read again too: see below.)
  // "Come back to" includes every click from the page frame back onto the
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

  const rows: Row[] = useMemo(() => {
    const known = new Set(baseline.map((b) => b.id));
    const fromStore: BaselineEntry[] = Object.values(metas)
      .filter((m) => !known.has(m.id))
      .map((m) => ({ id: m.id, kind: m.kind, title: m.title }));
    const extra = [...created, ...localOnly.filter((l) => !created.some((c) => c.id === l.id))].filter((c) => !known.has(c.id) && !metas[c.id]);
    return [...baseline.map((b) => ({ ...b, isNew: false })), ...fromStore.map((b) => ({ ...b, isNew: true })), ...extra.map((b) => ({ ...b, isNew: true }))].map((b) => ({
      ...b,
      title: (metas[b.id] && metas[b.id].title) || b.title,
      meta: metas[b.id] || null,
    }));
  }, [baseline, metas, created, localOnly]);
  const rowsNow = useRef(rows);
  rowsNow.current = rows;

  const current = rows.find((r) => r.id === openId) || null;
  const liveRev = current && current.meta ? current.meta.rev : 0;
  // The version of its record the open editor is working from: the one it was
  // opened with, then each one its own changes produced. Noted as the editor
  // is first drawn, so it is exactly the record that editor was handed.
  const openFrom = useRef({ count: -1, rev: 0 });
  if (openFrom.current.count !== openCount) {
    openFrom.current = { count: openCount, rev: liveRev };
    openEditor.current = { ...NOTHING_OPEN };
  }
  // the list now has a newer record than the open editor started from: what it shows is no longer the latest
  const stale = !!current && liveRev > openFrom.current.rev;
  const changedByMe = !!(current && current.meta && current.meta.by === user.email);
  const changer = current && current.meta && current.meta.by ? (changedByMe ? 'You (in another window, or on another device)' : current.meta.by) : 'Someone else';
  // A newer record of the person's own is nearly always this window's own
  // change, read back a moment before its answer arrived. Only if it is still
  // newer a few seconds on was it made somewhere else, and worth a line.
  const [mineElsewhere, setMineElsewhere] = useState(false);
  useEffect(() => {
    setMineElsewhere(false);
    if (!stale || !changedByMe) return;
    const later = setTimeout(() => setMineElsewhere(true), 4000);
    return () => clearTimeout(later);
  }, [stale, changedByMe, openCount]);

  /** What the open document's editor reports. Reports from an editor that has since been closed are ignored. */
  const report = useCallback(
    (dirty: boolean, save?: () => Promise<boolean>) => {
      if (countNow.current !== openCount) return;
      openEditor.current = { told: true, dirty, save: save || null };
    },
    [openCount, openEditor],
  );

  /** Every way out of the open document passes through here. Nothing needs asking: its changes are kept on this computer. */
  const leave = useCallback((then: () => void) => then(), []);

  const turn = useRef(0);
  /** Reads the list again, then shows the document: nobody is ever started off from an out-of-date record. */
  const fetchAndShow = useCallback(
    (id: string) => {
      const mine = ++turn.current;
      const forSite = siteNow.current;
      setWanted(id);
      // a read that was already on its way may have started before someone else's change: wait for it, then read once more
      const wait = reading.current ? reading.current.done.catch(() => undefined) : Promise.resolve();
      wait
        .then(() => refresh())
        .catch(() => undefined) // offline: open it from what is known; its own loading will say what is wrong
        .then(() => {
          if (turn.current === mine && siteNow.current === forSite) show(id);
        });
    },
    [refresh, show],
  );
  const openDoc = useCallback((id: string) => fetchAndShow(id), [fetchAndShow]);
  const viewNow = useRef(view);
  viewNow.current = view;
  const menusNow = useRef(menus);
  menusNow.current = menus;
  /** Goes to a document on either site, remembering where the editor was, so that Back returns there. */
  const go = useCallback(
    (to: { site?: SiteId; id: string; view?: string; menus?: boolean; focus?: string; under?: string }, remember = true) => {
      const target: Place = { site: to.site || siteNow.current, id: to.id, view: to.view || '', menus: !!to.menus, focus: to.focus, under: to.under };
      if (!access.sites.includes(target.site)) return;
      if (remember && openNow.current) {
        const here: Place = { site: siteNow.current, id: openNow.current, view: viewNow.current, menus: menusNow.current };
        setTrail((t) => [...t.slice(-40), here]);
      }
      setPicker(false);
      setApprovals(false);
      setAccount(false);
      if (target.site !== siteNow.current) {
        // the other site's list is loaded first; then this is opened (see where each site is loaded)
        pendingOpen.current = target;
        setSite(target.site);
        return;
      }
      setView(target.view);
      setMenus(target.menus);
      setFocus(target.focus || '');
      setUnder(target.under || '');
      fetchAndShow(target.id);
    },
    [access.sites, fetchAndShow],
  );
  /** A link or button on the page itself, or the cog. */
  const openLinked = useCallback(
    (id: string, how?: OpenHow) => {
      const where = (how && how.site) || siteNow.current;
      if (where === siteNow.current && !rowsNow.current.some((r) => r.id === id)) {
        setNote('That page cannot be changed in the editor.');
        return;
      }
      // the menus opened from a page are shown over that page
      const here = rowsNow.current.find((r) => r.id === openNow.current);
      const beneath = how && how.menus && where === siteNow.current && here && ['page', 'story', 'home'].includes(here.kind) ? here.id : undefined;
      go({ site: where, id, view: how && how.view, menus: how && how.menus, focus: how && how.focus, under: beneath });
    },
    [go],
  );
  const back = () => {
    const last = trail[trail.length - 1];
    if (!last) return;
    setTrail(trail.slice(0, -1));
    go(last, false);
  };
  const reopen = useCallback(() => {
    if (openNow.current) openDoc(openNow.current);
  }, [openDoc]);

  const refusedAt = useRef(0);
  /** An editor's own change went through: its record is now the newest, and the list is read again to see what else has changed. */
  const saved = useCallback(
    (m: DocMeta) => {
      take([m]);
      // only the open editor's own changes move the version it works from on (not those of an editor already closed)
      if (countNow.current === openCount && m.id === openNow.current && m.rev > openFrom.current.rev) {
        openFrom.current.rev = m.rev;
        redraw();
      }
      refusedAt.current = 0;
      setNote('');
      refresh().catch(() => undefined);
    },
    [take, refresh, openCount],
  );
  /** An editor's change was refused because someone else got there first: read the list again, so the newer record is known. */
  const refused = useCallback(() => {
    refusedAt.current = Date.now();
    refresh().catch(() => undefined);
  }, [refresh]);

  // When someone else changes the open document and nothing is unsaved in it,
  // it is simply opened again, so a request that has just arrived is there to
  // approve and nobody starts typing into an old copy. Unsaved changes are
  // never touched: then (and when the editor has not said whether it has any,
  // or the newer record is the person's own) a line above the document says
  // what happened, and the person decides. Done before the screen is painted,
  // so the line does not flash up first.
  useLayoutEffect(() => {
    if (!stale || !openId) return;
    const editor = openEditor.current;
    if (!editor.told || editor.dirty || changedByMe) return;
    const justRefused = Date.now() - refusedAt.current < 15000;
    refusedAt.current = 0;
    show(openId);
    setNote(justRefused ? `That was not done, because ${changer} changed this first. It has been opened again as it stands now.` : `${changer} has just changed this, so it has been opened again to show it as it stands now.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, openId]);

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

  // Requests waiting on the other site, for owners: read when a site is opened and whenever "To approve" is
  // opened. (This site's own come with its list, which is kept up to date.)
  const lookElsewhere = useCallback(() => {
    if (access.role !== 'owner') return;
    const others = allowed.map((s) => s.id).filter((s) => s !== siteNow.current);
    Promise.all(
      others.map((s) =>
        backend
          .listDocs(s)
          .then((docs) => docs.filter((d) => d.pendingRev > 0).map((meta) => ({ site: s, meta })))
          .catch(() => [] as { site: SiteId; meta: DocMeta }[]),
      ),
    ).then((lists) => setElsewhere(lists.flat()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, access.role, siteIds]);
  useEffect(() => {
    lookElsewhere();
  }, [lookElsewhere, site]);

  const q = filter.trim().toLowerCase();
  const waiting = [
    ...rows.filter((r) => r.meta && r.meta.pendingRev > 0).map((r) => ({ site, id: r.id, title: placeTitle(r.kind, r.title), by: r.meta ? r.meta.pendingBy : '' })),
    ...elsewhere.map((e) => ({ site: e.site, id: e.meta.id, title: placeTitle(e.meta.kind, e.meta.title), by: e.meta.pendingBy })),
  ];
  const unsentHere = new Set(picker ? unsentIds(user.email, site) : []);
  const siteName = (id: SiteId) => (allowed.find((s) => s.id === id) || { label: id }).label;
  const where = current ? (current.kind === 'site' ? (menus ? 'Menus and footer' : VIEW_NAMES[view] || 'Menus and footer') : placeTitle(current.kind, current.title)) : '';
  const badge = (r: { id: string; meta?: DocMeta | null; isNew?: boolean }) =>
    r.meta && r.meta.pendingRev > 0 ? (
      <span className="cms-badge cms-badge--wait">to approve</span>
    ) : r.meta && r.meta.deleted ? (
      <span className="cms-badge cms-badge--off">removed</span>
    ) : unsentHere.has(r.id) ? (
      <span className="cms-badge">changed</span>
    ) : r.meta && r.meta.hasDraft ? (
      <span className="cms-badge">draft</span>
    ) : r.isNew && !(r.meta && r.meta.publishedRev) ? (
      <span className="cms-badge">new</span>
    ) : null;

  const ctx = useMemo(
    () => ({ backend, site, me: user.email, role: access.role, index: rows, media, uploaded, barSlot, addUploaded: (p: string) => setUploaded((u) => (u.includes(p) ? u : [p, ...u])) }),
    [backend, site, user.email, access.role, rows, media, uploaded, barSlot],
  );

  return (
    <CmsContext.Provider value={ctx}>
      <div className={`cms-top${barHidden ? ' cms-top--hidden' : ''}`} role="banner">
        <div className="cms-btn-group" role="group" aria-label="Where to go">
          <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Back" title="Back to where you were" disabled={!trail.length} onClick={back}>
            <BackIcon />
          </button>
          <button type="button" className="cms-btn cms-btn--small cms-btn--icon" aria-label="Homepage" title="The homepage" onClick={() => go({ site: allowed[0].id, id: HOME[allowed[0].id] })}>
            <HomeIcon />
          </button>
        </div>
        <button
          type="button"
          className={`cms-btn cms-btn--small cms-loc${picker ? ' is-active' : ''}`}
          aria-label="All pages"
          aria-expanded={picker}
          title="All pages"
          onClick={() => {
            setApprovals(false);
            setAccount(false);
            setPicker(!picker);
          }}
        >
          <span className="cms-where">
            {siteName(site)}
            {where ? (
              <>
                {' › '}
                <b>{where}</b>
              </>
            ) : null}
          </span>
          <span className="cms-caret" aria-hidden="true">
            ▾
          </span>
        </button>
        <div className="cms-top-tools" ref={setBarSlot} />
        {access.role === 'owner' && waiting.length > 0 && (
          <button
            type="button"
            className={`cms-btn cms-btn--small cms-approve cms-btn--wait${approvals ? ' is-active' : ''}`}
            aria-expanded={approvals}
            title="Changes waiting for approval"
            onClick={() => {
              setPicker(false);
              setAccount(false);
              if (!approvals) lookElsewhere();
              setApprovals(!approvals);
            }}
          >
            Pending <span className="cms-count">{waiting.length}</span>
          </button>
        )}
        <button
          type="button"
          className="cms-avatar"
          aria-label="Your account"
          aria-expanded={account}
          title={user.email}
          onClick={() => {
            setPicker(false);
            setApprovals(false);
            setAccount(!account);
          }}
        >
          {(user.name || user.email || '?').trim().charAt(0).toUpperCase()}
        </button>
        <button ref={hideButton} type="button" className="cms-btn cms-btn--small cms-btn--icon cms-btn--ghost" aria-label="Hide the bar" title="Hide the bar" onClick={() => foldBar(true)}>
          <ChevronUpIcon />
        </button>
        {(picker || approvals || account) && (
          <div
            className="cms-backdrop"
            onClick={() => {
              setPicker(false);
              setApprovals(false);
              setAccount(false);
            }}
          />
        )}
        {account && (
          <div className="cms-drop cms-drop--right cms-menu" role="menu" aria-label="Your account">
            <div className="cms-menu-who">{user.email}</div>
            {access.role === 'owner' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="cms-menu-item"
                  onClick={() => {
                    setAccount(false);
                    setActivity(true);
                  }}
                >
                  Activity
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cms-menu-item"
                  onClick={() => {
                    setAccount(false);
                    setPeople(true);
                  }}
                >
                  People
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              className="cms-menu-item"
              onClick={() => {
                setAccount(false);
                leave(() => backend.signOut());
              }}
            >
              Sign out
            </button>
          </div>
        )}
        {picker && (
          <div className="cms-drop" role="dialog" aria-label="All pages">
            <input className="cms-input" autoFocus placeholder="Find a page" value={filter} onChange={(e) => setFilter(e.target.value)} />
            {allowed.map((s) => {
              const list: { id: string; kind: Kind; title: string; meta?: DocMeta | null; isNew?: boolean }[] = s.id === site ? rows : indexes[s.id] || [];
              const shown = list.filter((r) => (showRemoved || !(r.meta && r.meta.deleted)) && (!q || placeTitle(r.kind, r.title).toLowerCase().includes(q) || r.id.includes(q)));
              const groups: { label: string; rows: ((typeof shown)[number] & { view?: string })[]; add?: 'page' | 'story' }[] =
                s.id === 'zh'
                  ? [
                      {
                        label: 'Main',
                        rows: [
                          ...shown.filter((r) => r.kind === 'home' || r.kind === 'site'),
                          ...LISTINGS.filter((l) => !q || l.title.toLowerCase().includes(q)).map((l) => ({ id: 'settings.site', kind: 'site' as Kind, title: l.title, view: l.view })),
                        ],
                      },
                      { label: 'Pages', rows: shown.filter((r) => r.kind === 'page'), add: 'page' },
                      { label: 'Stories', rows: shown.filter((r) => r.kind === 'story'), add: 'story' },
                    ]
                  : [{ label: 'Pages', rows: shown }];
              return (
                <div key={s.id} className="cms-drop-site">
                  <div className="cms-drop-title">{s.label}</div>
                  {groups.map((g) => (
                    <div key={g.label} className="cms-nav-group">
                      <div className="cms-nav-title">
                        <span>{g.label}</span>
                        {g.add && s.id === site && (
                          <button
                            type="button"
                            className="cms-btn cms-btn--small"
                            onClick={() => {
                              setPicker(false);
                              setCreating(g.add || null);
                            }}
                          >
                            + New
                          </button>
                        )}
                      </div>
                      {g.rows
                        .slice()
                        .sort((a, b) => (a.view ? a.title : placeTitle(a.kind, a.title)).localeCompare(b.view ? b.title : placeTitle(b.kind, b.title)))
                        .map((r) => (
                          <button
                            type="button"
                            key={`${r.id}:${r.view || ''}`}
                            className={`cms-nav-item${s.id === site && (wanted || openId) === r.id && (r.kind !== 'site' || (r.view || '') === view) ? ' is-active' : ''}`}
                            title={r.view ? undefined : `${slugOf(r.id)}.html`}
                            onClick={() => go({ site: s.id, id: r.id, view: r.view, menus: r.kind === 'site' && !r.view })}
                          >
                            <span className="cms-nav-name">{r.view ? r.title : placeTitle(r.kind, r.title)}</span>
                            {s.id === site && !r.view ? badge(r) : null}
                          </button>
                        ))}
                      {!g.rows.length && <p className="cms-hint">{loading && s.id === site ? 'Loading…' : 'None'}</p>}
                    </div>
                  ))}
                </div>
              );
            })}
            <label className="cms-check cms-hint">
              <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} /> Show pages taken off the website
            </label>
          </div>
        )}
        {approvals && (
          <div className="cms-drop cms-drop--right" role="dialog" aria-label="Waiting for approval">
            <div className="cms-drop-title">Waiting for approval</div>
            {waiting.map((w) => (
              <button type="button" key={`${w.site}:${w.id}`} className="cms-nav-item" onClick={() => go({ site: w.site, id: w.id })}>
                <span className="cms-nav-name">{w.title}</span>
                <span className="cms-hint">
                  {allowed.length > 1 ? `${siteName(w.site)}, ` : ''}
                  {w.by === user.email ? 'you' : w.by}
                </span>
              </button>
            ))}
            {!waiting.length && <p className="cms-hint">Nothing is waiting.</p>}
          </div>
        )}
      </div>
      {barHidden && (
        <button ref={showTag} type="button" className="cms-tag" aria-label="Show the bar" title="Show the bar" onClick={() => foldBar(false)}>
          <span className="cms-tag-handle">
            <ChevronDownIcon />
          </span>
        </button>
      )}
      {backend.mode === 'demo' && !barHidden && (
        <div className="cms-banner">
          Demo on this computer only. Nothing here is saved to the cloud or published to a website. You are <strong>{user.name}</strong>.{' '}
          <button type="button" className="cms-link" onClick={() => leave(() => (backend as any).switchPerson())}>
            Switch person
          </button>{' '}
          (to try approving a change).{' '}
          <button
            type="button"
            className="cms-link"
            onClick={() => {
              if (window.confirm('Clear everything saved in this demo?')) {
                clearDemoData();
                window.location.reload();
              }
            }}
          >
            Clear demo data
          </button>
        </div>
      )}
      <div className="cms-body">
        <div className="cms-main" role="main">
          {loading && !current && <p className="cms-hint cms-pad">Opening…</p>}
          {error && <p className="cms-error cms-pad">{error}</p>}
          {current && stale && (!changedByMe || mineElsewhere) && (
            <div className="cms-banner" role="status">
              {openEditor.current.dirty ? (
                <>
                  {changer} changed this after it was opened here. Your changes are kept on this computer, and sending them will replace that change (to see it instead, discard yours).{' '}
                  <button type="button" className="cms-link" onClick={reopen}>
                    Reload, keeping my changes
                  </button>
                </>
              ) : (
                <>
                  {changer} changed this after it was opened here, so what is shown is not the latest version.{' '}
                  <button type="button" className="cms-link" onClick={reopen}>
                    Show the latest version
                  </button>
                </>
              )}
            </div>
          )}
          {current && !stale && note && (
            <div className="cms-banner" role="status">
              {note}
            </div>
          )}
          {current && (
            <Fence
              key={`${site}:${current.id}:${openCount}`}
              fallback={(message) => <Recovery entry={current} meta={current.meta} message={`Something in it stopped the editor from drawing it (${message}).`} onSaved={saved} onStale={refused} onReopen={reopen} />}
            >
              {current.kind === 'hek' ? (
                <HekEditor entry={current} meta={current.meta} onSaved={saved} onOpen={openLinked} onDirty={report} onStale={refused} onReopen={reopen} />
              ) : (
                <DocEditor
                  entry={current}
                  meta={current.meta}
                  isNew={current.isNew}
                  initialView={view || undefined}
                  menus={menus}
                  focus={focus || undefined}
                  underId={under || undefined}
                  onSaved={saved}
                  onOpen={openLinked}
                  onDirty={report}
                  onStale={refused}
                  onReopen={reopen}
                />
              )}
            </Fence>
          )}
        </div>
      </div>
      {creating && (
        <NewDoc
          kind={creating}
          taken={rows.map((r) => r.id)}
          onClose={() => setCreating(null)}
          onCreate={(entry) => {
            setCreated((c) => [...c, entry]);
            setCreating(null);
            go({ id: entry.id });
          }}
        />
      )}
      {people && <People backend={backend} me={user.email} onClose={() => setPeople(false)} />}
      {activity && <Activity backend={backend} onClose={() => setActivity(false)} />}
    </CmsContext.Provider>
  );
}

/** What to tell someone whose sign-in failed. The reason is always shown, so a failure can be traced. */
function signInProblem(code: string): string {
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in window. Allow pop-ups for this page and try again.';
  if (code === 'auth/unauthorized-domain') return `Signing in does not work at this address yet. Use ${editorOrigin() || 'the usual editor address'} instead.`;
  if (code === 'auth/network-request-failed') return 'Could not reach the sign-in service. Check the connection and try again.';
  return `Sign-in did not complete (${code ? code.replace(/^auth\//, '') : 'no reason given'}). Try again.`;
}

function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="cms-gate">
      <div className="cms-gate-card">
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- activity */

const DID: Record<string, string> = {
  'sign-in': 'Signed in',
  save: 'Saved a draft of',
  discard: 'Threw away the draft of',
  request: 'Asked for approval:',
  approve: 'Approved:',
  'send-back': 'Sent back to draft:',
  upload: 'Uploaded a picture:',
  'person-requested': 'Asked to change access:',
  'person-approved': 'Approved a change of access:',
  'person-declined': 'Declined a change of access for',
};

function Activity({ backend, onClose }: { backend: Backend; onClose: () => void }) {
  const [rows, setRows] = useState<ActivityEntry[] | null>(null);
  useEffect(() => {
    backend.activity(200).then(setRows, () => setRows([]));
  }, [backend]);
  return (
    <Dialog title="Activity" onClose={onClose} wide>
      <p className="cms-hint">
        Every sign-in, save, request, approval, upload and change of access, newest first. Lines cannot be edited or deleted by anyone. The device and time zone are what the browser reported; the network (IP)
        address behind every request is recorded separately by Google&apos;s own audit log (see CMS-SETUP.md).
      </p>
      {!rows && <p className="cms-hint">Loading…</p>}
      {rows && rows.length === 0 && <p className="cms-hint">Nothing yet.</p>}
      {rows && rows.length > 0 && (
        <div className="cms-scroll">
          <table className="cms-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>From</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td title={timeAgo(r.at)}>{new Date(r.at).toLocaleString()}</td>
                  <td>{r.by}</td>
                  <td>
                    {DID[r.action] || r.action} {[r.title, r.detail].filter(Boolean).join(', ')}
                    {r.site && r.doc ? (
                      <span className="cms-hint">
                        {' '}
                        ({SITES.find((s) => s.id === r.site)?.label}, version {r.rev})
                      </span>
                    ) : null}
                  </td>
                  <td>
                    {r.device}
                    {r.zone ? <span className="cms-hint"> · {r.zone}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}

/* ----------------------------------------------------------- two-step sign-in */

function CodeForm({ label, busy, onSubmit }: { label: string; busy: boolean; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <form
      className="cms-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) onSubmit(code);
      }}
    >
      <input
        className="cms-input cms-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        aria-label="Six-digit code"
        placeholder="000000"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
      />
      <button type="submit" className="cms-btn cms-btn--primary cms-btn--big" disabled={busy || code.length !== 6}>
        {busy ? 'Checking…' : label}
      </button>
    </form>
  );
}

/** First visit: link an authenticator app to this account. */
function Enrol({ backend, onDone }: { backend: Backend; onDone: () => void }) {
  const [setup, setSetup] = useState<{ key: string; qr: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const started = await backend.startEnrolment();
        const QRCode = (await import('qrcode')).default;
        const qr = await QRCode.toDataURL(started.uri, { margin: 1, width: 360 });
        if (!cancelled) setSetup({ key: started.key, qr });
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'The set-up could not be started. Sign out and try again.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [backend]);
  return (
    <Gate title="Set up two-step sign-in">
      <p>The editor asks for a second proof that it is really you: a six-digit code from an app on your phone. This is set up once.</p>
      <ol className="cms-steps">
        <li>On your phone, install an authenticator app if you do not have one (Google Authenticator, Microsoft Authenticator and Authy all work).</li>
        <li>In the app, add an account and scan this code. If you cannot scan it, type the key in instead.</li>
        <li>Enter the six-digit code the app now shows.</li>
      </ol>
      {setup && (
        <div className="cms-qr">
          <img src={setup.qr} alt="QR code for your authenticator app" />
          <div>
            <div className="cms-hint">Key, if you cannot scan:</div>
            <div className="cms-key">{setup.key}</div>
          </div>
        </div>
      )}
      {!setup && !error && <p className="cms-hint">Preparing…</p>}
      {setup && (
        <CodeForm
          label="Finish set-up"
          busy={busy}
          onSubmit={async (code) => {
            setBusy(true);
            setError('');
            try {
              await backend.finishEnrolment(code);
              onDone();
            } catch (e: any) {
              setError(e?.message || 'That code was not accepted. Try the newest code.');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      {error && <p className="cms-error">{error}</p>}
      <button type="button" className="cms-btn cms-btn--quiet" onClick={() => backend.signOut()}>
        Sign out
      </button>
    </Gate>
  );
}

export default function AdminApp() {
  const backend = useMemo(() => getBackend(), []);
  const [user, setUser] = useState<CmsUser | null | undefined>(undefined);
  const [access, setAccess] = useState<Access | null | undefined>(undefined);
  const [two, setTwo] = useState<TwoStep | undefined>(undefined);
  const [needCode, setNeedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // what the open document's editor last reported (kept up to date by the workspace)
  const openEditor = useRef<OpenEditor>({ ...NOTHING_OPEN });

  useEffect(() => {
    if (!backend) return;
    return backend.onUser((u) => {
      setUser(u);
      setAccess(undefined);
      setTwo(undefined);
      setNeedCode(false);
      if (u) {
        // remembered on this computer, but a sign-in older than REMEMBER_DAYS is asked for again
        if (backend.signedInAt) {
          backend.signedInAt().then(
            (at) => {
              if (at && Date.now() - at > REMEMBER_DAYS * 24 * 60 * 60_000) {
                setNotice(`For safety, the editor asks you to sign in again every ${REMEMBER_DAYS} days.`);
                backend.signOut().catch(() => undefined);
              }
            },
            () => undefined,
          );
        }
        backend.access().then(setAccess, () => setAccess(null));
        backend.twoStep().then(setTwo, () => setTwo({ required: true, enrolled: false, verified: false }));
      } else {
        try {
          window.sessionStorage.removeItem('zh-cms-noted');
        } catch {
          /* nothing to clear */
        }
      }
    });
  }, [backend]);


  let screen: React.ReactNode;
  if (!backend) {
    screen = (
      <Gate title="The editor is not set up yet">
        <p>No Firebase project has been connected to this copy of the editor. See CMS-SETUP.md.</p>
      </Gate>
    );
  } else if (user === undefined) {
    screen = <Gate title="Site editor">{null}</Gate>;
  } else if (!user && needCode) {
    screen = (
      <Gate title="Enter your code">
        <p>Open the authenticator app on your phone and enter the six-digit code it shows for the site editor.</p>
        <CodeForm
          label="Continue"
          busy={busy}
          onSubmit={async (code) => {
            setBusy(true);
            setError('');
            try {
              await backend.finishSignIn(code);
            } catch (e: any) {
              setError(e?.message || 'That code was not accepted. Try the newest code.');
            } finally {
              setBusy(false);
            }
          }}
        />
        {error && <p className="cms-error">{error}</p>}
        <button
          type="button"
          className="cms-btn cms-btn--quiet"
          onClick={() => {
            setNeedCode(false);
            setError('');
          }}
        >
          Start again
        </button>
        <p className="cms-hint">Lost your phone? Ask the site owner to reset your two-step sign-in.</p>
      </Gate>
    );
  } else if (!user) {
    const begin = async (how: 'google' | 'domain') => {
      setError('');
      setNotice('');
      setBusy(true);
      try {
        if ((await backend.signIn(how)) === 'code') setNeedCode(true);
      } catch (e: any) {
        const code: string = (e && e.code) || '';
        if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError(signInProblem(code));
      } finally {
        setBusy(false);
      }
    };
    screen = (
      <Gate title="Site editor">
        <p>For the Zahra Hasanaat and Humrahe Khair websites.</p>
        {notice && <p className="cms-notice">{notice}</p>}
        <button
          type="button"
          className="cms-btn cms-btn--primary cms-btn--big"
          disabled={busy}
          onClick={() => begin('google')}
        >
          {backend.mode === 'demo' ? 'Open the demo' : 'Sign in with Google'}
        </button>
        {backend.domainLabel && (
          <button type="button" className="cms-btn cms-btn--big" disabled={busy} onClick={() => begin('domain')}>
            Sign in with a {backend.domainLabel} account
          </button>
        )}
        {error && <p className="cms-error">{error}</p>}
        {backend.mode === 'demo' && <p className="cms-hint">Demo mode: runs on this computer only, with no real sign-in and nothing saved to the cloud.</p>}
        {backend.mode === 'firebase' && <p className="cms-hint">You will be asked to sign in, then for a code from your authenticator app.</p>}
      </Gate>
    );
  } else if (access === undefined || two === undefined) {
    screen = <Gate title="Site editor">{<p className="cms-hint">Checking your access…</p>}</Gate>;
  } else if (!access || access.sites.length === 0) {
    screen = (
      <Gate title="No access">
        <p>
          <strong>{user.email}</strong> is not on the list of people who can edit these websites. Ask the site owner to add this address, then sign in again.
        </p>
        <button type="button" className="cms-btn" onClick={() => backend.signOut()}>
          Sign out
        </button>
      </Gate>
    );
  } else if (two.required && !two.verified && !two.enrolled) {
    screen = <Enrol backend={backend} onDone={() => setNotice('Two-step sign-in is set up. Sign in again; this time you will be asked for a code.')} />;
  } else if (two.required && !two.verified) {
    screen = (
      <Gate title="One more step">
        <p>This session was not signed in with a code from your authenticator app, so the editor cannot open. Sign in again and enter the code when asked.</p>
        <button type="button" className="cms-btn cms-btn--primary" onClick={() => backend.signOut()}>
          Sign in again
        </button>
      </Gate>
    );
  } else {
    screen = <Workspace backend={backend} user={user} access={access} openEditor={openEditor} />;
  }

  return (
    <div className="cms-app">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {screen}
    </div>
  );
}
