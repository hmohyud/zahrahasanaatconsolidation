/**
 * Everyone on the list is emailed about each change to a website: that is how a
 * change nobody expected is noticed. Emails that stop coming are not noticed by
 * anybody, so the editor tells every owner, for as long as it is so.
 */
import React, { useEffect, useState } from 'react';
import { Backend, LastEmail, SiteId } from '../backend/types';
import { Line } from './Dialog';

const MINUTE = 60_000;
/** Writing the email and sending it takes a minute or two. */
const LONG_ENOUGH = 10 * MINUTE;

/** What is wrong with the emails about a website, if anything is. */
export function whatIsWrong(last: LastEmail | null, now = Date.now()): string | null {
  if (!last) return null; // nothing was ever changed
  const { changedAt, email } = last;
  if ((!email || email.at < changedAt) && now - changedAt > LONG_ENOUGH) return 'no email was written';
  if (!email || email.state === 'sent') return null;
  if (email.state === 'failed') return 'the email could not be sent';
  return now - email.since > LONG_ENOUGH ? 'the email was not sent' : null;
}

export default function NoEmail({ backend, sites, onActivity }: { backend: Backend; sites: { id: SiteId; label: string }[]; onActivity: () => void }) {
  const [wrong, setWrong] = useState<string[]>([]);
  useEffect(() => {
    let stopped = false;
    const look = async () => {
      const each = await Promise.all(sites.map(async ({ id, label }) => ({ label, what: whatIsWrong(await backend.lastEmail(id)) })));
      if (!stopped) setWrong(each.filter((s) => s.what).map((s) => `${s.label}: ${s.what}.`));
    };
    const lookAgain = () => void look().catch(() => undefined); // offline: what was last seen stays
    lookAgain();
    const timer = setInterval(lookAgain, 5 * MINUTE);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, sites.map((s) => s.id).join()]);
  if (!wrong.length) return null;
  return (
    <Line name="email" why={`${wrong.join(' ')} Tell the others yourself. “Email to everyone” in CMS-SETUP.md puts it right.`}>
      Nobody was emailed about the last change{' '}
      <button type="button" className="cms-link" onClick={onActivity}>
        See it
      </button>
    </Line>
  );
}
