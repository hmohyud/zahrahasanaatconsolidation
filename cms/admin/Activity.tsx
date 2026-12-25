/** Everything that was done in the editor, day by day. Only owners can read it, and nobody can change it */
import React, { useEffect, useState } from 'react';
import { ActivityEntry, Backend, SITES } from '../backend/types';
import { Dialog } from './Dialog';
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
  'person-requested': 'Asked to change the access of',
  'person-approved': 'Approved the access of',
  'person-declined': 'Declined the access of',
};

export default function Activity({ backend, onClose }: { backend: Backend; onClose: () => void }) {
  const [rows, setRows] = useState<ActivityEntry[] | null>(null);
  useEffect(() => {
    backend.activity(200).then(setRows, () => setRows([]));
  }, [backend]);
  const siteOf = (r: ActivityEntry) => SITES.find((s) => s.id === r.site)?.label;
  return (
    <Dialog title="Activity" why="Everything done here, newest first. Nobody can change this list." onClose={onClose} kind="wide">
      {!rows && <p className="cms-hint">Loading…</p>}
      {rows && !rows.length && <p className="cms-hint">Nothing yet</p>}
      <ul className="cms-log">
        {(rows || []).map((r, i, all) => (
          <React.Fragment key={r.id}>
            {(!i || dayOf(all[i - 1].at) !== dayOf(r.at)) && <li className="cms-log-day">{dayOf(r.at)}</li>}
            <li>
              <time data-tip={[r.device, r.zone, r.doc && `version ${r.rev}`].filter(Boolean).join(' · ') || undefined}>{timeOf(r.at)}</time>
              <span>
                {DID[r.action] || r.action} {(r.title || r.detail) && <b>{[r.title, r.detail].filter(Boolean).join(', ')}</b>} {r.doc && r.site !== 'zh' && <small>{siteOf(r)}</small>}
              </span>
              <span className="cms-hint">{r.by}</span>
            </li>
          </React.Fragment>
        ))}
      </ul>
    </Dialog>
  );
}
