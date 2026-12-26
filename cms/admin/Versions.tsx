/**
 * "Earlier versions", beside the page: every version that was published from here, and the page as it was before that.
 * The one that is chosen is shown in place of the page, with what was new in it marked, and can be brought back. First of
 * all stand the changes that are not published yet.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AT_ONCE, HistoryEntry, Kind, Problem } from '../backend/types';
import { changedParts, changedPlaces } from '../shared/changed.mjs';
import { useClosesWithBack } from './address';
import { useCms } from './context';
import { saying, Wrong, type Said } from './Dialog';
import { CloseIcon } from './icons';
import { tip, Why } from './Tip';
import { dayOf, timeOf, tooMuch } from './util';

/** A version that is shown, and the places where it differs from the one before it */
export type Version = { data: any; changed: (string | number)[][] };
/** One line of the list. Without `load` it only says what happened: the page was taken off, or put back */
type Row = { key: string; name: string; badge?: string; by?: string; address?: string; load?: () => Promise<any> };

type Props = {
  id: string;
  kind: Kind;
  /** What the website had before anything was published from the editor, or what somebody made of it there since (`changed`: when). Null for a page that was made here */
  before: () => Promise<any>;
  changed?: number;
  /** What a stored version would make of the page that is open, where only a part of it belongs to that page */
  part?: (data: any) => any;
  /** Shows a version in place of the page, or the page again (null). Not where nothing can be drawn */
  onShow?: (version: Version | null) => Promise<void>;
  /** There are changes that are not published: this throws them away */
  onThrowAway?: () => void;
  onRestore: (data: any) => void;
  onClose: () => void;
};
export default function Versions({ id, kind, before, changed = 0, part = (data) => data, onShow, onThrowAway, onRestore, onClose }: Props) {
  const { backend, site, me } = useCms();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [original, setOriginal] = useState<any>(null);
  const [error, setError] = useState<Said | null>(null);
  const [busy, setBusy] = useState('');
  // the version that is shown, and what differs in it; none: the page as it is
  const [chosen, setChosen] = useState<{ key: string; data: any; parts: string[] } | null>(null);
  const box = useRef<HTMLElement>(null);
  useClosesWithBack(onClose);
  // the keyboard comes in here, and goes back to where it was
  useLayoutEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const panel = box.current!;
    panel.focus();
    return () => {
      if (panel.contains(document.activeElement)) from?.focus?.();
    };
  }, []);

  const olderOnes = () => backend.history(site, id, entries?.[entries.length - 1]?.rev);
  async function load() {
    setError(null);
    try {
      const next = await olderOnes();
      setEntries([...(entries || []), ...next]);
      setHasMore(next.length === AT_ONCE);
    } catch (e) {
      setError(saying(e));
    }
  }
  useEffect(() => {
    load();
    before().then(setOriginal, () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, site, id]);

  const nameOf = (address: string) => (address === me ? 'You' : address.split('@')[0]);
  const rowOf = ({ rev, action, at, author, by }: HistoryEntry): Row => {
    // (two names only on versions from when a second person had to approve)
    const both = author && author !== by;
    return {
      key: String(rev),
      name: `${dayOf(at)}, ${timeOf(at)}`,
      badge: action === 'remove' ? 'Taken off' : action === 'restore' ? 'Put back' : '',
      by: both ? `${nameOf(author)}, approved by ${nameOf(by)}` : nameOf(by),
      address: both ? `${author}, ${by}` : by,
      load: action === 'publish' ? () => backend.loadVersion(site, id, rev) : undefined,
    };
  };
  const rows = (entries || []).map(rowOf);
  // it stands where its time puts it: below everything that was published here, unless somebody changed the page there later
  const later = entries?.filter((h) => h.at > changed).length || 0;
  if (rows.length && original && !(hasMore && later === rows.length)) {
    rows.splice(later, 0, { key: 'first', name: later === rows.length ? 'As it was before' : 'Changed outside the editor', by: changed ? `${dayOf(changed)}, ${timeOf(changed)}` : '', load: async () => original });
  }
  /** The last that was published: the page as it is, if there are no changes */
  const last = rows.find((row) => row.load);
  const isPage = (row: Row) => row === last && !onThrowAway;

  const asked = useRef(0);
  async function choose(row: Row | null) {
    const mine = ++asked.current;
    setError(null);
    setBusy('');
    if (!row || isPage(row)) {
      if (chosen) await onShow?.(null);
      return setChosen(null);
    }
    setBusy(row.key);
    try {
      const read = async (one: Row) => {
        const data = await one.load!();
        if (!data || tooMuch(data)) throw new Problem('This version cannot be shown', 'What is stored for it is damaged.');
        return part(data);
      };
      const data = await read(row);
      // (where the one before it cannot be read, nothing is marked)
      const older = rows.slice(rows.indexOf(row) + 1).find((one) => one.load) || (hasMore && (await olderOnes().catch(() => [])).map(rowOf).find((one) => one.load));
      const was = older ? await read(older).catch(() => null) : null;
      if (asked.current !== mine) return;
      await onShow?.({ data, changed: was ? changedPlaces(was, data) : [] });
      setChosen({ key: row.key, data, parts: was ? changedParts(kind, was, data) : [] });
      setBusy('');
    } catch (e) {
      if (asked.current !== mine) return;
      setError(saying(e));
      setBusy('');
    }
  }

  const isShown = (row: Row) => (chosen ? chosen.key === row.key : isPage(row));
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onClose();
  };
  return (
    <aside ref={box} className="cms-versions" aria-label="Earlier versions" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="cms-versions-head">
        <strong>Earlier versions</strong>
        <Why>Choose one to see the page as it was. What was new in it is marked. The website changes only when you publish.</Why>
        <button type="button" className="cms-icon" {...tip('Close', 'Back to the page as it is')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <ul>
        {onThrowAway && (
          <li className={`cms-version${chosen ? '' : ' cms-version--shown'}`}>
            <button type="button" className="cms-version-row" aria-pressed={!chosen} onClick={() => choose(null)}>
              <strong>Your changes</strong>
              <span className="cms-hint">Not published</span>
            </button>
            <button type="button" className="cms-btn cms-btn--danger" onClick={onThrowAway}>
              Throw away
            </button>
          </li>
        )}
        {rows.map((row) => {
          const badge = row.badge || (row === last ? 'On the website' : '');
          const says = (
            <>
              <strong>{row.name}</strong>
              {badge && <span className={`cms-badge${row.badge ? ' cms-badge--off' : ' cms-badge--ok'}`}>{badge}</span>}
              <span className="cms-hint" data-tip={row.address !== row.by ? row.address : undefined}>
                {row.by}
              </span>
              {chosen?.key === row.key && chosen.parts.length > 0 && <span className="cms-hint">Changed: {chosen.parts.join(', ')}</span>}
            </>
          );
          return (
            <li key={row.key} className={`cms-version${isShown(row) ? ' cms-version--shown' : ''}`} aria-busy={busy === row.key || undefined}>
              {row.load ? (
                <button type="button" className="cms-version-row" aria-pressed={isShown(row)} onClick={() => choose(row)}>
                  {says}
                </button>
              ) : (
                <div className="cms-version-row">{says}</div>
              )}
              {chosen?.key === row.key && (
                <button type="button" className="cms-btn cms-btn--primary" onClick={() => onRestore(chosen.data)}>
                  Bring back
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!entries && !error && <p className="cms-hint">Loading…</p>}
      {entries && !entries.length && !onThrowAway && <p className="cms-hint">Nothing published from here yet</p>}
      <Wrong said={error} />
      {(hasMore || (error && !entries)) && (
        <button type="button" className="cms-btn cms-older" onClick={load}>
          {entries ? 'Show older' : 'Try again'}
        </button>
      )}
    </aside>
  );
}
