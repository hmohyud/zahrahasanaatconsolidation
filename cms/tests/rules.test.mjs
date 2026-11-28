/**
 * Runs the database rules for real, in Google's Firestore emulator, and checks
 * both halves of what they promise:
 *   - everything the editor legitimately does is ALLOWED, and
 *   - every way round the safeguards that we could think of is REFUSED.
 *
 * Run:  npm run cms:test:rules      (needs Java; see CMS-SETUP.md)
 */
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

function approve(db, email, rev, { site = SITE, id = ID, action = 'publish', json = '{"title":"About us"}', author = EDITOR, metaExtra = {}, log = {}, seq = increment(1), skip = [], historyExtra = {}, stateDoc = ID } = {}) {
  const b = writeBatch(db);
  const m = metaRef(db, site, id);
  if (action === 'publish' && !skip.includes('published')) b.set(doc(m, 'content', 'published'), { json, rev, ...stamp(email) });
  if (action === 'publish' && !skip.includes('version')) b.set(doc(m, 'versions', String(rev)), { json, ...stamp(email) });
  if (!skip.includes('history')) b.set(doc(m, 'history', String(rev)), { rev, action, title: 'About', author, ...stamp(email), ...historyExtra });
  if (!skip.includes('pending')) b.delete(doc(m, 'content', 'pending'));
  if (!skip.includes('state')) b.set(doc(db, 'sites', site, 'state', 'publish'), { seq, doc: stateDoc, ...stamp(email) }, { merge: true });
  b.set(m, meta(email, { rev, hasDraft: false, deleted: action === 'remove', publishedRev: rev, publishedBy: email, publishedAt: serverTimestamp(), ...metaExtra }));
  if (!skip.includes('log')) b.set(logRef(db, site, id, rev), logLine(email, { action: 'approve', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

function sendBack(db, email, rev, { site = SITE, id = ID, json = '{"title":"About us"}', metaExtra = {}, restoreDraft = true, log = {} } = {}) {
  const b = writeBatch(db);
  const m = metaRef(db, site, id);
  if (restoreDraft) b.set(doc(m, 'content', 'draft'), { json, rev, ...stamp(email) });
  b.delete(doc(m, 'content', 'pending'));
  b.set(m, meta(email, { rev, hasDraft: restoreDraft, ...metaExtra }));
  b.set(logRef(db, site, id, rev), logLine(email, { action: 'send-back', site, doc: id, rev, title: 'About', ...log }));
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
  await allowed('anyone signed in with Google may see whether they themselves are listed', getDoc(doc(as(OUTSIDER, { code: null }), 'editors', OUTSIDER)));
  await refused('…but not whether someone else is', getDoc(doc(as(OUTSIDER), 'editors', OWNER1)));
  await allowed('a listed editor without the second step may still see their own entry', getDoc(doc(as(EDITOR, { code: null }), 'editors', EDITOR)));
  await refused('a listed editor WITHOUT the authenticator code reads a document', someDoc(as(EDITOR, { code: null })));
  await refused('a listed editor WITHOUT the authenticator code saves a draft', saveDraft(as(EDITOR, { code: null }), EDITOR, 1));
  await refused('a listed owner with a text-message code instead of the authenticator reads a document', someDoc(as(OWNER1, { code: 'phone' })));
  await refused('a listed address signed in with a password instead of Google', someDoc(as(EDITOR, { provider: 'password' })));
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
  await allowed('a second request replacing the first while it waits', ask(ed, EDITOR, 6, { carry: kept, json: '{"title":"Third"}' }));
  await refused('approving the replaced request\'s content', approve(as(OWNER1), OWNER1, 7, { json: '{"title":"Second"}' }));
  await allowed('approving the current request (second publish of the site)', approve(as(OWNER1), OWNER1, 7, { json: '{"title":"Third"}' }));
  void carry;
  void publishedAt;
}

await reset();
{
  await seedWaiting();
  await refused('another editor (not the asker, not an owner) sending a request back', sendBack(as(EDITOR2), EDITOR2, 3));
  await refused('sending back without the activity line', (() => {
    const db = as(EDITOR);
    const b = writeBatch(db);
    b.delete(doc(metaRef(db), 'content', 'pending'));
    b.set(metaRef(db), meta(EDITOR, { rev: 3, hasDraft: false }));
    return b.commit();
  })());
  await refused('"sending back" that also publishes', sendBack(as(OWNER1), OWNER1, 3, { metaExtra: { publishedRev: 3, publishedBy: OWNER1, publishedAt: serverTimestamp() } }));
  await allowed('the asker withdrawing their own request (it becomes a draft again)', sendBack(as(EDITOR), EDITOR, 3));
  await reset();
  await seedWaiting();
  await allowed('an owner sending a request back', sendBack(as(OWNER1), OWNER1, 3));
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
  const request = (db, email, who, body = {}) => setDoc(doc(db, 'peopleRequests', who), { ...wanted, action: 'add', ...body, ...stamp(email) });
  const grant = (db, email, who, body = wanted, { keepRequest = false } = {}) => {
    const b = writeBatch(db);
    b.set(doc(db, 'editors', who), { ...body, ...stamp(email) });
    if (!keepRequest) b.delete(doc(db, 'peopleRequests', who));
    return b.commit();
  };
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
  await refused('the owner who asked removing them', (() => { const b = writeBatch(o1); b.delete(doc(o1, 'editors', NEW)); b.delete(doc(o1, 'peopleRequests', NEW)); return b.commit(); })());
  await refused('turning a removal request into a grant', grant(o2, OWNER2, NEW, { ...wanted, role: 'owner' }));
  await allowed('the other owner approving the removal', (() => { const b = writeBatch(o2); b.delete(doc(o2, 'editors', NEW)); b.delete(doc(o2, 'peopleRequests', NEW)); return b.commit(); })());
  await refused('the removed person reads documents', getDocs(collection(as(NEW), 'sites', SITE, 'docs')));

  await refused('an owner asking to remove themselves', request(o1, OWNER1, OWNER1, { action: 'remove', role: 'owner', sites: ['zh', 'hek'] }));
  await allowed('an owner asking to remove another owner', request(o1, OWNER1, OWNER2, { action: 'remove', role: 'owner', sites: ['zh', 'hek'] }));
  await refused('the owner being removed approving (or blocking) it by deleting themselves', (() => { const b = writeBatch(o2); b.delete(doc(o2, 'editors', OWNER2)); b.delete(doc(o2, 'peopleRequests', OWNER2)); return b.commit(); })());
  await allowed('a third owner approving that removal', (() => { const db = as(OWNER3); const b = writeBatch(db); b.delete(doc(db, 'editors', OWNER2)); b.delete(doc(db, 'peopleRequests', OWNER2)); return b.commit(); })());
  await allowed('any owner declining a request', (async () => { await request(o1, OWNER1, NEW); return deleteDoc(doc(as(OWNER3), 'peopleRequests', NEW)); })());
  await refused('an editor changing their own entry to owner', setDoc(doc(as(EDITOR), 'editors', EDITOR), { name: 'x', role: 'owner', sites: ['zh', 'hek'], ...stamp(EDITOR) }));
  await refused('an editor rewriting their own entry in place', updateDoc(doc(as(EDITOR), 'editors', EDITOR), { role: 'owner' }));
}

/* =============================================================== 6. pictures and the other log lines */
await reset();
{
  const ed = as(EDITOR);
  const hash = 'a'.repeat(40);
  const picture = (extra = {}) => ({ bytes: Bytes.fromUint8Array(new Uint8Array(1000)), type: 'image/webp', width: 100, height: 80, size: 1000, name: 'photo.jpg', ...stamp(EDITOR), ...extra });
  await allowed('an editor uploading a picture', setDoc(doc(ed, 'sites', SITE, 'media', hash), picture()));
  await allowed('reading it back', getDoc(doc(ed, 'sites', SITE, 'media', hash)));
  await refused('replacing an uploaded picture', setDoc(doc(ed, 'sites', SITE, 'media', hash), picture()));
  await refused('deleting an uploaded picture', deleteDoc(doc(ed, 'sites', SITE, 'media', hash)));
  await refused('a picture under a name that is not a fingerprint', setDoc(doc(ed, 'sites', SITE, 'media', 'shell.php'), picture()));
  await refused('a "picture" of another type', setDoc(doc(ed, 'sites', SITE, 'media', 'b'.repeat(40)), picture({ type: 'image/svg+xml' })));
  await refused('a picture that is too large', setDoc(doc(ed, 'sites', SITE, 'media', 'c'.repeat(40)), picture({ bytes: Bytes.fromUint8Array(new Uint8Array(950001)) })));
  await refused('a picture on a site the editor does not have', setDoc(doc(ed, 'sites', 'hek', 'media', 'd'.repeat(40)), picture()));
  await refused('a picture uploaded by someone not on the list', setDoc(doc(as(OUTSIDER), 'sites', SITE, 'media', 'e'.repeat(40)), picture({ by: OUTSIDER })));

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

await env.cleanup();
console.log(`database rules: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAIL', f);
process.exit(failures.length ? 1 : 0);
