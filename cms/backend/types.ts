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
  hasDraft: boolean; // there are saved changes that are not published
  deleted: boolean; // removed from the website
  by?: string;
  at?: number;
  publishedBy?: string;
  publishedAt?: number;
  // a change waiting for a second person's approval (pendingRev 0 = nothing waiting)
  pendingRev: number;
  pendingBy?: string;
  pendingAt?: number;
  pendingAction?: PendingAction;
}

/** What someone has asked to do to the website: publish new content, take a page off, or put it back. */
export type PendingAction = 'publish' | 'remove' | 'restore';

export interface HistoryEntry {
  rev: number;
  action: 'publish' | 'remove' | 'restore';
  title: string;
  by: string; // who approved it
  author: string; // who asked for it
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
  action: 'save' | 'discard' | 'request' | 'approve' | 'send-back' | 'sign-in' | 'upload' | 'person-requested' | 'person-approved' | 'person-declined';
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

/** Someone else changed the document since it was opened. */
export class ConflictError extends Error {
  constructor() {
    super('Someone else has changed this since you opened it.');
    this.name = 'ConflictError';
  }
}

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
  finishSignIn(code: string): Promise<void>;
  signOut(): Promise<void>;
  twoStep(): Promise<TwoStep>;
  /** Starts setting up an authenticator app: a key to type in, and the same thing as a QR code address. */
  startEnrolment(): Promise<{ key: string; uri: string }>;
  /** Confirms the set-up with a first code. The person is then signed out and signs in again with a code. */
  finishEnrolment(code: string): Promise<void>;
  /** What the signed-in person may do, or null if they are not on the list. */
  access(): Promise<Access | null>;

  listDocs(site: SiteId): Promise<DocMeta[]>;
  /**
   * Optional. Keeps `onDocs` told of the site's documents as they change, starting with all of them, and returns
   * a function that stops it. `onError` is called if it cannot go on; the caller then falls back to listDocs.
   */
  watchDocs?(site: SiteId, onDocs: (docs: DocMeta[]) => void, onError: () => void): () => void;
  loadContent(site: SiteId, id: string, which: 'draft' | 'published' | 'pending'): Promise<any | null>;
  saveDraft(site: SiteId, doc: DocRef, data: any, expectRev: number): Promise<DocMeta>;
  discardDraft(site: SiteId, doc: DocRef, expectRev: number): Promise<DocMeta>;
  /**
   * Nothing reaches the website on one person's say-so. A change is first
   * requested: to publish `data`, or (with 'remove' / 'restore') to take a
   * page off the website or put it back. While a request is waiting, only the
   * person who made it can put another in its place.
   */
  request(site: SiteId, doc: DocRef, action: PendingAction, data: any | null, expectRev: number): Promise<DocMeta>;
  /**
   * A different person, who must be an owner, approves the request. Only then
   * is it published. Refused if the person who asked can no longer edit the
   * site; such a request can only be sent back.
   */
  approve(site: SiteId, doc: DocRef, expectRev: number): Promise<DocMeta>;
  /**
   * Turns a request back into a draft: by the person who made it, or by an
   * owner declining it. What was waiting is never lost; it becomes the draft.
   */
  sendBack(site: SiteId, doc: DocRef, expectRev: number): Promise<DocMeta>;

  history(site: SiteId, id: string): Promise<HistoryEntry[]>;
  loadVersion(site: SiteId, id: string, rev: number): Promise<any | null>;

  uploadImage(site: SiteId, file: { bytes: Uint8Array; type: 'image/webp' | 'image/jpeg'; width: number; height: number; name: string }): Promise<UploadedImage>;
  /** An address for a picture uploaded through the editor, or null if it is not one. */
  imageUrl(site: SiteId, path: string): Promise<string | null>;

  /** The most recent activity, newest first. Owners only. */
  activity(max: number): Promise<ActivityEntry[]>;
  /** Records that this person opened the editor. */
  noteSignIn(): Promise<void>;

  /**
   * Who may use the editor. Changing the list takes two owners: one asks,
   * another approves. Nobody can ask for, decline or approve a change to their
   * own access, and a request stops counting once the person who made it is no
   * longer an owner (it can then only be declined).
   */
  listEditors(): Promise<EditorRecord[]>;
  listPersonRequests(): Promise<PersonRequest[]>;
  requestPerson(request: Omit<PersonRequest, 'by' | 'at'>): Promise<void>;
  /** Approves the request exactly as it was shown; refused if it has changed since. */
  approvePerson(request: PersonRequest): Promise<void>;
  declinePerson(email: string): Promise<void>;
}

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
