/**
 * Edits one document: the form on the left, a live preview on the right.
 * "Save draft" keeps work in progress. "Publish" checks the document and, if
 * it is sound, marks it for the website; the publish step picks it up from there.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConflictError, DocMeta, HistoryEntry, Kind } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { describeDoc, diffLines, summariseDiff } from '../shared/describe.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { applyChange, changeProblem } from '../shared/tagging.mjs';
import { Dialog, FieldForm, MediaPicker, useCms } from './FieldForm';
import { BaselineEntry, loadBaseline, pendingMedia, previewOrigin, resolveMedia, timeAgo } from './util';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

function blank(kind: Kind, title: string): any {
  if (kind === 'page' || kind === 'story') return { title, body: { type: 'root', children: [] } };
  return {};
}

const titleOf = (kind: Kind, data: any, fallback: string) =>
  kind === 'page' || kind === 'story' ? String((data && data.title) || fallback).slice(0, 300) : (KINDS as any)[kind].label;

/* ---------------------------------------------------------------- history */

export function History({
  id,
  kind,
  before,
  onRestore,
  onClose,
}: {
  id: string;
  kind: Kind;
  before: () => Promise<any>; // what the website had before anything was published from the editor
  onRestore: (data: any) => void;
  onClose: () => void;
}) {
  const { backend, site } = useCms();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [busy, setBusy] = useState(0);
  const [shown, setShown] = useState<{ rev: number; lines: { op: string; text: string }[] } | null>(null);
  useEffect(() => {
    backend.history(site, id).then(setEntries, () => setEntries([]));
  }, [backend, site, id]);

  async function compare(h: HistoryEntry) {
    if (shown && shown.rev === h.rev) return setShown(null);
    setBusy(h.rev);
    try {
      const earlier = (entries || []).find((e) => e.action === 'publish' && e.rev < h.rev);
      const [newer, older] = await Promise.all([backend.loadVersion(site, id, h.rev), earlier ? backend.loadVersion(site, id, earlier.rev) : before().catch(() => null)]);
      setShown({ rev: h.rev, lines: summariseDiff(diffLines(describeDoc(kind, older), describeDoc(kind, newer))) });
    } finally {
      setBusy(0);
    }
  }

  return (
    <Dialog title="Published versions" onClose={onClose} wide>
      {!entries && <p className="cms-hint">Loading…</p>}
      {entries && entries.length === 0 && <p className="cms-hint">Nothing has been published from the editor yet.</p>}
      {entries &&
        entries.map((h) => (
          <div key={h.rev}>
            <div className="cms-history-row">
              <div>
                <strong>{h.action === 'publish' ? 'Published' : h.action === 'remove' ? 'Removed from the site' : 'Put back on the site'}</strong>
                <div className="cms-hint">
                  {h.author ? `asked for by ${h.author}, approved by ${h.by}` : h.by} · {new Date(h.at).toLocaleString()} ({timeAgo(h.at)})
                </div>
              </div>
              {h.action === 'publish' && (
                <div className="cms-row">
                  <button type="button" className="cms-btn cms-btn--small" disabled={busy === h.rev} onClick={() => compare(h)}>
                    {shown && shown.rev === h.rev ? 'Hide changes' : 'What changed'}
                  </button>
                  <button
                    type="button"
                    className="cms-btn cms-btn--small"
                    disabled={busy === h.rev}
                    onClick={async () => {
                      setBusy(h.rev);
                      const data = await backend.loadVersion(site, id, h.rev).catch(() => null);
                      setBusy(0);
                      if (data) onRestore(data);
                    }}
                  >
                    Bring back as a draft
                  </button>
                </div>
              )}
            </div>
            {shown && shown.rev === h.rev && (
              <div className="cms-diff">
                {shown.lines.length === 0 && <p className="cms-hint">Nothing visible changed in this version.</p>}
                {shown.lines.map((l, i) => (
                  <div key={i} className={`cms-diff-line cms-diff-line--${l.op}`}>
                    <span className="cms-diff-mark">{l.op === 'add' ? '+' : l.op === 'del' ? '−' : ''}</span>
                    {l.op === 'gap' ? <em>{l.text}</em> : l.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
    </Dialog>
  );
}

/* ----------------------------------------------------------------- review */

/** The bar shown while a change is waiting for a second person. Shared by both kinds of editor. */
export function ReviewBar({
  meta,
  kind,
  busy,
  loadWaiting,
  loadCurrent,
  onApprove,
  onSendBack,
}: {
  meta: DocMeta;
  kind: Kind;
  busy: boolean;
  loadWaiting: () => Promise<any>;
  loadCurrent: () => Promise<any>;
  onApprove: () => void;
  onSendBack: () => void;
}) {
  const { me, role } = useCms();
  const [lines, setLines] = useState<{ op: string; text: string }[] | null>(null);
  const mine = meta.pendingBy === me;
  const action = meta.pendingAction || 'publish';
  const wants = action === 'publish' ? 'publish these changes' : action === 'remove' ? 'take this page off the website' : 'put this page back on the website';
  return (
    <div className="cms-review" role="status">
      <div>
        <strong>{mine ? `You asked to ${wants}.` : `${meta.pendingBy} asked to ${wants}.`}</strong>{' '}
        <span className="cms-hint">
          {timeAgo(meta.pendingAt)}. {mine ? 'A different owner has to approve it before it reaches the website.' : role === 'owner' ? 'Check it, then approve it or send it back.' : 'An owner has to approve it.'}
        </span>
      </div>
      <div className="cms-row">
        {action === 'publish' && (
          <button
            type="button"
            className="cms-btn cms-btn--small"
            onClick={async () => {
              if (lines) return setLines(null);
              const [waiting, current] = await Promise.all([loadWaiting(), loadCurrent().catch(() => null)]);
              setLines(summariseDiff(diffLines(describeDoc(kind, current), describeDoc(kind, waiting))));
            }}
          >
            {lines ? 'Hide changes' : 'What would change'}
          </button>
        )}
        {!mine && role === 'owner' && (
          <button type="button" className="cms-btn cms-btn--primary" disabled={busy} onClick={onApprove}>
            {action === 'publish' ? 'Approve and publish' : 'Approve'}
          </button>
        )}
        {(mine || role === 'owner') && (
          <button type="button" className="cms-btn" disabled={busy} onClick={onSendBack}>
            {mine ? 'Withdraw (back to a draft)' : 'Send back'}
          </button>
        )}
      </div>
      {lines && (
        <div className="cms-diff">
          {lines.length === 0 && <p className="cms-hint cms-pad">Nothing visible would change.</p>}
          {lines.map((l, i) => (
            <div key={i} className={`cms-diff-line cms-diff-line--${l.op}`}>
              <span className="cms-diff-mark">{l.op === 'add' ? '+' : l.op === 'del' ? '−' : ''}</span>
              {l.op === 'gap' ? <em>{l.text}</em> : l.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ the page itself */

const SITE_VIEWS = [
  { id: 'home', label: 'Homepage' },
  { id: 'stories', label: 'Stories page' },
  { id: 'search', label: 'Search page' },
  { id: 'sitemap', label: 'Site index page' },
  { id: 'notfound', label: '"Page not found" page' },
];

/**
 * The website itself, drawn by its own components inside a frame at a separate
 * address, with everything on it editable where it stands (cms/frame/SiteFrame.tsx).
 * The frame suggests changes; this side checks each one, applies it and sends
 * the document back.
 */
function PageFrame({
  kind,
  docId,
  data,
  formKey,
  locked,
  view,
  phone,
  shared,
  onChange,
  onOpen,
}: {
  kind: Kind;
  docId: string;
  data: any;
  formKey: number;
  locked: boolean;
  view: string;
  phone: boolean;
  shared: { site: any | null; home: any | null };
  onChange: (next: any) => void;
  onOpen: (docId: string) => void;
}) {
  const { index, media, uploaded } = useCms();
  const origin = useMemo(() => previewOrigin(), []);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [picking, setPicking] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const ack = useRef(0);
  const current = useRef(data);
  current.current = data;

  const send = useCallback(
    (message: any) => {
      if (origin && frame.current && frame.current.contentWindow) frame.current.contentWindow.postMessage({ source: 'zh-cms', ...message }, origin);
    },
    [origin],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!origin || e.origin !== origin || !frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data;
      if (!m || m.source !== 'zh-cms-frame') return;
      if (m.type === 'ready') {
        ack.current = 0;
        setReady(true);
      } else if ((m.type === 'patch' || m.type === 'list') && Number.isInteger(m.seq)) {
        ack.current = m.seq;
        if (locked || changeProblem(kind, current.current, m)) {
          setTick((t) => t + 1); // refused: send the document back as it is, so the page shows it again
          return;
        }
        const next = applyChange(kind, current.current, m);
        current.current = next;
        onChange(next);
      } else if (m.type === 'pick' && Number.isInteger(m.id)) {
        setPicking(m.id);
      } else if (m.type === 'open' && typeof m.docId === 'string') {
        onOpen(m.docId);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin, kind, locked, onChange, onOpen]);

  useEffect(() => {
    if (!ready) return;
    send({ type: 'doc', kind, docId, data, formKey, locked, view, ack: ack.current, site: shared.site, home: shared.home, index, media, uploaded, pending: pendingMedia() });
  }, [ready, send, kind, docId, data, formKey, locked, view, shared, index, media, uploaded, tick]);

  if (!origin) return <p className="cms-preview-note cms-pad">The page view is not set up for this copy of the editor (see CMS-SETUP.md).</p>;
  return (
    <div className={`cms-stage${phone ? ' cms-stage--phone' : ''}`}>
      {!ready && <p className="cms-stage-wait">Opening the page…</p>}
      <iframe ref={frame} title="The page, ready to edit" src={`${origin}${BASE}/cms-frame.html`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
      {picking !== null && (
        <MediaPicker
          onClose={() => {
            send({ type: 'picked', id: picking, path: null });
            setPicking(null);
          }}
          onPick={(path) => {
            send({ type: 'picked', id: picking, path, url: pendingMedia()[path.replace(/^\//, '')] || null });
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- editor */

export default function DocEditor({
  entry,
  meta,
  isNew,
  onSaved,
  onOpen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  isNew: boolean;
  onSaved: (meta: DocMeta) => void;
  onOpen: (docId: string) => void;
}) {
  const { backend, site } = useCms();
  const kind = entry.kind;
  const def = (KINDS as any)[kind];
  const [data, setData] = useState<any>(null);
  const [loadError, setLoadError] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [rev, setRev] = useState(meta ? meta.rev : 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [settings, setSettings] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [phone, setPhone] = useState(false);
  const [view, setView] = useState('home');
  const [shared, setShared] = useState<{ site: any | null; home: any | null }>({ site: null, home: null });
  const [state, setState] = useState<DocMeta | null>(meta);

  const waiting = !!(state && state.pendingRev > 0);
  const current = useCallback(
    async () => (state && state.publishedRev > 0 && (await backend.loadContent(site, entry.id, 'published'))) || (isNew ? null : loadBaseline(site, entry.id)),
    [backend, site, entry.id, isNew, state],
  );

  /** What to show: a waiting request first, then unpublished changes, then what is published, then the site as built. */
  const open = useCallback(
    async (m: DocMeta | null) => {
      let d: any = null;
      if (m && m.pendingRev > 0 && m.pendingAction === 'publish') d = await backend.loadContent(site, entry.id, 'pending');
      if (!d && m && m.hasDraft) d = await backend.loadContent(site, entry.id, 'draft');
      if (!d && m && m.publishedRev > 0) d = await backend.loadContent(site, entry.id, 'published');
      if (!d && !isNew) d = await loadBaseline(site, entry.id);
      if (!d) d = blank(kind, entry.title);
      await resolveMedia(backend, site, d);
      setData(d);
      setFormKey((k) => k + 1);
      setDirty(false);
    },
    [backend, site, entry.id, entry.title, isNew, kind],
  );

  useEffect(() => {
    let cancelled = false;
    open(meta).catch((e: any) => {
      if (!cancelled) setLoadError(e?.message || 'This document could not be opened.');
    });
    // every page is drawn with the current menus and footer (and the homepage with the current homepage)
    const latest = async (id: string) => (await backend.loadContent(site, id, 'published').catch(() => null)) || (await loadBaseline(site, id).catch(() => null));
    Promise.all([kind === 'site' ? null : latest('settings.site'), kind === 'home' ? null : latest('settings.home')]).then(async ([s, h]) => {
      if (h) await resolveMedia(backend, site, h);
      if (!cancelled) setShared({ site: s, home: h });
    });
    return () => {
      cancelled = true;
    };
    // a document is loaded once, when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, entry.id]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = useCallback((next: any) => {
    setData(next);
    setDirty(true);
    setNotice('');
  }, []);

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const openOther = useCallback(
    (id: string) => {
      if (dirtyRef.current && !window.confirm('Leave this page without saving your changes?')) return;
      onOpen(id);
    },
    [onOpen],
  );

  const ref = () => ({ id: entry.id, kind, title: titleOf(kind, data, entry.title) });

  async function run(label: string, action: () => Promise<DocMeta>, done: string): Promise<DocMeta | null> {
    setBusy(label);
    setErrors([]);
    setNotice('');
    try {
      const next = await action();
      setRev(next.rev);
      setState(next);
      setDirty(false);
      setNotice(done);
      onSaved(next);
      return next;
    } catch (e: any) {
      if (e instanceof ConflictError) {
        setErrors(['Someone else has changed this since you opened it. Copy anything you need, then reopen it from the list to get the latest version.']);
      } else {
        setErrors([e?.message || 'That did not work. Check your connection and try again.']);
      }
      return null;
    } finally {
      setBusy('');
    }
  }

  const saveDraft = () => run('save', () => backend.saveDraft(site, ref(), data, rev), 'Draft saved. It is not on the website yet.');
  const ask = () => {
    const found = validateDoc(kind, data);
    if (found.length) {
      setErrors(found);
      setNotice('');
      return;
    }
    return run('ask', () => backend.request(site, ref(), 'publish', data, rev), 'Sent for approval. It will be published as soon as another owner approves it.');
  };
  const approve = () =>
    run(
      'approve',
      () => backend.approve(site, ref(), rev),
      state && state.pendingAction === 'remove' ? 'Approved. It will be taken off the website within a few minutes.' : 'Approved and published. It will appear on the website within a few minutes.',
    ).then((m) => m && open(m));
  const sendBack = () => run('back', () => backend.sendBack(site, ref(), rev), 'It is a draft again and can be edited.').then((m) => m && open(m));
  const discard = () => {
    if (!window.confirm('Throw away the unpublished changes to this document?')) return;
    return run('discard', () => backend.discardDraft(site, ref(), rev), 'Unpublished changes thrown away.').then((m) => m && open(m));
  };
  const askToRemove = () => {
    if (!window.confirm(`Ask to take "${titleOf(kind, data, entry.title)}" off the website? Another owner has to approve it, and it can be put back later.`)) return;
    return run('ask', () => backend.request(site, ref(), 'remove', null, rev), 'Sent for approval. The page stays on the website until another owner approves.');
  };
  const askToRestore = () => run('ask', () => backend.request(site, ref(), 'restore', null, rev), 'Sent for approval. The page will be back once another owner approves.');

  if (loadError) return <p className="cms-error cms-pad">{loadError}</p>;
  if (!data) return <p className="cms-hint cms-pad">Opening…</p>;

  const removed = !!(state && state.deleted);
  const onPage = kind === 'page' || kind === 'story';
  const status = waiting
    ? 'Waiting for approval'
    : removed
      ? 'Removed from the website'
      : dirty
        ? 'Unsaved changes'
        : state && state.hasDraft
          ? `Draft saved ${timeAgo(state.at)}, not published`
          : state && state.publishedRev > 0
            ? `Published ${timeAgo(state.publishedAt)}${state.publishedBy ? `, approved by ${state.publishedBy}` : ''}`
            : isNew
              ? 'New, not saved yet'
              : 'As on the website';
  // the text of a page is edited on the page itself, so it is left out of the full list
  const settingsFields = def.fields.filter((f: any) => f.type !== 'richtext');

  return (
    <div className={`cms-editor${settings ? '' : ' cms-editor--wide'}`}>
      <div className="cms-form">
        <div className="cms-actions">
          <div className="cms-actions-title">
            <strong>{titleOf(kind, data, entry.title)}</strong>
            <span className="cms-status">{status}</span>
          </div>
          {waiting && state ? (
            <ReviewBar meta={state} kind={kind} busy={!!busy} loadWaiting={() => Promise.resolve(data)} loadCurrent={current} onApprove={approve} onSendBack={sendBack} />
          ) : (
            <div className="cms-row">
              <button type="button" className="cms-btn" disabled={!!busy || !dirty} onClick={saveDraft}>
                {busy === 'save' ? 'Saving…' : 'Save draft'}
              </button>
              <button type="button" className="cms-btn cms-btn--primary" disabled={!!busy || removed || (!dirty && !(state && state.hasDraft))} onClick={ask}>
                {busy === 'ask' ? 'Sending…' : 'Send for approval'}
              </button>
              {state && state.hasDraft && !dirty && (
                <button type="button" className="cms-btn cms-btn--quiet" disabled={!!busy} onClick={discard}>
                  Discard draft
                </button>
              )}
              {onPage &&
                (removed ? (
                  <button type="button" className="cms-btn" disabled={!!busy} onClick={askToRestore}>
                    Ask to put back on the website
                  </button>
                ) : (
                  !isNew && (
                    <button type="button" className="cms-btn cms-btn--quiet cms-btn--danger" disabled={!!busy || dirty} onClick={askToRemove}>
                      Ask to remove from website
                    </button>
                  )
                ))}
            </div>
          )}
          <div className="cms-row cms-row--tools">
            {kind === 'site' && (
              <select className="cms-select" value={view} onChange={(e) => setView(e.target.value)} aria-label="Show the menus and footer on">
                {SITE_VIEWS.map((v) => (
                  <option key={v.id} value={v.id}>
                    Show on: {v.label}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className={`cms-btn cms-btn--small${settings ? ' is-active' : ''}`} onClick={() => setSettings(!settings)}>
              All settings
            </button>
            <button type="button" className={`cms-btn cms-btn--small${previewing ? ' is-active' : ''}`} onClick={() => setPreviewing(!previewing)}>
              {previewing ? 'Back to editing' : 'Preview'}
            </button>
            <button type="button" className={`cms-btn cms-btn--small${phone ? ' is-active' : ''}`} onClick={() => setPhone(!phone)}>
              {phone ? 'Computer size' : 'Phone size'}
            </button>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setShowHistory(true)}>
              History
            </button>
            {!waiting && !previewing && <span className="cms-hint">Click anything on the page to change it. Hover over the menu to reach the dropdowns.</span>}
          </div>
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
        <PageFrame
          kind={kind}
          docId={entry.id}
          data={data}
          formKey={formKey}
          locked={waiting || previewing}
          view={view}
          phone={phone}
          shared={shared}
          onChange={change}
          onOpen={openOther}
        />
      </div>
      {settings && (
        <div className={`cms-side cms-side--settings${waiting ? ' cms-fields--locked' : ''}`}>
          <div className="cms-preview-bar">
            <span>All settings</span>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setSettings(false)}>
              Close
            </button>
          </div>
          <div className="cms-settings">
            <p className="cms-hint">Everything about this {onPage ? 'page' : 'part of the site'}, including what does not show on the page.{onPage ? ' Its text is edited on the page itself.' : ''}</p>
            <FieldForm key={formKey} fields={settingsFields} value={data} onChange={waiting ? () => undefined : change} />
            {onPage && <p className="cms-hint">Web address: {entry.id.slice(entry.id.indexOf('.') + 1)}.html</p>}
          </div>
        </div>
      )}
      {showHistory && (
        <History
          id={entry.id}
          kind={kind}
          before={() => (isNew ? Promise.resolve(null) : loadBaseline(site, entry.id))}
          onClose={() => setShowHistory(false)}
          onRestore={async (old) => {
            if (waiting) return;
            await resolveMedia(backend, site, old);
            setData(old);
            setFormKey((k) => k + 1);
            setDirty(true);
            setShowHistory(false);
            setNotice('That version is loaded as a draft. Send it for approval to put it on the website.');
          }}
        />
      )}
    </div>
  );
}
