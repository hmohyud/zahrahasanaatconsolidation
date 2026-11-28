/**
 * Edits one document on the page itself. Changes are kept on this computer as
 * they are made, with undo and redo in useful steps. "Send for approval" checks
 * the document and, if it is sound, asks another owner to approve it; the
 * publish step picks it up from there.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConflictError, DocMeta, HistoryEntry, Kind, SiteId } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { describeDoc, diffLines, summariseDiff } from '../shared/describe.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { applyChange, changeProblem } from '../shared/tagging.mjs';
import { readBackProblems, render } from '../shared/format';
import { Dialog, FieldForm, MediaPicker, useCms } from './FieldForm';
import { dropUnsent, keepUnsent, readUnsent } from './local';
import { BaselineEntry, checkUploads, historyKey, loadBaselineIfAny, pendingMedia, previewOrigin, resolveMedia, timeAgo, tooDeep } from './util';

/** Where a link or the cog asks the editor to go: another document, perhaps on the other site, in a given view. */
export type OpenHow = { site?: SiteId; view?: string; menus?: boolean };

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

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

function blank(kind: Kind, title: string): any {
  if (kind === 'page' || kind === 'story') return { title, body: { type: 'root', children: [] } };
  return {};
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
 * person who can fix a problem is told, not only the publish log. With
 * `advice`, a line on how to put a formatting problem right is added (for the
 * person editing; someone approving cannot change the page).
 */
export function wouldBeRefused(kind: Kind, data: any, advice = true): string[] {
  try {
    const found: string[] = validateDoc(kind, data);
    if (found.length || (kind !== 'page' && kind !== 'story')) return found;
    const misread: string[] = readBackProblems(kind, data, render(kind, data)).map(upperFirst);
    if (!misread.length || !advice) return misread;
    return [
      ...misread,
      // typing in the page's text stores all of it again, through the step that keeps to what the files can hold (cms/shared/convert.mjs)
      "This comes from formatting the website's files cannot hold exactly as it is stored. Click into the text of the page and change anything (typing a letter and taking it out again is enough): that stores the text afresh and usually puts it right. If this is still here afterwards, look at the bold, italic and links, at empty table cells, and at list items that hold nothing but another list.",
    ];
  } catch (e: any) {
    // a document that cannot even be checked is not sent on
    return [`This could not be checked for publishing (${String((e && e.message) || e).slice(0, 120)})`];
  }
}

/**
 * Why stored content cannot be shown at all, or '' when it can. A draft may be
 * unfinished, so it only has to be a document of a sane depth. A waiting
 * request passed the full check when it was sent, so one that fails it now did
 * not come from the editor and is not drawn.
 */
function cannotShow(kind: Kind, content: any, isRequest: boolean): string {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return 'What is stored for it is not a document.';
  if (tooDeep(content)) return 'What is stored for it is damaged (it is nested too deeply to be a real document).';
  if (!isRequest) return '';
  let found: string[];
  try {
    found = validateDoc(kind, content);
  } catch {
    found = ['it is damaged'];
  }
  return found.length ? `The waiting request does not pass the editor's checks, so it is not shown (${found.slice(0, 3).join('; ')}).` : '';
}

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
  onRestore?: (data: any) => void; // left out where there is no open document to bring a version back into
  onClose: () => void;
}) {
  const { backend, site } = useCms();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [busy, setBusy] = useState(0);
  // lines: null means the two versions could not both be loaded, which is not the same as "nothing changed"
  const [shown, setShown] = useState<{ rev: number; lines: { op: string; text: string }[] | null } | null>(null);
  useEffect(() => {
    backend.history(site, id).then(setEntries, () => setEntries([]));
  }, [backend, site, id]);

  async function compare(h: HistoryEntry) {
    if (shown && shown.rev === h.rev) return setShown(null);
    setBusy(h.rev);
    try {
      const earlier = (entries || []).find((e) => e.action === 'publish' && e.rev < h.rev);
      const [newer, older] = await Promise.all([backend.loadVersion(site, id, h.rev), earlier ? backend.loadVersion(site, id, earlier.rev) : before()]);
      setShown({ rev: h.rev, lines: summariseDiff(diffLines(describeDoc(kind, older), describeDoc(kind, newer))) });
    } catch {
      setShown({ rev: h.rev, lines: null });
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
                  {onRestore && (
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
                  )}
                </div>
              )}
            </div>
            {shown && shown.rev === h.rev && !shown.lines && <p className="cms-error">The versions to compare could not be loaded, so what changed cannot be listed. Try again.</p>}
            {shown && shown.rev === h.rev && shown.lines && (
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
  /** What the website has now; null only for something that has never been on it. A failure must stay a failure. */
  loadCurrent: () => Promise<any>;
  onApprove: () => void;
  onSendBack: () => void;
}) {
  const { backend, site, me, role, solo, media } = useCms();
  const [lines, setLines] = useState<{ op: string; text: string }[] | null>(null);
  // '' = compared; 'new' = nothing on the website to compare with; 'failed' = the website's version could not be loaded
  const [compared, setCompared] = useState<'' | 'new' | 'failed'>('');
  const mine = meta.pendingBy === me;
  const action = meta.pendingAction || 'publish';
  const wants = action === 'publish' ? 'publish these changes' : action === 'remove' ? 'take this page off the website' : 'put this page back on the website';

  // An approver must be able to see every picture they approve. The pictures a
  // request brings with it are looked up once, when the request is opened:
  // those the store has are shown in this bar itself (the page does not show
  // every picture: a video plays over its poster), and while any is in
  // neither the store nor the website, "Approve" stays off. Looking again at
  // the moment of the click would not do: a picture that turned up after the
  // request was opened was still never seen, so the request has to be opened again.
  const [pictures, setPictures] = useState<{ missing: string[]; fresh: { path: string; url: string }[] } | 'unchecked' | null>(null);
  useEffect(() => {
    if (action !== 'publish') return;
    let live = true;
    setPictures(null);
    loadWaiting()
      .then((waiting) => checkUploads(backend, site, waiting, media))
      .then(
        (found) => live && setPictures(found),
        () => live && setPictures('unchecked'), // what is waiting could not be read: nothing was seen, so nothing is approved
      );
    return () => {
      live = false;
    };
    // once for each request: what is waiting cannot change without the request's number changing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, site, action, meta.pendingRev]);
  const seen = action === 'publish' && pictures && pictures !== 'unchecked' ? pictures : null;
  const lost = seen ? seen.missing : [];
  const fresh = seen ? seen.fresh : [];
  // Approve waits for the look-up, and stays off if it could not be made or found a picture nobody can see
  const held = action === 'publish' && (!seen || lost.length > 0);
  return (
    <div className="cms-review" role="status">
      <div>
        <strong>{mine ? `You asked to ${wants}.` : `${meta.pendingBy} asked to ${wants}.`}</strong>{' '}
        <span className="cms-hint">
          {timeAgo(meta.pendingAt)}. {mine ? (solo ? 'Testing mode: you can approve it yourself.' : 'A different owner has to approve it before it reaches the website.') : role === 'owner' ? 'Check it, then approve it or send it back.' : 'An owner has to approve it.'}
        </span>
      </div>
      <div className="cms-row">
        {action === 'publish' && (
          <button
            type="button"
            className="cms-btn cms-btn--small"
            onClick={async () => {
              if (lines || compared === 'failed') {
                setLines(null);
                setCompared('');
                return;
              }
              try {
                const [waiting, current] = await Promise.all([loadWaiting(), loadCurrent()]);
                setLines(summariseDiff(diffLines(describeDoc(kind, current), describeDoc(kind, waiting))));
                setCompared(current ? '' : 'new');
              } catch {
                // not being able to load the website's version is not the same as there being nothing on it:
                // shown as "nothing to compare with", a change that deletes a page would read as only adding to it
                setLines(null);
                setCompared('failed');
              }
            }}
          >
            {lines || compared === 'failed' ? 'Hide changes' : 'What would change'}
          </button>
        )}
        {(!mine || solo) && role === 'owner' && (
          <button type="button" className="cms-btn cms-btn--primary" disabled={busy || held} onClick={onApprove}>
            {action === 'publish' ? 'Approve and publish' : 'Approve'}
          </button>
        )}
        {(mine || role === 'owner') && (
          <button type="button" className="cms-btn" disabled={busy} onClick={onSendBack}>
            {mine ? 'Withdraw (back to a draft)' : 'Send back'}
          </button>
        )}
      </div>
      {pictures === 'unchecked' && action === 'publish' && (
        <p className="cms-error" role="alert">
          The pictures this change uses could not be checked just now, so it cannot be approved yet. Open it again from the list to try once more.
        </p>
      )}
      {lost.length > 0 && (
        <p className="cms-error" role="alert">
          {lost.length === 1 ? 'A picture this change uses cannot be shown: it is' : `${lost.length} pictures this change uses cannot be shown: they are`} not in the editor&apos;s store and not on the website. Nobody should approve
          a picture they cannot see, so this cannot be approved as it is.{' '}
          {mine ? 'Withdraw it and add the picture again.' : 'Send it back so the picture can be added again; once it has been, open the new request to see it.'}
        </p>
      )}
      {fresh.length > 0 && (
        <div className="cms-shots">
          <span className="cms-hint">
            {fresh.length === 1 ? 'The uploaded picture this change uses' : `The ${fresh.length} uploaded pictures this change uses`} (look at each one: not every picture shows on the page itself):
          </span>
          <div className="cms-row">
            {fresh.map((p) => (
              <img key={p.path} src={p.url} alt="" title={p.path} />
            ))}
          </div>
        </div>
      )}
      {compared === 'failed' && (
        <p className="cms-error" role="alert">
          What the website has now could not be loaded, so the changes cannot be listed. That does not mean nothing would change: check the page itself, or try again.
        </p>
      )}
      {lines && compared === 'new' && <p className="cms-hint">Nothing like this is on the website yet, so everything in it is listed as new.</p>}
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
  frozen,
  view,
  menus,
  phone,
  shared,
  onChange,
  onOpen,
  onHistory,
}: {
  kind: Kind;
  docId: string;
  data: any;
  formKey: number;
  locked: boolean; // nothing can be changed: changes the page sends are refused
  frozen: boolean; // the page is asked not to take changes for a moment, but any that still arrive are kept
  view: string;
  menus: boolean; // opened with the cog: the menus and footer are what is being edited
  phone: boolean;
  shared: { site: any | null; home: any | null };
  /** A change on the page; `where` names the part of the document it was made in. */
  onChange: (next: any, where?: string) => void;
  onOpen: (docId: string, how?: OpenHow) => void;
  /** Undo or redo, asked for with the keyboard on the page. */
  onHistory: (which: 'undo' | 'redo') => void;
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
      // Work on the page counts as activity. Clicks and key presses inside the
      // frame never reach this window, so the frame says "active" now and then,
      // and every change, picture choice or link it sends counts too. ("ready"
      // does not: it is sent when the page loads, with nobody there.)
      if (['active', 'patch', 'list', 'pick', 'open', 'undo', 'redo'].includes(m.type)) window.dispatchEvent(new Event('cms-activity'));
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
        onChange(next, Array.isArray(m.path) ? m.path.map(String).join('.') : 'page');
      } else if (m.type === 'undo' || m.type === 'redo') {
        onHistory(m.type);
      } else if (m.type === 'pick' && Number.isInteger(m.id)) {
        setPicking(m.id);
      } else if (m.type === 'open' && typeof m.docId === 'string') {
        onOpen(m.docId, {
          site: m.site === 'zh' || m.site === 'hek' ? m.site : undefined,
          view: typeof m.view === 'string' ? m.view : undefined,
          menus: m.menus === true,
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin, kind, locked, onChange, onOpen, onHistory]);

  useEffect(() => {
    if (!ready) return;
    send({ type: 'doc', kind, docId, data, formKey, locked: locked || frozen, view, menus, ack: ack.current, site: shared.site, home: shared.home, index, media, uploaded, pending: pendingMedia() });
  }, [ready, send, kind, docId, data, formKey, locked, frozen, view, menus, shared, index, media, uploaded, tick]);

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

/* --------------------------------------------------------------- recovery */

/**
 * Shown in place of a document that cannot be opened or drawn. Whatever is
 * wrong with what is stored for it, the things that need only its record still
 * work from here, so one bad draft or request can never lock a page for everyone.
 */
export function Recovery({
  entry,
  meta,
  message,
  onSaved,
  onStale,
  onReopen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  message: string;
  onSaved: (meta: DocMeta) => void;
  onStale: () => void;
  onReopen: () => void;
}) {
  const { backend, site, me, role } = useCms();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const rev = meta ? meta.rev : 0;
  const waiting = !!(meta && meta.pendingRev > 0);
  const mine = !!(meta && meta.pendingBy === me);
  const hasDraft = !!(meta && meta.hasDraft);
  const ref = { id: entry.id, kind: entry.kind, title: entry.title };

  async function act(action: () => Promise<DocMeta>) {
    setBusy(true);
    setError('');
    try {
      onSaved(await action());
      onReopen(); // what is stored has changed, so try opening it again
    } catch (e: any) {
      if (e instanceof ConflictError) {
        onStale();
        setError('Someone else has changed this in the meantime. Try again to see how it stands now.');
      } else {
        setError(e?.message || 'That did not work. Check your connection and try again.');
      }
      setBusy(false);
    }
  }

  return (
    <div className="cms-form">
      <div className="cms-actions">
        <div className="cms-actions-title">
          <strong>{entry.title}</strong>
          <span className="cms-status">Cannot be shown</span>
        </div>
        <div className="cms-problems" role="alert">
          <strong>This could not be opened.</strong> {message}
        </div>
        <p className="cms-hint cms-recover-hint">
          {waiting
            ? `Nothing is lost on the website. ${mine ? 'Withdrawing the request' : 'Sending the request back'} turns it into a draft again; if it still cannot be opened then, the draft can be thrown away from here.`
            : hasDraft
              ? 'Nothing is lost on the website. If it is the draft that cannot be opened, throwing it away brings back the version the website has.'
              : 'Nothing is stored here that could be thrown away, and nothing has been changed. Check your connection and try again.'}
        </p>
        <div className="cms-row">
          {waiting && (mine || role === 'owner') && (
            <button type="button" className="cms-btn" disabled={busy} onClick={() => act(() => backend.sendBack(site, ref, rev))}>
              {mine ? 'Withdraw (back to a draft)' : 'Send back'}
            </button>
          )}
          {!waiting && hasDraft && (
            <button
              type="button"
              className="cms-btn"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Throw away the unpublished changes to this document?')) act(() => backend.discardDraft(site, ref, rev));
              }}
            >
              Discard draft
            </button>
          )}
          <button type="button" className="cms-btn cms-btn--quiet" onClick={() => setShowHistory(true)}>
            History
          </button>
          <button type="button" className="cms-btn cms-btn--quiet" disabled={busy} onClick={onReopen}>
            Try again
          </button>
        </div>
        {error && <p className="cms-error">{error}</p>}
      </div>
      {/* to look at only: there is no open document to bring a version back into. (A Humrahe Khair page's first version is compared with "no changes", as in its own editor.) */}
      {showHistory && <History id={entry.id} kind={entry.kind} before={() => (entry.kind === 'hek' ? Promise.resolve({}) : loadBaselineIfAny(site, entry.id))} onClose={() => setShowHistory(false)} />}
    </div>
  );
}

/* ----------------------------------------------------------------- editor */

export default function DocEditor({
  entry,
  meta,
  isNew,
  initialView,
  menus,
  onSaved,
  onOpen,
  onDirty,
  onStale,
  onReopen,
}: {
  entry: BaselineEntry;
  meta: DocMeta | null;
  isNew: boolean;
  /** For the menus and footer: which of the site's pages to show them on. */
  initialView?: string;
  /** Opened with the cog: the menus and footer are what is being edited, so clicking them selects them. */
  menus?: boolean;
  onSaved: (meta: DocMeta) => void;
  onOpen: (docId: string, how?: OpenHow) => void;
  /** Told whether there are unsaved changes, with a way to save them as a draft (true when that worked). */
  onDirty: (dirty: boolean, saveDraft?: () => Promise<boolean>) => void;
  /** Told when a change was refused because someone else changed the document first. */
  onStale: () => void;
  /** Opens this document afresh, from its newest record. */
  onReopen: () => void;
}) {
  const { backend, site, me, solo } = useCms();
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
  // how to edit: shown until it is put away (remembered in this browser), and again with ?
  const [help, setHelp] = useState(() => {
    try {
      return !window.localStorage.getItem('zh-cms-help-off');
    } catch {
      return true;
    }
  });
  const showHelp = (on: boolean) => {
    setHelp(on);
    try {
      if (on) window.localStorage.removeItem('zh-cms-help-off');
      else window.localStorage.setItem('zh-cms-help-off', '1');
    } catch {
      /* not remembered */
    }
  };
  const [view, setView] = useState(initialView || 'home');
  const [shared, setShared] = useState<{ site: any | null; home: any | null }>({ site: null, home: null });
  const [state, setState] = useState<DocMeta | null>(meta);
  // every change made here is counted, so an action can tell whether anything was changed while it was on its way
  const edits = useRef(0);
  const dataNow = useRef<any>(null);
  dataNow.current = data;
  // the version of the record that the changes kept on this computer were made from
  const fromRev = useRef(meta ? meta.rev : 0);
  // the document as stored, without this computer's changes: getting back to it means there are no changes
  const onSite = useRef('');
  // every change on screen is kept on this computer (false for the moment between a change and keeping it)
  const [saved, setSaved] = useState(false);
  // Undo and redo. Each step is the document as it was before a group of changes (see STEP_PAUSE_MS).
  const past = useRef<any[]>([]);
  const future = useRef<any[]>([]);
  const step = useRef<{ where: string; at: number; ends: number; done: boolean } | null>(null);
  const [steps, setSteps] = useState({ back: 0, forward: 0 });
  const historyNow = useRef<{ undo: () => void; redo: () => void }>({ undo: () => undefined, redo: () => undefined });

  const waiting = !!(state && state.pendingRev > 0);

  /** The page as the website was built with it. Null only when the website never had it. */
  const built = useCallback(async () => {
    let page: any = null;
    try {
      page = await loadBaselineIfAny(site, entry.id);
    } catch {
      throw new Error('The page as the website has it could not be loaded. Check your connection and try again.');
    }
    if (!page && !isNew) throw new Error('The page as the website has it is missing from this copy of the editor.');
    return page;
  }, [site, entry.id, isNew]);

  /**
   * What the website has for this document now: the last version published
   * from the editor, else the site as it was built. Null only for something
   * that has never been on the website. If the website's version exists but
   * cannot be loaded this fails, instead of passing for "nothing there".
   */
  const current = useCallback(async () => {
    const published = state && state.publishedRev > 0 ? await backend.loadContent(site, entry.id, 'published') : null;
    if (published) return published;
    const page = await built();
    if (!page && state && state.publishedRev > 0) throw new Error('The version on the website could not be loaded.');
    return page;
  }, [backend, site, entry.id, built, state]);

  /** What to show: a waiting request first, then unpublished changes, then what is published, then the site as built. */
  const open = useCallback(
    async (m: DocMeta | null) => {
      const stored = async (which: 'draft' | 'published' | 'pending') => {
        try {
          return await backend.loadContent(site, entry.id, which);
        } catch (e: any) {
          const what = which === 'pending' ? 'waiting request' : which === 'draft' ? 'draft' : 'published version';
          throw new Error(`The ${what} could not be read (${String((e && e.message) || e).slice(0, 120)}).`);
        }
      };
      let d: any = null;
      const asked = !!(m && m.pendingRev > 0 && m.pendingAction === 'publish');
      if (asked) {
        d = await stored('pending');
        // the bar above the page says "asked to publish these changes": nothing else may ever be shown under it
        if (!d) throw new Error('The waiting request could not be loaded.');
      }
      if (!d && m && m.hasDraft) d = await stored('draft');
      if (!d && m && m.publishedRev > 0) d = await stored('published');
      if (!d) d = await built();
      if (!d) {
        // Only something that has never been on the website may start empty. A page that is, or was, on the
        // website must not open as a blank one: whatever was then typed would replace the whole page, and the
        // comparison shown to the approver would have nothing to set it against.
        if (m && m.publishedRev > 0) throw new Error('What the website has for this could not be loaded, so it is not opened: an empty page here could replace the real one.');
        d = blank(kind, entry.title);
      }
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
        if (u && !cannotShow(kind, u.data, false)) {
          d = u.data;
          local = true;
          fromRev.current = u.from;
          if (m && u.from !== m.rev) setNotice('This page has been changed since you started your changes here. Check them before sending: sending them replaces that change.');
        } else if (u) dropUnsent(me, site, entry.id);
      }
      const problem = cannotShow(kind, d, asked);
      if (problem) throw new Error(problem);
      // written out only once known to be sound: a document nested without end cannot even be written out
      onSite.current = !local ? JSON.stringify(d) : cannotShow(kind, storedVersion, false) ? '' : JSON.stringify(storedVersion);
      await resolveMedia(backend, site, d);
      setData(d);
      setFormKey((k) => k + 1);
      setDirty(local);
      setSaved(local);
      setLoadError('');
    },
    [backend, site, me, entry.id, entry.title, built, kind],
  );
  /** Loads the document again after its record changed. If that fails, the recovery view takes over. */
  const reload = (m: DocMeta | null) => open(m).catch((e: any) => setLoadError(e?.message || 'This document could not be opened.'));

  useEffect(() => {
    let cancelled = false;
    open(meta).catch((e: any) => {
      if (!cancelled) setLoadError(e?.message || 'This document could not be opened.');
    });
    // every page is drawn with the current menus and footer (and the homepage with the current homepage)
    const latest = async (id: string) => (await backend.loadContent(site, id, 'published').catch(() => null)) || (await loadBaselineIfAny(site, id).catch(() => null));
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

  // Changes are kept on this computer as they are made (a moment after the last one), and at once when the
  // document is closed or the tab is hidden, so nothing is lost by moving away and nobody is asked first.
  const keepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyNow = useRef(false);
  dirtyNow.current = dirty;
  const keepNow = useCallback((): boolean => {
    if (keepTimer.current) {
      clearTimeout(keepTimer.current);
      keepTimer.current = null;
    }
    if (!dirtyNow.current || !dataNow.current) return true;
    const ok = keepUnsent(me, site, entry.id, dataNow.current, fromRev.current);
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
  /** Forgets the changes kept on this computer: they were sent, thrown away, or undone back to what is stored. */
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

  // The workspace is kept told, because it is the one place every way out of
  // this document passes through, and it keeps unsent work before an idle sign-out.
  const saveNow = useRef<() => Promise<boolean>>(async () => false);
  useEffect(() => {
    onDirty(dirty, () => saveNow.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);
  useEffect(
    () => () => onDirty(false),
    // only when this document is closed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  /** Puts a version of the document on screen, and keeps it on this computer unless it is just what is stored. */
  const put = useCallback(
    (next: any) => {
      edits.current += 1;
      dataNow.current = next;
      const same = JSON.stringify(next) === onSite.current;
      dirtyNow.current = !same;
      setData(next);
      setDirty(!same);
      setSaved(false);
      setNotice('');
      if (same) forget();
      else keepSoon();
    },
    [keepSoon, forget],
  );

  /** A change made on the page or in the settings. It joins the step under way, or starts a new one. */
  const change = useCallback(
    (next: any, where = 'settings') => {
      const now = Date.now();
      const s = step.current;
      const ends = sentenceEnds(next);
      if (!s || s.done || s.where !== where || now - s.at > STEP_PAUSE_MS) {
        past.current = [...past.current.slice(-(STEPS_KEPT - 1)), dataNow.current];
        step.current = { where, at: now, ends, done: false };
      } else {
        s.at = now;
        if (ends > s.ends) s.done = true; // a sentence or paragraph has just been finished: what comes next is a new step
        s.ends = ends;
      }
      future.current = [];
      setSteps({ back: past.current.length, forward: 0 });
      put(next);
    },
    [put],
  );

  const ref = () => ({ id: entry.id, kind, title: titleOf(kind, data, entry.title) });

  async function run(label: string, action: () => Promise<DocMeta>, done: string): Promise<DocMeta | null> {
    setBusy(label);
    setErrors([]);
    setNotice('');
    const before = edits.current;
    try {
      const next = await action();
      setRev(next.rev);
      setState(next);
      // anything changed while this was on its way was not part of it, and is still unsaved
      setDirty(edits.current !== before);
      setNotice(done);
      onSaved(next);
      return next;
    } catch (e: any) {
      if (e instanceof ConflictError) {
        setErrors(['Someone else changed this page after you opened it. Your changes are kept: use "Reload, keeping my changes" above the page, check them, then send them again.']);
        onStale(); // the list is read again, so that reopening really does bring the latest version
      } else {
        setErrors([e?.message || 'That did not work. Check your connection and try again.']);
      }
      return null;
    } finally {
      setBusy('');
    }
  }

  saveNow.current = async () => keepNow();
  const ask = () => {
    // the publish step makes these same checks, but it can only tell a log; here the person who can fix it is told
    const found = wouldBeRefused(kind, data);
    if (found.length) {
      setErrors(found);
      setNotice('');
      return;
    }
    const sent = data;
    return run('ask', () => backend.request(site, ref(), 'publish', sent, rev), solo ? 'Sent. You can approve it yourself (testing mode).' : 'Sent for approval. It will be published as soon as another owner approves it.').then((m) => {
      if (m) forget(); // what was kept here is now the request
      // What is waiting is exactly what was sent. If something was still changed while it was on its way, the
      // page goes back to what was sent, and says so, rather than showing words that are not in the request.
      if (m && dataNow.current !== sent) {
        setData(sent);
        setFormKey((k) => k + 1);
        setDirty(false);
        setNotice('Sent for approval. What was changed while it was being sent is not part of the request and is no longer shown; withdraw the request to add it.');
      }
    });
  };
  const approve = () => {
    // Checked again before approving: the publish step would refuse a document that fails, and the website
    // would quietly keep its old version while this screen said "published".
    if (state && (state.pendingAction || 'publish') === 'publish') {
      const found = wouldBeRefused(kind, data, false);
      if (found.length) {
        setErrors([...found, 'It cannot be approved as it is. Send it back so that it can be corrected.']);
        setNotice('');
        return;
      }
    }
    return run(
      'approve',
      () => backend.approve(site, ref(), rev),
      state && state.pendingAction === 'remove' ? 'Approved. It will be taken off the website within a few minutes.' : 'Approved and published. It will appear on the website within a few minutes.',
    ).then((m) => m && reload(m));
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
  const askToRemove = () => {
    if (!window.confirm(`Ask to take "${titleOf(kind, data, entry.title)}" off the website? Another owner has to approve it, and it can be put back later.`)) return;
    return run('ask', () => backend.request(site, ref(), 'remove', null, rev), 'Sent for approval. The page stays on the website until another owner approves.');
  };
  const askToRestore = () => run('ask', () => backend.request(site, ref(), 'restore', null, rev), 'Sent for approval. The page will be back once another owner approves.');
  /** Goes one step back (or forward again): the page is drawn afresh from that version. */
  const travel = (from: React.MutableRefObject<any[]>, to: React.MutableRefObject<any[]>) => {
    if (!from.current.length || waiting || busy) return;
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
  historyNow.current = { undo, redo };

  if (loadError) {
    return <Recovery entry={entry} meta={state} message={loadError} onSaved={onSaved} onStale={onStale} onReopen={onReopen} />;
  }
  if (!data) return <p className="cms-hint cms-pad">Opening…</p>;

  const removed = !!(state && state.deleted);
  const onPage = kind === 'page' || kind === 'story';
  // on the website: it was there when the editor was built, or something has since been published for it
  const onWebsite = !isNew || !!(state && state.publishedRev > 0);
  // while a request, an approval or a discard is on its way the page takes no changes (saving a draft does not stop the typing)
  const frozen = !!busy && busy !== 'save';
  const status = waiting
    ? 'Waiting for approval'
    : removed
      ? 'Taken off the website'
      : dirty
        ? saved
          ? 'Saved on this computer · not sent yet'
          : 'Saving…'
        : state && state.hasDraft
          ? `Draft saved ${timeAgo(state.at)} · not sent yet`
          : isNew && !(state && state.publishedRev > 0)
            ? 'New page · nothing written yet'
            : 'Same as the website';
  const detail = !dirty && !waiting && !removed && state && state.publishedRev > 0 ? `Published ${timeAgo(state.publishedAt)}${state.publishedBy ? `, approved by ${state.publishedBy}` : ''}` : '';
  // the text of a page is edited on the page itself, so it is left out of the full list
  const settingsFields = def.fields.filter((f: any) => f.type !== 'richtext');

  return (
    <div className={`cms-editor${settings ? '' : ' cms-editor--wide'}`}>
      <div className="cms-form">
        <div className="cms-actions">
          <div className="cms-bar">
            <div className="cms-bar-title">
              <strong title={titleOf(kind, data, entry.title)}>{titleOf(kind, data, entry.title)}</strong>
              <span className={`cms-status${dirty ? ' cms-status--changed' : ''}`}>{status}</span>
              {detail && <span className="cms-status-detail">{detail}</span>}
            </div>
            <div className="cms-bar-tools">
              {!waiting && (
                <div className="cms-group" role="group" aria-label="Undo and redo">
                  <button type="button" className="cms-btn cms-btn--small" disabled={!!busy || removed || steps.back === 0} onClick={undo} title="Undo (Ctrl+Z)">
                    ↶ Undo
                  </button>
                  <button type="button" className="cms-btn cms-btn--small" disabled={!!busy || removed || steps.forward === 0} onClick={redo} title="Redo (Ctrl+Y)">
                    ↷ Redo
                  </button>
                </div>
              )}
              <div className="cms-group" role="group" aria-label="How the page is shown">
                <button type="button" className="cms-btn cms-btn--small" aria-pressed={previewing} onClick={() => setPreviewing(!previewing)} title="The page without the editing outlines">
                  Preview
                </button>
                <button type="button" className="cms-btn cms-btn--small" aria-pressed={phone} onClick={() => setPhone(!phone)} title="The page at the width of a phone">
                  Phone
                </button>
              </div>
              {kind === 'site' && (
                <select className="cms-select" value={view} onChange={(e) => setView(e.target.value)} aria-label="Show the menus and footer on">
                  {SITE_VIEWS.map((v) => (
                    <option key={v.id} value={v.id}>
                      Show on: {v.label}
                    </option>
                  ))}
                </select>
              )}
              <span className="cms-sep" aria-hidden="true" />
              <button type="button" className="cms-btn cms-btn--small cms-btn--ghost" aria-pressed={settings} onClick={() => setSettings(!settings)} title="Everything about this page, including what does not show on it">
                Settings
              </button>
              <button type="button" className="cms-btn cms-btn--small cms-btn--ghost" onClick={() => setShowHistory(true)} title="Every published version">
                History
              </button>
              {!waiting &&
                onPage &&
                (removed ? (
                  <button type="button" className="cms-btn cms-btn--small cms-btn--ghost" disabled={!!busy} onClick={askToRestore}>
                    Ask to put back on the website
                  </button>
                ) : (
                  // offered for anything that is on the website, whether it began on the site or was created here
                  onWebsite && (
                    <button type="button" className="cms-btn cms-btn--small cms-btn--ghost cms-btn--danger" disabled={!!busy || dirty} onClick={askToRemove}>
                      Ask to remove from website
                    </button>
                  )
                ))}
              <button type="button" className="cms-btn cms-btn--small cms-btn--ghost" aria-pressed={help} aria-label="How to edit" title="How to edit" onClick={() => showHelp(!help)}>
                ?
              </button>
            </div>
            {!waiting && (
              <div className="cms-bar-send">
                {(dirty || (state && state.hasDraft)) && (
                  <button type="button" className="cms-btn cms-btn--quiet" disabled={!!busy} onClick={discard}>
                    Discard changes
                  </button>
                )}
                <button type="button" className="cms-btn cms-btn--primary" disabled={!!busy || removed || (!dirty && !(state && state.hasDraft))} onClick={ask}>
                  {busy === 'ask' ? 'Sending…' : 'Send for approval'}
                </button>
              </div>
            )}
          </div>
          {waiting && state && (
            <div className="cms-bar-review">
              <ReviewBar meta={state} kind={kind} busy={!!busy} loadWaiting={() => Promise.resolve(data)} loadCurrent={current} onApprove={approve} onSendBack={sendBack} />
            </div>
          )}
          {help && !waiting && (
            <p className="cms-help">
              {menus
                ? 'Click a menu or footer item to change it. ← returns to the page you were on.'
                : 'Click any text or picture on the page to change it. Click a menu tab or link to go to that page; ⚙ Menus changes the menus. Undo and Redo (Ctrl+Z, Ctrl+Y) go back a sentence or a pause at a time.'}{' '}
              <button type="button" className="cms-link" onClick={() => showHelp(false)}>
                Hide
              </button>
            </p>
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
        <PageFrame
          kind={kind}
          docId={entry.id}
          data={data}
          formKey={formKey}
          locked={waiting || previewing}
          frozen={frozen}
          view={view}
          menus={!!menus}
          phone={phone}
          shared={shared}
          onChange={change}
          onOpen={onOpen}
          onHistory={(which) => historyNow.current[which]()}
        />
      </div>
      {settings && (
        <div className={`cms-side cms-side--settings${waiting || frozen ? ' cms-fields--locked' : ''}`}>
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
          before={built}
          onClose={() => setShowHistory(false)}
          onRestore={async (old) => {
            if (waiting) return;
            // the older version takes the place of what is on screen: not over unsaved work without asking
            if (dirty && !window.confirm('Replace your changes with this older version?')) return;
            await resolveMedia(backend, site, old);
            // a step of its own, so Undo brings back what was on screen
            past.current = [...past.current.slice(-(STEPS_KEPT - 1)), dataNow.current];
            future.current = [];
            step.current = null;
            setSteps({ back: past.current.length, forward: 0 });
            put(old);
            setFormKey((k) => k + 1);
            setShowHistory(false);
            setNotice('That version is loaded as a draft. Send it for approval to put it on the website.');
          }}
        />
      )}
    </div>
  );
}
