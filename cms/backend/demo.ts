/**
 * Stand-in for Firebase, for trying the editor on a developer's machine.
 * Everything is kept in this browser only and nothing reaches the website.
 * It is only ever used by `npm run cms:dev` when no Firebase project is set;
 * a built editor without a Firebase project refuses to start instead.
 *
 * It follows the same rules as the real thing: one person publishes, and a
 * change to the list of people takes two owners, each with a recent sign-in.
 * There are two pretend owners, and "Switch person" in the yellow bar changes
 * which one you are. To rehearse the two-step sign-in screens too, open the editor
 * with ?twostep=1 once; to rehearse publishing with a sign-in that has become
 * too old, with ?oldsignin=1. Any six digits are accepted as a code.
 */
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

const KEY = 'zh-cms-demo';
export const DEMO_PEOPLE: CmsUser[] = [
  { email: 'first.owner@example.org', name: 'First owner (demo)' },
  { email: 'second.owner@example.org', name: 'Second owner (demo)' },
];

type Stored = {
  meta: DocMeta;
  draft: any | null;
  pending: any | null;
  published: any | null;
  history: (HistoryEntry & { data: any })[];
};
type Db = {
  signedIn: boolean;
  signedInAt?: number;
  who: number;
  twoStep?: { on: boolean; enrolled: boolean; verified: boolean };
  docs: Record<string, Stored>;
  media: Record<string, string>;
  editors: EditorRecord[];
  requests: PersonRequest[];
  activity: ActivityEntry[];
};

function fresh(): Db {
  return {
    signedIn: false,
    who: 0,
    docs: {},
    media: {},
    activity: [],
    requests: [],
    editors: DEMO_PEOPLE.map((p) => ({ email: p.email, name: p.name, role: 'owner', sites: ['zh', 'hek'] })),
  };
}

function load(): Db {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const db = { ...fresh(), ...JSON.parse(raw) };
      if (Array.isArray(db.editors) && db.editors.some((e: EditorRecord) => e.email === DEMO_PEOPLE[0].email)) return db;
    }
  } catch {
    /* fall through to a fresh store */
  }
  return fresh();
}

function save(db: Db) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new Problem('This browser has no room left', 'Clear the data of the demo and try again.');
  }
}

const key = (site: SiteId, id: string) => `${site}/${id}`;
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const me = (db: Db) => DEMO_PEOPLE[db.who] || DEMO_PEOPLE[0];
const HOUR = 60 * 60_000;
/** As the real database counts it: publishing, and changing the list of people, need a sign-in from within this long. */
const signedInRecently = (db: Db) => Date.now() - (db.signedInAt || 0) < PUBLISH_HOURS * HOUR;

function note(db: Db, entry: Omit<ActivityEntry, 'id' | 'by' | 'at' | 'device' | 'zone'>) {
  db.activity.push({ ...entry, id: `${Date.now()}-${db.activity.length}`, by: me(db).email, at: Date.now(), ...deviceInfo() });
  db.activity = db.activity.slice(-1000);
}

export function createDemoBackend(): Backend & { switchPerson(): void } {
  const listeners = new Set<(u: CmsUser | null) => void>();
  let known = ''; // who this window was last told is here
  const here = () => {
    const db = load();
    return db.signedIn ? me(db) : null;
  };
  const tell = () => {
    const user = here();
    known = user?.email || '';
    listeners.forEach((cb) => cb(user));
  };
  // whoever signs in or out does it in every window, as with the real one
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && (here()?.email || '') !== known && tell());
  if (typeof window !== 'undefined' && /[?&]twostep=1/.test(window.location.search)) {
    const db = load();
    if (!db.twoStep || !db.twoStep.on) {
      db.twoStep = { on: true, enrolled: false, verified: false };
      db.signedIn = false;
      save(db);
    }
  }
  if (typeof window !== 'undefined' && /[?&]oldsignin=1/.test(window.location.search)) {
    const db = load();
    db.signedInAt = Date.now() - (PUBLISH_HOURS + 1) * HOUR;
    save(db);
  }
  let confirming = false; // the code asked for next only confirms who is there; nobody is signing in
  const sixDigits = (code: string) => {
    if (!/^[0-9]{6}$/.test(code.trim())) throw new Problem('Enter the six digits from your app');
  };

  function change(site: SiteId, doc: DocRef, expectRev: number, action: ActivityEntry['action'], apply: (s: Stored, rev: number, db: Db) => void): DocMeta {
    const db = load();
    const k = key(site, doc.id);
    const cur: Stored =
      db.docs[k] ||
      ({
        meta: { id: doc.id, kind: doc.kind, title: doc.title, rev: 0, publishedRev: 0, pendingRev: 0, hasDraft: false, deleted: false },
        draft: null,
        pending: null,
        published: null,
        history: [],
      } as Stored);
    if (cur.meta.rev !== expectRev) throw new ConflictError();
    const rev = cur.meta.rev + 1;
    cur.meta = { ...cur.meta, title: doc.title, rev, by: me(db).email, at: Date.now() };
    apply(cur, rev, db);
    cur.history = cur.history.slice(-10);
    db.docs[k] = cur;
    note(db, { action, site, doc: doc.id, rev, title: doc.title });
    save(db);
    return copy(cur.meta);
  }
  const clearPending = (s: Stored) => {
    s.pending = null;
    s.meta = { ...s.meta, pendingRev: 0 };
    delete s.meta.pendingBy;
    delete s.meta.pendingAt;
    delete s.meta.pendingAction;
  };
  /** As in the real database: changing the list of people needs a sign-in as recent as publishing does. */
  const forPeople = (): Db => {
    const db = load();
    if (!signedInRecently(db)) throw PROBLEMS.refused();
    return db;
  };

  return {
    mode: 'demo',
    switchPerson() {
      const db = load();
      db.who = (db.who + 1) % DEMO_PEOPLE.length;
      db.signedInAt = Date.now();
      save(db);
      tell();
    },
    onUser(cb) {
      listeners.add(cb);
      const user = here();
      known = user?.email || '';
      cb(user);
      return () => listeners.delete(cb);
    },
    async signedInAt() {
      return load().signedInAt || null;
    },
    async signIn() {
      const db = load();
      confirming = false;
      if (db.twoStep && db.twoStep.on && db.twoStep.enrolled) return 'code';
      db.signedIn = true;
      db.signedInAt = Date.now();
      save(db);
      tell();
      return 'ok';
    },
    async finishSignIn(code) {
      sixDigits(code);
      const db = load();
      db.signedInAt = Date.now();
      if (confirming) {
        // the same person, still here: nobody is told of a sign-in, so the page stays exactly as it is
        confirming = false;
        save(db);
        return;
      }
      db.signedIn = true;
      if (db.twoStep) db.twoStep.verified = true;
      save(db);
      tell();
    },
    async mustConfirm() {
      return signedInRecently(load()) ? null : 'google';
    },
    async confirmSignIn() {
      confirming = true;
    },
    async signOut() {
      const db = load();
      db.signedIn = false;
      if (db.twoStep) db.twoStep.verified = false;
      save(db);
      tell();
    },
    async twoStep(): Promise<TwoStep> {
      const t = load().twoStep;
      return t && t.on ? { required: true, enrolled: t.enrolled, verified: t.verified } : { required: false, enrolled: true, verified: true };
    },
    async startEnrolment() {
      return { key: 'DEMO DEMO DEMO DEMO', uri: `otpauth://totp/Site%20editor:${encodeURIComponent(me(load()).email)}?secret=DEMODEMODEMODEMO&issuer=Site%20editor` };
    },
    async finishEnrolment(code) {
      sixDigits(code);
      const db = load();
      db.twoStep = { on: true, enrolled: true, verified: false };
      db.signedIn = false;
      save(db);
      tell();
    },
    async access(): Promise<Access | null> {
      const db = load();
      if (!db.signedIn) return null;
      const record = db.editors.find((e) => e.email === me(db).email);
      return record ? { role: record.role, sites: record.sites } : null;
    },

    async listDocs(site) {
      const db = load();
      return Object.entries(db.docs)
        .filter(([k]) => k.startsWith(`${site}/`))
        .map(([, s]) => copy(s.meta));
    },
    async loadContent(site, id, which, since = 0) {
      const s = load().docs[key(site, id)];
      // (taking a page off and putting it back moves the time on its record, but its words are as old as they were)
      const last = s && s.history.filter((h) => h.action === 'publish').pop();
      return s && !(which === 'published' && last && last.at < since) ? copy(s[which]) : null;
    },
    async draftBy(site, id) {
      const s = load().docs[key(site, id)];
      return s && s.draft ? { by: s.meta.by || '', at: s.meta.at || 0 } : null;
    },
    async discardDraft(site, doc, expectRev) {
      const stored = load().docs[key(site, doc.id)];
      return change(site, { ...doc, title: stored ? stored.meta.title : doc.title }, expectRev, 'discard', (s, _rev, db) => {
        s.draft = null;
        s.meta.hasDraft = false;
        if (s.meta.pendingRev && s.meta.pendingBy === me(db).email) clearPending(s);
      });
    },
    // the real database refuses the same things: someone who may not edit this site (any more), a sign-in that is
    // not recent, and taking off (or putting back) what is not a page, or is off (or on) already
    async publish(site, doc, action, data, expectRev) {
      return change(site, doc, expectRev, action, (s, rev, db) => {
        const who = me(db).email;
        const record = db.editors.find((e) => e.email === who);
        const possible = action === 'publish' || ((s.meta.kind === 'page' || s.meta.kind === 'story') && s.meta.deleted === (action === 'restore'));
        if (!db.signedIn || !record || !record.sites.includes(site) || !signedInRecently(db) || !possible) throw PROBLEMS.notPublished();
        if (action === 'publish') {
          s.published = copy(data);
          s.draft = null;
          s.meta.hasDraft = false;
        }
        // only this person's own waiting change is cleared (its words only by publishing); someone else's stays theirs
        if (s.meta.pendingRev && s.meta.pendingBy === who && (action === 'publish' || storedChange(s.meta, who) !== 'pending')) clearPending(s);
        s.meta = { ...s.meta, deleted: action === 'remove', publishedRev: rev, publishedBy: who, publishedAt: Date.now() };
        s.history.push({ rev, action, title: doc.title, by: who, author: who, at: Date.now(), data: copy(s.published) });
      });
    },

    async history(site, id, before = Infinity) {
      const s = load().docs[key(site, id)];
      return s ? s.history.filter((h) => h.rev < before).map(({ data, ...h }) => h).reverse().slice(0, AT_ONCE) : [];
    },
    async loadVersion(site, id, rev) {
      const s = load().docs[key(site, id)];
      const h = s && s.history.find((x) => x.rev === rev);
      return h ? copy(h.data) : null;
    },

    async uploadImage(site, file) {
      const hash = await fingerprint(file.bytes);
      const path = uploadPath(hash, file.type);
      let binary = '';
      file.bytes.forEach((b) => (binary += String.fromCharCode(b)));
      const url = `data:${file.type};base64,${btoa(binary)}`;
      const db = load();
      db.media[`${site}/${path}`] = url;
      note(db, { action: 'upload', site, detail: file.name.slice(0, 200) });
      save(db);
      return { path, url };
    },
    async imageUrl(site, path) {
      const clean = path.replace(/^\//, '');
      if (!UPLOAD_PATH.test(clean)) return null;
      return load().media[`${site}/${clean}`] || null;
    },

    async activity(max, before) {
      const lines = copy(load().activity).reverse();
      const from = before ? lines.findIndex((l) => l.id === before) + 1 : 0;
      return lines.slice(from, from + max);
    },
    async lastEmail() {
      return null; // nobody is emailed about the demo
    },
    async noteSignIn() {
      const db = load();
      note(db, { action: 'sign-in' });
      save(db);
    },

    async listEditors() {
      return copy(load().editors);
    },
    async listPersonRequests() {
      return copy(load().requests);
    },
    // The same rules as the real database: nobody can ask for, approve or decline
    // a change to their own access, and a request stops counting once the person
    // who made it is no longer an owner.
    async requestPerson(request) {
      const db = forPeople();
      const email = request.email.trim().toLowerCase();
      if (email === me(db).email) throw PROBLEMS.ownAccess('change');
      db.requests = [...db.requests.filter((r) => r.email !== email), { ...request, email, by: me(db).email, at: Date.now() }];
      note(db, { action: 'person-requested', detail: `${request.action === 'add' ? 'add' : 'remove'} ${email}` });
      save(db);
    },
    async approvePerson(shown) {
      const db = forPeople();
      const email = shown.email;
      const req = db.requests.find((r) => r.email === email);
      if (!req) throw PROBLEMS.requestChanged();
      if (req.by === me(db).email) throw PROBLEMS.ownRequest();
      if (email === me(db).email) throw PROBLEMS.ownAccess('approve');
      if (req.action !== shown.action || req.role !== shown.role || JSON.stringify(req.sites) !== JSON.stringify(shown.sites) || req.name !== shown.name) throw PROBLEMS.requestChanged();
      const asker = db.editors.find((e) => e.email === req.by);
      if (!asker || asker.role !== 'owner') throw PROBLEMS.askedByFormerOwner(req.by);
      db.editors = db.editors.filter((e) => e.email !== email);
      if (req.action === 'add') db.editors.push({ email, name: req.name, role: req.role, sites: req.sites });
      db.requests = db.requests.filter((r) => r.email !== email);
      // the same words the real database insists on for this line
      note(db, { action: 'person-approved', person: email, detail: personChange(req) });
      save(db);
    },
    async declinePerson(email) {
      const db = forPeople();
      if (email === me(db).email) throw PROBLEMS.ownAccess('decline');
      db.requests = db.requests.filter((r) => r.email !== email);
      note(db, { action: 'person-declined', detail: email });
      save(db);
    },
  };
}

export function clearDemoData() {
  window.localStorage.removeItem(KEY);
}
