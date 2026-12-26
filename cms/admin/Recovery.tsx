/**
 * Shown in place of a document that cannot be opened or drawn. Whatever is
 * wrong with it, what was never published can be thrown away from here (a
 * draft left in the database, and what this computer keeps), so nothing bad in
 * either can lock a page for good.
 */
import React, { useEffect, useState } from 'react';
import { ConflictError, DocMeta, storedChange } from '../backend/types';
import { useAgainOnline, useCms } from './context';
import { NOT_KEPT, saying, Wrong, type Said } from './Dialog';
import { Unsent, dropUnsent, keepUnsent, readUnsent } from './local';
import { Why } from './Tip';
import { BaselineEntry, loadByHand } from './util';
import Versions from './Versions';

type Props = {
  entry: BaselineEntry;
  meta: DocMeta | null;
  trouble: Said;
  onSaved: (meta: DocMeta) => void;
  onStale: () => void;
  onReopen: () => void;
};
export default function Recovery({ entry, meta, trouble, onSaved, onStale, onReopen }: Props) {
  const { backend, site, me, ask, stage } = useCms();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Said | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const rev = meta ? meta.rev : 0;
  const leftover = !!storedChange(meta, me);
  // the changes kept on this computer: what was on screen is kept as it closes, which is just before this runs
  const [kept, setKept] = useState<Unsent | null>(null);
  useEffect(() => setKept(readUnsent(me, site, entry.id)), [me, site, entry.id]);
  // the page's window still has the page from before
  const { cover } = stage;
  useEffect(() => {
    cover(true);
    return () => cover(false);
  }, [cover]);
  useAgainOnline(onReopen);
  const ref = { id: entry.id, kind: entry.kind, title: entry.title };
  const sure = { why: 'The website stays as it is. This cannot be undone.', yes: 'Throw away' };

  async function throwDraftAway() {
    if (!(await ask({ title: 'Throw this draft away?', ...sure }))) return;
    setBusy(true);
    setError(null);
    try {
      const next = await backend.discardDraft(site, ref, rev);
      if (kept && kept.draft) dropUnsent(me, site, entry.id); // it was open here
      onSaved(next);
      onReopen(); // what is stored has changed, so try opening it again
    } catch (e: any) {
      if (e instanceof ConflictError) onStale();
      setError(saying(e));
      setBusy(false);
    }
  }
  async function throwChangesAway() {
    if (!(await ask({ title: 'Throw away your changes?', ...sure }))) return;
    dropUnsent(me, site, entry.id);
    onReopen();
  }

  return (
    <>
      <div className="cms-recovery">
        <div className="cms-recovery-card">
          <h1>
            This page cannot be shown <Why>The website keeps what it has. Check your connection first. If that is not it, bring back an earlier version.</Why>
          </h1>
          <Wrong said={trouble} />
          <div className="cms-row">
            <button type="button" className="cms-btn cms-btn--primary" disabled={busy} onClick={onReopen}>
              Try again
            </button>
            <button type="button" className="cms-btn" onClick={() => setShowVersions(!showVersions)}>
              Earlier versions
            </button>
            {kept && !(leftover && kept.draft) && (
              <button type="button" className="cms-btn cms-btn--danger" disabled={busy} onClick={throwChangesAway}>
                Throw away my changes
              </button>
            )}
            {leftover && (
              <button type="button" className="cms-btn cms-btn--danger" disabled={busy} onClick={throwDraftAway}>
                Throw the draft away
              </button>
            )}
          </div>
          <Wrong said={error} />
        </div>
      </div>
      {showVersions && (
        <Versions
          id={entry.id}
          kind={entry.kind}
          // (a Humrahe Khair page's first version is compared with "no changes", as in its own editor)
          before={() => (entry.kind === 'hek' ? Promise.resolve({}) : loadByHand(site, entry))}
          changed={entry.changed}
          onClose={() => setShowVersions(false)}
          // there is no open document to bring it back into: it opens as changes kept on this computer
          onRestore={async (old) => {
            if (kept && !(await ask({ title: 'Replace your changes with this version?', why: 'This cannot be undone.', yes: 'Replace' }))) return;
            setShowVersions(false);
            if (keepUnsent(me, site, entry.id, { data: old, from: rev, file: entry.changed })) onReopen();
            else setError(NOT_KEPT);
          }}
        />
      )}
    </>
  );
}
