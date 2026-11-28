/**
 * The editor: sign in, pick a site, pick a document, edit it.
 * Nothing on this screen is reachable without a signed-in Google account that
 * is on the editors list, and that is enforced by the database, not by this page.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBackend } from '../backend';
import { clearDemoData } from '../backend/demo';
import { Access, ActivityEntry, Backend, CmsUser, DocMeta, EditorRecord, Kind, PersonRequest, SITES, SiteId, TwoStep } from '../backend/types';
import { KINDS } from '../shared/schema.mjs';
import { slugProblem } from '../shared/validate.mjs';
import DocEditor from './DocEditor';
import { CmsContext, Dialog } from './FieldForm';
import HekEditor from './HekEditor';
import { css } from './styles';
import { BaselineEntry, MediaEntry, docIdFor, loadBaselineIndex, loadMediaList, slugify, slugOf, timeAgo } from './util';

const IDLE_MINUTES = 45;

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
  const valid = /^[^@ /]+@[^@ /]+[.][^@ /]+$/.test(form.email.trim()) && form.sites.length > 0;
  const siteNames = (sites: SiteId[]) => sites.map((s) => SITES.find((x) => x.id === s)?.label).join(', ');
  return (
    <Dialog title="People who can edit" onClose={onClose}>
      <p className="cms-hint">
        Only the Google accounts listed here can open the editor. Changing the list takes two owners: one asks, a different one approves. Removing someone takes effect the moment it is approved.
      </p>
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
                <button type="button" className="cms-btn cms-btn--small" onClick={() => attempt(() => backend.declinePerson(r.email))}>
                  {r.by === me ? 'Withdraw' : 'Decline'}
                </button>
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

function NewDoc({ kind, taken, onCreate, onClose }: { kind: 'page' | 'story'; taken: string[]; onCreate: (entry: BaselineEntry) => void; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [touched, setTouched] = useState(false);
  const name = touched ? slug : (kind === 'story' ? 'story-' : '') + slugify(title);
  const id = docIdFor(kind, name);
  const problem = !title.trim() ? 'Give it a title' : slugProblem(name) || (taken.includes(id) ? 'That file name is already used' : null);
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

function Workspace({ backend, user, access }: { backend: Backend; user: CmsUser; access: Access }) {
  const allowed = SITES.filter((s) => access.sites.includes(s.id));
  const [site, setSite] = useState<SiteId>(allowed[0].id);
  const [baseline, setBaseline] = useState<BaselineEntry[]>([]);
  const [metas, setMetas] = useState<Record<string, DocMeta>>({});
  const [created, setCreated] = useState<BaselineEntry[]>([]);
  const [media, setMedia] = useState<MediaEntry[]>([]);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  const [creating, setCreating] = useState<'page' | 'story' | null>(null);
  const [people, setPeople] = useState(false);
  const [activity, setActivity] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setOpenId(null);
    setCreated([]);
    setError('');
    Promise.all([loadBaselineIndex(site), backend.listDocs(site), loadMediaList(site)])
      .then(([index, docs, mediaList]) => {
        if (cancelled) return;
        setBaseline(index);
        setMetas(Object.fromEntries(docs.map((d) => [d.id, d])));
        setMedia(mediaList);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('The documents could not be loaded. Check your connection and reload the page.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [backend, site]);

  const rows: Row[] = useMemo(() => {
    const known = new Set(baseline.map((b) => b.id));
    const fromStore: BaselineEntry[] = Object.values(metas)
      .filter((m) => !known.has(m.id))
      .map((m) => ({ id: m.id, kind: m.kind, title: m.title }));
    const extra = created.filter((c) => !known.has(c.id) && !metas[c.id]);
    return [...baseline.map((b) => ({ ...b, isNew: false })), ...fromStore.map((b) => ({ ...b, isNew: true })), ...extra.map((b) => ({ ...b, isNew: true }))].map((b) => ({
      ...b,
      title: (metas[b.id] && metas[b.id].title) || b.title,
      meta: metas[b.id] || null,
    }));
  }, [baseline, metas, created]);

  const current = rows.find((r) => r.id === openId) || null;
  const q = filter.trim().toLowerCase();
  const visible = rows.filter((r) => (showRemoved || !(r.meta && r.meta.deleted)) && (!q || r.title.toLowerCase().includes(q) || r.id.includes(q)));
  const groups: { kind: Kind; label: string; rows: Row[] }[] =
    site === 'zh'
      ? [
          { kind: 'home', label: 'Homepage and menus', rows: visible.filter((r) => r.kind === 'home' || r.kind === 'site') },
          { kind: 'page', label: 'Pages', rows: visible.filter((r) => r.kind === 'page') },
          { kind: 'story', label: 'Stories', rows: visible.filter((r) => r.kind === 'story') },
        ]
      : [{ kind: 'hek', label: 'Pages', rows: visible }];

  const ctx = useMemo(
    () => ({ backend, site, me: user.email, role: access.role, index: rows, media, uploaded, addUploaded: (p: string) => setUploaded((u) => (u.includes(p) ? u : [p, ...u])) }),
    [backend, site, user.email, access.role, rows, media, uploaded],
  );

  return (
    <CmsContext.Provider value={ctx}>
      <div className="cms-top" role="banner">
        <strong className="cms-brand">Site editor</strong>
        <div className="cms-tabs" role="tablist">
          {allowed.map((s) => (
            <button type="button" key={s.id} role="tab" aria-selected={site === s.id} className={`cms-tab${site === s.id ? ' is-active' : ''}`} onClick={() => setSite(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <span className="cms-spacer" />
        {access.role === 'owner' && (
          <>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setActivity(true)}>
              Activity
            </button>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setPeople(true)}>
              People
            </button>
          </>
        )}
        <span className="cms-who">{user.email}</span>
        <button type="button" className="cms-btn cms-btn--small" onClick={() => backend.signOut()}>
          Sign out
        </button>
      </div>
      {backend.mode === 'demo' && (
        <div className="cms-banner">
          Demo on this computer only. Nothing here is saved to the cloud or published to a website. You are <strong>{user.name}</strong>.{' '}
          <button type="button" className="cms-link" onClick={() => (backend as any).switchPerson()}>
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
        <div className="cms-nav" role="navigation" aria-label="Documents">
          <input className="cms-input" placeholder="Search" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {loading && <p className="cms-hint">Loading…</p>}
          {error && <p className="cms-error">{error}</p>}
          {groups.map((g) => (
            <div key={g.label} className="cms-nav-group">
              <div className="cms-nav-title">
                <span>{g.label}</span>
                {site === 'zh' && (g.kind === 'page' || g.kind === 'story') && (
                  <button type="button" className="cms-btn cms-btn--small" onClick={() => setCreating(g.kind as 'page' | 'story')}>
                    + New
                  </button>
                )}
              </div>
              {g.rows
                .slice()
                .sort((a, b) => a.title.localeCompare(b.title))
                .map((r) => (
                  <button type="button" key={r.id} className={`cms-nav-item${openId === r.id ? ' is-active' : ''}`} onClick={() => setOpenId(r.id)} title={`${slugOf(r.id)}.html`}>
                    <span className="cms-nav-name">{r.kind === 'home' || r.kind === 'site' ? (KINDS as any)[r.kind].label : r.title}</span>
                    {r.meta && r.meta.pendingRev > 0 ? (
                      <span className="cms-badge cms-badge--wait">to approve</span>
                    ) : r.meta && r.meta.deleted ? (
                      <span className="cms-badge cms-badge--off">removed</span>
                    ) : r.meta && r.meta.hasDraft ? (
                      <span className="cms-badge">draft</span>
                    ) : r.isNew && !(r.meta && r.meta.publishedRev) ? (
                      <span className="cms-badge">new</span>
                    ) : null}
                  </button>
                ))}
            </div>
          ))}
          <label className="cms-check cms-hint">
            <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} /> Show removed
          </label>
        </div>
        <div className="cms-main" role="main">
          {!current && !loading && (
            <div className="cms-welcome">
              <h1>Choose something to edit</h1>
              <p>
                Pick a page on the left; it opens as it looks on the website, and you click anything on it to change it. <strong>Save draft</strong> keeps your work without changing the website. <strong>Send for approval</strong> asks another owner to check it; once they approve, it
                appears on the website within a few minutes.
              </p>
              <p className="cms-hint">Every published version is kept, so anything can be brought back from History.</p>
            </div>
          )}
          {current &&
            (current.kind === 'hek' ? (
              <HekEditor key={`${site}:${current.id}`} entry={current} meta={current.meta} onSaved={(m) => setMetas((all) => ({ ...all, [m.id]: m }))} />
            ) : (
              <DocEditor
                key={`${site}:${current.id}`}
                entry={current}
                meta={current.meta}
                isNew={current.isNew}
                onSaved={(m) => setMetas((all) => ({ ...all, [m.id]: m }))}
                onOpen={(id) => {
                  if (rows.some((r) => r.id === id)) setOpenId(id);
                }}
              />
            ))}
        </div>
      </div>
      {creating && (
        <NewDoc
          kind={creating}
          taken={rows.map((r) => r.id)}
          onClose={() => setCreating(null)}
          onCreate={(entry) => {
            setCreated((c) => [...c, entry]);
            setOpenId(entry.id);
            setCreating(null);
          }}
        />
      )}
      {people && <People backend={backend} me={user.email} onClose={() => setPeople(false)} />}
      {activity && <Activity backend={backend} onClose={() => setActivity(false)} />}
    </CmsContext.Provider>
  );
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
  const lastActive = useRef(Date.now());

  useEffect(() => {
    if (!backend) return;
    return backend.onUser((u) => {
      setUser(u);
      setAccess(undefined);
      setTwo(undefined);
      setNeedCode(false);
      if (u) {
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

  // sign out after a spell of inactivity, in case the computer is left open
  useEffect(() => {
    if (!backend || !user || backend.mode !== 'firebase') return;
    const touch = () => (lastActive.current = Date.now());
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const timer = setInterval(() => {
      if (Date.now() - lastActive.current > IDLE_MINUTES * 60_000) backend.signOut();
    }, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true } as any));
      clearInterval(timer);
    };
  }, [backend, user]);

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
    screen = (
      <Gate title="Site editor">
        <p>For the Zahra Hasanaat and Humrahe Khair websites.</p>
        {notice && <p className="cms-notice">{notice}</p>}
        <button
          type="button"
          className="cms-btn cms-btn--primary cms-btn--big"
          disabled={busy}
          onClick={async () => {
            setError('');
            setNotice('');
            setBusy(true);
            try {
              if ((await backend.signIn()) === 'code') setNeedCode(true);
            } catch (e: any) {
              if (!(e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request'))) {
                setError('Sign-in did not complete. Allow pop-ups for this page and try again.');
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          {backend.mode === 'demo' ? 'Open the demo' : 'Sign in with Google'}
        </button>
        {error && <p className="cms-error">{error}</p>}
        {backend.mode === 'demo' && <p className="cms-hint">Demo mode: runs on this computer only, with no real sign-in and nothing saved to the cloud.</p>}
        {backend.mode === 'firebase' && <p className="cms-hint">You will be asked for your Google account, then a code from your authenticator app.</p>}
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
    screen = <Workspace backend={backend} user={user} access={access} />;
  }

  return (
    <div className="cms-app">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {screen}
    </div>
  );
}
