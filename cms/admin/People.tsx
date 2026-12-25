/** Who can open the editor. One owner asks for a change, another one approves it: the database holds everybody to that */
import React, { useCallback, useEffect, useState } from 'react';
import { Backend, EditorRecord, PersonRequest, SITES, SiteId } from '../backend/types';
import { Dialog, saying, Wrong, type Said } from './Dialog';
import { TrashIcon } from './icons';
import { tip, Why } from './Tip';
import { timeAgo } from './util';

const NOBODY: EditorRecord = { email: '', name: '', role: 'editor', sites: ['zh', 'hek'] };

/** What someone may do: only what is out of the ordinary is said */
const Rights = ({ role, sites }: Pick<EditorRecord, 'role' | 'sites'>) => (
  <>
    {role === 'owner' && (
      <span className="cms-badge" data-tip="May also change this list">
        Owner
      </span>
    )}
    {sites.length < SITES.length && <span className="cms-badge">{SITES.filter((s) => sites.includes(s.id)).map((s) => s.label)}</span>}
  </>
);

export default function People({ backend, me, confirm, onClose }: { backend: Backend; me: string; confirm: () => Promise<boolean>; onClose: () => void }) {
  const [list, setList] = useState<EditorRecord[] | null>(null);
  const [requests, setRequests] = useState<PersonRequest[]>([]);
  const [error, setError] = useState<Said | null>(null);
  const [form, setForm] = useState(NOBODY);
  const load = useCallback(() => {
    backend.listEditors().then(setList, (e) => setError(saying(e)));
    backend.listPersonRequests().then(setRequests, () => setRequests([]));
  }, [backend]);
  useEffect(load, [load]);
  const attempt = async (action: () => Promise<void>) => {
    setError(null);
    try {
      if (!(await confirm())) return;
      await action();
    } catch (e) {
      setError(saying(e));
    }
    load();
  };
  // the database refuses a request about oneself and an over-long address: neither can be sent
  const email = form.email.trim().toLowerCase();
  const isReady = /^[^@ /]+@[^@ /]+[.][^@ /]+$/.test(email) && email.length <= 150 && email !== me.toLowerCase() && form.sites.length > 0;
  const add = () =>
    attempt(async () => {
      await backend.requestPerson({ ...form, email, name: form.name.trim(), action: 'add' });
      setForm(NOBODY);
    });
  const may = (site: SiteId, is: boolean) => setForm({ ...form, sites: is ? [...form.sites, site] : form.sites.filter((s) => s !== site) });
  const owners = (list || []).filter((p) => p.role === 'owner').length;
  return (
    <Dialog title="People" why="Only these Google accounts can open the editor. Every change takes two owners: one asks, another approves." onClose={onClose}>
      <Wrong said={error} />
      {requests.map((r) => (
        <div className="cms-item cms-item--waits" key={r.email} data-request={r.email}>
          <div>
            {/* the address is what gets in; the name is only what somebody typed */}
            <strong>{`${r.action === 'add' ? 'Add' : 'Remove'} ${r.email}?`}</strong> {r.action === 'add' && <Rights {...r} />}
            <span className="cms-hint">
              {r.action === 'add' && r.name ? `“${r.name}” · ` : ''}asked by {r.by === me ? 'you' : r.by}, {timeAgo(r.at)}
            </span>
          </div>
          {r.by !== me && r.email !== me && (
            <button type="button" className="cms-btn cms-btn--primary" onClick={() => attempt(() => backend.approvePerson(r))}>
              Approve
            </button>
          )}
          {r.email !== me && (
            <button type="button" className="cms-btn" data-tip={r.by === me ? 'Another owner has to approve it' : undefined} onClick={() => attempt(() => backend.declinePerson(r.email))}>
              {r.by === me ? 'Withdraw' : 'Decline'}
            </button>
          )}
        </div>
      ))}
      {(list || [])
        .slice()
        .sort((a, b) => a.email.localeCompare(b.email))
        .map((p) => (
          <div className="cms-item" key={p.email}>
            <div>
              <strong>{p.name || p.email}</strong> <Rights {...p} />
              {p.name && <span className="cms-hint">{p.email}</span>}
            </div>
            {p.email !== me && !requests.some((r) => r.email === p.email) && (
              <button type="button" className="cms-icon" {...tip('Ask to remove', 'Another owner has to approve it')} onClick={() => attempt(() => backend.requestPerson({ email: p.email, name: p.name, role: p.role, sites: p.sites, action: 'remove' }))}>
                <TrashIcon />
              </button>
            )}
          </div>
        ))}
      {list && owners < 3 && (
        <p className="cms-hint">
          A third owner is missing <Why>Removing an owner takes two others. If one of you two loses access, nobody can change this list.</Why>
        </p>
      )}
      <form className="cms-add-person" onSubmit={(e) => (e.preventDefault(), isReady && add())}>
        <input className="cms-input" type="email" aria-label="Google account" placeholder="name@gmail.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="cms-input" aria-label="Name" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        {SITES.map((s) => (
          <label className="cms-check" key={s.id}>
            <input type="checkbox" checked={form.sites.includes(s.id)} onChange={(e) => may(s.id, e.target.checked)} /> {s.label}
          </label>
        ))}
        <label className="cms-check" data-tip="May also change this list">
          <input type="checkbox" checked={form.role === 'owner'} onChange={(e) => setForm({ ...form, role: e.target.checked ? 'owner' : 'editor' })} /> Owner
        </label>
        <button type="submit" className="cms-btn cms-btn--primary" disabled={!isReady}>
          Ask to add
        </button>
      </form>
    </Dialog>
  );
}
