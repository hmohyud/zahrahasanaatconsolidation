/**
 * Under "Publish", when more than the open page was changed: everything that is not on the website yet, to be
 * published in one go. Where something has to be decided first, the page has to be opened: it is asked about there.
 */
import React, { useMemo, useState } from 'react';
import { SiteId, storedChange } from '../backend/types';
import { useCms } from './context';
import { saying, Wrong, type Said } from './Dialog';
import { wouldBeRefused } from './DocEditor';
import { ForwardIcon } from './icons';
import { readUnsent, type Unsent } from './local';
import type { Row } from './Pages';
import { tip } from './Tip';
import { nameOf } from './util';

/** A page that is not open, with changes that are kept on this computer */
export type Other = { site: SiteId; row: Row };

/** Why its changes cannot be published without a look at it, in two or three words; '' when they can */
export function whyLook({ kind, changed, meta }: Row, kept: Unsent | null, me: string): string {
  if (kind === 'hek' || !kept) return 'Open it first';
  if (meta?.deleted) return 'Off the website';
  if (kept.file !== changed || kept.from !== (meta ? meta.rev : 0)) return 'Changed meanwhile';
  if (storedChange(meta, me) && !kept.draft) return 'Has an old draft';
  return wouldBeRefused(kind, kept.data).length ? 'Not finished' : '';
}

type Props = {
  /** What the open page is called, if it has changes */
  here: string;
  /** Publishes that one. False when something stood in the way, which is then said over the page */
  onPublish: (isWithOthers: boolean) => Promise<boolean>;
};
export default function Unpublished({ here, onPublish }: Props) {
  const { me, site, others, closeMenus } = useCms();
  const list = useMemo(
    () => others.list.map(({ site: of, row }) => ({ id: row.id, name: nameOf(row), why: of === site ? whyLook(row, readUnsent(me, of, row.id), me) : 'Open it first', open: () => others.open({ site: of, row }) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [others.list, me, site],
  );
  const [left, setLeft] = useState<string[]>([]);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<Said | null>(null);
  const ids = list.filter(({ id, why }) => !why && !left.includes(id)).map(({ id }) => id);
  const isHere = !!here && !left.includes('');
  const many = ids.length + (isHere ? 1 : 0);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      if (isHere && !(await onPublish(true))) return closeMenus();
      await others.publish(ids, many);
    } catch (e) {
      setError(saying(e));
      setBusy(false);
    }
  };
  const line = (id: string, name: string, why = '', open?: () => void) => (
    <li key={id}>
      <label className="cms-check">
        <input type="checkbox" checked={!why && !left.includes(id)} disabled={!!why || isBusy} onChange={(e) => setLeft(e.target.checked ? left.filter((one) => one !== id) : [...left, id])} />
        <span>{name}</span>
      </label>
      {why && <span className="cms-hint">{why}</span>}
      {open && (
        <button type="button" className="cms-icon" {...tip('Go to this page')} onClick={open}>
          <ForwardIcon />
        </button>
      )}
    </li>
  );
  return (
    <div className="cms-drop cms-unpublished" role="dialog" aria-label="Not published yet">
      <div className="cms-nav-title">Not published yet</div>
      <ul>
        {here && line('', here)}
        {list.map(({ id, name, why, open }) => line(id, name, why, open))}
      </ul>
      <Wrong said={error} />
      <button type="button" className="cms-btn cms-btn--primary" disabled={!many || isBusy} onClick={send}>
        {isBusy ? 'Publishing…' : many > 1 ? `Publish ${many}` : 'Publish'}
      </button>
    </div>
  );
}
