/**
 * The editor: who may come in, and then the editor itself (Workspace.tsx).
 * Nothing on this screen is reachable without a signed-in Google account that
 * is on the editors list, and that is enforced by the database, not by this page.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { getBackend } from '../backend';
import { Access, CmsUser, REMEMBER_DAYS, TwoStep } from '../backend/types';
import { useAgainOnline } from './context';
import { saying, type Said } from './Dialog';
import SignIn, { Enrol, Gate } from './SignIn';
import { css } from './styles';
import Tips from './Tip';
import Workspace from './Workspace';

const DAY = 24 * 60 * 60_000;

export default function AdminApp() {
  const backend = useMemo(() => getBackend(), []);
  const [user, setUser] = useState<CmsUser | null | undefined>(undefined);
  const [access, setAccess] = useState<Access | null | undefined>(undefined);
  const [two, setTwo] = useState<TwoStep | undefined>(undefined);
  const [notice, setNotice] = useState<Said | null>(null);
  const [unreached, setUnreached] = useState<Said | null>(null);
  const enter = () => {
    setUnreached(null);
    backend!.access().then(setAccess, (e) => setUnreached(saying(e)));
    backend!.twoStep().then(setTwo, () => setTwo({ required: true, enrolled: false, verified: false }));
  };
  useAgainOnline(enter, !!unreached);

  useEffect(() => {
    if (!backend) return;
    return backend.onUser((u) => {
      setUser(u);
      setAccess(undefined);
      setTwo(undefined);
      setUnreached(null);
      if (!u) {
        try {
          window.sessionStorage.removeItem('zh-cms-noted');
        } catch {
          /* nothing to clear */
        }
        return;
      }
      // remembered on this computer, but a sign-in older than REMEMBER_DAYS is asked for again
      backend.signedInAt?.().then(
        (at) => {
          if (!at || Date.now() - at <= REMEMBER_DAYS * DAY) return;
          setNotice({ words: 'Please sign in again', why: `The editor asks every ${REMEMBER_DAYS} days. What you have not published is still on this computer.` });
          backend.signOut().catch(() => undefined);
        },
        () => undefined,
      );
      enter();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend]);

  const signOut = (label: string) => (
    <button type="button" className="cms-btn cms-btn--big" onClick={() => backend!.signOut()}>
      {label}
    </button>
  );
  let screen: React.ReactNode;
  if (!backend) screen = <Gate title="The editor is not set up yet" why="No Firebase project is connected to this copy of it: see CMS-SETUP.md." />;
  else if (user === undefined) screen = <Gate title="Site editor" />;
  else if (!user) screen = <SignIn backend={backend} notice={notice} />;
  else if (unreached) {
    screen = (
      <Gate title={unreached.words} why={unreached.why}>
        <button type="button" className="cms-btn cms-btn--big cms-btn--primary" onClick={enter}>
          Try again
        </button>
      </Gate>
    );
  } else if (access === undefined || two === undefined) screen = <Gate title="Site editor">{<p className="cms-hint">Opening…</p>}</Gate>;
  else if (!access?.sites.length) {
    screen = (
      <Gate title="Not on the list" why="Ask an owner of the website to add this address, then sign in again.">
        <p>{user.email}</p>
        {signOut('Sign out')}
      </Gate>
    );
  } else if (two.required && !two.verified) {
    screen = two.enrolled ? (
      <Gate title="Please sign in again" why="This sign-in came without a code from your authenticator app.">
        {signOut('Sign in again')}
      </Gate>
    ) : (
      <Enrol backend={backend} onDone={() => setNotice({ words: 'Done. Sign in once more.', why: 'This time you are asked for a code.' })} />
    );
  } else screen = <Workspace backend={backend} user={user} access={access} />;

  return (
    <div className="cms-app">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {screen}
      <Tips />
    </div>
  );
}
