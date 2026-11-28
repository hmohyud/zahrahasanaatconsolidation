/**
 * Editing for the Humrahe Khair pages, which are hand-written HTML. The page
 * itself is shown (a working copy, at the preview's separate address) and the
 * editor types straight onto it. What is stored is a list of changes as plain
 * data, never HTML; the publish step applies them to a copy of the page.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConflictError, DocMeta } from '../backend/types';
import { urlProblem } from '../shared/urls.mjs';
import { validateDoc } from '../shared/validate.mjs';
import { History, ReviewBar } from './DocEditor';
import { Dialog, FieldForm, useCms } from './FieldForm';
import { BaselineEntry, IMAGE_ACCEPT, MediaEntry, prepareImage, previewOrigin, timeAgo } from './util';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const FILES: Record<string, string> = { 'page.index': 'index.html', 'page.atlas': 'atlas.html' };
const UPLOADED = /^images\/cms\/([a-f0-9]{40})\.(webp|jpg)$/;
const toStorePath = (p: string) => p.replace(/^images\/cms\//, 'assets/uploads/cms/');
const toHekPath = (p: string) => p.replace(/^\/?assets\/uploads\/cms\//, 'images/cms/');

type Changes = { text?: Record<string, any[]>; links?: Record<string, string>; images?: Record<string, { src?: string; alt?: string }> };
type Selected = null | { kind: 'link'; key: string; href: string; label: string } | { kind: 'img'; key: string; src: string; alt: string };

const count = (c: Changes) => Object.keys(c.text || {}).length + Object.keys(c.links || {}).length + Object.keys(c.images || {}).length;

function withEntry<T>(group: Record<string, T> | undefined, key: string, value: T | undefined): Record<string, T> | undefined {
  const next = { ...(group || {}) };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length ? next : undefined;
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

export default function HekEditor({ entry, meta, onSaved }: { entry: BaselineEntry; meta: DocMeta | null; onSaved: (meta: DocMeta) => void }) {
  const { backend, site } = useCms();
  const origin = useMemo(() => previewOrigin(), []);
  const frame = useRef<HTMLIFrameElement>(null);
  const [changes, setChanges] = useState<Changes | null>(null);
  const changesRef = useRef<Changes>({});
  const media = useRef<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(0);
  const [selected, setSelected] = useState<Selected>(null);
  const [state, setState] = useState<DocMeta | null>(meta);
  const [rev, setRev] = useState(meta ? meta.rev : 0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [picking, setPicking] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const file = FILES[entry.id];
  const waiting = !!(state && state.pendingRev > 0);
  const lockedRef = useRef(false);
  lockedRef.current = waiting;

  const post = useCallback(
    (msg: any) => {
      if (origin && frame.current && frame.current.contentWindow) frame.current.contentWindow.postMessage({ source: 'hek-editor', ...msg }, origin);
    },
    [origin],
  );

  const load = useCallback(
    async (data: Changes) => {
      const found: Record<string, string> = {};
      await Promise.all(
        Object.values(data.images || {})
          .map((im) => im.src || '')
          .filter((src) => UPLOADED.test(src))
          .map(async (src) => {
            const url = await backend.imageUrl(site, toStorePath(src)).catch(() => null);
            if (url) found[src] = url;
          }),
      );
      media.current = { ...media.current, ...found };
      changesRef.current = data;
      setChanges(data);
      setSelected(null);
      setReady(false);
      setFrameKey((k) => k + 1); // start again from the page as written, then apply these changes
    },
    [backend, site],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let d: Changes | null = null;
      if (meta && meta.pendingRev > 0 && meta.pendingAction === 'publish') d = await backend.loadContent(site, entry.id, 'pending').catch(() => null);
      if (!d && meta && meta.hasDraft) d = await backend.loadContent(site, entry.id, 'draft').catch(() => null);
      if (!d && meta && meta.publishedRev > 0) d = await backend.loadContent(site, entry.id, 'published').catch(() => null);
      if (!cancelled) load(d || {});
    })();
    return () => {
      cancelled = true;
    };
    // a page is loaded once, when it is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, entry.id]);

  const update = useCallback((next: Changes) => {
    changesRef.current = next;
    setChanges(next);
    setDirty(true);
    setNotice('');
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!origin || e.origin !== origin || !frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data;
      if (!m || m.source !== 'hek-frame') return;
      if (m.type === 'ready') {
        setReady(true);
        post({ type: 'init', changes: changesRef.current, media: media.current });
      } else if (m.type === 'applied') {
        setMissing(Array.isArray(m.missing) ? m.missing.length : 0);
      } else if (m.type === 'text' && typeof m.key === 'string' && !lockedRef.current) {
        const c = changesRef.current;
        update({ ...c, text: withEntry(c.text, m.key, m.changed ? m.nodes : undefined) });
      } else if (m.type === 'select') {
        if (m.kind === 'link') setSelected({ kind: 'link', key: String(m.key), href: String(m.href || ''), label: String(m.label || '') });
        else if (m.kind === 'img') setSelected({ kind: 'img', key: String(m.key), src: String(m.src || ''), alt: String(m.alt || '') });
        else setSelected(null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin, post, update]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const ref = () => ({ id: entry.id, kind: 'hek' as const, title: entry.title });
  async function run(label: string, action: () => Promise<DocMeta>, done: string) {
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
    } catch (e: any) {
      setErrors([e instanceof ConflictError ? 'Someone else has changed this page since you opened it. Reopen it from the list to get the latest version.' : e?.message || 'That did not work. Check your connection and try again.']);
    } finally {
      setBusy('');
    }
  }
  const publish = () => {
    const found = validateDoc('hek', changesRef.current);
    if (found.length) return setErrors(found);
    return run('publish', () => backend.request(site, ref(), 'publish', changesRef.current, rev), 'Sent for approval. It will be published as soon as another owner approves it.');
  };

  if (!origin) return <p className="cms-preview-note cms-pad">Editing these pages needs the preview address to be set up (see CMS-SETUP.md).</p>;
  if (!file) return <p className="cms-error cms-pad">This page cannot be edited here.</p>;
  if (!changes) return <p className="cms-hint cms-pad">Opening…</p>;

  const linkProblem = selected && selected.kind === 'link' ? urlProblem(selected.href, 'link') : null;
  const status = dirty
    ? 'Unsaved changes'
    : state && state.hasDraft
      ? `Draft saved ${timeAgo(state.at)}, not published`
      : state && state.publishedRev > 0
        ? `Published ${timeAgo(state.publishedAt)}${state.publishedBy ? ` by ${state.publishedBy}` : ''}`
        : 'As on the website';

  return (
    <div className="cms-hek">
      <div className="cms-actions">
        <div className="cms-actions-title">
          <strong>{entry.title}</strong>
          <span className="cms-status">{status}</span>
        </div>
        {waiting && state && (
          <ReviewBar
            meta={state}
            kind="hek"
            busy={!!busy}
            loadWaiting={() => Promise.resolve(changesRef.current)}
            loadCurrent={async () => (state.publishedRev > 0 && (await backend.loadContent(site, entry.id, 'published'))) || {}}
            onApprove={() => run('publish', () => backend.approve(site, ref(), rev), 'Approved and published. It will be on the website after the next publish run.')}
            onSendBack={() => run('save', () => backend.sendBack(site, ref(), rev), 'It is a draft again and can be edited.')}
          />
        )}
        <div className="cms-row" style={waiting ? { display: 'none' } : undefined}>
          <button type="button" className="cms-btn" disabled={!!busy || !dirty} onClick={() => run('save', () => backend.saveDraft(site, ref(), changesRef.current, rev), 'Draft saved. It is not on the website yet.')}>
            {busy === 'save' ? 'Saving…' : 'Save draft'}
          </button>
          <button type="button" className="cms-btn cms-btn--primary" disabled={!!busy || (!dirty && !(state && state.hasDraft))} onClick={publish}>
            {busy === 'publish' ? 'Sending…' : 'Send for approval'}
          </button>
          {state && state.hasDraft && !dirty && (
            <button
              type="button"
              className="cms-btn cms-btn--quiet"
              disabled={!!busy}
              onClick={async () => {
                if (!window.confirm('Throw away the unpublished changes to this page?')) return;
                await run('discard', () => backend.discardDraft(site, ref(), rev), 'Unpublished changes thrown away.');
                const published = state.publishedRev > 0 ? await backend.loadContent(site, entry.id, 'published').catch(() => null) : null;
                await load(published || {});
              }}
            >
              Discard draft
            </button>
          )}
          <button type="button" className="cms-btn cms-btn--quiet" onClick={() => setShowHistory(true)}>
            History
          </button>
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
      <div className="cms-hek-stage">
        <iframe key={frameKey} ref={frame} title={entry.title} src={`${origin}${BASE}/cms-data/hek/site/${file}`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
        <div className="cms-hek-panel" role="complementary">
          {!ready && <p className="cms-hint">Loading the page…</p>}
          {!selected && (
            <>
              <p>
                <strong>Click any text on the page and type.</strong>
              </p>
              <p className="cms-hint">Click a button or link to change where it goes. Click a picture to replace it. Ctrl+B and Ctrl+I make text bold or italic.</p>
            </>
          )}
          {selected && selected.kind === 'link' && (
            <>
              <p>
                <strong>Link:</strong> {selected.label || '(no text)'}
              </p>
              <FieldForm
                fields={[{ type: 'link', name: 'href', label: 'Where it goes' }]}
                value={{ href: selected.href }}
                onChange={(v) => {
                  const href = v.href || '';
                  setSelected({ ...selected, href });
                  if (href && !urlProblem(href, 'link')) {
                    update({ ...changesRef.current, links: withEntry(changesRef.current.links, selected.key, href) });
                    post({ type: 'set', kind: 'link', key: selected.key, value: href });
                  }
                }}
              />
              {linkProblem && !selected.href && <span className="cms-error">A link needs somewhere to go.</span>}
              {changes.links && changes.links[selected.key] !== undefined && (
                <button
                  type="button"
                  className="cms-btn cms-btn--small"
                  onClick={() => {
                    update({ ...changesRef.current, links: withEntry(changesRef.current.links, selected.key, undefined) });
                    post({ type: 'set', kind: 'link', key: selected.key, value: null });
                    setSelected(null);
                  }}
                >
                  Put back the original
                </button>
              )}
            </>
          )}
          {selected && selected.kind === 'img' && (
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
                  value={selected.alt}
                  onChange={(e) => {
                    const alt = e.target.value;
                    setSelected({ ...selected, alt });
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
          <p className="cms-hint">
            {count(changes) === 0 ? 'No changes to this page yet.' : `${count(changes)} change${count(changes) === 1 ? '' : 's'} to this page.`}
            {missing > 0 && ` ${missing} saved change${missing === 1 ? ' no longer matches' : 's no longer match'} the page, because that part was since edited by hand; ${missing === 1 ? 'it is' : 'they are'} not shown.`}
          </p>
        </div>
      </div>
      {picking && selected && selected.kind === 'img' && (
        <PicturePicker
          onClose={() => setPicking(false)}
          onPick={(path, url) => {
            if (url) media.current = { ...media.current, [path]: url };
            const cur = (changesRef.current.images || {})[selected.key] || {};
            const value = { ...cur, src: path };
            update({ ...changesRef.current, images: withEntry(changesRef.current.images, selected.key, value) });
            post({ type: 'set', kind: 'img', key: selected.key, value, media: url ? { path, url } : undefined });
            setSelected({ ...selected, src: path });
            setPicking(false);
          }}
        />
      )}
      {showHistory && (
        <History
          id={entry.id}
          kind="hek"
          before={() => Promise.resolve({})}
          onClose={() => setShowHistory(false)}
          onRestore={async (old) => {
            await load(old || {});
            setDirty(true);
            setShowHistory(false);
            setNotice('That version is loaded as a draft. Publish it to put it on the website.');
          }}
        />
      )}
    </div>
  );
}
