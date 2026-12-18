/**
 * Runs the database rules for real, in Google's Firestore emulator, and checks
 * both halves of what they promise:
 *   - everything the editor legitimately does is ALLOWED, and
 *   - every way round the safeguards that we could think of is REFUSED.
 *
 * Run:  npm run cms:test:rules      (needs Java; see CMS-SETUP.md)
 */
import crypto from 'crypto';
import fs from 'fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch, Timestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-zh-editor',
  firestore: { rules: fs.readFileSync('cms/firebase/firestore.rules', 'utf8') },
});

const OWNER1 = 'owner.one@example.org';
const OWNER2 = 'owner.two@example.org';
const OWNER3 = 'owner.three@example.org';
const EDITOR = 'editor@example.org'; // may edit the Zahra Hasanaat site only
const EDITOR2 = 'second.editor@example.org';
const OUTSIDER = 'nobody@example.org';

/** A signed-in person. By default: Google account, verified, and signed in with an authenticator code. */
const as = (email, { code = 'totp', provider = 'google.com', verified = true } = {}) =>
  env
    .authenticatedContext(email.replace(/[^a-z]/g, ''), {
      email,
      email_verified: verified,
      firebase: { sign_in_provider: provider, ...(code ? { sign_in_second_factor: code } : {}) },
    })
    .firestore();
const anonymous = () => env.unauthenticatedContext().firestore();

async function reset() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const person = (role, sites) => ({ name: 'Test', role, sites });
    await setDoc(doc(db, 'editors', OWNER1), person('owner', ['zh', 'hek']));
    await setDoc(doc(db, 'editors', OWNER2), person('owner', ['zh', 'hek']));
    await setDoc(doc(db, 'editors', OWNER3), person('owner', ['zh', 'hek']));
    await setDoc(doc(db, 'editors', EDITOR), person('editor', ['zh']));
    await setDoc(doc(db, 'editors', EDITOR2), person('editor', ['zh', 'hek']));
  });
}

let passed = 0;
const failures = [];
async function check(name, promise) {
  try {
    await promise;
    passed += 1;
  } catch (e) {
    failures.push(`${name}\n      ${String(e && e.message ? e.message : e).split('\n')[0].slice(0, 220)}`);
  }
}
const allowed = (name, p) => check(`should be ALLOWED: ${name}`, assertSucceeds(p));
const refused = (name, p) => check(`should be REFUSED: ${name}`, assertFails(p));
/** A check on what is really in the database afterwards, read with the rules switched off. */
const stored = (name, test) =>
  check(
    `should be TRUE: ${name}`,
    env.withSecurityRulesDisabled(async (ctx) => {
      if (!(await test(ctx.firestore()))) throw new Error('it is not');
    }),
  );
/** Changes the database directly, as only the project's owner can (in the Firebase console). */
const byHand = (work) => env.withSecurityRulesDisabled((ctx) => work(ctx.firestore()));

/* ------------------------------------------------------------- the editor's own writes */

const SITE = 'zh';
const ID = 'page.about';
const metaRef = (db, site = SITE, id = ID) => doc(db, 'sites', site, 'docs', id);
const stamp = (email) => ({ by: email, at: serverTimestamp() });
// what a test passes in comes last, so a test can forge any part of it
const logLine = (email, extra) => ({ device: 'Chrome on Windows', zone: 'Asia/Kolkata', ...stamp(email), ...extra });
const logRef = (db, site, id, rev) => doc(db, 'activity', `${site}.${id}.${rev}`);
const meta = (email, extra) => ({ kind: 'page', title: 'About', rev: 1, publishedRev: 0, hasDraft: false, deleted: false, pendingRev: 0, ...stamp(email), ...extra });

/** Save a draft exactly as the editor does. `change` lets a test bend one part of it. */
function saveDraft(db, email, rev, { site = SITE, id = ID, json = '{"title":"About"}', metaExtra = {}, log = {}, skipLog = false, skipContent = false, kind = 'page' } = {}) {
  const b = writeBatch(db);
  if (!skipContent) b.set(doc(metaRef(db, site, id), 'content', 'draft'), { json, rev, ...stamp(email) });
  b.set(metaRef(db, site, id), meta(email, { kind, rev, hasDraft: true, ...metaExtra }));
  if (!skipLog) b.set(logRef(db, site, id, rev), logLine(email, { action: 'save', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

function ask(db, email, rev, { site = SITE, id = ID, action = 'publish', json = '{"title":"About us"}', metaExtra = {}, log = {}, skipPending = false, pendingExtra = {}, carry = {} } = {}) {
  const b = writeBatch(db);
  if (action === 'publish' && !skipPending) b.set(doc(metaRef(db, site, id), 'content', 'pending'), { json, rev, ...stamp(email), ...pendingExtra });
  b.delete(doc(metaRef(db, site, id), 'content', 'draft'));
  b.set(metaRef(db, site, id), meta(email, { rev, hasDraft: false, pendingRev: rev, pendingBy: email, pendingAt: serverTimestamp(), pendingAction: action, ...carry, ...metaExtra }));
  b.set(logRef(db, site, id, rev), logLine(email, { action: 'request', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

function approve(db, email, rev, { site = SITE, id = ID, action = 'publish', json = '{"title":"About us"}', author = EDITOR, metaExtra = {}, log = {}, seq = increment(1), skip = [], historyExtra = {}, stateDoc = ID, publishedExtra = {}, versionExtra = {} } = {}) {
  const b = writeBatch(db);
  const m = metaRef(db, site, id);
  if (action === 'publish' && !skip.includes('published')) b.set(doc(m, 'content', 'published'), { json, rev, ...stamp(email), ...publishedExtra });
  if (action === 'publish' && !skip.includes('version')) b.set(doc(m, 'versions', String(rev)), { json, ...stamp(email), ...versionExtra });
  if (!skip.includes('history')) b.set(doc(m, 'history', String(rev)), { rev, action, title: 'About', author, ...stamp(email), ...historyExtra });
  if (!skip.includes('pending')) b.delete(doc(m, 'content', 'pending'));
  if (!skip.includes('state')) b.set(doc(db, 'sites', site, 'state', 'publish'), { seq, doc: stateDoc, ...stamp(email) }, { merge: true });
  b.set(m, meta(email, { rev, hasDraft: false, deleted: action === 'remove', publishedRev: rev, publishedBy: email, publishedAt: serverTimestamp(), ...metaExtra }));
  if (!skip.includes('log')) b.set(logRef(db, site, id, rev), logLine(email, { action: 'approve', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

function sendBack(db, email, rev, { site = SITE, id = ID, json = '{"title":"About us"}', metaExtra = {}, restoreDraft = true, log = {}, skipLog = false } = {}) {
  const b = writeBatch(db);
  const m = metaRef(db, site, id);
  if (restoreDraft) b.set(doc(m, 'content', 'draft'), { json, rev, ...stamp(email) });
  b.delete(doc(m, 'content', 'pending'));
  b.set(m, meta(email, { rev, hasDraft: restoreDraft, ...metaExtra }));
  if (!skipLog) b.set(logRef(db, site, id, rev), logLine(email, { action: 'send-back', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

/** Seeds, with the rules switched off, a document that EDITOR has asked to publish at revision 2. */
async function seedWaiting({ by = EDITOR, action = 'publish', kind = 'page', id = ID, published = null } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const m = metaRef(db, SITE, id);
    const at = Timestamp.fromMillis(1795000000000);
    await setDoc(m, { kind, title: 'About', rev: 2, publishedRev: published ? 1 : 0, hasDraft: false, deleted: false, pendingRev: 2, pendingBy: by, pendingAt: at, pendingAction: action, by, at, ...(published ? { publishedBy: OWNER2, publishedAt: at } : {}) });
    if (action === 'publish') await setDoc(doc(m, 'content', 'pending'), { json: '{"title":"About us"}', rev: 2, by, at });
    if (published) await setDoc(doc(m, 'content', 'published'), { json: published, rev: 1, by: OWNER2, at });
  });
}
const pub = { publishedBy: undefined };

/* ------------------------------------------------------------- changes to who may use the editor */

/** What is stored at a path right now (read with the rules switched off), or null. */
async function peek(...path) {
  let found = null;
  await env.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), ...path));
    found = snap.exists() ? snap.data() : null;
  });
  return found;
}
/** One owner asks for a change to the list of people. */
const askPerson = (db, email, who, body = {}) => setDoc(doc(db, 'peopleRequests', who), { name: 'New Person', role: 'editor', sites: ['zh'], action: 'add', ...body, ...stamp(email) });
/** The words the activity log must carry for an approved change: what was asked, and by whom. */
const personDetail = (who, r) => `${r.action === 'remove' ? `remove ${who}` : `add ${who} as ${r.role} for ${r.sites.join(', ')}`}, asked for by ${r.by}`;
/** The one name that log line may have: the person, and the moment the request was made (in whole milliseconds). */
const personLog = (db, who, r) => doc(db, 'activity', `person.${who}.${Math.floor(r.at.toMillis())}`);
/**
 * Another owner approves the waiting request exactly as the editor does: the change to the list, the request
 * cleared, and the line in the activity log. The options let a test bend one part of it.
 */
async function approvePerson(db, email, who, { action, body, keepRequest = false, skipLog = false, log = {}, logAt } = {}) {
  const r = (await peek('peopleRequests', who)) || { action: 'add', name: 'New Person', role: 'editor', sites: ['zh'], by: OUTSIDER, at: Timestamp.fromMillis(0) };
  const b = writeBatch(db);
  if ((action || r.action) === 'remove') b.delete(doc(db, 'editors', who));
  else b.set(doc(db, 'editors', who), { ...(body || { name: r.name, role: r.role, sites: r.sites }), ...stamp(email) });
  if (!keepRequest) b.delete(doc(db, 'peopleRequests', who));
  if (!skipLog) b.set(logAt || personLog(db, who, r), logLine(email, { action: 'person-approved', person: who, detail: personDetail(who, r), ...log }));
  return b.commit();
}

/* =============================================================== 1. who gets in */
await reset();
{
  const someDoc = (db) => getDoc(metaRef(db));
  await refused('a stranger with no sign-in reads a document', someDoc(anonymous()));
  await refused('a stranger with no sign-in lists the people', getDocs(collection(anonymous(), 'editors')));
  await refused('a stranger with no sign-in writes a document', setDoc(metaRef(anonymous()), meta(OUTSIDER, {})));
  await refused('someone with a Google account who is not on the list reads a document', someDoc(as(OUTSIDER)));
  await refused('someone not on the list lists the documents', getDocs(collection(as(OUTSIDER), 'sites', SITE, 'docs')));
  await refused('someone not on the list saves a draft', saveDraft(as(OUTSIDER), OUTSIDER, 1));
  await refused('someone not on the list adds themselves to the people', setDoc(doc(as(OUTSIDER), 'editors', OUTSIDER), { name: 'x', role: 'owner', sites: ['zh'], ...stamp(OUTSIDER) }));
  await refused('someone not on the list asks to be added', setDoc(doc(as(OUTSIDER), 'peopleRequests', OUTSIDER), { name: 'x', role: 'owner', sites: ['zh'], action: 'add', ...stamp(OUTSIDER) }));
  await refused('someone not on the list asks to add somebody else', setDoc(doc(as(OUTSIDER), 'peopleRequests', 'friend@example.org'), { name: 'x', role: 'owner', sites: ['zh'], action: 'add', ...stamp(OUTSIDER) }));
  await allowed('anyone signed in with Google may see whether they themselves are listed', getDoc(doc(as(OUTSIDER, { code: null }), 'editors', OUTSIDER)));
  await refused('…but not whether someone else is', getDoc(doc(as(OUTSIDER), 'editors', OWNER1)));
  await allowed('a listed editor without the second step may still see their own entry', getDoc(doc(as(EDITOR, { code: null }), 'editors', EDITOR)));
  await refused('a listed editor WITHOUT the authenticator code reads a document', someDoc(as(EDITOR, { code: null })));
  await refused('a listed editor WITHOUT the authenticator code saves a draft', saveDraft(as(EDITOR, { code: null }), EDITOR, 1));
  await refused('a listed owner with a text-message code instead of the authenticator reads a document', someDoc(as(OWNER1, { code: 'phone' })));
  await refused('a listed address signed in with a password instead of Google', someDoc(as(EDITOR, { provider: 'password' })));
  await allowed('a listed editor signed in through an organisation (SAML), with the code, lists the documents of their site', getDocs(collection(as(EDITOR, { provider: 'saml.fd' }), 'sites', SITE, 'docs')));
  await refused('…but not WITHOUT the authenticator code', someDoc(as(EDITOR, { provider: 'saml.fd', code: null })));
  await refused('a sign-in that only looks like an organisation one', someDoc(as(EDITOR, { provider: 'saml' })));
  await refused('an OpenID sign-in, which is not connected for this', someDoc(as(EDITOR, { provider: 'oidc.fd' })));
  await refused('someone not on the list, signed in through an organisation', someDoc(as(OUTSIDER, { provider: 'saml.fd' })));
  await refused('a listed address that is not verified', someDoc(as(EDITOR, { verified: false })));
  await allowed('a listed editor with both steps lists the documents of their site', getDocs(collection(as(EDITOR), 'sites', SITE, 'docs')));
  await refused('an editor of one site lists the documents of the other', getDocs(collection(as(EDITOR), 'sites', 'hek', 'docs')));
  await refused('an editor of one site saves a draft on the other', saveDraft(as(EDITOR), EDITOR, 1, { site: 'hek', id: 'page.index', kind: 'hek' }));
  await refused('a made-up site', saveDraft(as(OWNER1), OWNER1, 1, { site: 'other' }));
  await allowed('an owner lists the people', getDocs(collection(as(OWNER1), 'editors')));
  await refused('an editor lists the people', getDocs(collection(as(EDITOR), 'editors')));
  await allowed('an owner reads the activity log, newest first', getDocs(query(collection(as(OWNER1), 'activity'), orderBy('at', 'desc'), limit(200))));
  await refused('an editor reads the activity log', getDocs(query(collection(as(EDITOR), 'activity'), orderBy('at', 'desc'), limit(200))));
  await refused('anything outside the known collections', setDoc(doc(as(OWNER1), 'anything', 'x'), { a: 1 }));
}

/* =============================================================== 2. drafts */
await reset();
{
  const ed = as(EDITOR);
  await refused('a draft without its line in the activity log', saveDraft(ed, EDITOR, 1, { skipLog: true }));
  await refused('a draft logged under someone else\'s name', saveDraft(ed, EDITOR, 1, { log: { by: OWNER1 } }));
  await refused('a draft logged with a made-up time', saveDraft(ed, EDITOR, 1, { log: { at: Timestamp.fromMillis(1) } }));
  await refused('a draft signed as someone else', saveDraft(ed, EDITOR, 1, { metaExtra: { by: OWNER1 } }));
  await refused('a new document that starts at revision 2', saveDraft(ed, EDITOR, 2));
  await refused('a new document that claims to be published already', saveDraft(ed, EDITOR, 1, { metaExtra: { publishedRev: 1, publishedBy: EDITOR, publishedAt: serverTimestamp() }, log: { action: 'approve' } }));
  await refused('a new document that is marked removed', saveDraft(ed, EDITOR, 1, { metaExtra: { deleted: true } }));
  await refused('a document with an extra, unknown field', saveDraft(ed, EDITOR, 1, { metaExtra: { admin: true } }));
  await refused('a document name the site has no place for', saveDraft(ed, EDITOR, 1, { id: 'page.About_Us' }));
  await refused('a document name that reaches for another folder', saveDraft(ed, EDITOR, 1, { id: 'page.a..b' }));
  await refused('an unknown kind of document', saveDraft(ed, EDITOR, 1, { kind: 'script' }));
  await refused('a title that is not text', saveDraft(ed, EDITOR, 1, { metaExtra: { title: { html: '<script>' } } }));
  await refused('a revision number that is not a whole number', saveDraft(ed, EDITOR, 1, { metaExtra: { rev: 1.5 }, log: { rev: 1.5 } }));
  await allowed('saving a first draft', saveDraft(ed, EDITOR, 1));
  await allowed('reading the draft back', getDoc(doc(metaRef(ed), 'content', 'draft')));
  await refused('saving again without moving the revision on', saveDraft(ed, EDITOR, 1));
  await refused('skipping a revision', saveDraft(ed, EDITOR, 3));
  await refused('changing the kind of a document', saveDraft(ed, EDITOR, 2, { kind: 'story' }));
  await allowed('saving the next draft', saveDraft(ed, EDITOR, 2));
  await allowed('a second editor saving the draft after that', saveDraft(as(EDITOR2), EDITOR2, 3));
  await refused('rewriting an old line of the activity log', setDoc(logRef(ed, SITE, ID, 1), logLine(EDITOR, { action: 'save', site: SITE, doc: ID, rev: 1 })));
  await refused('deleting a line of the activity log', deleteDoc(logRef(ed, SITE, ID, 1)));
  await refused('an owner deleting a line of the activity log', deleteDoc(logRef(as(OWNER1), SITE, ID, 1)));
  await refused('writing a log line for a change that is not happening', setDoc(logRef(ed, SITE, ID, 9), logLine(EDITOR, { action: 'save', site: SITE, doc: ID, rev: 9 })));
  await refused('writing the content without touching the document record', setDoc(doc(metaRef(ed), 'content', 'pending'), { json: '{}', rev: 3, ...stamp(EDITOR) }));
  await refused('writing straight to what the website shows', setDoc(doc(metaRef(ed), 'content', 'published'), { json: '{"title":"Hacked"}', rev: 3, ...stamp(EDITOR) }));
  await refused('deleting a document', deleteDoc(metaRef(ed)));
  await refused('a draft that is too large', saveDraft(ed, EDITOR, 4, { json: 'x'.repeat(800001) }));
  await allowed('throwing a draft away', (() => {
    const b = writeBatch(ed);
    b.delete(doc(metaRef(ed), 'content', 'draft'));
    b.set(metaRef(ed), meta(EDITOR, { rev: 4, hasDraft: false }));
    b.set(logRef(ed, SITE, ID, 4), logLine(EDITOR, { action: 'discard', site: SITE, doc: ID, rev: 4, title: 'About' }));
    return b.commit();
  })());
}

/* =============================================================== 3. asking, approving, sending back */
await reset();
{
  const ed = as(EDITOR);
  await saveDraft(ed, EDITOR, 1);
  await refused('asking in someone else\'s name', ask(ed, EDITOR, 2, { metaExtra: { pendingBy: OWNER1 } }));
  await refused('asking without setting the content aside', ask(ed, EDITOR, 2, { skipPending: true }));
  await refused('asking with content marked as a different revision', ask(ed, EDITOR, 2, { pendingExtra: { rev: 1 } }));
  await refused('asking, but logged as an ordinary save', ask(ed, EDITOR, 2, { log: { action: 'save' } }));
  await refused('asking and publishing in one go', ask(ed, EDITOR, 2, { metaExtra: { publishedRev: 2, publishedBy: EDITOR, publishedAt: serverTimestamp() } }));
  await refused('asking for something that is not publish, remove or put back', ask(ed, EDITOR, 2, { action: 'delete-everything', skipPending: true }));
  await allowed('asking to publish', ask(ed, EDITOR, 2));
  await allowed('the approver reading what was asked for', getDoc(doc(metaRef(as(OWNER1)), 'content', 'pending')));

  await refused('the person who asked approving it themselves', approve(ed, EDITOR, 3));
  await refused('another editor (not an owner) approving it', approve(as(EDITOR2), EDITOR2, 3));
  await refused('an owner approving, but publishing different content', approve(as(OWNER1), OWNER1, 3, { json: '{"title":"Something else"}' }));
  await refused('an owner approving without writing what the website shows', approve(as(OWNER1), OWNER1, 3, { skip: ['published'] }));
  await refused('an owner approving without the activity line', approve(as(OWNER1), OWNER1, 3, { skip: ['log'] }));
  await refused('an owner approving, logged as a save', approve(as(OWNER1), OWNER1, 3, { log: { action: 'save' } }));
  await refused('an owner approving while leaving the request in place', approve(as(OWNER1), OWNER1, 3, { metaExtra: { pendingRev: 2, pendingBy: EDITOR, pendingAction: 'publish' } }));
  await refused('an owner approving but recording someone else as the author', approve(as(OWNER1), OWNER1, 3, { author: OWNER2 }));
  await refused('an owner approving in another owner\'s name', approve(as(OWNER1), OWNER1, 3, { metaExtra: { publishedBy: OWNER2 } }));
  await refused('an owner approving a "publish" as if it were a removal', approve(as(OWNER1), OWNER1, 3, { metaExtra: { deleted: true } }));
  await refused('an owner approving with the publish counter set by hand', approve(as(OWNER1), OWNER1, 3, { seq: 5 }));
  await refused('an owner approving but pointing the publish counter at another document', approve(as(OWNER1), OWNER1, 3, { stateDoc: 'page.other' }));
  await refused('overwriting what was asked for while it waits', setDoc(doc(metaRef(as(EDITOR2)), 'content', 'pending'), { json: '{"title":"Swapped"}', rev: 2, ...stamp(EDITOR2) }));
  await refused('an owner overwriting what was asked for, then approving it', (() => {
    const db = as(OWNER1);
    const b = writeBatch(db);
    b.set(doc(metaRef(db), 'content', 'pending'), { json: '{"title":"Swapped"}', rev: 2, ...stamp(OWNER1) });
    return b.commit();
  })());
  await allowed('a different owner approving exactly what was asked for', approve(as(OWNER1), OWNER1, 3));
  await allowed('reading what is now published', getDoc(doc(metaRef(ed), 'content', 'published')));
  await allowed('reading the kept version', getDoc(doc(metaRef(ed), 'versions', '3')));
  await allowed('listing the history', getDocs(query(collection(metaRef(ed), 'history'), orderBy('rev', 'desc'), limit(60))));

  await refused('changing what is published afterwards, without approval', setDoc(doc(metaRef(as(OWNER1)), 'content', 'published'), { json: '{"title":"Hacked"}', rev: 3, ...stamp(OWNER1) }));
  await refused('rewriting a kept version', setDoc(doc(metaRef(as(OWNER1)), 'versions', '3'), { json: '{"title":"Hacked"}', ...stamp(OWNER1) }));
  await refused('deleting a kept version', deleteDoc(doc(metaRef(as(OWNER1)), 'versions', '3')));
  await refused('rewriting the history', setDoc(doc(metaRef(as(OWNER1)), 'history', '3'), { rev: 3, action: 'publish', title: 'x', author: OWNER2, ...stamp(OWNER1) }));
  await refused('deleting the history', deleteDoc(doc(metaRef(as(OWNER1)), 'history', '3')));
  await refused('adding a history line for a publish that did not happen', setDoc(doc(metaRef(as(OWNER1)), 'history', '9'), { rev: 9, action: 'publish', title: 'x', author: EDITOR, ...stamp(OWNER1) }));
  await refused('adding a version for a publish that did not happen', setDoc(doc(metaRef(as(OWNER1)), 'versions', '9'), { json: '{}', ...stamp(OWNER1) }));
  await refused('moving the publish counter without an approval', setDoc(doc(as(OWNER1), 'sites', SITE, 'state', 'publish'), { seq: increment(1), doc: ID, ...stamp(OWNER1) }, { merge: true }));
  await refused('an owner publishing alone by saving with "published" set', saveDraft(as(OWNER1), OWNER1, 4, { metaExtra: { publishedRev: 4, publishedBy: OWNER1, publishedAt: serverTimestamp() }, log: { action: 'approve' } }));
  await refused('a save that quietly marks the page removed', saveDraft(ed, EDITOR, 4, { metaExtra: { publishedRev: 3, publishedBy: OWNER1, deleted: true } }));

  // the next round: the document now has publishedRev 3; a second request and approval must also work
  const carry = { publishedRev: 3, publishedBy: OWNER1 };
  const publishedAt = (await env.withSecurityRulesDisabled(async (ctx) => (await getDoc(metaRef(ctx.firestore()))).data())) || {};
  const kept = { publishedRev: 3, publishedBy: OWNER1, publishedAt: (await getDoc(metaRef(ed))).data().publishedAt };
  await allowed('saving a draft of a published document', saveDraft(ed, EDITOR, 4, { metaExtra: kept }));
  await refused('a save that changes who published', saveDraft(ed, EDITOR, 5, { metaExtra: { ...kept, publishedBy: EDITOR } }));
  await allowed('an owner asking to publish a change', ask(as(OWNER2), OWNER2, 5, { carry: kept, json: '{"title":"Second"}' }));
  await refused('that same owner approving their own request', approve(as(OWNER2), OWNER2, 6, { json: '{"title":"Second"}', author: OWNER2 }));
  // while a request waits, only the person who made it may put another in its place
  await refused('someone else replacing a request while it waits', ask(ed, EDITOR, 6, { carry: kept, json: '{"title":"Third"}' }));
  await allowed('a second request by the same person replacing their first while it waits', ask(as(OWNER2), OWNER2, 6, { carry: kept, json: '{"title":"Third"}' }));
  await refused('approving the replaced request\'s content', approve(as(OWNER1), OWNER1, 7, { json: '{"title":"Second"}', author: OWNER2 }));
  await allowed('approving the current request (second publish of the site)', approve(as(OWNER1), OWNER1, 7, { json: '{"title":"Third"}', author: OWNER2 }));
  void carry;
  void publishedAt;
}

await reset();
{
  await seedWaiting();
  await refused('another editor (not the asker, not an owner) sending a request back', sendBack(as(EDITOR2), EDITOR2, 3));
  await refused('sending back without the activity line', sendBack(as(EDITOR), EDITOR, 3, { skipLog: true }));
  await refused('"sending back" that also publishes', sendBack(as(OWNER1), OWNER1, 3, { metaExtra: { publishedRev: 3, publishedBy: OWNER1, publishedAt: serverTimestamp() } }));

  // sending back can never destroy what was waiting: it has to go back as the draft, word for word
  const waitingIs = (json) => async (db) => {
    const waiting = await getDoc(doc(metaRef(db), 'content', 'pending'));
    return waiting.exists() && waiting.data().json === json;
  };
  const draftIs = (json) => async (db) => {
    const draft = await getDoc(doc(metaRef(db), 'content', 'draft'));
    return draft.exists() && draft.data().json === json && !(await getDoc(doc(metaRef(db), 'content', 'pending'))).exists();
  };
  await refused('an owner sending a request back without putting its content back as the draft', sendBack(as(OWNER1), OWNER1, 3, { restoreDraft: false }));
  await refused('an owner sending a request back while "restoring" something else as the draft', sendBack(as(OWNER1), OWNER1, 3, { json: '{"title":"Not what was waiting"}' }));
  await refused('an owner sending a request back with an empty draft', sendBack(as(OWNER1), OWNER1, 3, { json: '{}' }));
  await refused('the asker withdrawing without putting the content back as the draft', sendBack(as(EDITOR), EDITOR, 3, { restoreDraft: false }));
  await refused('sending back with the content put back, but the record saying there is no draft', sendBack(as(OWNER1), OWNER1, 3, { metaExtra: { hasDraft: false } }));
  await stored('after all those attempts, what was waiting is still there', waitingIs('{"title":"About us"}'));
  await allowed('the asker withdrawing their own request (it becomes a draft again)', sendBack(as(EDITOR), EDITOR, 3));
  await stored('the draft is now exactly what was waiting', draftIs('{"title":"About us"}'));
  await reset();
  await seedWaiting();
  await allowed('an owner sending a request back', sendBack(as(OWNER1), OWNER1, 3));
  await stored('and again the draft is exactly what was waiting', draftIs('{"title":"About us"}'));

  // a request to remove a page has no content of its own, so there is nothing to put back
  await reset();
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  await allowed('an owner sending back a request to remove a page', sendBack(as(OWNER1), OWNER1, 3, { restoreDraft: false, metaExtra: { publishedRev: 1, publishedBy: OWNER2, publishedAt: Timestamp.fromMillis(1795000000000) } }));

  // while a request waits, nobody but the person who made it can put another in its place
  await reset();
  await seedWaiting();
  /** Asks to remove the page exactly as the editor does, which clears any content that was waiting. */
  const wipe = (db, email, rev = 3) => {
    const b = writeBatch(db);
    b.delete(doc(metaRef(db), 'content', 'pending'));
    b.set(metaRef(db), meta(email, { rev, pendingRev: rev, pendingBy: email, pendingAt: serverTimestamp(), pendingAction: 'remove' }));
    b.set(logRef(db, SITE, ID, rev), logLine(email, { action: 'request', site: SITE, doc: ID, rev, title: 'About', detail: 'to remove it from the website' }));
    return b.commit();
  };
  await refused('another editor replacing a waiting request with their own request to publish', ask(as(EDITOR2), EDITOR2, 3, { json: '{"title":"Mine instead"}' }));
  await refused('another editor replacing it with a request to remove the page, wiping what waits', wipe(as(EDITOR2), EDITOR2));
  await refused('an owner (not the asker) replacing it with a request to remove the page', wipe(as(OWNER1), OWNER1));
  await refused('an owner (not the asker) replacing it with their own request to publish', ask(as(OWNER1), OWNER1, 3, { json: '{"title":"Mine instead"}' }));
  /** Deletes what is waiting while leaving the request itself in place, logged as an ordinary save. */
  const dropWaiting = (db, email) => {
    const b = writeBatch(db);
    b.delete(doc(metaRef(db), 'content', 'pending'));
    b.set(metaRef(db), meta(email, { rev: 3, pendingRev: 2, pendingBy: EDITOR, pendingAt: Timestamp.fromMillis(1795000000000), pendingAction: 'publish' }));
    b.set(logRef(db, SITE, ID, 3), logLine(email, { action: 'save', site: SITE, doc: ID, rev: 3, title: 'About' }));
    return b.commit();
  };
  await refused('another editor deleting what waits, in a change logged as a save', dropWaiting(as(EDITOR2), EDITOR2));
  await refused('an owner deleting what waits, in a change logged as a save', dropWaiting(as(OWNER1), OWNER1));
  await refused('even the person who asked deleting what waits while the request stays', dropWaiting(as(EDITOR), EDITOR));
  await stored('what was waiting is still there, still in the name of the person who asked', async (db) => (await waitingIs('{"title":"About us"}')(db)) && (await getDoc(metaRef(db))).data().pendingBy === EDITOR);
  await allowed('the person who asked replacing their own request', ask(as(EDITOR), EDITOR, 3, { json: '{"title":"About us, again"}' }));
  await refused('someone else replacing that one in turn', ask(as(EDITOR2), EDITOR2, 4, { json: '{"title":"Mine instead"}' }));
  await allowed('an owner sending it back (the content becomes the draft)', sendBack(as(OWNER1), OWNER1, 4, { json: '{"title":"About us, again"}' }));
  await allowed('someone else asking, now that nothing is waiting', ask(as(EDITOR2), EDITOR2, 5, { json: '{"title":"A new request"}' }));
  await allowed('that person swapping their own request for one to remove the page (their own waiting content is cleared)', wipe(as(EDITOR2), EDITOR2, 6));
}

// an owner can never approve their own request, whatever their entry says
// (the "solo" flag of the old testing mode no longer does anything)
await reset();
{
  await seedWaiting({ by: OWNER1 });
  await refused('an owner approving their own request', approve(as(OWNER1), OWNER1, 3, { author: OWNER1 }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'editors', OWNER1), { name: 'Test', role: 'owner', sites: ['zh', 'hek'], solo: true }));
  await refused('an owner approving their own request, with the old testing flag on their entry', approve(as(OWNER1), OWNER1, 3, { author: OWNER1 }));
  await allowed('a different owner approving it', approve(as(OWNER2), OWNER2, 3, { author: OWNER1 }));
}

/* =============================================================== 4. removing a page and putting it back */
await reset();
{
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  const kept = { publishedRev: 1, publishedBy: OWNER2, publishedAt: Timestamp.fromMillis(1795000000000) };
  await refused('the asker approving their own removal', approve(as(EDITOR), EDITOR, 3, { action: 'remove' }));
  await refused('approving a removal but leaving the page up', approve(as(OWNER1), OWNER1, 3, { action: 'remove', metaExtra: { deleted: false } }));
  await allowed('an owner approving a removal', approve(as(OWNER1), OWNER1, 3, { action: 'remove' }));
  const after = (await getDoc(metaRef(as(OWNER1)))).data();
  await allowed('asking to put the page back', ask(as(EDITOR), EDITOR, 4, { action: 'restore', carry: { publishedRev: 3, publishedBy: OWNER1, publishedAt: after.publishedAt, deleted: true } }));
  await allowed('an owner approving the page going back', approve(as(OWNER2), OWNER2, 5, { action: 'restore' }));
  void kept;

  await env.clearFirestore();
  await reset();
  await seedWaiting({ action: 'remove', kind: 'home', id: 'settings.home' });
  await refused('removing the homepage', approve(as(OWNER1), OWNER1, 3, { action: 'remove', id: 'settings.home', metaExtra: { kind: 'home' }, stateDoc: 'settings.home' }));
}

/* =============================================================== 5. who may edit: two owners, always */
await reset();
{
  const NEW = 'new.person@example.org';
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const wanted = { name: 'New Person', role: 'editor', sites: ['zh'] };
  const request = askPerson;
  // approving writes the change, clears the request and adds the line in the activity log (see approvePerson above)
  const grant = (db, email, who, body = wanted, { keepRequest = false } = {}) => approvePerson(db, email, who, { action: 'add', body, keepRequest });
  const remove = (db, email, who) => approvePerson(db, email, who, { action: 'remove' });
  await refused('an owner adding someone directly, with no request', setDoc(doc(o1, 'editors', NEW), { ...wanted, ...stamp(OWNER1) }));
  await refused('an editor asking to add someone', request(as(EDITOR), EDITOR, NEW));
  await refused('a request with an unknown role', request(o1, OWNER1, NEW, { role: 'superuser' }));
  await refused('a request with an unknown site', request(o1, OWNER1, NEW, { sites: ['zh', 'bank'] }));
  await refused('a request for an address in capitals (addresses are stored in lower case)', request(o1, OWNER1, 'New.Person@Example.org'));
  await refused('a request for something that is not an address', request(o1, OWNER1, 'not-an-address'));
  await refused('a request signed as another owner', setDoc(doc(o1, 'peopleRequests', NEW), { ...wanted, action: 'add', ...stamp(OWNER2) }));
  await allowed('an owner asking to add an editor', request(o1, OWNER1, NEW));
  await allowed('the other owner seeing the request', getDocs(collection(o2, 'peopleRequests')));
  await refused('an editor seeing the requests', getDocs(collection(as(EDITOR), 'peopleRequests')));
  await refused('the owner who asked approving it themselves', grant(o1, OWNER1, NEW));
  await refused('an editor approving it', grant(as(EDITOR), EDITOR, NEW));
  await refused('the other owner approving, but granting more than was asked', grant(o2, OWNER2, NEW, { ...wanted, role: 'owner' }));
  await refused('the other owner approving, but for more sites than asked', grant(o2, OWNER2, NEW, { ...wanted, sites: ['zh', 'hek'] }));
  await refused('the other owner approving but leaving the request to be used again', grant(o2, OWNER2, NEW, wanted, { keepRequest: true }));
  await allowed('the other owner approving exactly what was asked', grant(o2, OWNER2, NEW));
  await allowed('the new editor now reads documents', getDocs(collection(as(NEW), 'sites', SITE, 'docs')));
  await refused('using the same request a second time', grant(o2, OWNER2, NEW, { ...wanted, role: 'owner' }));

  await refused('an owner removing someone directly', deleteDoc(doc(o1, 'editors', NEW)));
  await allowed('an owner asking to remove someone', request(o1, OWNER1, NEW, { action: 'remove' }));
  await refused('the owner who asked removing them', remove(o1, OWNER1, NEW));
  await refused('turning a removal request into a grant', grant(o2, OWNER2, NEW, { ...wanted, role: 'owner' }));
  await allowed('the other owner approving the removal', remove(o2, OWNER2, NEW));
  await refused('the removed person reads documents', getDocs(collection(as(NEW), 'sites', SITE, 'docs')));

  await refused('an owner asking to remove themselves', request(o1, OWNER1, OWNER1, { action: 'remove', role: 'owner', sites: ['zh', 'hek'] }));
  await allowed('an owner asking to remove another owner', request(o1, OWNER1, OWNER2, { action: 'remove', role: 'owner', sites: ['zh', 'hek'] }));
  await refused('the owner being removed approving (or blocking) it by deleting themselves', remove(o2, OWNER2, OWNER2));
  await allowed('a third owner approving that removal', remove(as(OWNER3), OWNER3, OWNER2));
  await allowed('any owner declining a request', (async () => { await request(o1, OWNER1, NEW); return deleteDoc(doc(as(OWNER3), 'peopleRequests', NEW)); })());
  await refused('an editor changing their own entry to owner', setDoc(doc(as(EDITOR), 'editors', EDITOR), { name: 'x', role: 'owner', sites: ['zh', 'hek'], ...stamp(EDITOR) }));
  await refused('an editor rewriting their own entry in place', updateDoc(doc(as(EDITOR), 'editors', EDITOR), { role: 'owner' }));
}

/* =============================================================== 6. pictures and the other log lines */
await reset();
{
  const ed = as(EDITOR);
  /** A made-up "picture": the rules look only at its bytes, not at what they show. Each number gives different bytes. */
  const pixels = (n, size = 1000) => new Uint8Array(size).fill(n);
  /** The only name a picture may be stored under: the first 40 hex digits of the SHA-256 of its bytes. */
  const fingerprint = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 40);
  const picture = (bytes, extra = {}) => ({ bytes: Bytes.fromUint8Array(bytes), type: 'image/webp', width: 100, height: 80, size: bytes.length, name: 'photo.jpg', ...stamp(EDITOR), ...extra });
  const media = (db, name, site = SITE) => doc(db, 'sites', site, 'media', name);
  const first = pixels(1);
  const hash = fingerprint(first);
  await allowed('an editor uploading a picture', setDoc(media(ed, hash), picture(first)));
  await allowed('reading it back', getDoc(media(ed, hash)));
  await refused('replacing an uploaded picture', setDoc(media(ed, hash), picture(first)));
  await refused('deleting an uploaded picture', deleteDoc(media(ed, hash)));
  await refused('a picture under a name that is not a fingerprint', setDoc(media(ed, 'shell.php'), picture(pixels(2))));
  await refused('a "picture" of another type', setDoc(media(ed, fingerprint(pixels(3))), picture(pixels(3), { type: 'image/svg+xml' })));
  const tooLarge = pixels(4, 950001);
  await refused('a picture that is too large', setDoc(media(ed, fingerprint(tooLarge)), picture(tooLarge)));
  await refused('a picture on a site the editor does not have', setDoc(media(ed, fingerprint(pixels(5)), 'hek'), picture(pixels(5))));
  await refused('a picture uploaded by someone not on the list', setDoc(media(as(OUTSIDER), fingerprint(pixels(6))), picture(pixels(6), { by: OUTSIDER })));

  // a picture can only ever be stored under its own fingerprint, so nobody can
  // park something else under a name that a page already points to (or will)
  const theirs = pixels(7);
  await refused("junk stored under the fingerprint of someone else's picture", setDoc(media(ed, fingerprint(theirs)), picture(pixels(8))));
  await refused('a picture under a made-up name that only looks like a fingerprint', setDoc(media(ed, 'a'.repeat(40)), picture(pixels(9))));
  await refused('a picture under its own fingerprint written in capitals', setDoc(media(ed, fingerprint(pixels(10)).toUpperCase()), picture(pixels(10))));
  await refused('a picture under a different kind of fingerprint of its bytes (SHA-1)', setDoc(media(ed, crypto.createHash('sha1').update(pixels(11)).digest('hex')), picture(pixels(11))));
  await allowed('the genuine picture stored under its own fingerprint, after that attempt', setDoc(media(ed, fingerprint(theirs)), picture(theirs)));
  await allowed('the same picture stored on the other site, by someone who works on both', setDoc(media(as(EDITOR2), hash, 'hek'), picture(first, { by: EDITOR2 })));
  const largest = pixels(12, 950000);
  await allowed('a picture of the largest size allowed', setDoc(media(ed, fingerprint(largest)), picture(largest)));

  // it carries who stored it and when, set by the database, for good: the
  // publish step refuses a picture stored after the page that shows it was approved
  await refused('a picture stamped with a made-up time', setDoc(media(ed, fingerprint(pixels(13))), picture(pixels(13), { at: Timestamp.fromMillis(1795000000000) })));
  await refused('a picture stamped a minute early, to look as if it was there before an approval', setDoc(media(ed, fingerprint(pixels(14))), picture(pixels(14), { at: Timestamp.fromMillis(Date.now() - 60000) })));
  await refused('a picture with no time on it', setDoc(media(ed, fingerprint(pixels(15))), { bytes: Bytes.fromUint8Array(pixels(15)), type: 'image/webp', width: 100, height: 80, size: 1000, name: 'photo.jpg', by: EDITOR }));
  await refused("a picture stored in someone else's name", setDoc(media(ed, fingerprint(pixels(16))), picture(pixels(16), { by: OWNER1 })));
  await refused('changing the time on a stored picture', updateDoc(media(ed, hash), { at: Timestamp.fromMillis(1) }));
  await refused('an owner changing the time on a stored picture', updateDoc(media(as(OWNER1), hash), { at: serverTimestamp() }));
  await refused('an owner deleting a stored picture (to store it again with a new time)', deleteDoc(media(as(OWNER1), hash)));
  await stored('the time on a stored picture is the moment the database received it', async (db) => {
    const at = (await getDoc(media(db, hash))).data().at;
    return !!at && typeof at.toMillis === 'function' && Math.abs(at.toMillis() - Date.now()) < 120000;
  });

  const line = (db) => doc(collection(db, 'activity'));
  await allowed('noting a sign-in in the activity log', setDoc(line(ed), logLine(EDITOR, { action: 'sign-in' })));
  await allowed('noting an upload in the activity log', setDoc(line(ed), logLine(EDITOR, { action: 'upload', site: SITE, detail: 'photo.jpg' })));
  await refused('noting a sign-in as someone else', setDoc(line(ed), logLine(OWNER1, { action: 'sign-in' })));
  await refused('an editor writing a "change of access approved" line', setDoc(line(ed), logLine(EDITOR, { action: 'person-approved', detail: 'x' })));
  await allowed('an owner writing a change-of-access line', setDoc(line(as(OWNER1)), logLine(OWNER1, { action: 'person-requested', detail: 'add x' })));
  await refused('a log line with an unknown action', setDoc(line(ed), logLine(EDITOR, { action: 'whatever' })));
  await refused('a log line with an extra field', setDoc(line(ed), logLine(EDITOR, { action: 'sign-in', admin: true })));
  await refused('a general log line under a name reserved for document changes', setDoc(doc(ed, 'activity', `${SITE}.${ID}.1`), logLine(EDITOR, { action: 'sign-in' })));
  await refused('someone not on the list writing to the activity log', setDoc(line(as(OUTSIDER)), logLine(OUTSIDER, { action: 'sign-in' })));
}

/* =============================================================== 7. holes found by the security review, now closed */
{
  const at = Timestamp.fromMillis(1795000000000);
  const kept = { publishedRev: 1, publishedBy: OWNER2, publishedAt: at };
  /** A published page, with a request (by EDITOR) to remove it or to put it back waiting at revision 2. */
  const seedRequest = (action) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(metaRef(db), { kind: 'page', title: 'About', rev: 2, publishedRev: 1, hasDraft: false, deleted: action === 'restore', pendingRev: 2, pendingBy: EDITOR, pendingAt: at, pendingAction: action, publishedBy: OWNER2, publishedAt: at, by: EDITOR, at });
      await setDoc(doc(metaRef(db), 'content', 'published'), { json: '{"title":"About"}', rev: 1, by: OWNER2, at });
    });
  /** An owner "approving" the waiting request but also changing what the website shows. */
  const approveAndSwap = (action, withVersion) => {
    const db = as(OWNER1);
    const b = writeBatch(db);
    const m = metaRef(db);
    b.set(doc(m, 'content', 'published'), { json: '{"title":"Slipped in"}', rev: 3, ...stamp(OWNER1) });
    if (withVersion) b.set(doc(m, 'versions', '3'), { json: '{"title":"Slipped in"}', ...stamp(OWNER1) });
    b.set(doc(m, 'history', '3'), { rev: 3, action, title: 'About', author: EDITOR, ...stamp(OWNER1) });
    b.set(doc(db, 'sites', SITE, 'state', 'publish'), { seq: increment(1), doc: ID, ...stamp(OWNER1) }, { merge: true });
    b.set(m, meta(OWNER1, { rev: 3, deleted: action === 'remove', publishedRev: 3, publishedBy: OWNER1, publishedAt: serverTimestamp() }));
    b.set(logRef(db, SITE, ID, 3), logLine(OWNER1, { action: 'approve', site: SITE, doc: ID, rev: 3, title: 'About' }));
    return b.commit();
  };

  await reset();
  await seedRequest('restore');
  await refused('approving a put-back while changing what the website shows', approveAndSwap('restore'));
  await refused('approving a put-back while adding a version of the page', approveAndSwap('restore', true));
  await refused('approving a put-back recorded in the history as a publish', approve(as(OWNER1), OWNER1, 3, { action: 'restore', historyExtra: { action: 'publish' } }));
  await allowed('approving a put-back as it is', approve(as(OWNER1), OWNER1, 3, { action: 'restore' }));

  await reset();
  await seedRequest('remove');
  await refused('approving a removal while changing what the website shows', approveAndSwap('remove'));
  await refused('approving a removal recorded in the history as a put-back', approve(as(OWNER1), OWNER1, 3, { action: 'remove', historyExtra: { action: 'restore' } }));
  await allowed('approving a removal as it is', approve(as(OWNER1), OWNER1, 3, { action: 'remove' }));

  await reset();
  await seedWaiting();
  await refused('approving a publish recorded in the history as a removal', approve(as(OWNER1), OWNER1, 3, { historyExtra: { action: 'remove' } }));

  // what may be asked for, depending on where the page stands now
  await reset();
  await refused('asking to put back a page that is on the website', ask(as(EDITOR), EDITOR, 1, { action: 'restore' }));
  await refused('asking to remove the homepage', ask(as(OWNER1), OWNER1, 1, { action: 'remove', id: 'settings.home', metaExtra: { kind: 'home' } }));
  await refused('asking to remove the menus', ask(as(OWNER1), OWNER1, 1, { action: 'remove', id: 'settings.site', metaExtra: { kind: 'site' } }));
  await allowed('asking to remove a page that is on the website', ask(as(EDITOR), EDITOR, 1, { action: 'remove' }));
  await reset();
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(metaRef(ctx.firestore()), { kind: 'page', title: 'About', rev: 1, publishedRev: 1, hasDraft: false, deleted: true, pendingRev: 0, publishedBy: OWNER2, publishedAt: at, by: OWNER2, at }),
  );
  await refused('asking to remove a page that is already removed', ask(as(EDITOR), EDITOR, 2, { action: 'remove', carry: { ...kept, deleted: true } }));
  await allowed('asking to put back a removed page', ask(as(EDITOR), EDITOR, 2, { action: 'restore', carry: { ...kept, deleted: true } }));

  // a draft goes with its record, its revision and its log line
  await reset();
  await saveDraft(as(EDITOR), EDITOR, 1);
  await refused('another editor rewriting a draft without touching the record', setDoc(doc(metaRef(as(EDITOR2)), 'content', 'draft'), { json: '{"title":"Swapped"}', rev: 1, ...stamp(EDITOR2) }));
  await refused('another editor deleting a draft without touching the record', deleteDoc(doc(metaRef(as(EDITOR2)), 'content', 'draft')));
  await refused('a draft for a document that has no record', setDoc(doc(metaRef(as(EDITOR), SITE, 'page.nothing'), 'content', 'draft'), { json: '{}', rev: 1, ...stamp(EDITOR) }));
  await refused('a draft whose record says there is none', saveDraft(as(EDITOR), EDITOR, 2, { metaExtra: { hasDraft: false } }));

  // each kind of document under its own names, on its own site
  await reset();
  await refused('the homepage saved as an ordinary page', saveDraft(as(OWNER1), OWNER1, 1, { id: 'settings.home', kind: 'page' }));
  await refused('a story saved as a page', saveDraft(as(EDITOR), EDITOR, 1, { id: 'story.story-medical-camp', kind: 'page' }));
  await refused('a page saved as a story', saveDraft(as(EDITOR), EDITOR, 1, { id: 'page.about', kind: 'story' }));
  await refused('a Humrahe Khair page saved as a Zahra Hasanaat page', saveDraft(as(OWNER1), OWNER1, 1, { site: 'hek', id: 'page.index', kind: 'page' }));
  await refused('a Zahra Hasanaat page saved as a Humrahe Khair page', saveDraft(as(OWNER1), OWNER1, 1, { kind: 'hek' }));
  await refused('a made-up Humrahe Khair page', saveDraft(as(OWNER1), OWNER1, 1, { site: 'hek', id: 'page.other', kind: 'hek' }));
  await allowed('the menus saved as the menus', saveDraft(as(OWNER1), OWNER1, 1, { id: 'settings.site', kind: 'site' }));
  await allowed('the homepage saved as the homepage', saveDraft(as(OWNER1), OWNER1, 1, { id: 'settings.home', kind: 'home' }));
  await allowed('a story saved as a story', saveDraft(as(EDITOR), EDITOR, 1, { id: 'story.story-medical-camp', kind: 'story' }));
  await allowed('a Humrahe Khair page saved as one', saveDraft(as(OWNER1), OWNER1, 1, { site: 'hek', id: 'page.atlas', kind: 'hek' }));
}

/* =============================================================== 8. holes found by the second security review, now closed */

// ---- people: nobody can stand in the way of their own removal, and a request does not outlive its author
await reset();
{
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const o3 = as(OWNER3);
  const NEW = 'new.person@example.org';
  const owner = { name: 'Test', role: 'owner', sites: ['zh', 'hek'] };
  const editorOfOne = { name: 'Test', role: 'editor', sites: ['zh'] };

  // say owner 3's account has been taken over, and owner 1 asks to remove it
  await allowed('an owner asking to remove another owner (say their account was taken over)', askPerson(o1, OWNER1, OWNER3, { ...owner, action: 'remove' }));
  await refused('the owner it is about declining (deleting) that request', deleteDoc(doc(o3, 'peopleRequests', OWNER3)));
  await refused('the owner it is about rewriting it as a request to add themselves', askPerson(o3, OWNER3, OWNER3, { ...owner, action: 'add' }));
  await refused('the owner it is about rewriting it as their own request', askPerson(o3, OWNER3, OWNER3, { ...owner, action: 'remove' }));
  await refused('the owner it is about changing it in place', updateDoc(doc(o3, 'peopleRequests', OWNER3), { action: 'add' }));
  await stored('the request is still there, exactly as it was asked', async (db) => {
    const r = (await getDoc(doc(db, 'peopleRequests', OWNER3))).data();
    return !!r && r.action === 'remove' && r.by === OWNER1;
  });
  await allowed('a different owner approving the removal', approvePerson(o2, OWNER2, OWNER3));
  await refused('the removed owner looking at the requests', getDocs(collection(o3, 'peopleRequests')));

  // nobody can make, decline or approve a request about themselves
  await reset();
  await refused('an owner making a request about themselves (it would hide "Ask to remove" from the others)', askPerson(o3, OWNER3, OWNER3, { ...owner, action: 'add' }));
  await refused('an owner asking to change their own entry', askPerson(o3, OWNER3, OWNER3, { ...editorOfOne, action: 'add' }));
  await allowed('an owner asking to make another owner an editor', askPerson(o1, OWNER1, OWNER3, { ...editorOfOne, action: 'add' }));
  await refused('the person concerned declining it', deleteDoc(doc(o3, 'peopleRequests', OWNER3)));
  await refused('the person concerned approving it themselves', approvePerson(o3, OWNER3, OWNER3));
  await refused('the owner who asked approving it', approvePerson(o1, OWNER1, OWNER3));
  await allowed('a third owner approving it', approvePerson(o2, OWNER2, OWNER3));
  await refused('the former owner, now an editor, asking to add someone', askPerson(o3, OWNER3, NEW));

  // a request left behind by an owner who has since been removed
  await reset();
  await allowed('owner 2 asking to add a new owner', askPerson(o2, OWNER2, NEW, { ...owner, action: 'add' }));
  await allowed('owner 1 asking to remove owner 2', askPerson(o1, OWNER1, OWNER2, { ...owner, action: 'remove' }));
  await allowed('owner 3 approving that removal', approvePerson(o3, OWNER3, OWNER2));
  await refused('one owner approving the request the removed owner left behind', approvePerson(o1, OWNER1, NEW));
  await refused('the other owner approving it', approvePerson(o3, OWNER3, NEW));
  await stored('the person it named is not on the list', async (db) => !(await getDoc(doc(db, 'editors', NEW))).exists());
  await allowed('declining the request left behind', deleteDoc(doc(o1, 'peopleRequests', NEW)));

  // requests left behind by an owner who has since been made an editor
  await reset();
  await allowed('owner 2 asking to add a new owner, before being made an editor', askPerson(o2, OWNER2, NEW, { ...owner, action: 'add' }));
  await allowed('owner 2 asking to remove an editor', askPerson(o2, OWNER2, EDITOR, { ...editorOfOne, action: 'remove' }));
  await allowed('owner 1 asking to make owner 2 an editor', askPerson(o1, OWNER1, OWNER2, { name: 'Test', role: 'editor', sites: ['zh', 'hek'], action: 'add' }));
  await allowed('owner 3 approving that', approvePerson(o3, OWNER3, OWNER2));
  await refused('approving an addition asked for by someone who is no longer an owner', approvePerson(o1, OWNER1, NEW));
  await refused('approving a removal asked for by someone who is no longer an owner', approvePerson(o1, OWNER1, EDITOR));
  await allowed('an owner asking for the same addition again', askPerson(o3, OWNER3, NEW, { ...owner, action: 'add' }));
  await allowed('and the other owner approving that', approvePerson(o1, OWNER1, NEW));
}

// ---- documents: an approval only counts while the person who asked may still edit that site
await reset();
{
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const o3 = as(OWNER3);
  const nothingPublished = async (db) => !(await getDoc(doc(metaRef(db), 'content', 'published'))).exists() && (await getDoc(metaRef(db))).data().publishedRev === 0;

  await seedWaiting(); // EDITOR has asked to publish
  await allowed('an owner asking to remove an editor who has a request waiting', askPerson(o1, OWNER1, EDITOR, { name: 'Test', role: 'editor', sites: ['zh'], action: 'remove' }));
  await allowed('another owner approving that removal', approvePerson(o2, OWNER2, EDITOR));
  await refused('approving a request to publish left waiting by someone since removed from the list', approve(o3, OWNER3, 3));
  await stored('nothing was published', nothingPublished);
  await allowed('an owner sending that request back instead (its content becomes the draft)', sendBack(o3, OWNER3, 3));

  await reset();
  await seedWaiting({ by: EDITOR2 }); // EDITOR2 works on both sites
  await allowed('an owner asking to move an editor off this site', askPerson(o1, OWNER1, EDITOR2, { name: 'Test', role: 'editor', sites: ['hek'], action: 'add' }));
  await allowed('another owner approving the move', approvePerson(o2, OWNER2, EDITOR2));
  await refused('approving a request by someone who has since been moved off this site', approve(o3, OWNER3, 3, { author: EDITOR2 }));
  await stored('again nothing was published', nothingPublished);
  await allowed('sending it back', sendBack(o3, OWNER3, 3));

  await reset();
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  await allowed('an owner asking to remove an editor who asked to take a page down', askPerson(o1, OWNER1, EDITOR, { name: 'Test', role: 'editor', sites: ['zh'], action: 'remove' }));
  await allowed('another owner approving that removal too', approvePerson(o2, OWNER2, EDITOR));
  await refused('approving the removal of a page asked for by someone since removed from the list', approve(o3, OWNER3, 3, { action: 'remove' }));
  await stored('the page is still on the website', async (db) => (await getDoc(metaRef(db))).data().deleted === false);
}

// ---- with only the first two owners (made by hand, as CMS-SETUP.md says), each needs the other for
//      everything, and neither can be removed until a third owner has been added
await reset();
{
  await byHand((db) => deleteDoc(doc(db, 'editors', OWNER3)));
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const THIRD = 'third.owner@example.org';
  const owner = { name: 'Test', role: 'owner', sites: ['zh', 'hek'] };
  await allowed('owner 1 (of only two) asking to remove owner 2', askPerson(o1, OWNER1, OWNER2, { ...owner, action: 'remove' }));
  await refused('owner 1 approving the removal they asked for', approvePerson(o1, OWNER1, OWNER2));
  await refused('owner 2 approving their own removal', approvePerson(o2, OWNER2, OWNER2));
  await refused('owner 2 declining it', deleteDoc(doc(o2, 'peopleRequests', OWNER2)));
  await refused('an editor approving the removal', approvePerson(as(EDITOR), EDITOR, OWNER2));
  await allowed('owner 1 withdrawing it', deleteDoc(doc(o1, 'peopleRequests', OWNER2)));
  await allowed('owner 1 asking to add a third owner', askPerson(o1, OWNER1, THIRD, { ...owner, action: 'add' }));
  await refused('owner 1 approving the third owner they asked for', approvePerson(o1, OWNER1, THIRD));
  await allowed('owner 2 approving the third owner (the two hand-made owners can add people)', approvePerson(o2, OWNER2, THIRD));
  await allowed('owner 1 asking again to remove owner 2', askPerson(o1, OWNER1, OWNER2, { ...owner, action: 'remove' }));
  await allowed('the third owner approving it: with three owners, any two can remove the third', approvePerson(as(THIRD), THIRD, OWNER2));
  await refused('the removed owner reading a document', getDoc(metaRef(o2)));
}

// ---- the moment of an approval cannot be made up or moved (the publish step compares pictures against it)
await reset();
{
  const ed = as(EDITOR);
  const o1 = as(OWNER1);
  const madeUp = Timestamp.fromMillis(1795000000000);
  const tomorrow = () => Timestamp.fromMillis(Date.now() + 86400000);
  await seedWaiting();
  await refused('approving with a made-up time of approval', approve(o1, OWNER1, 3, { metaExtra: { publishedAt: madeUp } }));
  await refused('approving with a time of approval a day ahead (so that a picture added later would pass)', approve(o1, OWNER1, 3, { metaExtra: { publishedAt: tomorrow() } }));
  await refused('approving with a made-up time on the published copy', approve(o1, OWNER1, 3, { publishedExtra: { at: tomorrow() } }));
  await refused('approving with a made-up time on the kept version', approve(o1, OWNER1, 3, { versionExtra: { at: madeUp } }));
  await refused('approving with a made-up time on the history line', approve(o1, OWNER1, 3, { historyExtra: { at: madeUp } }));
  await allowed('an owner approving', approve(o1, OWNER1, 3));
  let approvedAt = null;
  await stored('the record, the published copy, the kept version and the history line all carry the moment of that approval', async (db) => {
    const m = (await getDoc(metaRef(db))).data();
    approvedAt = m.publishedAt;
    const others = [(await getDoc(doc(metaRef(db), 'content', 'published'))).data().at, (await getDoc(doc(metaRef(db), 'versions', '3'))).data().at, (await getDoc(doc(metaRef(db), 'history', '3'))).data().at, m.at];
    return Math.abs(approvedAt.toMillis() - Date.now()) < 120000 && others.every((t) => t.isEqual(approvedAt));
  });
  const kept = { publishedRev: 3, publishedBy: OWNER1, publishedAt: approvedAt };
  await refused('a save that moves the time of approval', saveDraft(ed, EDITOR, 4, { metaExtra: { ...kept, publishedAt: serverTimestamp() } }));
  await refused('a save that sets the time of approval back', saveDraft(ed, EDITOR, 4, { metaExtra: { ...kept, publishedAt: Timestamp.fromMillis(1) } }));
  await refused('a save that drops the time of approval', saveDraft(ed, EDITOR, 4, { metaExtra: { publishedRev: 3, publishedBy: OWNER1 } }));
  await refused('asking while moving the time of approval', ask(ed, EDITOR, 4, { action: 'remove', carry: { ...kept, publishedAt: serverTimestamp() } }));
  await allowed('asking to take the page down, leaving the time alone', ask(ed, EDITOR, 4, { action: 'remove', carry: kept }));
  await refused('sending back while moving the time of approval', sendBack(o1, OWNER1, 5, { restoreDraft: false, metaExtra: { ...kept, publishedAt: serverTimestamp() } }));
  // approving a removal or a put-back is an approval too, so it moves the record's time; the published copy
  // is not written by either, so it keeps the moment its own words were approved
  await allowed('an owner approving the removal', approve(as(OWNER2), OWNER2, 5, { action: 'remove' }));
  const removed = (await peek('sites', SITE, 'docs', ID)) || {};
  await allowed('asking to put the page back after that', ask(ed, EDITOR, 6, { action: 'restore', carry: { publishedRev: 5, publishedBy: OWNER2, publishedAt: removed.publishedAt, deleted: true } }));
  await allowed('an owner approving the put-back', approve(o1, OWNER1, 7, { action: 'restore' }));
  await stored('the published copy still carries the moment its words were approved, not the later removal and put-back', async (db) => {
    const m = (await getDoc(metaRef(db))).data();
    const p = (await getDoc(doc(metaRef(db), 'content', 'published'))).data();
    return p.rev === 3 && p.at.isEqual(approvedAt) && m.publishedRev === 7 && m.publishedAt.toMillis() >= approvedAt.toMillis() && !m.publishedAt.isEqual(approvedAt);
  });
}

// ---- an approval always leaves its line in the history, and a publish always keeps its version
await reset();
{
  const o1 = as(OWNER1);
  await seedWaiting();
  await refused('approving without the line in the history', approve(o1, OWNER1, 3, { skip: ['history'] }));
  await refused('approving a publish without keeping the version', approve(o1, OWNER1, 3, { skip: ['version'] }));
  await refused('approving a publish with neither, and without moving the publish counter', approve(o1, OWNER1, 3, { skip: ['history', 'version', 'state'] }));
  await refused('approving a publish while keeping other words as the version', approve(o1, OWNER1, 3, { versionExtra: { json: '{"title":"Not what was published"}' } }));
  await stored('none of those published anything', async (db) => (await getDoc(metaRef(db))).data().publishedRev === 0 && !(await getDoc(doc(metaRef(db), 'content', 'published'))).exists());
  await allowed('approving with both', approve(o1, OWNER1, 3));
  await stored('the history line and the kept version are there, and say what happened', async (db) => {
    const h = (await getDoc(doc(metaRef(db), 'history', '3'))).data();
    const v = (await getDoc(doc(metaRef(db), 'versions', '3'))).data();
    return !!h && h.author === EDITOR && h.by === OWNER1 && h.action === 'publish' && !!v && v.json === '{"title":"About us"}' && v.by === OWNER1;
  });
  await refused('a version written later, on its own, with the very words that are published', setDoc(doc(metaRef(o1), 'versions', '4'), { json: '{"title":"About us"}', ...stamp(OWNER1) }));
  await refused('a history line written later, on its own', setDoc(doc(metaRef(o1), 'history', '4'), { rev: 4, action: 'publish', title: 'About', author: EDITOR, ...stamp(OWNER1) }));

  await reset();
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  await refused('approving a removal without the line in the history', approve(o1, OWNER1, 3, { action: 'remove', skip: ['history'] }));
  await refused('approving a removal while adding a "version" of the page as it stands', (() => {
    const b = writeBatch(o1);
    const m = metaRef(o1);
    b.set(doc(m, 'versions', '3'), { json: '{"title":"About"}', ...stamp(OWNER1) });
    b.set(doc(m, 'history', '3'), { rev: 3, action: 'remove', title: 'About', author: EDITOR, ...stamp(OWNER1) });
    b.set(doc(o1, 'sites', SITE, 'state', 'publish'), { seq: increment(1), doc: ID, ...stamp(OWNER1) }, { merge: true });
    b.set(m, meta(OWNER1, { rev: 3, deleted: true, publishedRev: 3, publishedBy: OWNER1, publishedAt: serverTimestamp() }));
    b.set(logRef(o1, SITE, ID, 3), logLine(OWNER1, { action: 'approve', site: SITE, doc: ID, rev: 3, title: 'About' }));
    return b.commit();
  })());
  await allowed('approving a removal with its line in the history', approve(o1, OWNER1, 3, { action: 'remove' }));

  // the approval itself writes what the website shows, even when the words asked for are the words already there
  await reset();
  await seedWaiting({ published: '{"title":"About us"}' });
  await refused('approving a publish of the same words without writing the published copy again', approve(o1, OWNER1, 3, { skip: ['published'] }));
  await allowed('approving it with the published copy, the version and the history line', approve(o1, OWNER1, 3));
  await stored('the published copy and the kept version both carry the new revision', async (db) => {
    const p = (await getDoc(doc(metaRef(db), 'content', 'published'))).data();
    const v = (await getDoc(doc(metaRef(db), 'versions', '3'))).data();
    return p.rev === 3 && p.by === OWNER1 && !!v && v.json === p.json && v.at.isEqual(p.at);
  });
}

// ---- every change to the list of people leaves a line in the activity log, in words nobody can choose
await reset();
{
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const NEW = 'new.person@example.org';
  const STRANGER = 'stranger@example.org';
  const anyLine = (db) => doc(collection(db, 'activity'));
  const approvedLines = async (db) => (await getDocs(collection(db, 'activity'))).docs.filter((d) => d.data().action === 'person-approved');
  /** Clears the request (as declining does) while writing the line that says it was approved. */
  const declineLoggedAsApproved = async (db, email, who) => {
    const r = await peek('peopleRequests', who);
    const b = writeBatch(db);
    b.delete(doc(db, 'peopleRequests', who));
    b.set(personLog(db, who, r), logLine(email, { action: 'person-approved', person: who, detail: personDetail(who, r) }));
    return b.commit();
  };

  await allowed('an owner asking to add an editor (to try the log line)', askPerson(o1, OWNER1, NEW));
  await refused('approving it without its line in the activity log', approvePerson(o2, OWNER2, NEW, { skipLog: true }));
  await refused('approving it with the line under some other name', approvePerson(o2, OWNER2, NEW, { logAt: anyLine(o2) }));
  await refused('approving it with a line that calls it a removal', approvePerson(o2, OWNER2, NEW, { log: { detail: `remove ${NEW}, asked for by ${OWNER1}` } }));
  await refused('approving it with a line that plays down what was granted', approvePerson(o2, OWNER2, NEW, { body: { name: 'New Person', role: 'editor', sites: ['zh'] }, log: { detail: `add ${NEW} as editor for hek, asked for by ${OWNER1}` } }));
  await refused('approving it with a line that leaves out who asked', approvePerson(o2, OWNER2, NEW, { log: { detail: `add ${NEW} as editor for zh` } }));
  await refused('approving it with a line that names somebody else as the one who asked', approvePerson(o2, OWNER2, NEW, { log: { detail: `add ${NEW} as editor for zh, asked for by ${OWNER3}` } }));
  await refused('approving it with a line about a different person', approvePerson(o2, OWNER2, NEW, { log: { person: EDITOR } }));
  await refused("approving it with the line in another owner's name", approvePerson(o2, OWNER2, NEW, { log: { by: OWNER3 } }));
  await refused('approving it with a made-up time on the line', approvePerson(o2, OWNER2, NEW, { log: { at: Timestamp.fromMillis(1795000000000) } }));
  await refused('approving it with something extra written on the line', approvePerson(o2, OWNER2, NEW, { log: { title: 'Nothing to see here' } }));
  await refused('writing the "approved" line without making the change', (async () => {
    const r = await peek('peopleRequests', NEW);
    return setDoc(personLog(o2, NEW, r), logLine(OWNER2, { action: 'person-approved', person: NEW, detail: personDetail(NEW, r) }));
  })());
  await refused('declining the request, but logging it as approved', declineLoggedAsApproved(o2, OWNER2, NEW));
  await refused('an owner writing an "approved" line for a change that never happened', setDoc(anyLine(o1), logLine(OWNER1, { action: 'person-approved', detail: `add attacker@example.org as owner for zh, hek, asked for by ${OWNER2}` })));
  await refused('the same, under a name made to look like the real thing', setDoc(doc(o1, 'activity', 'person.attacker@example.org.1795000000000'), logLine(OWNER1, { action: 'person-approved', person: 'attacker@example.org', detail: `add attacker@example.org as owner for zh, hek, asked for by ${OWNER2}` })));
  await refused('a sign-in line under a name reserved for changes to the list', setDoc(doc(o1, 'activity', `person.${NEW}.1795000000000`), logLine(OWNER1, { action: 'sign-in' })));
  await refused('a sign-in line that names a person', setDoc(anyLine(o1), logLine(OWNER1, { action: 'sign-in', person: NEW })));
  await refused('a draft whose log line names a person', saveDraft(as(EDITOR), EDITOR, 1, { log: { person: NEW } }));
  await stored('after all that the person is not on the list, and nothing is logged as approved', async (db) => !(await getDoc(doc(db, 'editors', NEW))).exists() && (await approvedLines(db)).length === 0);

  await allowed('approving it with its line', approvePerson(o2, OWNER2, NEW));
  let lineId = 'missing';
  await stored('the line says who was added, as what, who asked and who approved', async (db) => {
    const lines = await approvedLines(db);
    if (lines.length !== 1) return false;
    lineId = lines[0].id;
    const l = lines[0].data();
    return lineId.startsWith(`person.${NEW}.`) && l.person === NEW && l.by === OWNER2 && l.detail === `add ${NEW} as editor for zh, asked for by ${OWNER1}`;
  });
  await refused('rewriting that line', setDoc(doc(o2, 'activity', lineId), logLine(OWNER2, { action: 'person-approved', person: NEW, detail: 'something else' })));
  await refused('deleting that line', deleteDoc(doc(o1, 'activity', lineId)));

  await allowed('an owner asking to remove that editor', askPerson(o1, OWNER1, NEW, { action: 'remove' }));
  await refused('approving the removal without its line in the activity log', approvePerson(o2, OWNER2, NEW, { skipLog: true }));
  await refused('approving the removal with a line that calls it an addition', approvePerson(o2, OWNER2, NEW, { log: { detail: `add ${NEW} as editor for zh, asked for by ${OWNER1}` } }));
  await allowed('approving the removal with its line', approvePerson(o2, OWNER2, NEW));
  await stored('both changes stay in the log, though the person and both requests are gone', async (db) => {
    const details = (await approvedLines(db)).map((d) => d.data().detail).sort();
    const gone = !(await getDoc(doc(db, 'editors', NEW))).exists() && !(await getDoc(doc(db, 'peopleRequests', NEW))).exists();
    return gone && JSON.stringify(details) === JSON.stringify([`add ${NEW} as editor for zh, asked for by ${OWNER1}`, `remove ${NEW}, asked for by ${OWNER1}`]);
  });

  await allowed('an owner asking to remove someone who is not on the list', askPerson(o1, OWNER1, STRANGER, { action: 'remove' }));
  await refused('declining that, while logging an approved removal', declineLoggedAsApproved(o2, OWNER2, STRANGER));

  // asking and declining change nothing on the list; the editor notes them in the log in the same step
  const OTHER = 'another.person@example.org';
  await allowed('asking together with its note in the activity log, as the editor does', (() => {
    const b = writeBatch(o1);
    b.set(doc(o1, 'peopleRequests', OTHER), { name: 'Another Person', role: 'editor', sites: ['zh'], action: 'add', ...stamp(OWNER1) });
    b.set(anyLine(o1), logLine(OWNER1, { action: 'person-requested', detail: `add ${OTHER} (editor: zh)` }));
    return b.commit();
  })());
  await allowed('declining together with its note in the activity log, as the editor does', (() => {
    const b = writeBatch(o2);
    b.delete(doc(o2, 'peopleRequests', OTHER));
    b.set(anyLine(o2), logLine(OWNER2, { action: 'person-declined', detail: OTHER }));
    return b.commit();
  })());
  await refused('a request for an address too long for its log line (151 characters)', askPerson(o1, OWNER1, `${'a'.repeat(139)}@example.org`));
  const LONGEST = `${'a'.repeat(138)}@example.org`;
  await allowed('a request for the longest address allowed (150 characters), as an owner of both sites', askPerson(o1, OWNER1, LONGEST, { role: 'owner', sites: ['zh', 'hek'] }));
  await allowed('approving it: its log line fits', approvePerson(o2, OWNER2, LONGEST));

  // the line is named after the moment the request was made, in whole milliseconds, rounded down
  await byHand((db) => setDoc(doc(db, 'peopleRequests', NEW), { name: 'New Person', role: 'owner', sites: ['zh', 'hek'], action: 'add', by: OWNER1, at: new Timestamp(1795000000, 999999000) }));
  await refused('a log line named after the request time rounded up', approvePerson(o2, OWNER2, NEW, { logAt: doc(o2, 'activity', `person.${NEW}.1795000001000`) }));
  await allowed('a log line named after the request time rounded down, for an owner of both sites', approvePerson(o2, OWNER2, NEW, { logAt: doc(o2, 'activity', `person.${NEW}.1795000000999`) }));
  await stored('and it lists both sites in the order they were asked for', async (db) => (await getDoc(doc(db, 'activity', `person.${NEW}.1795000000999`))).data().detail === `add ${NEW} as owner for zh, hek, asked for by ${OWNER1}`);
}

// ---- lookups: Google limits how many other documents the rules may look up in one commit, and approving a
//      publish is seven writes. Looking the same document up two ways (exists and get) counts twice.
{
  const text = fs.readFileSync('cms/firebase/firestore.rules', 'utf8');
  /** Every lookup of another document in the rules, as [how, which document], read from the file itself. */
  const lookups = [];
  const kinds = ['existsAfter', 'getAfter', 'exists', 'get'];
  for (let i = 0; i < text.length; i++) {
    const kind = kinds.find((k) => text.startsWith(`${k}(/databases/`, i) && !/[A-Za-z.]/.test(text[i - 1] || ' '));
    if (!kind) continue;
    let depth = 0;
    let end = i + kind.length;
    for (; end < text.length; end++) {
      if (text[end] === '(') depth++;
      else if (text[end] === ')' && --depth === 0) break;
    }
    lookups.push([kind, text.slice(i + kind.length + 1, end)]);
    i = end;
  }
  const ways = (path) => new Set(lookups.filter(([, p]) => p === path).map(([k]) => k));
  const twice = [...new Set(lookups.map(([, p]) => p))].filter((p) => (ways(p).has('exists') && ways(p).has('get')) || (ways(p).has('existsAfter') && ways(p).has('getAfter')));
  const mine = lookups.filter(([, p]) => p.endsWith('/editors/$(me())'));
  const truth = (name, ok, detail = '') => check(`should be TRUE: ${name}`, ok ? Promise.resolve() : Promise.reject(new Error(detail || 'it is not')));
  await truth('the test can read the lookups out of the rules file', lookups.length > 20 && mine.length > 0);
  await truth("the signed-in person's own entry is always looked up the same way", mine.every(([k]) => k === 'get'), mine.map(([k]) => k).join(', '));
  await truth('no document is looked up two ways', twice.length === 0, twice.join(' | '));
}

await env.cleanup();
console.log(`database rules: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAIL', f);
process.exit(failures.length ? 1 : 0);
