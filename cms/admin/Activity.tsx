/** Everything that was done in the editor, day by day. Only owners can read it, and nobody can change it */
import React, { useEffect, useState } from 'react';
import { ActivityEntry, Backend, SITES, SiteId } from '../backend/types';
import { Dialog, saying, Wrong, type Said } from './Dialog';
import { dayOf, timeOf } from './util';

const DID: Record<string, string> = {
  'sign-in': 'Signed in',
  save: 'Saved a draft of',
  discard: 'Threw away the draft of',
  publish: 'Published',
  remove: 'Took off the website',
  restore: 'Put back on the website',
  // from when a second person had to approve
  request: 'Asked for approval of',
  approve: 'Approved',
  'send-back': 'Made a draft again of',
  upload: 'Uploaded',
};
/** These come by the hundred, and would bury everything else: they are shown only to whoever asks for them */
const OFTEN = ['sign-in', 'upload'];
const AT_A_TIME = 200;

/** A change to the People list: who it is about, and the words around that. The log has it as "add name@gmail.com as editor for zh, hek, asked for by …" */
function ofPeople({ action, detail = '' }: ActivityEntry): { before: string; who: string; after: string; asker?: string } | null {
  if (!action.startsWith('person-')) return null;
  const [, change, who = '', role] = /^(?:(add|remove) )?([^ ,]+)(?: (?:as |[(])(owner|editor))?/.exec(detail) || [];
  if (action === 'person-declined') return { before: 'Declined the request about', who, after: '' };
  const [done, wanted, after] = change === 'remove' ? ['Took', 'take', 'off the list'] : role === 'owner' ? ['Made', 'make', 'an owner'] : ['Let', 'let', 'edit'];
  return { before: action === 'person-approved' ? done : `Asked to ${wanted}`, who, after, asker: / asked for by ([^ ]+)$/.exec(detail)?.[1] };
}

export default function Activity({ backend, onOpen, onClose }: { backend: Backend; onOpen: (site: SiteId, id: string) => void; onClose: () => void }) {
  const [rows, setRows] = useState<ActivityEntry[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [isAll, setAll] = useState(false);
  const [state, setState] = useState<'loading' | 'more' | 'end'>('loading');
  const [error, setError] = useState<Said | null>(null);

  /** Loads older lines until there is something to show, however many of the frequent ones lie before it */
  async function load() {
    setState('loading');
    setError(null);
    const all = [...rows];
    try {
      for (let i = 0; i < 10; i++) {
        const next = await backend.activity(AT_A_TIME, all[all.length - 1]?.id);
        all.push(...next);
        if (next.length < AT_A_TIME) return setState('end');
        if (next.some((r) => !OFTEN.includes(r.action))) break;
      }
      setState('more');
    } catch (e) {
      setError(saying(e));
    } finally {
      setRows(all);
    }
  }
  useEffect(() => {
    load();
    backend.listEditors().then((all) => setNames(Object.fromEntries(all.map((p) => [p.email, p.name]))), () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend]);

  const nameOf = (address: string) => names[address] || address;
  const shown = isAll ? rows : rows.filter((r) => !OFTEN.includes(r.action));
  return (
    <Dialog title="Activity" why="Everything done here, newest first. Nobody can change this list." onClose={onClose} kind="wide">
      <label className="cms-check cms-log-all">
        <input type="checkbox" checked={isAll} onChange={(e) => setAll(e.target.checked)} /> Sign-ins and uploads, too
      </label>
      <ul className="cms-log">
        {shown.map((r, i) => {
          const person = ofPeople(r);
          const words = person ? (
            <>
              {person.before} <b data-tip={person.who}>{nameOf(person.who)}</b> {person.after}
              {person.asker && `, as ${nameOf(person.asker)} asked`}
            </>
          ) : (
            <>
              {DID[r.action] || r.action} {(r.title || r.detail) && <b>{[r.title, r.detail].filter(Boolean).join(', ')}</b>} {r.doc && r.site !== 'zh' && <small>{SITES.find((s) => s.id === r.site)?.label}</small>}
            </>
          );
          return (
            <React.Fragment key={r.id}>
              {(!i || dayOf(shown[i - 1].at) !== dayOf(r.at)) && <li className="cms-log-day">{dayOf(r.at)}</li>}
              <li>
                <time data-tip={[r.device, r.zone, r.doc && `version ${r.rev}`].filter(Boolean).join(' · ') || undefined}>{timeOf(r.at)}</time>
                {r.doc && r.site ? (
                  <button type="button" className="cms-log-what" onClick={() => onOpen(r.site!, r.doc!)}>
                    {words}
                  </button>
                ) : (
                  <span className="cms-log-what">{words}</span>
                )}
                <span className="cms-hint" data-tip={r.by}>
                  {nameOf(r.by)}
                </span>
              </li>
            </React.Fragment>
          );
        })}
      </ul>
      <Wrong said={error} />
      {state === 'loading' && !error && <p className="cms-hint">Loading…</p>}
      {state === 'end' && !shown.length && <p className="cms-hint">Nothing yet</p>}
      {(error || state === 'more') && (
        <button type="button" className="cms-btn cms-older" onClick={load}>
          {error ? 'Try again' : 'Show older'}
        </button>
      )}
    </Dialog>
  );
}
