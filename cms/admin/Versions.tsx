/** Every version of a page that was published from here: what changed in each, and the way back to it. First of all, the changes not published yet */
import React, { useEffect, useState } from 'react';
import { HistoryEntry, Kind } from '../backend/types';
import { describeDoc, diffLines, summariseDiff } from '../shared/describe.mjs';
import { useCms } from './context';
import { Dialog } from './Dialog';
import { dayOf, timeOf } from './util';

type Props = {
  id: string;
  kind: Kind;
  /** What the website had before anything was published from the editor */
  before: () => Promise<any>;
  /** There are changes that are not published: this throws them away */
  onThrowAway?: () => void;
  onRestore: (data: any) => void;
  onClose: () => void;
};
export default function Versions({ id, kind, before, onThrowAway, onRestore, onClose }: Props) {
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
  async function bringBack(h: HistoryEntry) {
    setBusy(h.rev);
    const data = await backend.loadVersion(site, id, h.rev).catch(() => null);
    setBusy(0);
    if (data) onRestore(data);
  }

  return (
    <Dialog title="Earlier versions" onClose={onClose} kind="wide">
      {!entries && <p className="cms-hint">Loading…</p>}
      {onThrowAway && (
        <div className="cms-item">
          <strong>Your changes, not published</strong>
          <button type="button" className="cms-btn cms-btn--danger" onClick={onThrowAway}>
            Throw away
          </button>
        </div>
      )}
      {entries && !entries.length && !onThrowAway && <p className="cms-hint">Nothing published from here yet</p>}
      {entries?.map((h) => {
        const isOpen = shown?.rev === h.rev;
        return (
          <div key={h.rev}>
            <div className="cms-item cms-version">
              <div>
                <strong>
                  {dayOf(h.at)}, {timeOf(h.at)}
                </strong>
                {h.action !== 'publish' && <span className="cms-badge cms-badge--off">{h.action === 'remove' ? 'Taken off' : 'Put back'}</span>}
                {/* two names only on versions from when a second person had to approve */}
                <span className="cms-hint">{h.author && h.author !== h.by ? `${h.author}, approved by ${h.by}` : h.by}</span>
              </div>
              {h.action === 'publish' && (
                <>
                  <button type="button" className="cms-btn cms-btn--quiet" aria-expanded={isOpen} disabled={busy === h.rev} onClick={() => compare(h)}>
                    What changed
                  </button>
                  <button type="button" className="cms-btn" disabled={busy === h.rev} onClick={() => bringBack(h)}>
                    Bring back
                  </button>
                </>
              )}
            </div>
            {isOpen && !shown.lines && <p className="cms-error">What changed could not be loaded. Try again.</p>}
            {isOpen && shown.lines && (
              <div className="cms-diff">
                {!shown.lines.length && <p className="cms-hint">Nothing that can be seen</p>}
                {shown.lines.map((l, i) => (
                  <div key={i} className={`cms-diff-line cms-diff-line--${l.op}`}>
                    <span className="cms-diff-mark">{l.op === 'add' ? '+' : l.op === 'del' ? '−' : ''}</span>
                    {l.op === 'gap' ? <em>{l.text}</em> : l.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </Dialog>
  );
}
