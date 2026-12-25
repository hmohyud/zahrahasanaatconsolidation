/**
 * The database may still hold a change to this page that was never published:
 * a draft an earlier version of the editor saved there, or this person's own
 * change from when a second person had to approve. The page never opens on it.
 * Whoever publishes it does so in their own name, and nobody checks it after
 * them: so this line says that it is there, and whether it is what is on the
 * screen, for as long as that is so.
 */
import React, { useEffect, useState } from 'react';
import { DocMeta, storedChange } from '../backend/types';
import { useCms } from './context';
import { Line } from './Dialog';
import { timeAgo } from './util';

type Props = {
  id: string;
  meta: DocMeta | null;
  /** What is on the screen is that draft (perhaps with changes made since). */
  opened: boolean;
  busy: boolean;
  onOpen: () => void;
  onThrowAway: () => void;
};
export default function LeftBehind({ id, meta, opened, busy, onOpen, onThrowAway }: Props) {
  const { backend, site, me } = useCms();
  const which = storedChange(meta, me);
  const [draft, setDraft] = useState<{ by: string; at: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setDraft(null);
    if (which === 'draft') backend.draftBy(site, id).then((d) => !cancelled && setDraft(d), () => undefined);
    return () => {
      cancelled = true;
    };
  }, [backend, site, id, which]);
  if (!which) return null;

  const { by, at } = (which === 'pending' ? { by: me, at: meta!.pendingAt } : draft) || {};
  const isMine = by === me;
  const why = opened
    ? 'Check all of it before you publish: it goes out in your name.'
    : isMine
      ? 'Never published, and not what you see. If you do not remember it, throw it away: someone else may have left it.'
      : 'Never published, and not what you see. If you publish it, it goes out in your name: check it first.';
  return (
    <Line name="draft" why={why}>
      {opened ? 'This is the draft, not the website' : isMine ? 'An old draft of yours is here' : `An old draft by ${by || 'someone else'} is here`}
      {at && !opened ? <small> {timeAgo(at)}</small> : null}{' '}
      {!opened && (
        <button type="button" className="cms-link" disabled={busy} onClick={onOpen}>
          Open
        </button>
      )}{' '}
      <button type="button" className="cms-link" disabled={busy} onClick={onThrowAway}>
        Throw away
      </button>
    </Line>
  );
}
