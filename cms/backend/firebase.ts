/**
 * The real store: a Firebase project that only the editor talks to.
 *
 *  - Sign-in takes two steps: a Google account, then a six-digit code from an
 *    authenticator app. Being able to sign in grants nothing by itself; the
 *    database rules (cms/firebase/firestore.rules) let a person read or write
 *    only if their address is on the editors list AND the session was signed
 *    in with the second step.
 *  - One person publishes, in their own name, but only with a sign-in from the
 *    last few hours (mustConfirm, confirmSignIn). Everyone on the list is then
 *    emailed (cms/functions).
 *  - Every change is written together with a line in the activity log. The
 *    rules refuse a change that arrives without its log line, so the log
 *    cannot be skipped, altered or erased, even by a modified copy of this page.
 *  - The website never reads this database. A separate publish step copies
 *    what has been published here onto the site, after checking it again.
 *  - The sign-in is remembered on this computer until signing out (AdminApp
 *    asks for it again after 30 days). Documents are held in memory only;
 *    changes not published yet are kept by the browser (cms/admin/local.ts).
 */
import { FirebaseApp, initializeApp } from 'firebase/app';
import { ReCaptchaEnterpriseProvider, initializeAppCheck } from 'firebase/app-check';
import {
  Auth,
  GoogleAuthProvider,
  MultiFactorResolver,
  SAMLAuthProvider,
  TotpMultiFactorGenerator,
  TotpSecret,
  browserLocalPersistence,
  getAuth,
  getMultiFactorResolver,
  multiFactor,
  onAuthStateChanged,
  reauthenticateWithPopup,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Bytes,
  Firestore,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  writeBatch,
} from 'firebase/firestore';
import {
  AT_ONCE,
  Access,
  ActivityEntry,
  Backend,
  CmsUser,
  ConflictError,
  DocMeta,
  DocRef,
  EditorRecord,
  HistoryEntry,
  PROBLEMS,
  PUBLISHES_AN_HOUR,
  PUBLISH_HOURS,
  PersonRequest,
  Problem,
  SiteId,
  TwoStep,
  UPLOAD_PATH,
  deviceInfo,
  fingerprint,
  personChange,
  storedChange,
  uploadPath,
} from './types';

export type FirebaseConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  appCheckSiteKey?: string;
  /** An organisation's own sign-in (SAML), besides Google: its id in Firebase (saml.<name>) and its name on the button. */
  samlProvider?: string;
  samlLabel?: string;
};

/**
 * A time from the database, in whole milliseconds, rounded down exactly as the
 * database rules count them (the log line for a change to the list of people
 * is named after the moment the request was made).
 */
const ms = (t: any): number | undefined => (t instanceof Timestamp ? t.seconds * 1000 + Math.floor(t.nanoseconds / 1e6) : undefined);

/** A picture as a self-contained address, so the separate preview frame can show it too. */
function dataUrl(bytes: Uint8Array, type: string): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
  return `data:${type};base64,${btoa(binary)}`;
}

/** The database only ever says "no", without a reason. */
const refusedBy = (e: any): boolean => !!e && e.code === 'permission-denied';

function codeProblem(e: any): Error {
  const code = e && e.code;
  if (code === 'auth/invalid-verification-code') return new Problem('That code is not right. Try the newest one.', 'The app shows a new code every 30 seconds. If none is ever right, the clock of that phone is wrong: set it to automatic time.');
  if (code === 'auth/code-expired' || code === 'auth/totp-challenge-timeout') return new Problem('That took too long. Start signing in again.');
  if (code === 'auth/requires-recent-login') return new Problem('Sign out and in again first', 'An authenticator app can only be set up soon after signing in.');
  if (code === 'auth/operation-not-allowed') return new Problem('Codes are not switched on yet', 'Whoever set up this editor has to allow authenticator apps for it first: see CMS-SETUP.md.');
  return e instanceof Error ? e : new Problem('That did not work. Try again.');
}

/** What the database itself reports, in plain words. (What can happen while signing in is said by the screens: cms/admin/AdminApp.tsx.) */
function plainly(e: any): unknown {
  if (!e || !e.code || e instanceof Problem || String(e.code).startsWith('auth/')) return e;
  if (refusedBy(e)) return PROBLEMS.refused();
  if (e.code === 'unavailable') return new Problem('No connection. Try again in a moment.', 'The database could not be reached. What you have not published is still on this computer.');
  return new Problem('That did not work. Try again.', String(e.message));
}
/** The same backend, with everything that can go wrong in it said plainly. */
function saidPlainly(backend: Backend): Backend {
  const plain: any = { ...backend };
  for (const [name, work] of Object.entries(backend) as [string, any][]) {
    if (typeof work !== 'function') continue;
    plain[name] = (...given: any[]) => {
      const answer = work(...given);
      if (!(answer instanceof Promise)) return answer;
      return answer.catch((e) => {
        throw plainly(e);
      });
    };
  }
  return plain;
}

export function createFirebaseBackend(config: FirebaseConfig): Backend {
  const app: FirebaseApp = initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
  });
  // App Check proves a request comes from this editor's own page, not from a
  // script that merely copied the project's public settings.
  if (config.appCheckSiteKey && typeof window !== 'undefined') {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(config.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  }
  const auth: Auth = getAuth(app);
  const db: Firestore = getFirestore(app);
  // remembered on this computer until signing out (the editor asks again after 30 days: see AdminApp)
  const ready = setPersistence(auth, browserLocalPersistence);
  let awaitingCode: MultiFactorResolver | null = null;
  let newSecret: TotpSecret | null = null;

  const email = () => {
    const e = auth.currentUser && auth.currentUser.email;
    if (!e) throw PROBLEMS.signedOut();
    return e.toLowerCase();
  };
  const metaRef = (site: SiteId, id: string) => doc(db, 'sites', site, 'docs', id);
  const stamp = () => ({ by: email(), at: serverTimestamp() });
  /** A line for the activity log. `id` is fixed for document changes, so the rules can insist it exists. */
  const logLine = (entry: Record<string, any>) => ({ ...entry, ...deviceInfo(), ...stamp() });

  const toMeta = (id: string, d: any): DocMeta => ({
    id,
    kind: d.kind,
    title: d.title || '',
    rev: d.rev || 0,
    publishedRev: d.publishedRev || 0,
    hasDraft: !!d.hasDraft,
    deleted: !!d.deleted,
    by: d.by,
    at: ms(d.at),
    publishedBy: d.publishedBy,
    publishedAt: ms(d.publishedAt),
    pendingRev: d.pendingRev || 0,
    pendingBy: d.pendingBy,
    pendingAt: ms(d.pendingAt),
    pendingAction: d.pendingAction,
  });
  /** Clears a change that was waiting for approval from a document's record (the fields are deleted, not blanked). */
  const NO_PENDING = { pendingRev: 0, pendingBy: undefined, pendingAt: undefined, pendingAction: undefined };
  /** Someone's entry on the list of people: null if they are not on it, undefined if it could not be read. */
  async function entryOf(address: string): Promise<Record<string, any> | null | undefined> {
    try {
      const snap = await getDoc(doc(db, 'editors', address));
      return snap.exists() ? snap.data() : null;
    } catch {
      return undefined; // only owners may look other people up
    }
  }

  /** One all-or-nothing change to a document, refused if someone else got there first. */
  async function change(
    site: SiteId,
    ref: DocRef,
    expectRev: number,
    action: ActivityEntry['action'],
    apply: (tx: any, docRef: any, cur: any | null, rev: number) => Record<string, any> | Promise<Record<string, any>>, // what changes in its record
  ): Promise<DocMeta> {
    const docRef = metaRef(site, ref.id);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      const cur = snap.exists() ? snap.data() : null;
      if ((cur ? cur.rev : 0) !== expectRev) throw new ConflictError();
      const rev = expectRev + 1;
      const changes = await apply(tx, docRef, cur, rev);
      const next: Record<string, any> = {
        kind: cur ? cur.kind : ref.kind,
        title: ref.title,
        rev,
        publishedRev: cur ? cur.publishedRev || 0 : 0,
        hasDraft: cur ? !!cur.hasDraft : false,
        deleted: cur ? !!cur.deleted : false,
        pendingRev: cur ? cur.pendingRev || 0 : 0,
        ...(cur && cur.publishedBy ? { publishedBy: cur.publishedBy, publishedAt: cur.publishedAt } : {}),
        ...(cur && cur.pendingRev ? { pendingBy: cur.pendingBy, pendingAt: cur.pendingAt, pendingAction: cur.pendingAction } : {}),
        ...changes,
        ...stamp(),
      };
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      tx.set(docRef, next);
      tx.set(doc(db, 'activity', `${site}.${ref.id}.${rev}`), logLine({ action, site, doc: ref.id, rev, title: ref.title }));
      return next;
    });
    const now = Date.now();
    return toMeta(ref.id, {
      ...result,
      at: Timestamp.fromMillis(now),
      publishedAt: result.publishedRev === result.rev ? Timestamp.fromMillis(now) : result.publishedAt,
    });
  }

  const pictures = new Map<string, string>();

  return saidPlainly({
    mode: 'firebase',
    domainLabel: config.samlProvider ? config.samlLabel || 'your organisation' : undefined,

    onUser(cb) {
      return onAuthStateChanged(auth, (u) => {
        cb(u && u.email ? { email: u.email.toLowerCase(), name: u.displayName || u.email } : null);
      });
    },
    async signedInAt() {
      const u = auth.currentUser;
      if (!u) return null;
      const token = await u.getIdTokenResult().catch(() => null);
      const at = token ? Date.parse(token.authTime) : NaN;
      return Number.isFinite(at) ? at : null;
    },
    async signIn(how: 'google' | 'domain' = 'google') {
      await ready;
      let provider: GoogleAuthProvider | SAMLAuthProvider;
      if (how === 'domain' && config.samlProvider) {
        provider = new SAMLAuthProvider(config.samlProvider);
      } else {
        provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
      }
      try {
        await signInWithPopup(auth, provider);
        return 'ok';
      } catch (e: any) {
        if (e && e.code === 'auth/multi-factor-auth-required') {
          awaitingCode = getMultiFactorResolver(auth, e);
          return 'code';
        }
        throw e;
      }
    },
    async finishSignIn(code) {
      if (!awaitingCode) throw new Problem('Start signing in again');
      const hint = awaitingCode.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
      if (!hint) throw new Problem('This account has no authenticator app', 'Ask an owner of the website to reset its second step.');
      try {
        await awaitingCode.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.trim()));
        awaitingCode = null;
      } catch (e) {
        throw codeProblem(e);
      }
    },
    async mustConfirm() {
      const u = auth.currentUser;
      if (!u) throw PROBLEMS.signedOut();
      // renewed first, so that both times come from Google: this computer's clock may be wrong
      const token = await u.getIdTokenResult(true);
      const age = Date.parse(token.issuedAtTime) - Date.parse(token.authTime);
      if (age < (PUBLISH_HOURS * 60 - 10) * 60_000) return null; // a few minutes early, so it cannot run out on the way
      await u.reload(); // so that confirmSignIn() knows which authenticator app is this person's now
      return String(token.signInProvider).startsWith('saml.') ? 'domain' : 'google';
    },
    async confirmSignIn() {
      const u = auth.currentUser;
      if (!u) throw PROBLEMS.signedOut();
      // known already, so nothing is fetched first: the window has to open straight from the click
      const how = String((await u.getIdTokenResult()).signInProvider);
      let provider: GoogleAuthProvider | SAMLAuthProvider;
      if (how.startsWith('saml.')) {
        provider = new SAMLAuthProvider(how);
      } else {
        provider = new GoogleAuthProvider();
        provider.setCustomParameters({ login_hint: u.email || '' });
      }
      try {
        await reauthenticateWithPopup(u, provider);
      } catch (e: any) {
        if (!e || e.code !== 'auth/multi-factor-auth-required') throw e;
        const resolver = getMultiFactorResolver(auth, e);
        // Firebase does not check that this is the same person once a code is involved: finishing would quietly turn
        // this session into the other account's. An authenticator app belongs to one account, so compare those.
        const mine = multiFactor(u).enrolledFactors.map((f) => f.uid);
        if (!resolver.hints.some((h) => mine.includes(h.uid))) throw Object.assign(new Problem('That was a different account'), { code: 'auth/user-mismatch' });
        awaitingCode = resolver;
        return;
      }
      // no code was asked for, and the database takes no sign-in without one
      throw new Problem('Your authenticator app is no longer set up', 'Reload this page to set it up again.');
    },
    async signOut() {
      pictures.clear();
      awaitingCode = null;
      newSecret = null;
      await signOut(auth);
    },
    async twoStep(): Promise<TwoStep> {
      const u = auth.currentUser;
      if (!u) return { required: true, enrolled: false, verified: false };
      const token = await u.getIdTokenResult();
      return {
        required: true,
        enrolled: multiFactor(u).enrolledFactors.some((f) => f.factorId === TotpMultiFactorGenerator.FACTOR_ID),
        verified: token.signInSecondFactor === TotpMultiFactorGenerator.FACTOR_ID,
      };
    },
    async startEnrolment() {
      const u = auth.currentUser;
      if (!u) throw PROBLEMS.signedOut();
      try {
        newSecret = await TotpMultiFactorGenerator.generateSecret(await multiFactor(u).getSession());
        return { key: newSecret.secretKey, uri: newSecret.generateQrCodeUrl(u.email || 'editor', 'Site editor') };
      } catch (e) {
        throw codeProblem(e);
      }
    },
    async finishEnrolment(code) {
      const u = auth.currentUser;
      if (!u || !newSecret) throw new Problem('Start the set-up again');
      try {
        await multiFactor(u).enroll(TotpMultiFactorGenerator.assertionForEnrollment(newSecret, code.trim()), 'Authenticator app');
      } catch (e) {
        throw codeProblem(e);
      }
      newSecret = null;
      // only a session that was signed in WITH a code is trusted by the database, so start one
      await signOut(auth);
    },
    async access(): Promise<Access | null> {
      try {
        const snap = await getDoc(doc(db, 'editors', email()));
        if (!snap.exists()) return null;
        const d = snap.data();
        return { role: d.role === 'owner' ? 'owner' : 'editor', sites: (d.sites || []).filter((s: string) => s === 'zh' || s === 'hek') };
      } catch (e) {
        if (refusedBy(e)) return null; // the rules refuse anyone who is not on the list
        throw e;
      }
    },

    async listDocs(site) {
      const snap = await getDocs(collection(db, 'sites', site, 'docs'));
      return snap.docs.map((d) => toMeta(d.id, d.data()));
    },
    // Told of changes as they happen. After the first answer this costs one database read for each document
    // that changes, where listDocs costs one for every document each time it is called.
    watchDocs(site, onDocs, onError) {
      return onSnapshot(
        collection(db, 'sites', site, 'docs'),
        (snap) => {
          // a change this window has sent but the database has not confirmed yet has no time on it: wait for the confirmed one
          if (snap.metadata.hasPendingWrites) return;
          onDocs(snap.docs.map((d) => toMeta(d.id, d.data())));
        },
        () => onError(),
      );
    },
    async loadContent(site, id, which, since = 0) {
      const snap = await getDoc(doc(metaRef(site, id), 'content', which));
      return snap.exists() && (ms(snap.data().at) || 0) >= since ? JSON.parse(snap.data().json) : null;
    },
    async draftBy(site, id) {
      const snap = await getDoc(doc(metaRef(site, id), 'content', 'draft'));
      return snap.exists() ? { by: snap.data().by || '', at: ms(snap.data().at) || 0 } : null;
    },
    async discardDraft(site, ref, expectRev) {
      return change(site, ref, expectRev, 'discard', (tx, docRef, cur) => {
        const mine = cur.pendingRev > 0 && cur.pendingBy === email();
        tx.delete(doc(docRef, 'content', 'draft'));
        if (mine) tx.delete(doc(docRef, 'content', 'pending'));
        return { title: cur.title, hasDraft: false, ...(mine ? NO_PENDING : {}) };
      });
    },
    // Everything that belongs to publishing goes in one step, and the database refuses it if any of it is missing or in
    // someone else's name: what the website gets, a copy kept for good, the line in the history, the line in the
    // activity log (in change() above), and the counter that starts the publish step and the email to everyone.
    async publish(site, ref, action, data, expectRev) {
      const json = action === 'publish' ? JSON.stringify(data) : null;
      const counterRef = doc(db, 'sites', site, 'state', 'publish');
      // how often this person has published here within the hour, as the counter has it: since when, and how many times
      const seen = { recent: null as { since: Timestamp; count: number } | null };
      const hourEnds = () => ms(seen.recent!.since)! + 3600_000;
      // Whether that hour is over is for the database to say, by its own clock. This computer's may be wrong: a change that
      // is refused is sent once more, taking it to be so.
      const attempt = (clockIsRight: boolean) =>
        change(site, ref, expectRev, action, async (tx, docRef, cur, rev) => {
          const counter = await tx.get(counterRef);
          seen.recent = ((counter.exists() && counter.data().recent) || {})[email()] || null;
          if (json !== null) {
            tx.set(doc(docRef, 'content', 'published'), { json, rev, ...stamp() });
            tx.set(doc(docRef, 'versions', String(rev)), { json, ...stamp() });
            if (cur && cur.hasDraft) tx.delete(doc(docRef, 'content', 'draft')); // this takes its place
          }
          // Only this person's own waiting change is cleared; someone else's stays theirs. And its words are cleared only by
          // publishing: taking a page off, or putting it back, leaves them to be published later.
          const mine = !!cur && cur.pendingRev > 0 && cur.pendingBy === email() && (json !== null || storedChange(toMeta(ref.id, cur), email()) !== 'pending');
          if (mine) tx.delete(doc(docRef, 'content', 'pending'));
          tx.set(doc(docRef, 'history', String(rev)), { rev, action, title: ref.title, author: email(), ...stamp() });
          const afresh = !seen.recent || Date.now() >= hourEnds() === clockIsRight;
          const tally = afresh ? { since: serverTimestamp(), count: 1 } : { since: seen.recent!.since, count: seen.recent!.count + 1 };
          tx.set(counterRef, { seq: increment(1), doc: ref.id, recent: { [email()]: tally }, ...stamp() }, { merge: true });
          return {
            hasDraft: json === null && !!cur && !!cur.hasDraft, // taking a page off, or putting it back, leaves a draft alone
            deleted: action === 'remove',
            publishedRev: rev,
            publishedBy: email(),
            publishedAt: serverTimestamp(),
            ...(mine ? NO_PENDING : {}),
          };
        });
      try {
        return await attempt(true).catch((e) => {
          if (!refusedBy(e) || !seen.recent) throw e;
          return attempt(false);
        });
      } catch (e: any) {
        if (!refusedBy(e)) throw e;
        if (seen.recent && seen.recent.count >= PUBLISHES_AN_HOUR && Date.now() < hourEnds()) {
          const next = new Date(hourEnds()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          throw PROBLEMS.tooMany(next);
        }
        throw PROBLEMS.notPublished();
      }
    },

    // (these lists are asked of the server: without a connection the others are simply empty)
    async history(site, id, before) {
      const snap = await getDocsFromServer(query(collection(metaRef(site, id), 'history'), orderBy('rev', 'desc'), ...(before ? [startAfter(before)] : []), limit(AT_ONCE)));
      return snap.docs.map((d) => {
        const x = d.data();
        return { rev: x.rev, action: x.action, title: x.title || '', by: x.by || '', author: x.author || '', at: ms(x.at) || 0 } as HistoryEntry;
      });
    },
    async loadVersion(site, id, rev) {
      const snap = await getDoc(doc(metaRef(site, id), 'versions', String(rev)));
      return snap.exists() ? JSON.parse(snap.data().json) : null;
    },

    async uploadImage(site, file) {
      const hash = await fingerprint(file.bytes);
      const path = uploadPath(hash, file.type);
      const ref = doc(db, 'sites', site, 'media', hash);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        const batch = writeBatch(db);
        batch.set(ref, {
          bytes: Bytes.fromUint8Array(file.bytes),
          type: file.type,
          width: file.width,
          height: file.height,
          size: file.bytes.length,
          name: file.name.slice(0, 200),
          ...stamp(),
        });
        batch.set(doc(collection(db, 'activity')), logLine({ action: 'upload', site, detail: `${file.name.slice(0, 150)} (${hash.slice(0, 10)})` }));
        await batch.commit();
      }
      const url = dataUrl(file.bytes, file.type);
      pictures.set(`${site}/${path}`, url);
      return { path, url };
    },
    async imageUrl(site, path) {
      const clean = path.replace(/^\//, '');
      const m = UPLOAD_PATH.exec(clean);
      if (!m) return null;
      const cached = pictures.get(`${site}/${clean}`);
      if (cached) return cached;
      const snap = await getDoc(doc(db, 'sites', site, 'media', m[1]));
      if (!snap.exists()) return null;
      const d = snap.data();
      const type = d.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
      const url = dataUrl((d.bytes as Bytes).toUint8Array(), type);
      pictures.set(`${site}/${clean}`, url);
      return url;
    },

    async activity(max, before) {
      const from = before ? [startAfter(await getDoc(doc(db, 'activity', before)))] : [];
      const snap = await getDocsFromServer(query(collection(db, 'activity'), orderBy('at', 'desc'), ...from, limit(max)));
      return snap.docs.map((d) => {
        const x = d.data();
        return { id: d.id, action: x.action, site: x.site, doc: x.doc, rev: x.rev, title: x.title, detail: x.detail, person: x.person, by: x.by || '', at: ms(x.at) || 0, device: x.device || '', zone: x.zone || '' } as ActivityEntry;
      });
    },
    async lastEmail(site) {
      const [change, email] = (await Promise.all(['publish', 'notice'].map((name) => getDoc(doc(db, 'sites', site, 'state', name))))).map((s) => s.data());
      return change ? { changedAt: ms(change.at) || 0, email: email ? { at: ms(email.at) || 0, state: email.state, since: ms(email.since) || 0 } : null } : null;
    },
    async noteSignIn() {
      await setDoc(doc(collection(db, 'activity')), logLine({ action: 'sign-in' })).catch(() => undefined);
    },

    async listEditors() {
      const snap = await getDocsFromServer(collection(db, 'editors'));
      return snap.docs.map((d) => {
        const x = d.data();
        return { email: d.id, name: x.name || '', role: x.role === 'owner' ? 'owner' : 'editor', sites: x.sites || [] } as EditorRecord;
      });
    },
    async listPersonRequests() {
      const snap = await getDocsFromServer(collection(db, 'peopleRequests'));
      return snap.docs.map((d) => {
        const x = d.data();
        return { email: d.id, name: x.name || '', role: x.role === 'owner' ? 'owner' : 'editor', sites: x.sites || [], action: x.action === 'remove' ? 'remove' : 'add', by: x.by || '', at: ms(x.at) || 0 } as PersonRequest;
      });
    },
    // Nobody can ask for a change to their own access (the database refuses it):
    // otherwise someone could swap a request to remove them for one of their own.
    async requestPerson(request) {
      const id = request.email.trim().toLowerCase();
      if (id === email()) throw PROBLEMS.ownAccess('change');
      if (id.length > 150) throw new Problem('That address is too long');
      const batch = writeBatch(db);
      batch.set(doc(db, 'peopleRequests', id), { name: request.name.slice(0, 100), role: request.role, sites: request.sites, action: request.action, ...stamp() });
      batch.set(doc(collection(db, 'activity')), logLine({ action: 'person-requested', detail: `${request.action} ${id} (${request.role}: ${request.sites.join(', ')})`.slice(0, 380) }));
      await batch.commit();
    },
    // The database only accepts this from a different owner than the one who asked,
    // only while the one who asked is still an owner, and only with exactly the
    // access that was asked for.
    // `r` is the request exactly as the approver saw it. It is written as shown,
    // never re-read, so if the request was changed in the meantime the database
    // refuses the approval instead of granting something nobody looked at.
    async approvePerson(r) {
      const id = r.email.trim().toLowerCase();
      if (r.by === email()) throw PROBLEMS.ownRequest();
      if (id === email()) throw PROBLEMS.ownAccess('approve');
      const batch = writeBatch(db);
      if (r.action === 'remove') batch.delete(doc(db, 'editors', id));
      else batch.set(doc(db, 'editors', id), { name: r.name, role: r.role, sites: r.sites, ...stamp() });
      batch.delete(doc(db, 'peopleRequests', id));
      // The database refuses the change without this line. Its name is fixed (the
      // person, and the moment the request was made, in whole milliseconds) and so
      // are its words, so the log cannot be skipped or made to say something else.
      batch.set(doc(db, 'activity', `person.${id}.${Math.floor(r.at)}`), logLine({ action: 'person-approved', person: id, detail: personChange({ ...r, email: id }) }));
      try {
        await batch.commit();
      } catch (e: any) {
        if (refusedBy(e)) {
          const asker = r.by ? await entryOf(r.by) : undefined;
          throw asker === null || (asker && asker.role !== 'owner') ? PROBLEMS.askedByFormerOwner(r.by) : PROBLEMS.requestChanged();
        }
        throw e;
      }
    },
    // Declined by any owner except the person it is about (the database refuses
    // that: nobody may stand in the way of their own removal).
    async declinePerson(address) {
      const id = address.trim().toLowerCase();
      if (id === email()) throw PROBLEMS.ownAccess('decline');
      const batch = writeBatch(db);
      batch.delete(doc(db, 'peopleRequests', id));
      batch.set(doc(collection(db, 'activity')), logLine({ action: 'person-declined', detail: id.slice(0, 380) }));
      await batch.commit();
    },
  });
}
