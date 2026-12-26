/**
 * What the editor needs from wherever documents are kept. There are two
 * implementations: Firebase (the real one) and a browser-only stand-in used
 * for trying the editor on a developer's machine before Firebase is connected.
 */
export type SiteId = 'zh' | 'hek';
export type Kind = 'page' | 'story' | 'home' | 'site' | 'hek';

export const SITES: { id: SiteId; label: string }[] = [
  { id: 'zh', label: 'Zahra Hasanaat' },
  { id: 'hek', label: 'Humrahe Khair' },
];

export interface CmsUser {
  email: string;
  name: string;
}

export interface Access {
  role: 'owner' | 'editor';
  sites: SiteId[];
}

/** One row in the document list. The content itself is loaded separately. */
export interface DocMeta {
  id: string; // e.g. "page.about", "story.story-medical-camp", "settings.home"
  kind: Kind;
  title: string;
  rev: number; // goes up by one with every change; 0 = only on the website so far
  publishedRev: number; // the revision the website shows; 0 = nothing published from the editor yet
  hasDraft: boolean; // a draft from an earlier version of the editor is still stored; none is added any more
  deleted: boolean; // removed from the website
  by?: string;
  at?: number;
  publishedBy?: string;
  publishedAt?: number;
  // a change still waiting from when a second person had to approve (pendingRev 0 = none; see storedChange)
  pendingRev: number;
  pendingBy?: string;
  pendingAt?: number;
  pendingAction?: PublishAction;
}

/** What can be done to the website: publish new content, take a page off, or put it back. */
export type PublishAction = 'publish' | 'remove' | 'restore';

/**
 * The limits below are really set by the database (cms/firebase/firestore.rules:
 * publishHours(), rememberDays() and publishesAnHour()). A test holds each pair
 * to the same number.
 *
 * Publishing, and changing the list of people, need a sign-in (both steps) from
 * within this many hours, so a session left open, or stolen, can do neither.
 */
export const PUBLISH_HOURS = 12;
/** A sign-in is remembered for this long; then Google and the authenticator code are asked for again. */
export const REMEMBER_DAYS = 30;
/** One person can publish this often within an hour, on each website. An owner can put a page back even after that. */
export const PUBLISHES_AN_HOUR = 30;

/**
 * Unpublished changes left in the database from before: this person's own
 * change that was waiting for approval when that ended, or a draft saved by an
 * earlier version of the editor. (What is not published now stays on the
 * computer it was made on.) They are never shown in place of the page: see
 * cms/admin/LeftBehind.tsx. Someone else's waiting change is theirs, so nothing
 * is said of it.
 */
export const storedChange = (m: DocMeta | null | undefined, me: string): 'pending' | 'draft' | null =>
  !m ? null : m.pendingRev > 0 && m.pendingBy === me && (m.pendingAction || 'publish') === 'publish' ? 'pending' : m.hasDraft ? 'draft' : null;

export interface HistoryEntry {
  rev: number;
  action: PublishAction;
  title: string;
  by: string; // who published it
  author: string; // the same person; in entries from when a second person approved, who asked for it
  at: number;
}

/** A change to who may use the editor, waiting for a second owner's approval. */
export interface PersonRequest {
  email: string;
  name: string;
  role: 'owner' | 'editor';
  sites: SiteId[];
  action: 'add' | 'remove';
  by: string;
  at: number;
}

/**
 * The words the activity log carries when a change to the list of people is
 * approved: what was asked, and by whom. The database writes nothing itself,
 * but it refuses the approval unless the line says exactly this, worked out
 * from the request (personLine in cms/firebase/firestore.rules), so the two
 * must be kept in step.
 */
export const personChange = (r: Pick<PersonRequest, 'email' | 'role' | 'sites' | 'action' | 'by'>): string =>
  `${r.action === 'remove' ? `remove ${r.email}` : `add ${r.email} as ${r.role} for ${r.sites.join(', ')}`}, asked for by ${r.by}`;

/** One line of the activity log: who did what, when, and from which device. */
export interface ActivityEntry {
  id: string;
  // 'save', 'request', 'approve' and 'send-back' are only in lines from before: drafts were stored, and a second person approved
  action: 'save' | 'discard' | PublishAction | 'request' | 'approve' | 'send-back' | 'sign-in' | 'upload' | 'person-requested' | 'person-approved' | 'person-declined';
  site?: SiteId;
  doc?: string;
  rev?: number;
  title?: string;
  detail?: string;
  person?: string; // on 'person-approved' lines: whose access was changed
  by: string;
  at: number;
  device: string; // as reported by the browser, e.g. "Chrome on Windows"
  zone: string; // the device's time zone, e.g. "Asia/Kolkata"
}

/** What became of the email that tells everyone about the newest change to a website (cms/functions/mail.js). */
export interface LastEmail {
  changedAt: number; // the newest change
  /** The newest change an email was written for, what became of that email, and since when nobody has been told of a change. */
  email: { at: number; state: 'written' | 'sent' | 'failed'; since: number } | null;
}

/** Where the signed-in person stands with the second sign-in step (a code from an authenticator app). */
export interface TwoStep {
  required: boolean;
  enrolled: boolean; // an authenticator app has been set up for this account
  verified: boolean; // this session was signed in with a code from it
}

export interface EditorRecord {
  email: string;
  name: string;
  role: 'owner' | 'editor';
  sites: SiteId[];
}

export interface UploadedImage {
  path: string; // where the picture will live on the website, e.g. assets/uploads/cms/<hash>.webp
  url: string; // an address that works right now, inside the editor
}

/** Something that did not work, for the person at the screen: `message` says what, in a few words, and `more` explains it (for the "?" beside them). */
export class Problem extends Error {
  constructor(message: string, readonly more = '') {
    super(message);
    this.name = 'Problem';
  }
}

/** Someone else changed the document since it was opened. */
export class ConflictError extends Problem {
  constructor() {
    super('Not done: this page was changed meanwhile', 'By someone else, or by you in another window. Your changes are kept.');
    this.name = 'ConflictError';
  }
}

// the database only ever says "no", so this names both reasons it can have for someone who is on the list
const REFUSED = 'Your access may have changed, or your sign-in is too old. Reload the page and try again.';
/** What the real database and the stand-in both have to say. */
export const PROBLEMS = {
  signedOut: () => new Problem('Please sign in again', 'You have been signed out. What you have not published is still on this computer.'),
  refused: () => new Problem('The database refused this', REFUSED),
  notPublished: () => new Problem('Not published. Your changes are kept.', REFUSED),
  tooMany: (next: string) =>
    new Problem(`Too many publishes. Try again after ${next}.`, `One person can publish ${PUBLISHES_AN_HOUR} times within an hour, so that a stolen account cannot flood the website. Your changes are kept.`),
  ownAccess: (what: 'change' | 'approve' | 'decline') => new Problem(`Another owner has to ${what} this`, 'Nobody decides about their own access.'),
  ownRequest: () => new Problem('Another owner has to approve this', 'Every change here takes two owners: one asks, another approves.'),
  askedByFormerOwner: (who: string) => new Problem(`${who} is no longer an owner`, 'So this request does not count. Decline it, and ask again if it is still wanted.'),
  requestChanged: () => new Problem('This request has changed. Look again.', 'It was changed or withdrawn after you opened this list, or your sign-in is too old.'),
};

export interface DocRef {
  id: string;
  kind: Kind;
  title: string;
}

export interface Backend {
  mode: 'firebase' | 'demo';
  /** Calls back now and whenever someone signs in or out. Returns a function that stops listening. */
  onUser(cb: (user: CmsUser | null) => void): () => void;
  /** When this person last really signed in (Google and the authenticator code), in milliseconds; null if not known. */
  signedInAt?(): Promise<number | null>;
  /** Signs in with Google, or with an organisation's own accounts (SAML) when `domainLabel` is set. Resolves to 'code' when the authenticator code is needed to finish. */
  signIn(how?: 'google' | 'domain'): Promise<'ok' | 'code'>;
  /** The organisation whose own accounts can sign in too (SAML), when that is set up. */
  domainLabel?: string;
  /** Finishes signIn() or confirmSignIn() with the authenticator code. */
  finishSignIn(code: string): Promise<void>;
  /** Whether the sign-in is too old to publish with, or to change the list of people (see PUBLISH_HOURS): null if not, else the way to sign in again. */
  mustConfirm(): Promise<null | 'google' | 'domain'>;
  /**
   * Signs the same person in again without leaving the page, the way they signed in before; the authenticator code then
   * goes to finishSignIn(). It opens a window, so it has to be called straight from a click.
   */
  confirmSignIn(): Promise<void>;
  signOut(): Promise<void>;
  twoStep(): Promise<TwoStep>;
  /** Starts setting up an authenticator app: a key to type in, and the same thing as a QR code address. */
  startEnrolment(): Promise<{ key: string; uri: string }>;
  /** Confirms the set-up with a first code. The person is then signed out and signs in again with a code. */
  finishEnrolment(code: string): Promise<void>;
  /** What the signed-in person may do, or null if they are not on the list. Fails when that cannot be found out. */
  access(): Promise<Access | null>;

  listDocs(site: SiteId): Promise<DocMeta[]>;
  /**
   * Optional. Keeps `onDocs` told of the site's documents as they change, starting with all of them, and returns
   * a function that stops it. `onError` is called if it cannot go on; the caller then falls back to listDocs.
   */
  watchDocs?(site: SiteId, onDocs: (docs: DocMeta[]) => void, onError: () => void): () => void;
  /** What is stored of a document, or null; also null when that was stored before the time `since`. */
  loadContent(site: SiteId, id: string, which: 'draft' | 'published' | 'pending', since?: number): Promise<any | null>;
  /** Who saved the draft that is still stored for a document, and when. */
  draftBy(site: SiteId, id: string): Promise<{ by: string; at: number } | null>;
  /** Throws away what is still stored from before: the draft, and this person's own waiting change (see storedChange). */
  discardDraft(site: SiteId, doc: DocRef, expectRev: number): Promise<DocMeta>;
  /**
   * Publishes `data`, or (with 'remove' / 'restore') takes a page off the
   * website or puts it back. One person does it, in their own name, and
   * everyone on the list is emailed. Refused unless the sign-in is recent
   * (mustConfirm), and after PUBLISHES_AN_HOUR times within an hour.
   * Publishing clears a draft that was still stored and this person's own
   * change that was still waiting for approval; someone else's is left alone.
   */
  publish(site: SiteId, doc: DocRef, action: PublishAction, data: any | null, expectRev: number): Promise<DocMeta>;

  /** The newest AT_ONCE changes of a document, newest first, or those before version `before`. */
  history(site: SiteId, id: string, before?: number): Promise<HistoryEntry[]>;
  loadVersion(site: SiteId, id: string, rev: number): Promise<any | null>;

  uploadImage(site: SiteId, file: { bytes: Uint8Array; type: 'image/webp' | 'image/jpeg'; width: number; height: number; name: string }): Promise<UploadedImage>;
  /** An address for a picture uploaded through the editor, or null if it is not one. */
  imageUrl(site: SiteId, path: string): Promise<string | null>;

  /** The newest `max` lines of the log, newest first, or those before the line with the id `before`. Owners only. */
  activity(max: number, before?: string): Promise<ActivityEntry[]>;
  /** What became of the email about the newest change; null if the website was never changed from the editor. Owners only. */
  lastEmail(site: SiteId): Promise<LastEmail | null>;
  /** Records that this person opened the editor. */
  noteSignIn(): Promise<void>;

  /**
   * Who may use the editor. Changing the list takes two owners: one asks,
   * another approves. Nobody can ask for, decline or approve a change to their
   * own access, and a request stops counting once the person who made it is no
   * longer an owner (it can then only be declined). Each change needs a recent
   * sign-in, like publishing (mustConfirm).
   */
  listEditors(): Promise<EditorRecord[]>;
  listPersonRequests(): Promise<PersonRequest[]>;
  requestPerson(request: Omit<PersonRequest, 'by' | 'at'>): Promise<void>;
  /** Approves the request exactly as it was shown; refused if it has changed since. */
  approvePerson(request: PersonRequest): Promise<void>;
  declinePerson(email: string): Promise<void>;
}

/** How many versions of a page are read at once. */
export const AT_ONCE = 60;

/**
 * What the browser says about the device in use. It is a convenience for
 * spotting anything unusual in the activity log, not proof: the network
 * address a change really came from is recorded by Google's own audit log.
 */
export function deviceInfo(): { device: string; zone: string } {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    zone = '';
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const browser = /Edg[/]/.test(ua) ? 'Edge' : /OPR[/]/.test(ua) ? 'Opera' : /Firefox[/]/.test(ua) ? 'Firefox' : /Chrome[/]/.test(ua) ? 'Chrome' : /Safari[/]/.test(ua) ? 'Safari' : 'Unknown browser';
  const system = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iPhone or iPad' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  return { device: `${browser} on ${system}`.slice(0, 160), zone: zone.slice(0, 60) };
}

/** Where an uploaded picture goes on the website. The name is its fingerprint, so it can never be overwritten. */
export const uploadPath = (hash: string, type: string) => `assets/uploads/cms/${hash}.${type === 'image/webp' ? 'webp' : 'jpg'}`;
export const UPLOAD_PATH = /^\/?assets\/uploads\/cms\/([a-f0-9]{40})\.(webp|jpg)$/;

export async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
}
