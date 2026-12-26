/**
 * Under "Publish", when more than the open page was changed: everything that is not on the website yet, to be
 * published in one go. Where something has to be decided first, the page has to be opened: it is asked about there.
 */
import React, { useMemo, useState } from 'react';
import { Kind, SiteId, storedChange } from '../backend/types';
import { useCms } from './context';
import { saying, Wrong, type Said } from './Dialog';
import { wouldBeRefused } from './DocEditor';
import { ForwardIcon } from './icons';
import { readUnsent, type Unsent } from './local';
import type { Row } from './Pages';
import { tip, Why } from './Tip';
import { nameOf } from './util';

/** A page that is not open, with changes that are kept on this computer */
export type Other = { site: SiteId; row: Row };

/** What a story does without although nearly all have it, and the way to the first of that */
export type Hint = { words: string; go: () => void };
const USUAL = { heroImage: 'photo', date: 'date', tags: 'theme' };
export function hintOf(kind: Kind, data: any, go: (setting: string) => void): Hint | undefined {
  const without = kind !== 'story' ? [] : Object.entries(USUAL).filter(([name]) => !data?.[name]?.length);
  const words = without.map(([, what]) => `no ${what}`).join(', ');
  return without.length ? { words: words[0].toUpperCase() + words.slice(1), go: () => go(without[0][0]) } : undefined;
}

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
  hint?: Hint;
  /** Publishes that one. False when something stood in the way, which is then said over the page */
  onPublish: (isWithOthers: boolean) => Promise<boolean>;
};
export default function Unpublished({ here, hint, onPublish }: Props) {
  const { me, site, others, closeMenus } = useCms();
  const list = useMemo(
    () =>
      others.list.map(({ site: of, row }) => {
        const kept = readUnsent(me, of, row.id);
        const open = (setting?: string) => others.open({ site: of, row }, setting);
        return { id: row.id, name: nameOf(row), why: of === site ? whyLook(row, kept, me) : 'Open it first', hint: hintOf(row.kind, kept?.data, open), open: () => open() };
      }),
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
  const line = (id: string, name: string, why = '', about?: Hint, open?: () => void) => (
    <li key={id}>
      <label className="cms-check">
        <input type="checkbox" checked={!why && !left.includes(id)} disabled={!!why || isBusy} onChange={(e) => setLeft(e.target.checked ? left.filter((one) => one !== id) : [...left, id])} />
        <span>{name}</span>
      </label>
      {why && <span className="cms-hint">{why}</span>}
      {!why && about && (
        <button type="button" className="cms-link cms-hint" onClick={() => (closeMenus(), about.go())}>
          {about.words}
        </button>
      )}
      {open && (
        <button type="button" className="cms-icon" {...tip('Go to this page')} onClick={open}>
          <ForwardIcon />
        </button>
      )}
    </li>
  );
  return (
    <div className="cms-drop cms-unpublished" role="dialog" aria-label="Not published yet">
      <div className="cms-nav-title">
        Not published yet {others.signOut && <Why>It stays on this computer, and is here again when you sign in.</Why>}
      </div>
      <ul>
        {here && line('', here, '', hint)}
        {list.map((one) => line(one.id, one.name, one.why, one.hint, one.open))}
      </ul>
      <Wrong said={error} />
      <div className="cms-row">
        <button type="button" className="cms-btn cms-btn--primary" disabled={!many || isBusy} onClick={send}>
          {isBusy ? 'Publishing…' : many > 1 ? `Publish ${many}` : 'Publish'}
        </button>
        {others.signOut && (
          <button type="button" className="cms-btn" disabled={isBusy} onClick={others.signOut}>
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
