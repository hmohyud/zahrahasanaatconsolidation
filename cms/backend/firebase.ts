/**
 * The real store: a Firebase project that only the editor talks to.
 *
 *  - Sign-in takes two steps: a Google account, then a six-digit code from an
 *    authenticator app. Being able to sign in grants nothing by itself; the
 *    database rules (cms/firebase/firestore.rules) let a person read or write
 *    only if their address is on the editors list AND the session was signed
 *    in with the second step.
 *  - Every change is written together with a line in the activity log. The
 *    rules refuse a change that arrives without its log line, so the log
 *    cannot be skipped, altered or erased, even by a modified copy of this page.
 *  - The website never reads this database. A separate publish step copies
 *    what has been published here onto the site, after checking it again.
 *  - Nothing is kept on the computer between visits: the sign-in lasts until
 *    the tab is closed, and documents are held in memory only.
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
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Access,
  ActivityEntry,
  Backend,
  CmsUser,
  ConflictError,
  DocMeta,
  DocRef,
  EditorRecord,
  HistoryEntry,
  PersonRequest,
  SiteId,
  TwoStep,
  UPLOAD_PATH,
  deviceInfo,
  fingerprint,
  personChange,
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

function codeProblem(e: any): Error {
  const code = e && e.code;
  if (code === 'auth/invalid-verification-code') return new Error('That code is not right. Check the app and try the newest code.');
  if (code === 'auth/code-expired' || code === 'auth/totp-challenge-timeout') return new Error('That took too long. Start signing in again.');
  if (code === 'auth/requires-recent-login') return new Error('For safety, sign out and sign in again before setting this up.');
  if (code === 'auth/operation-not-allowed') return new Error('Authenticator-app sign-in is not switched on for this project yet (see CMS-SETUP.md).');
  return e instanceof Error ? e : new Error('That did not work. Try again.');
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
    if (!e) throw new Error('You are signed out. Sign in again to continue.');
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
  /** Removes a waiting request from a document's record (the fields are deleted, not blanked). */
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
    apply: (tx: any, docRef: any, cur: any | null, rev: number) => { meta: Record<string, any>; detail?: string },
  ): Promise<DocMeta> {
    const docRef = metaRef(site, ref.id);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      const cur = snap.exists() ? snap.data() : null;
      if ((cur ? cur.rev : 0) !== expectRev) throw new ConflictError();
      const rev = expectRev + 1;
      const applied = apply(tx, docRef, cur, rev);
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
        ...applied.meta,
        ...stamp(),
      };
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      tx.set(docRef, next);
      tx.set(doc(db, 'activity', `${site}.${ref.id}.${rev}`), logLine({ action, site, doc: ref.id, rev, title: ref.title, ...(applied.detail ? { detail: applied.detail } : {}) }));
      return next;
    });
    const now = Date.now();
    return toMeta(ref.id, {
      ...result,
      at: Timestamp.fromMillis(now),
      publishedAt: result.publishedRev === result.rev ? Timestamp.fromMillis(now) : result.publishedAt,
      pendingAt: result.pendingRev === result.rev ? Timestamp.fromMillis(now) : result.pendingAt,
    });
  }

  const announce = (tx: any, site: SiteId, id: string) =>
    tx.set(doc(db, 'sites', site, 'state', 'publish'), { seq: increment(1), doc: id, ...stamp() }, { merge: true });

  const pictures = new Map<string, string>();

  return {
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
      if (!awaitingCode) throw new Error('Start signing in again.');
      const hint = awaitingCode.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
      if (!hint) throw new Error('This account has no authenticator app set up. Ask the site owner to reset it.');
      try {
        await awaitingCode.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.trim()));
        awaitingCode = null;
      } catch (e) {
        throw codeProblem(e);
      }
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
      if (!u) throw new Error('You are signed out. Sign in again to continue.');
      try {
        newSecret = await TotpMultiFactorGenerator.generateSecret(await multiFactor(u).getSession());
        return { key: newSecret.secretKey, uri: newSecret.generateQrCodeUrl(u.email || 'editor', 'Site editor') };
      } catch (e) {
        throw codeProblem(e);
      }
    },
    async finishEnrolment(code) {
      const u = auth.currentUser;
      if (!u || !newSecret) throw new Error('Start the set-up again.');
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
      } catch {
        return null; // the rules refuse anyone who is not on the list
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
    async loadContent(site, id, which) {
      const snap = await getDoc(doc(metaRef(site, id), 'content', which));
      return snap.exists() ? JSON.parse(snap.data().json) : null;
    },
    async saveDraft(site, ref, data, expectRev) {
      const json = JSON.stringify(data);
      return change(site, ref, expectRev, 'save', (tx, docRef, _cur, rev) => {
        tx.set(doc(docRef, 'content', 'draft'), { json, rev, ...stamp() });
        return { meta: { hasDraft: true } };
      });
    },
    async discardDraft(site, ref, expectRev) {
      return change(site, ref, expectRev, 'discard', (tx, docRef) => {
        tx.delete(doc(docRef, 'content', 'draft'));
        return { meta: { hasDraft: false } };
      });
    },
    // Asking: the content (if any) is set aside under the asker's name. Nothing is published.
    async request(site, ref, action, data, expectRev) {
      const json = action === 'publish' ? JSON.stringify(data) : null;
      return change(site, ref, expectRev, 'request', (tx, docRef, _cur, rev) => {
        // While a request waits, only the person who made it can put another in its
        // place: anyone else would be wiping what waits. The database refuses it too.
        if (_cur && _cur.pendingRev && _cur.pendingBy !== email()) throw new Error('A change by someone else is already waiting for approval here. It has to be approved or sent back first.');
        if (json !== null) {
          // the draft becomes the request
          tx.set(doc(docRef, 'content', 'pending'), { json, rev, ...stamp() });
          tx.delete(doc(docRef, 'content', 'draft'));
        } else {
          // asking to remove a page or put it back leaves any draft alone
          tx.delete(doc(docRef, 'content', 'pending'));
        }
        return {
          meta: { hasDraft: json !== null ? false : !!(_cur && _cur.hasDraft), pendingRev: rev, pendingBy: email(), pendingAt: serverTimestamp(), pendingAction: action },
          detail: action === 'publish' ? 'to publish' : action === 'remove' ? 'to remove it from the website' : 'to put it back on the website',
        };
      });
    },
    // Approving: a different person, an owner, publishes exactly what was set aside.
    // The database refuses this if it is the same person, if the content differs,
    // if the history line or the kept version is left out, or if the person who
    // asked can no longer edit this site.
    async approve(site, ref, expectRev) {
      const docRef0 = metaRef(site, ref.id);
      const pendingSnap = await getDoc(doc(docRef0, 'content', 'pending'));
      try {
        return await change(site, ref, expectRev, 'approve', (tx, docRef, cur, rev) => {
          if (!cur || !cur.pendingRev) throw new Error('There is nothing waiting for approval here.');
          if (cur.pendingBy === email()) throw new Error('A change cannot be approved by the person who asked for it.');
          const action = cur.pendingAction || 'publish';
          if (action === 'publish') {
            if (!pendingSnap.exists() || pendingSnap.data().rev !== cur.pendingRev) throw new ConflictError();
            const json = pendingSnap.data().json;
            tx.set(doc(docRef, 'content', 'published'), { json, rev, ...stamp() });
            tx.set(doc(docRef, 'versions', String(rev)), { json, ...stamp() });
          }
          tx.set(doc(docRef, 'history', String(rev)), { rev, action, title: ref.title, author: cur.pendingBy, ...stamp() });
          tx.delete(doc(docRef, 'content', 'pending'));
          announce(tx, site, ref.id);
          return {
            meta: { deleted: action === 'remove', publishedRev: rev, publishedBy: email(), publishedAt: serverTimestamp(), ...NO_PENDING },
            detail: `asked for by ${cur.pendingBy}`,
          };
        });
      } catch (e: any) {
        if (e && e.code === 'permission-denied') {
          // A request stops counting once the person who made it can no longer edit
          // this site. Say so, instead of a bare "not allowed".
          const now = await getDoc(docRef0).catch(() => null);
          const asker = now && now.exists() ? String(now.data().pendingBy || '') : '';
          const entry = asker ? await entryOf(asker) : undefined;
          if (entry === null || (entry && !(Array.isArray(entry.sites) && entry.sites.includes(site)))) {
            throw new Error(`${asker} asked for this but can no longer edit this site, so it cannot be approved. Send it back instead.`);
          }
        }
        throw e;
      }
    },
    // Sending back: what was waiting becomes the draft again, in the same step.
    // The database refuses a send-back that would lose it.
    async sendBack(site, ref, expectRev) {
      const docRef0 = metaRef(site, ref.id);
      const pendingSnap = await getDoc(doc(docRef0, 'content', 'pending'));
      return change(site, ref, expectRev, 'send-back', (tx, docRef, cur, rev) => {
        if (!cur || !cur.pendingRev) throw new Error('There is nothing waiting for approval here.');
        const hadContent = pendingSnap.exists() && pendingSnap.data().rev === cur.pendingRev;
        if (hadContent) tx.set(doc(docRef, 'content', 'draft'), { json: pendingSnap.data().json, rev, ...stamp() });
        tx.delete(doc(docRef, 'content', 'pending'));
        return { meta: { hasDraft: hadContent ? true : !!cur.hasDraft, ...NO_PENDING } };
      });
    },

    async history(site, id) {
      const snap = await getDocs(query(collection(metaRef(site, id), 'history'), orderBy('rev', 'desc'), limit(60)));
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

    async activity(max) {
      const snap = await getDocs(query(collection(db, 'activity'), orderBy('at', 'desc'), limit(max)));
      return snap.docs.map((d) => {
        const x = d.data();
        return { id: d.id, action: x.action, site: x.site, doc: x.doc, rev: x.rev, title: x.title, detail: x.detail, person: x.person, by: x.by || '', at: ms(x.at) || 0, device: x.device || '', zone: x.zone || '' } as ActivityEntry;
      });
    },
    async noteSignIn() {
      await setDoc(doc(collection(db, 'activity')), logLine({ action: 'sign-in' })).catch(() => undefined);
    },

    async listEditors() {
      const snap = await getDocs(collection(db, 'editors'));
      return snap.docs.map((d) => {
        const x = d.data();
        return { email: d.id, name: x.name || '', role: x.role === 'owner' ? 'owner' : 'editor', sites: x.sites || [] } as EditorRecord;
      });
    },
    async listPersonRequests() {
      const snap = await getDocs(collection(db, 'peopleRequests'));
      return snap.docs.map((d) => {
        const x = d.data();
        return { email: d.id, name: x.name || '', role: x.role === 'owner' ? 'owner' : 'editor', sites: x.sites || [], action: x.action === 'remove' ? 'remove' : 'add', by: x.by || '', at: ms(x.at) || 0 } as PersonRequest;
      });
    },
    // Nobody can ask for a change to their own access (the database refuses it):
    // otherwise someone could swap a request to remove them for one of their own.
    async requestPerson(request) {
      const id = request.email.trim().toLowerCase();
      if (id === email()) throw new Error('You cannot ask for a change to your own access. Another owner has to ask for it.');
      if (id.length > 150) throw new Error('That address is too long.');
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
      if (r.by === email()) throw new Error('A change of access cannot be approved by the person who asked for it.');
      if (id === email()) throw new Error('A change to your own access has to be approved by another owner.');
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
        if (e && e.code === 'permission-denied') {
          const asker = r.by ? await entryOf(r.by) : undefined;
          if (asker === null || (asker && asker.role !== 'owner')) throw new Error(`${r.by} asked for this but is no longer an owner, so it cannot be approved. Decline it, and ask again if it is still wanted.`);
          throw new Error('The request has changed or gone since you opened this list. Close it and look again.');
        }
        throw e;
      }
    },
    // Declined by any owner except the person it is about (the database refuses
    // that: nobody may stand in the way of their own removal).
    async declinePerson(address) {
      const id = address.trim().toLowerCase();
      if (id === email()) throw new Error('A request about your own access can only be declined by another owner.');
      const batch = writeBatch(db);
      batch.delete(doc(db, 'peopleRequests', id));
      batch.set(doc(collection(db, 'activity')), logLine({ action: 'person-declined', detail: id.slice(0, 380) }));
      await batch.commit();
    },
  };
}
