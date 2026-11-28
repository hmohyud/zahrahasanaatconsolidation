/**
 * Stand-in for Firebase, for trying the editor on a developer's machine.
 * Everything is kept in this browser only and nothing reaches the website.
 * It is only ever used by `npm run cms:dev` when no Firebase project is set;
 * a built editor without a Firebase project refuses to start instead.
 *
 * It follows the same rules as the real thing, so the approval steps can be
 * rehearsed: there are two pretend owners, and "Switch person" in the yellow
 * bar changes which one you are. To rehearse the two-step sign-in screens too,
 * open the editor with ?twostep=1 once; any six digits are accepted.
 */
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
    throw new Error('This browser has run out of room for the demo. Clear the demo data and try again.');
  }
}

const key = (site: SiteId, id: string) => `${site}/${id}`;
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const me = (db: Db) => DEMO_PEOPLE[db.who] || DEMO_PEOPLE[0];

function note(db: Db, entry: Omit<ActivityEntry, 'id' | 'by' | 'at' | 'device' | 'zone'>) {
  db.activity.push({ ...entry, id: `${Date.now()}-${db.activity.length}`, by: me(db).email, at: Date.now(), ...deviceInfo() });
  db.activity = db.activity.slice(-300);
}

export function createDemoBackend(): Backend & { switchPerson(): void } {
  const listeners = new Set<(u: CmsUser | null) => void>();
  const tell = () => {
    const db = load();
    const user = db.signedIn ? me(db) : null;
    listeners.forEach((cb) => cb(user));
  };
  if (typeof window !== 'undefined' && /[?&]twostep=1/.test(window.location.search)) {
    const db = load();
    if (!db.twoStep || !db.twoStep.on) {
      db.twoStep = { on: true, enrolled: false, verified: false };
      db.signedIn = false;
      save(db);
    }
  }
  const sixDigits = (code: string) => {
    if (!/^[0-9]{6}$/.test(code.trim())) throw new Error('Enter the six-digit code from your authenticator app.');
  };

  function change(site: SiteId, doc: DocRef, expectRev: number, action: ActivityEntry['action'], apply: (s: Stored, rev: number, db: Db) => string | void): DocMeta {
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
    const detail = apply(cur, rev, db);
    cur.history = cur.history.slice(-10);
    db.docs[k] = cur;
    note(db, { action, site, doc: doc.id, rev, title: doc.title, ...(detail ? { detail } : {}) });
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

  return {
    mode: 'demo',
    switchPerson() {
      const db = load();
      db.who = (db.who + 1) % DEMO_PEOPLE.length;
      save(db);
      tell();
    },
    onUser(cb) {
      listeners.add(cb);
      const db = load();
      cb(db.signedIn ? me(db) : null);
      return () => listeners.delete(cb);
    },
    async signIn() {
      const db = load();
      if (db.twoStep && db.twoStep.on && db.twoStep.enrolled) return 'code';
      db.signedIn = true;
      save(db);
      tell();
      return 'ok';
    },
    async finishSignIn(code) {
      sixDigits(code);
      const db = load();
      db.signedIn = true;
      if (db.twoStep) db.twoStep.verified = true;
      save(db);
      tell();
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
    async loadContent(site, id, which) {
      const s = load().docs[key(site, id)];
      return s ? copy(s[which]) : null;
    },
    async saveDraft(site, doc, data, expectRev) {
      return change(site, doc, expectRev, 'save', (s) => {
        s.draft = copy(data);
        s.meta.hasDraft = true;
      });
    },
    async discardDraft(site, doc, expectRev) {
      return change(site, doc, expectRev, 'discard', (s) => {
        s.draft = null;
        s.meta.hasDraft = false;
      });
    },
    async request(site, doc, action, data, expectRev) {
      return change(site, doc, expectRev, 'request', (s, rev, db) => {
        // as in the real database: while a request waits, only the person who made it can put another in its place
        if (s.meta.pendingRev && s.meta.pendingBy !== me(db).email) throw new Error('A change by someone else is already waiting for approval here. It has to be approved or sent back first.');
        s.pending = action === 'publish' ? copy(data) : null;
        if (action === 'publish') s.draft = null; // asking to remove or put back leaves any draft alone
        s.meta = { ...s.meta, hasDraft: action === 'publish' ? false : s.meta.hasDraft, pendingRev: rev, pendingBy: me(db).email, pendingAt: Date.now(), pendingAction: action };
        return action === 'publish' ? 'to publish' : action === 'remove' ? 'to remove it from the website' : 'to put it back on the website';
      });
    },
    async approve(site, doc, expectRev) {
      return change(site, doc, expectRev, 'approve', (s, rev, db) => {
        const who = me(db).email;
        const record = db.editors.find((e) => e.email === who);
        if (!s.meta.pendingRev) throw new Error('There is nothing waiting for approval here.');
        if (s.meta.pendingBy === who) throw new Error('A change cannot be approved by the person who asked for it.');
        if (!record || record.role !== 'owner') throw new Error('Only an owner can approve changes.');
        const action = s.meta.pendingAction || 'publish';
        const author = s.meta.pendingBy || '';
        // as in the real database: a request stops counting once the person who made it can no longer edit this site
        const asker = db.editors.find((e) => e.email === author);
        if (!asker || !asker.sites.includes(site)) throw new Error(`${author} asked for this but can no longer edit this site, so it cannot be approved. Send it back instead.`);
        if (action === 'publish') s.published = copy(s.pending);
        s.meta = { ...s.meta, deleted: action === 'remove', publishedRev: rev, publishedBy: who, publishedAt: Date.now() };
        s.history.push({ rev, action, title: doc.title, by: who, author, at: Date.now(), data: copy(s.published) });
        clearPending(s);
        return `asked for by ${author}`;
      });
    },
    async sendBack(site, doc, expectRev) {
      return change(site, doc, expectRev, 'send-back', (s, _rev, db) => {
        const who = me(db).email;
        const record = db.editors.find((e) => e.email === who);
        if (!s.meta.pendingRev) throw new Error('There is nothing waiting for approval here.');
        if (s.meta.pendingBy !== who && !(record && record.role === 'owner')) throw new Error('Only an owner, or the person who asked, can do this.');
        // what was waiting is never lost: it becomes the draft again
        if (s.pending) {
          s.draft = copy(s.pending);
          s.meta.hasDraft = true;
        }
        clearPending(s);
      });
    },

    async history(site, id) {
      const s = load().docs[key(site, id)];
      return s ? s.history.map(({ data, ...h }) => h).reverse() : [];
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

    async activity(max) {
      return copy(load().activity).reverse().slice(0, max);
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
      const db = load();
      const email = request.email.trim().toLowerCase();
      if (email === me(db).email) throw new Error('You cannot ask for a change to your own access. Another owner has to ask for it.');
      db.requests = [...db.requests.filter((r) => r.email !== email), { ...request, email, by: me(db).email, at: Date.now() }];
      note(db, { action: 'person-requested', detail: `${request.action === 'add' ? 'add' : 'remove'} ${email}` });
      save(db);
    },
    async approvePerson(shown) {
      const db = load();
      const email = shown.email;
      const req = db.requests.find((r) => r.email === email);
      if (!req) throw new Error('That request is no longer there.');
      if (req.by === me(db).email) throw new Error('A change of access cannot be approved by the person who asked for it.');
      if (email === me(db).email) throw new Error('A change to your own access has to be approved by another owner.');
      if (req.action !== shown.action || req.role !== shown.role || JSON.stringify(req.sites) !== JSON.stringify(shown.sites) || req.name !== shown.name) {
        throw new Error('The request has changed or gone since you opened this list. Close it and look again.');
      }
      const asker = db.editors.find((e) => e.email === req.by);
      if (!asker || asker.role !== 'owner') throw new Error(`${req.by} asked for this but is no longer an owner, so it cannot be approved. Decline it, and ask again if it is still wanted.`);
      db.editors = db.editors.filter((e) => e.email !== email);
      if (req.action === 'add') db.editors.push({ email, name: req.name, role: req.role, sites: req.sites });
      db.requests = db.requests.filter((r) => r.email !== email);
      // the same words the real database insists on for this line
      note(db, { action: 'person-approved', person: email, detail: personChange(req) });
      save(db);
    },
    async declinePerson(email) {
      const db = load();
      if (email === me(db).email) throw new Error('A request about your own access can only be declined by another owner.');
      db.requests = db.requests.filter((r) => r.email !== email);
      note(db, { action: 'person-declined', detail: email });
      save(db);
    },
  };
}

export function clearDemoData() {
  window.localStorage.removeItem(KEY);
}
