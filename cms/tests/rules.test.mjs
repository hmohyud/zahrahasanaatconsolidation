/**
 * Runs the database rules for real, in Google's Firestore emulator, and checks
 * both halves of what they promise:
 *   - everything the editor legitimately does is ALLOWED, and
 *   - every way round the safeguards that we could think of is REFUSED.
 * Then it checks what follows a publish: the email that tells everyone, as the
 * Cloud Functions write it from what is in the database, and what the editor
 * is told became of it (cms/functions).
 *
 * Run:  npm run cms:test:rules      (needs Java; see CMS-SETUP.md)
 */
import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch, Timestamp } from 'firebase/firestore';
import { followDelivery, tellEveryone, tellOfAccess } from '../functions/mail.js';

const env = await initializeTestEnvironment({
  projectId: 'demo-zh-editor',
  firestore: { rules: fs.readFileSync('cms/firebase/firestore.rules', 'utf8') },
});

const OWNER1 = 'owner.one@example.org';
const OWNER2 = 'owner.two@example.org';
const OWNER3 = 'owner.three@example.org';
const EDITOR = 'editor@example.org'; // may edit the Zahra Hasanaat site only
const EDITOR2 = 'second.editor@example.org';
const MEMBER = 'made.up@fatemidawat.com'; // an editor of the Zahra Hasanaat site, with an account of the organisation
const OUTSIDER = 'nobody@example.org';

/**
 * A signed-in person. By default: Google account, verified, and signed in just now with an authenticator code.
 * `hoursAgo` says how long ago that sign-in was; `signedIn` sets the time on it outright (undefined: none at all).
 */
const as = (email, { code = 'totp', provider = 'google.com', verified = true, hoursAgo = 0, ...given } = {}) =>
  env
    .authenticatedContext(email.replace(/[^a-z]/g, ''), {
      email,
      email_verified: verified,
      auth_time: 'signedIn' in given ? given.signedIn : Math.floor(Date.now() / 1000 - hoursAgo * 3600),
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
    await setDoc(doc(db, 'editors', MEMBER), person('editor', ['zh']));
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

/** Saves a draft exactly as earlier versions of the editor did. None is accepted any more. */
function saveDraft(db, email, rev, { site = SITE, id = ID, json = '{"title":"About"}', metaExtra = {}, log = {}, kind = 'page' } = {}) {
  const b = writeBatch(db);
  b.set(doc(metaRef(db, site, id), 'content', 'draft'), { json, rev, ...stamp(email) });
  b.set(metaRef(db, site, id), meta(email, { kind, rev, hasDraft: true, ...metaExtra }));
  b.set(logRef(db, site, id, rev), logLine(email, { action: 'save', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

/** Leaves a draft on top of whatever is there, with the rules switched off, as an earlier version of the editor left it. */
async function leaveDraft({ by = EDITOR, site = SITE, id = ID, kind = 'page', json = '{"title":"A draft"}' } = {}) {
  const was = (await peek('sites', site, 'docs', id)) || { kind, title: 'About', rev: 0, publishedRev: 0, deleted: false, pendingRev: 0 };
  const rev = was.rev + 1;
  await byHand(async (db) => {
    await setDoc(metaRef(db, site, id), { ...was, rev, hasDraft: true, by, at: madeUp });
    await setDoc(doc(metaRef(db, site, id), 'content', 'draft'), { json, rev, by, at: madeUp });
  });
}

/**
 * Throws away what was left from before, exactly as the editor does: a stored draft, or with `clears` the person's own
 * waiting change too. The options let a test bend, or leave out, any one part of it.
 */
async function discard(db, email, rev, { site = SITE, id = ID, clears = ['draft'], metaExtra = {}, log = {}, skipLog = false } = {}) {
  const { pendingBy, pendingAt, pendingAction, ...was } = (await peek('sites', site, 'docs', id)) || meta(email, { rev: 0 });
  const waits = clears.includes('pending') || !was.pendingRev ? { pendingRev: 0 } : { pendingBy, pendingAt, pendingAction };
  const b = writeBatch(db);
  for (const which of clears) b.delete(doc(metaRef(db, site, id), 'content', which));
  const record = { ...was, ...waits, rev, hasDraft: false, ...stamp(email), ...metaExtra };
  b.set(metaRef(db, site, id), Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)));
  if (!skipLog) b.set(logRef(db, site, id, rev), logLine(email, { action: 'discard', site, doc: id, rev, title: 'About', ...log }));
  return b.commit();
}

/** What the publish counter has to say next about how often this person has published within the hour. */
async function tally(site, email) {
  const { recent = {} } = (await peek('sites', site, 'state', 'publish')) || {};
  const was = recent[email];
  return was && Date.now() < was.since.toMillis() + 3600_000 ? { since: was.since, count: was.count + 1 } : { since: serverTimestamp(), count: 1 };
}

/**
 * Adds to a step everything the editor writes when one person publishes, takes a page off the website or puts it
 * back. The options let a test bend, or leave out, any one part of it.
 */
async function addPublish(
  b,
  db,
  email,
  rev,
  { site = SITE, id = ID, action = 'publish', kind = 'page', json = '{"title":"About us"}', clears = [], skip = [], metaExtra = {}, publishedExtra = {}, versionExtra = {}, historyExtra = {}, counterExtra = {}, log = {} } = {},
) {
  const m = metaRef(db, site, id);
  const recent = { [email]: await tally(site, email) };
  if (action === 'publish' && !skip.includes('published')) b.set(doc(m, 'content', 'published'), { json, rev, ...stamp(email), ...publishedExtra });
  if (action === 'publish' && !skip.includes('version')) b.set(doc(m, 'versions', String(rev)), { json, ...stamp(email), ...versionExtra });
  if (!skip.includes('history')) b.set(doc(m, 'history', String(rev)), { rev, action, title: 'About', author: email, ...stamp(email), ...historyExtra });
  if (!skip.includes('counter')) b.set(doc(db, 'sites', site, 'state', 'publish'), { seq: increment(1), doc: id, recent, ...stamp(email), ...counterExtra }, { merge: true });
  for (const which of clears) b.delete(doc(m, 'content', which));
  if (!skip.includes('record')) b.set(m, meta(email, { kind, rev, deleted: action === 'remove', publishedRev: rev, publishedBy: email, publishedAt: serverTimestamp(), ...metaExtra }));
  if (!skip.includes('log')) b.set(logRef(db, site, id, rev), logLine(email, { action, site, doc: id, rev, title: 'About', ...log }));
  return b;
}
const publish = async (db, email, rev, options) => (await addPublish(writeBatch(db), db, email, rev, options)).commit();
/** Publishes (or whatever `options.action` says) properly, and slips one more thing in with it. */
const publishAnd = async (db, email, rev, more, options) => {
  const b = await addPublish(writeBatch(db), db, email, rev, options);
  more(b, metaRef(db));
  return b.commit();
};

/** What the record says about the website right now: nothing but publishing may change that. */
async function onWebsite() {
  const { publishedRev, publishedBy, publishedAt, deleted } = await peek('sites', SITE, 'docs', ID);
  return { publishedRev, publishedBy, publishedAt, deleted };
}

/** Asks for approval exactly as the editor did when a second person still had to approve. */
function askAsBefore(db, email, rev, { action = 'publish', log = {}, metaExtra = {} } = {}) {
  const b = writeBatch(db);
  if (action === 'publish') b.set(doc(metaRef(db), 'content', 'pending'), { json: '{"title":"About us"}', rev, ...stamp(email) });
  b.delete(doc(metaRef(db), 'content', 'draft'));
  b.set(metaRef(db), meta(email, { rev, pendingRev: rev, pendingBy: email, pendingAt: serverTimestamp(), pendingAction: action, ...metaExtra }));
  b.set(logRef(db, SITE, ID, rev), logLine(email, { action: 'request', site: SITE, doc: ID, rev, title: 'About', ...log }));
  return b.commit();
}

/** Turns a waiting change into the draft, exactly as the editor did while drafts were still stored. */
function sendBack(db, email, rev, { json = '{"title":"About us"}' } = {}) {
  const b = writeBatch(db);
  b.set(doc(metaRef(db), 'content', 'draft'), { json, rev, ...stamp(email) });
  b.delete(doc(metaRef(db), 'content', 'pending'));
  b.set(metaRef(db), meta(email, { rev, hasDraft: true }));
  b.set(logRef(db, SITE, ID, rev), logLine(email, { action: 'send-back', site: SITE, doc: ID, rev, title: 'About' }));
  return b.commit();
}

/** A moment that is not now. */
const madeUp = Timestamp.fromMillis(1795000000000);
const tomorrow = () => Timestamp.fromMillis(Date.now() + 86400000);

/**
 * Seeds, with the rules switched off, a page that EDITOR had asked to publish (or remove, or put back) at
 * revision 2, still waiting from when a second person had to approve.
 */
async function seedWaiting({ by = EDITOR, action = 'publish', published = null } = {}) {
  await byHand(async (db) => {
    const m = metaRef(db);
    const at = madeUp;
    await setDoc(m, { kind: 'page', title: 'About', rev: 2, publishedRev: published ? 1 : 0, hasDraft: false, deleted: action === 'restore', pendingRev: 2, pendingBy: by, pendingAt: at, pendingAction: action, by, at, ...(published ? { publishedBy: OWNER2, publishedAt: at } : {}) });
    if (action === 'publish') await setDoc(doc(m, 'content', 'pending'), { json: '{"title":"About us"}', rev: 2, by, at });
    if (published) await setDoc(doc(m, 'content', 'published'), { json: published, rev: 1, by: OWNER2, at });
  });
}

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
  await leaveDraft();
  await leaveDraft({ site: 'hek', id: 'page.index', kind: 'hek' });
  await refused('a stranger with no sign-in reads a document', someDoc(anonymous()));
  await refused('a stranger with no sign-in lists the people', getDocs(collection(anonymous(), 'editors')));
  await refused('a stranger with no sign-in writes a document', setDoc(metaRef(anonymous()), meta(OUTSIDER, {})));
  await refused('someone with a Google account who is not on the list reads a document', someDoc(as(OUTSIDER)));
  await refused('someone not on the list lists the documents', getDocs(collection(as(OUTSIDER), 'sites', SITE, 'docs')));
  await refused('someone not on the list throws a draft away', discard(as(OUTSIDER), OUTSIDER, 2));
  await refused('someone not on the list adds themselves to the people', setDoc(doc(as(OUTSIDER), 'editors', OUTSIDER), { name: 'x', role: 'owner', sites: ['zh'], ...stamp(OUTSIDER) }));
  await refused('someone not on the list asks to be added', setDoc(doc(as(OUTSIDER), 'peopleRequests', OUTSIDER), { name: 'x', role: 'owner', sites: ['zh'], action: 'add', ...stamp(OUTSIDER) }));
  await refused('someone not on the list asks to add somebody else', setDoc(doc(as(OUTSIDER), 'peopleRequests', 'friend@example.org'), { name: 'x', role: 'owner', sites: ['zh'], action: 'add', ...stamp(OUTSIDER) }));
  await allowed('anyone signed in with Google may see whether they themselves are listed', getDoc(doc(as(OUTSIDER, { code: null }), 'editors', OUTSIDER)));
  await refused('…but not whether someone else is', getDoc(doc(as(OUTSIDER), 'editors', OWNER1)));
  await allowed('a listed editor without the second step may still see their own entry', getDoc(doc(as(EDITOR, { code: null }), 'editors', EDITOR)));
  await refused('a listed editor WITHOUT the authenticator code reads a document', someDoc(as(EDITOR, { code: null })));
  await refused('a listed editor WITHOUT the authenticator code throws a draft away', discard(as(EDITOR, { code: null }), EDITOR, 2));
  await refused('a listed owner with a text-message code instead of the authenticator reads a document', someDoc(as(OWNER1, { code: 'phone' })));
  await refused('a listed address signed in with a password instead of Google', someDoc(as(EDITOR, { provider: 'password' })));
  await refused('an OpenID sign-in, which is not connected for this', someDoc(as(EDITOR, { provider: 'oidc.fd' })));
  await refused('a listed address that is not verified', someDoc(as(EDITOR, { verified: false })));
  await allowed('a listed editor with both steps lists the documents of their site', getDocs(collection(as(EDITOR), 'sites', SITE, 'docs')));
  await refused('an editor of one site lists the documents of the other', getDocs(collection(as(EDITOR), 'sites', 'hek', 'docs')));
  for (const which of ['draft', 'published']) await refused(`…or reads what is in one of them (${which})`, getDoc(doc(metaRef(as(EDITOR), 'hek', 'page.index'), 'content', which)));
  await refused('…or its publish counter', getDoc(doc(as(EDITOR), 'sites', 'hek', 'state', 'publish')));
  await refused('an editor of one site throws a draft away on the other', discard(as(EDITOR), EDITOR, 2, { site: 'hek', id: 'page.index' }));
  await allowed('an owner lists the people', getDocs(collection(as(OWNER1), 'editors')));
  await refused('an editor lists the people', getDocs(collection(as(EDITOR), 'editors')));
  await allowed('an owner reads the activity log, newest first', getDocs(query(collection(as(OWNER1), 'activity'), orderBy('at', 'desc'), limit(200))));
  await refused('an editor reads the activity log', getDocs(query(collection(as(EDITOR), 'activity'), orderBy('at', 'desc'), limit(200))));
  await refused('anything outside the known collections', setDoc(doc(as(OWNER1), 'anything', 'x'), { a: 1 }));

  // ---- a remembered sign-in ends after 30 days, here as in the editor
  const MINUTE = 1 / 60;
  const over = as(EDITOR, { hoursAgo: 30 * 24 + MINUTE });
  await allowed('reading with a remembered sign-in that is almost 30 days old', someDoc(as(EDITOR, { hoursAgo: 30 * 24 - MINUTE })));
  await refused('reading with one from 30 days and a minute ago', someDoc(over));
  await refused('listing the documents with it', getDocs(collection(over, 'sites', SITE, 'docs')));
  await refused('throwing a draft away with it', discard(over, EDITOR, 2));
  await refused('adding a line to the activity log with it', setDoc(doc(collection(over, 'activity')), logLine(EDITOR, { action: 'sign-in' })));
  await refused('an owner listing the people with one', getDocs(collection(as(OWNER1, { hoursAgo: 31 * 24 }), 'editors')));
  for (const [what, signedIn] of [['has no time on it', undefined], ['has an empty time on it', null], ['has a time that is not a number', String(Math.floor(Date.now() / 1000))]]) await refused(`reading with a sign-in that ${what}`, someDoc(as(EDITOR, { signedIn })));

  // ---- an organisation's own sign-in (SAML) is believed about its own addresses only
  const member = as(MEMBER, { provider: 'saml.fd' });
  await allowed('someone on the list signed in through the organisation, with the code, lists the documents of their site', getDocs(collection(member, 'sites', SITE, 'docs')));
  await refused('…but not WITHOUT the authenticator code', someDoc(as(MEMBER, { provider: 'saml.fd', code: null })));
  await refused('…nor with a sign-in from 31 days ago', someDoc(as(MEMBER, { provider: 'saml.fd', hoursAgo: 31 * 24 })));
  await refused('a sign-in that only looks like an organisation one', someDoc(as(MEMBER, { provider: 'saml' })));
  await allowed('the same address signed in with Google', someDoc(as(MEMBER)));
  await refused('someone not on the list, signed in through the organisation', someDoc(as('someone.else@fatemidawat.com', { provider: 'saml.fd' })));
  const vouchedFor = [OWNER1, EDITOR, 'made.up@mail.fatemidawat.com', 'made.up@fatemidawat.com.example.org', 'made.up@fatemidawat-com.example', 'made.up@notfatemidawat.com'];
  await byHand((db) => Promise.all(vouchedFor.slice(2).map((email) => setDoc(doc(db, 'editors', email), { name: 'Test', role: 'owner', sites: ['zh', 'hek'] }))));
  for (const email of vouchedFor) {
    await refused(`the organisation signing in an address of somebody else's, though it is on the list (${email})`, someDoc(as(email, { provider: 'saml.fd' })));
    await refused(`…and publishing as ${email}`, publish(as(email, { provider: 'saml.fd' }), email, 1, { id: 'page.contact' }));
    await allowed(`…while that person's own Google account works (${email})`, someDoc(as(email)));
  }
}

/* =============================================================== 2. drafts: none can be stored any more, one from before can be thrown away */
{
  const ed = as(EDITOR);
  const DAYS_29 = 29 * 24;
  const old = as(EDITOR, { hoursAgo: DAYS_29 });
  const CLAIMS = { metaExtra: { hasDraft: true } };
  const slipIn = (b, m, rev = 2) => b.set(doc(m, 'content', 'draft'), { json: '{"title":"Slipped in"}', rev, ...stamp(EDITOR) });
  const draftIs = (json) => async (db) => {
    const draft = await getDoc(doc(metaRef(db), 'content', 'draft'));
    return (draft.exists() ? draft.data().json : null) === json && (await getDoc(metaRef(db))).data().hasDraft === (json !== null);
  };

  // ---- on a page the database does not know yet
  await reset();
  for (const [who, db, email] of [['an editor', ed, EDITOR], ['an owner', as(OWNER1), OWNER1], ['an old session that cannot publish', old, EDITOR]]) await refused(`${who} saving a first draft, as the editor used to`, saveDraft(db, email, 1));
  for (const action of ['discard', 'publish', 'remove', 'send-back']) await refused(`the same, logged as "${action}"`, saveDraft(ed, EDITOR, 1, { log: { action } }));
  await refused('a first draft that claims to be published already', saveDraft(ed, EDITOR, 1, { metaExtra: { publishedRev: 1, publishedBy: EDITOR, publishedAt: serverTimestamp() }, log: { action: 'publish' } }));
  await refused('a record of its own, with no draft and nothing published', discard(ed, EDITOR, 1, { clears: [] }));
  await refused('writing the content of a draft without a record', setDoc(doc(metaRef(ed), 'content', 'draft'), { json: '{}', rev: 1, ...stamp(EDITOR) }));
  await stored('nothing at all has been written', async (db) => (await getDocs(collection(db, 'sites', SITE, 'docs'))).empty && (await getDocs(collection(db, 'activity'))).empty && !(await getDoc(doc(metaRef(db), 'content', 'draft'))).exists());

  // ---- on a page that is on the website: by itself, or beside something that is allowed
  await refused('publishing a page that has no record yet, with a draft beside it', publishAnd(ed, EDITOR, 1, (b, m) => slipIn(b, m, 1), CLAIMS));
  await refused('…without the record saying so', publishAnd(ed, EDITOR, 1, (b, m) => slipIn(b, m, 1)));
  await refused('publishing it with a record that says a draft is left', publish(ed, EDITOR, 1, CLAIMS));
  await allowed('publishing it properly', publish(ed, EDITOR, 1));
  const kept = await onWebsite();
  await refused('saving a draft of a published page', saveDraft(ed, EDITOR, 2, { metaExtra: kept }));
  await refused('an old session planting other words there, for the next person to publish in their own name', saveDraft(old, EDITOR, 2, { json: '{"title":"About","link":"https://evil.example"}', metaExtra: kept }));
  await refused('writing the content of a draft without touching the record', setDoc(doc(metaRef(ed), 'content', 'draft'), { json: '{}', rev: 1, ...stamp(EDITOR) }));
  await refused('throwing a draft away when there is none', discard(ed, EDITOR, 2));
  for (const action of ['publish', 'remove']) {
    await refused(`a draft slipped in beside a real "${action}"`, publishAnd(ed, EDITOR, 2, slipIn, { action, ...CLAIMS }));
    await refused('…without the record saying so', publishAnd(ed, EDITOR, 2, slipIn, { action }));
    await refused('…or with nothing but the record saying so', publish(ed, EDITOR, 2, { action, ...CLAIMS }));
  }
  await allowed('taking the page off', publish(ed, EDITOR, 2, { action: 'remove' }));
  await refused('a draft slipped in beside putting it back', publishAnd(ed, EDITOR, 3, (b, m) => slipIn(b, m, 3), { action: 'restore', ...CLAIMS }));
  await refused('putting it back with a record that says a draft is left', publish(ed, EDITOR, 3, { action: 'restore', ...CLAIMS }));
  await allowed('putting it back', publish(ed, EDITOR, 3, { action: 'restore' }));
  await stored('there is still no draft', draftIs(null));

  // ---- one that is still there from before
  await leaveDraft(); // now at revision 4
  await allowed('reading a draft from before', getDoc(doc(metaRef(ed), 'content', 'draft')));
  await refused('changing it', saveDraft(ed, EDITOR, 5, { metaExtra: await onWebsite() }));
  await refused('changing it, logged as throwing it away', saveDraft(ed, EDITOR, 5, { metaExtra: await onWebsite(), log: { action: 'discard' } }));
  await refused('rewriting its words without touching the record', setDoc(doc(metaRef(as(EDITOR2)), 'content', 'draft'), { json: '{"title":"Swapped"}', rev: 4, ...stamp(EDITOR2) }));
  await refused('deleting its words without touching the record', deleteDoc(doc(metaRef(as(EDITOR2)), 'content', 'draft')));
  await refused('other words put in its place beside taking the page off', publishAnd(ed, EDITOR, 5, (b, m) => slipIn(b, m, 5), { action: 'remove', ...CLAIMS }));
  await refused('publishing with the record saying that it is still there', publish(ed, EDITOR, 5, CLAIMS));
  await refused('publishing while quietly leaving its words behind', publish(ed, EDITOR, 5));
  await refused('publishing while removing its words but not from the record', publish(ed, EDITOR, 5, { clears: ['draft'], ...CLAIMS }));
  await refused('taking the page off while removing its words but not from the record', publish(ed, EDITOR, 5, { action: 'remove', clears: ['draft'], ...CLAIMS }));
  await refused('taking the page off with the draft gone from the record only', publish(ed, EDITOR, 5, { action: 'remove' }));
  await stored('it is still what it was', draftIs('{"title":"A draft"}'));
  await allowed('taking the page off, which leaves it alone', publish(ed, EDITOR, 5, { action: 'remove', ...CLAIMS }));
  await allowed('putting the page back, which leaves it alone too', publish(ed, EDITOR, 6, { action: 'restore', ...CLAIMS }));
  await stored('it is still what it was', draftIs('{"title":"A draft"}'));

  // ---- throwing it away: nothing else changes with it, and it is logged in the person's own name
  const bends = [
    ['without its line in the activity log', { skipLog: true }],
    ["with that line in someone else's name", { log: { by: OWNER1 } }],
    ['with a made-up time on that line', { log: { at: Timestamp.fromMillis(1) } }],
    ['logged as saving it', { log: { action: 'save' } }],
    ['logged as publishing it', { log: { action: 'publish' } }],
    ['with a line about another page', { log: { doc: 'page.other' } }],
    ['with a line that names a person', { log: { person: OWNER2 } }],
    ['with a record that says it is still there', { metaExtra: { hasDraft: true } }],
    ["signed in someone else's name", { metaExtra: { by: OWNER1 } }],
    ['with a made-up time', { metaExtra: { at: madeUp } }],
    ['with an extra, unknown field', { metaExtra: { admin: true } }],
    ['with a title that is not text', { metaExtra: { title: { html: '<script>' } } }],
    ['while giving the page another name', { metaExtra: { title: 'Another name' } }],
    ['as another kind of document', { metaExtra: { kind: 'story' } }],
    ['with a revision that is not a whole number', { metaExtra: { rev: 7.5 }, log: { rev: 7.5 } }],
    ['while marking the page as published now', { metaExtra: { publishedRev: 7, publishedBy: EDITOR, publishedAt: serverTimestamp() } }],
    ['while changing who published the page', { metaExtra: { publishedBy: OWNER1 } }],
    ['while quietly marking the page as taken off', { metaExtra: { deleted: true } }],
    ['while moving the time of publishing', { metaExtra: { publishedAt: serverTimestamp() } }],
    ['while setting the time of publishing back', { metaExtra: { publishedAt: Timestamp.fromMillis(1) } }],
    ['while asking for approval of something', { metaExtra: { pendingRev: 7, pendingBy: EDITOR, pendingAt: serverTimestamp(), pendingAction: 'publish' } }],
    ['while deleting what the website shows', { clears: ['draft', 'published'] }],
  ];
  for (const [what, options] of bends) await refused(`throwing the draft away ${what}`, discard(ed, EDITOR, 7, options));
  await refused('throwing it away with the revision standing still', discard(ed, EDITOR, 6));
  await refused('throwing it away while skipping a revision', discard(ed, EDITOR, 8));
  await refused('putting other words in its place while throwing it away', (async () => {
    const b = writeBatch(ed);
    slipIn(b, metaRef(ed), 7);
    b.set(metaRef(ed), { ...(await peek('sites', SITE, 'docs', ID)), rev: 7, hasDraft: false, ...stamp(EDITOR) });
    b.set(logRef(ed, SITE, ID, 7), logLine(EDITOR, { action: 'discard', site: SITE, doc: ID, rev: 7, title: 'About' }));
    return b.commit();
  })());
  await allowed('throwing it away, with a remembered sign-in from 29 days ago', discard(old, EDITOR, 7));
  await stored('the draft is gone', draftIs(null));
  await stored('and the website keeps what it had', async (db) => (await getDoc(doc(metaRef(db), 'content', 'published'))).data().json === '{"title":"About us"}');
  await refused('throwing it away a second time', discard(ed, EDITOR, 8));
  await leaveDraft({ by: OWNER1 }); // now at revision 8
  await allowed("throwing away somebody else's old draft", discard(as(EDITOR2), EDITOR2, 9));
  await leaveDraft(); // now at revision 10
  await allowed('publishing over an old draft, which is gone after that', publish(as(EDITOR2), EDITOR2, 11, { clears: ['draft'] }));
  await stored('no draft is left', draftIs(null));

  // ---- the activity log takes no line about something that is not happening
  await refused('rewriting an old line of the activity log', setDoc(logRef(ed, SITE, ID, 1), logLine(EDITOR, { action: 'publish', site: SITE, doc: ID, rev: 1 })));
  await refused('deleting a line of the activity log', deleteDoc(logRef(ed, SITE, ID, 1)));
  await refused('an owner deleting a line of the activity log', deleteDoc(logRef(as(OWNER1), SITE, ID, 1)));
  await refused('writing a log line for a change that is not happening', setDoc(logRef(ed, SITE, ID, 12), logLine(EDITOR, { action: 'discard', site: SITE, doc: ID, rev: 12 })));
}

/* =============================================================== 3. publishing: one person, in their own name */
const SECOND = '{"title":"About us, second go"}';
await reset();
{
  const ed = as(EDITOR);
  const nothingPublished = async (db) =>
    !(await getDoc(doc(metaRef(db), 'content', 'published'))).exists() &&
    !(await getDoc(doc(metaRef(db), 'history', '1'))).exists() &&
    !(await getDoc(doc(metaRef(db), 'versions', '1'))).exists() &&
    !(await getDoc(doc(db, 'sites', SITE, 'state', 'publish'))).exists();

  // ---- who may
  await refused('a stranger with no sign-in publishing', publish(anonymous(), OUTSIDER, 1));
  await refused('someone not on the list publishing', publish(as(OUTSIDER), OUTSIDER, 1));
  await refused("someone not on the list publishing in an owner's name", publish(as(OUTSIDER), OWNER1, 1));
  await refused('a listed editor publishing WITHOUT the authenticator code', publish(as(EDITOR, { code: null }), EDITOR, 1));
  await refused('a listed owner publishing WITHOUT the authenticator code', publish(as(OWNER1, { code: null }), OWNER1, 1));
  await refused('publishing with a text-message code instead of the authenticator', publish(as(EDITOR, { code: 'phone' }), EDITOR, 1));
  await refused('publishing with a password sign-in instead of Google', publish(as(EDITOR, { provider: 'password' }), EDITOR, 1));
  await refused('publishing with an address that is not verified', publish(as(EDITOR, { verified: false }), EDITOR, 1));
  await refused('publishing through an organisation (SAML) WITHOUT the authenticator code', publish(as(MEMBER, { provider: 'saml.fd', code: null }), MEMBER, 1));
  await refused('an editor publishing on a site they may not edit', publish(ed, EDITOR, 1, { site: 'hek', id: 'page.index', kind: 'hek' }));
  await refused('an owner publishing on a made-up site', publish(as(OWNER1), OWNER1, 1, { site: 'other' }));

  // ---- the sign-in must be recent: within 12 hours
  const DAYS_29 = 29 * 24;
  await refused('publishing with a sign-in from 12 hours and a minute ago', publish(as(EDITOR, { hoursAgo: 12 + 1 / 60 }), EDITOR, 1));
  await refused('publishing with a remembered sign-in from 29 days ago', publish(as(EDITOR, { hoursAgo: DAYS_29 }), EDITOR, 1));
  await refused('an owner publishing with a sign-in from 13 hours ago', publish(as(OWNER1, { hoursAgo: 13 }), OWNER1, 1));
  await refused('publishing through an organisation (SAML) with a sign-in from 13 hours ago', publish(as(MEMBER, { provider: 'saml.fd', hoursAgo: 13 }), MEMBER, 1));
  await refused('publishing with a sign-in that has no time on it', publish(as(EDITOR, { signedIn: undefined }), EDITOR, 1));
  await refused('publishing with a sign-in time that is empty', publish(as(EDITOR, { signedIn: null }), EDITOR, 1));
  await refused('publishing with a sign-in time that is not a number', publish(as(EDITOR, { signedIn: String(Math.floor(Date.now() / 1000)) }), EDITOR, 1));
  await stored('none of that published anything', nothingPublished);
  await allowed('publishing with a sign-in from 11 hours 59 minutes ago', publish(as(EDITOR, { hoursAgo: 12 - 1 / 60 }), EDITOR, 1));
  await allowed('publishing with a sign-in time that is not a whole number of seconds', publish(as(EDITOR, { signedIn: Date.now() / 1000 - 60.5 }), EDITOR, 2));
}

await reset();
{
  const ed = as(EDITOR);
  // ---- nothing is published without everything that has to come with it, in the right name, at this moment
  const bends = [
    ['without writing what the website shows', { skip: ['published'] }],
    ['without keeping the version', { skip: ['version'] }],
    ['without its line in the history', { skip: ['history'] }],
    ['without its line in the activity log', { skip: ['log'] }],
    ['without moving the publish counter (so without the publish step, and without the email)', { skip: ['counter'] }],
    ['without its record', { skip: ['record'] }],
    ['with nothing but the record', { skip: ['published', 'version', 'history', 'log', 'counter'] }],

    ["in someone else's name", { metaExtra: { publishedBy: OWNER1 } }],
    ["with the record signed in someone else's name", { metaExtra: { by: OWNER1 } }],
    ["with the published copy in someone else's name", { publishedExtra: { by: OWNER1 } }],
    ["with the kept version in someone else's name", { versionExtra: { by: OWNER1 } }],
    ["with the history line in someone else's name", { historyExtra: { by: OWNER1 } }],
    ['with a history line that names someone else as the author', { historyExtra: { author: OWNER1 } }],
    ["with the activity line in someone else's name", { log: { by: OWNER1 } }],
    ["with the publish counter moved in someone else's name (the email would name them)", { counterExtra: { by: OWNER1 } }],

    ['with a made-up time', { metaExtra: { publishedAt: madeUp } }],
    ['with a time a day ahead (so that a picture added later would pass)', { metaExtra: { publishedAt: tomorrow() } }],
    ['with a made-up time on the published copy', { publishedExtra: { at: tomorrow() } }],
    ['with a made-up time on the kept version', { versionExtra: { at: madeUp } }],
    ['with a made-up time on the history line', { historyExtra: { at: madeUp } }],
    ['with a made-up time on the activity line', { log: { at: madeUp } }],
    ['with a made-up time on the publish counter', { counterExtra: { at: madeUp } }],

    ['while logging it as saving a draft', { log: { action: 'save' } }],
    ['while logging it as throwing a draft away', { log: { action: 'discard' } }],
    ['while logging it as a removal', { log: { action: 'remove' } }],
    ['while logging it as an approval, as before', { log: { action: 'approve' } }],
    ['while the history calls it a removal', { historyExtra: { action: 'remove' } }],
    ['while the history and the activity log both call it a removal', { historyExtra: { action: 'remove' }, log: { action: 'remove' } }],
    ['while the history and the activity log both call it something made up', { historyExtra: { action: 'tidy' }, log: { action: 'tidy' } }],
    ['while the log line is about another page', { log: { doc: 'page.other' } }],
    ['while marking the page as removed', { metaExtra: { deleted: true } }],
    ['while keeping other words as the version', { versionExtra: { json: '{"title":"Not what was published"}' } }],
    ['with the published copy marked as another revision', { publishedExtra: { rev: 2 } }],
    ['with the record pointing at another revision', { metaExtra: { publishedRev: 0 } }],
    ['with the publish counter set by hand', { counterExtra: { seq: 5 } }],
    ['with the publish counter naming another page', { counterExtra: { doc: 'page.other' } }],
    ['while asking for approval as well', { metaExtra: { pendingRev: 1, pendingBy: EDITOR, pendingAt: serverTimestamp(), pendingAction: 'publish' } }],

    ['with an extra, unknown field on the record', { metaExtra: { admin: true } }],
    ['with an extra, unknown field on the published copy', { publishedExtra: { script: 'x' } }],
    ['content that is too large', { json: 'x'.repeat(800001) }],
    ['content that is not text', { json: { title: 'About us' } }],
    ['a document name the site has no place for', { id: 'page.About_Us' }],
    ['a document name that reaches for another folder', { id: 'page.a..b' }],
    ['an unknown kind of document', { kind: 'script' }],
    ['a page as if it were a story', { kind: 'story' }],
  ];
  for (const [what, options] of bends) await refused(`publishing ${what}`, publish(ed, EDITOR, 1, options));
  await refused('publishing a new document that starts at revision 2', publish(ed, EDITOR, 2));
  await refused('publishing two pages in one step with only one of them counted (the email would name only that one)', (async () => {
    const b = await addPublish(writeBatch(ed), ed, EDITOR, 1, { id: 'page.one' });
    return (await addPublish(b, ed, EDITOR, 1, { id: 'page.two', skip: ['counter'] })).commit();
  })());
  const slippedIn = [
    ['a history line for another revision', (b, m) => b.set(doc(m, 'history', '9'), { rev: 9, action: 'publish', title: 'About', author: EDITOR, ...stamp(EDITOR) })],
    ['a version for another revision', (b, m) => b.set(doc(m, 'versions', '9'), { json: '{"title":"About us"}', ...stamp(EDITOR) })],
    ['a history line of another page', (b) => b.set(doc(metaRef(ed, SITE, 'page.other'), 'history', '1'), { rev: 1, action: 'publish', title: 'x', author: EDITOR, ...stamp(EDITOR) })],
    ['content under a name of its own', (b, m) => b.set(doc(m, 'content', 'other'), { json: '{}', rev: 1, ...stamp(EDITOR) })],
    ['the words of a request for approval', (b, m) => b.set(doc(m, 'content', 'pending'), { json: '{}', rev: 1, ...stamp(EDITOR) })],
    ['a document below what the website shows', (b, m) => b.set(doc(m, 'content', 'published', 'x', 'y'), { json: '{}' })],
    ["the other website's publish counter", (b) => b.set(doc(ed, 'sites', 'hek', 'state', 'publish'), { seq: 1, doc: ID, recent: { [EDITOR]: { since: serverTimestamp(), count: 1 } }, ...stamp(EDITOR) })],
    ['a word about how the last notice went', (b) => b.set(doc(ed, 'sites', SITE, 'state', 'notice'), { state: 'sent', at: serverTimestamp() })],
  ];
  for (const [what, more] of slippedIn) await refused(`publishing with ${what} slipped in`, publishAnd(ed, EDITOR, 1, more));
  await stored('after all those attempts there is nothing: no record, no published copy, no counter, no log line', async (db) =>
    (await getDocs(collection(db, 'sites', SITE, 'docs'))).empty && !(await getDoc(doc(metaRef(db), 'content', 'published'))).exists() && !(await getDoc(doc(db, 'sites', SITE, 'state', 'publish'))).exists() && (await getDocs(collection(db, 'activity'))).empty,
  );

  await allowed('an editor publishing their own change, with nobody else involved', publish(ed, EDITOR, 1));
  let first = null;
  await stored('the record, the published copy, the kept version, the history line, the log line and the counter all carry that person and that moment', async (db) => {
    const m = (await getDoc(metaRef(db))).data();
    first = m.publishedAt;
    const kept = [doc(metaRef(db), 'content', 'published'), doc(metaRef(db), 'versions', '1'), doc(metaRef(db), 'history', '1'), logRef(db, SITE, ID, 1), doc(db, 'sites', SITE, 'state', 'publish'), metaRef(db)];
    const all = await Promise.all(kept.map(async (r) => (await getDoc(r)).data()));
    return m.publishedBy === EDITOR && Math.abs(first.toMillis() - Date.now()) < 120000 && all.every((d) => d && d.by === EDITOR && d.at.isEqual(first));
  });
  await stored('and they say what happened, in the same words', async (db) => {
    const p = (await getDoc(doc(metaRef(db), 'content', 'published'))).data();
    const v = (await getDoc(doc(metaRef(db), 'versions', '1'))).data();
    const h = (await getDoc(doc(metaRef(db), 'history', '1'))).data();
    const l = (await getDoc(logRef(db, SITE, ID, 1))).data();
    return p.json === '{"title":"About us"}' && p.rev === 1 && v.json === p.json && h.action === 'publish' && h.author === EDITOR && l.action === 'publish';
  });

  // ---- what is published, kept or logged can never be altered afterwards
  await allowed('reading what is now published', getDoc(doc(metaRef(ed), 'content', 'published')));
  await allowed('reading the kept version', getDoc(doc(metaRef(ed), 'versions', '1')));
  await allowed('listing the history', getDocs(query(collection(metaRef(ed), 'history'), orderBy('rev', 'desc'), limit(60))));
  await refused('changing what is published afterwards, on its own', setDoc(doc(metaRef(as(OWNER1)), 'content', 'published'), { json: '{"title":"Hacked"}', rev: 1, ...stamp(OWNER1) }));
  await refused('even the person who published it changing it afterwards, on its own', setDoc(doc(metaRef(ed), 'content', 'published'), { json: '{"title":"Hacked"}', rev: 1, ...stamp(EDITOR) }));
  for (const [who, db, email] of [['an editor', ed, EDITOR], ['an owner', as(OWNER1), OWNER1]]) {
    await refused(`${who} deleting what is published`, deleteDoc(doc(metaRef(db), 'content', 'published')));
    await refused(`${who} deleting it while publishing`, publish(db, email, 2, { skip: ['published'], clears: ['published'] }));
    await refused(`${who} deleting it while taking the page off`, publish(db, email, 2, { action: 'remove', clears: ['published'] }));
    await refused(`${who} deleting the record of a page`, deleteDoc(metaRef(db)));
    await refused(`${who} deleting the record together with what is published`, (() => {
      const b = writeBatch(db);
      b.delete(metaRef(db));
      b.delete(doc(metaRef(db), 'content', 'published'));
      return b.commit();
    })());
    await refused(`${who} deleting the record and starting again at revision 1, in one step`, (async () => {
      const b = writeBatch(db);
      b.delete(metaRef(db));
      return (await addPublish(b, db, email, 1)).commit();
    })());
  }
  await refused('rewriting a kept version', setDoc(doc(metaRef(as(OWNER1)), 'versions', '1'), { json: '{"title":"Hacked"}', ...stamp(OWNER1) }));
  await refused('deleting a kept version', deleteDoc(doc(metaRef(as(OWNER1)), 'versions', '1')));
  await refused('rewriting the history', setDoc(doc(metaRef(as(OWNER1)), 'history', '1'), { rev: 1, action: 'publish', title: 'x', author: OWNER1, ...stamp(OWNER1) }));
  await refused('deleting the history', deleteDoc(doc(metaRef(as(OWNER1)), 'history', '1')));
  await refused('adding a history line for a publish that did not happen', setDoc(doc(metaRef(as(OWNER1)), 'history', '9'), { rev: 9, action: 'publish', title: 'x', author: OWNER1, ...stamp(OWNER1) }));
  await refused('adding a history line for the next revision, ready for later', setDoc(doc(metaRef(ed), 'history', '2'), { rev: 2, action: 'publish', title: 'x', author: EDITOR, ...stamp(EDITOR) }));
  await refused('adding a version for a publish that did not happen', setDoc(doc(metaRef(as(OWNER1)), 'versions', '9'), { json: '{}', ...stamp(OWNER1) }));
  await refused('adding a version later, on its own, with the very words that are published', setDoc(doc(metaRef(ed), 'versions', '2'), { json: '{"title":"About us"}', ...stamp(EDITOR) }));
  await refused('moving the publish counter without publishing', (async () => setDoc(doc(as(OWNER1), 'sites', SITE, 'state', 'publish'), { seq: increment(1), doc: ID, recent: { [OWNER1]: await tally(SITE, OWNER1) }, ...stamp(OWNER1) }, { merge: true }))());
  await refused('deleting the publish counter', deleteDoc(doc(as(OWNER1), 'sites', SITE, 'state', 'publish')));

  // ---- the next round: the same page again. Nothing in the record can be bent then either.
  const changes = [
    ['an extra, unknown field', { note: 'x' }],
    ["someone else's name as the one who changed it", { by: OWNER1 }],
    ["someone else's name as the one who published it", { publishedBy: OWNER1 }],
    ['nobody named as the one who published it', { publishedBy: '' }],
    ['a made-up time for the change', { at: madeUp }],
    ['an older time as the moment of publishing', { publishedAt: Timestamp.fromMillis(Date.now() - 86400000) }],
    ['a later one', { publishedAt: tomorrow() }],
    ['the revision published before', { publishedRev: 1 }],
    ['a revision to come', { publishedRev: 3 }],
    ['text where the revision belongs', { publishedRev: '2' }],
    ['nothing where a yes or no belongs', { deleted: null }],
    ['text where a yes or no belongs', { hasDraft: 'no' }],
    ['a title that is not text', { title: { html: '<script>' } }],
    ['a title of 401 letters', { title: 'x'.repeat(401) }],
    ['another kind of document', { kind: 'story' }],
    ['a kind there is not', { kind: 'script' }],
    ['a request for approval beside it', { pendingRev: 2, pendingBy: EDITOR, pendingAt: serverTimestamp(), pendingAction: 'publish' }],
    ['half of one', { pendingBy: EDITOR }],
  ];
  for (const [what, metaExtra] of changes) await refused(`publishing the next change with ${what} in the record`, publish(ed, EDITOR, 2, { json: SECOND, metaExtra }));
  await refused('publishing it with only some of the fields changed in place', updateDoc(metaRef(ed), { title: 'Another title' }));
  await refused('publishing over a change made since the page was opened (the same revision again)', publish(as(EDITOR2), EDITOR2, 1, { json: SECOND }));
  await refused('publishing while skipping a revision', publish(ed, EDITOR, 3, { json: SECOND }));
  await refused('publishing the words that are already there without writing them again', publish(ed, EDITOR, 2, { skip: ['published'] }));
  await refused('publishing without moving the publish counter on from last time', publish(ed, EDITOR, 2, { skip: ['counter'] }));
  await refused('publishing with the counter standing still', publish(ed, EDITOR, 2, { counterExtra: { seq: 1 } }));
  await refused('publishing with the counter jumping ahead', publish(ed, EDITOR, 2, { counterExtra: { seq: 9 } }));
  await refused('publishing with the counter naming another page', publish(ed, EDITOR, 2, { counterExtra: { doc: 'page.other' } }));
  await refused('publishing with something extra written in the counter', publish(ed, EDITOR, 2, { counterExtra: { note: 'x' } }));
  await allowed('another editor publishing the next change', publish(as(EDITOR2), EDITOR2, 2, { json: SECOND }));
  await stored('both versions are kept, and the counter has moved once for each', async (db) => {
    const v1 = (await getDoc(doc(metaRef(db), 'versions', '1'))).data();
    const v2 = (await getDoc(doc(metaRef(db), 'versions', '2'))).data();
    const count = (await getDoc(doc(db, 'sites', SITE, 'state', 'publish'))).data();
    return v1.by === EDITOR && v1.at.isEqual(first) && v2.by === EDITOR2 && v2.json === SECOND && count.seq === 2 && count.by === EDITOR2;
  });
  await allowed('publishing the same words again, with everything that belongs to it', publish(ed, EDITOR, 3, { json: SECOND }));

  // ---- every kind of document, on both sites, however the person signed in
  await allowed('an owner publishing the homepage', publish(as(OWNER1), OWNER1, 1, { id: 'settings.home', kind: 'home' }));
  await allowed('an owner publishing the menus', publish(as(OWNER1), OWNER1, 1, { id: 'settings.site', kind: 'site' }));
  await allowed('an editor publishing a story', publish(ed, EDITOR, 1, { id: 'story.story-medical-camp', kind: 'story' }));
  await allowed('an editor of that site publishing a Humrahe Khair page', publish(as(EDITOR2), EDITOR2, 1, { site: 'hek', id: 'page.atlas', kind: 'hek' }));
  await allowed('someone signed in through an organisation (SAML), with the code, publishing', publish(as(MEMBER, { provider: 'saml.fd' }), MEMBER, 1, { id: 'page.contact' }));
  await allowed('publishing two pages, one after the other', (async () => {
    await publish(ed, EDITOR, 1, { id: 'page.one' });
    await publish(ed, EDITOR, 1, { id: 'page.two' });
  })());

  // ---- each kind of document has its own names, on its own site, and only those
  const wrong = [
    ['the homepage as an ordinary page', { id: 'settings.home', kind: 'page' }],
    ['a story as a page', { id: 'story.story-medical-camp', kind: 'page' }],
    ['a page as a story', { id: 'page.new', kind: 'story' }],
    ['a Humrahe Khair page as a Zahra Hasanaat page', { site: 'hek', id: 'page.index', kind: 'page' }],
    ['a Zahra Hasanaat page as a Humrahe Khair page', { id: 'page.new', kind: 'hek' }],
    ['a made-up Humrahe Khair page', { site: 'hek', id: 'page.other', kind: 'hek' }],
    ['a third settings document', { id: 'settings.other', kind: 'site' }],
  ];
  for (const [what, options] of wrong) await refused(`publishing ${what}`, publish(as(OWNER1), OWNER1, 1, options));
  const odd = ['page.About', 'page.a--b', 'page.-a', 'page.a-', 'page.', 'page', 'page.a.b', 'page.a b', 'page.constructor.', `page.${String.fromCharCode(233)}`, `page.${'a'.repeat(176)}`];
  for (const id of odd) await refused(`publishing a page called ${JSON.stringify(id.slice(0, 40))}`, publish(as(OWNER1), OWNER1, 1, { id }));
  await allowed('publishing the page with the longest name there may be', publish(as(OWNER1), OWNER1, 1, { id: `page.${'a'.repeat(175)}` }));
}

// ---- only so often: 30 times an hour for one person on one website, so that an account that was taken over cannot
//      drown the others in changes and emails
await reset();
{
  const ed = as(EDITOR);
  const owner = as(OWNER1);
  const MINUTE = 60_000;
  const recentOf = async (site = SITE) => (await peek('sites', site, 'state', 'publish')).recent;
  /** Sets one person's tally by hand: this many times, the first of them so many minutes ago. */
  const plantTally = (email, count, minutesAgo) => byHand((db) => setDoc(doc(db, 'sites', SITE, 'state', 'publish'), { recent: { [email]: { since: Timestamp.fromMillis(Date.now() - minutesAgo * MINUTE), count } } }, { merge: true }));

  await refused('a first publish whose tally does not begin at one', publish(ed, EDITOR, 1, { counterExtra: { recent: { [EDITOR]: { since: serverTimestamp(), count: -100 } } } }));
  await refused('…or begins at a made-up time', publish(ed, EDITOR, 1, { counterExtra: { recent: { [EDITOR]: { since: madeUp, count: 1 } } } }));
  await allowed('publishing twice', (async () => {
    await publish(ed, EDITOR, 1);
    await publish(ed, EDITOR, 2);
  })());
  await allowed('an owner publishing after that', publish(owner, OWNER1, 3));
  const { since } = (await recentOf())[EDITOR];
  const others = (await recentOf())[OWNER1];
  const next = { since, count: 3 };
  const bent = [
    ['starting the hour again before it is over', { [EDITOR]: { since: serverTimestamp(), count: 1 } }],
    ['counting backwards', { [EDITOR]: { since, count: 1 } }],
    ['not counting this one', { [EDITOR]: { since, count: 2 } }],
    ['leaving the tally out', {}],
    ['moving the beginning of the hour', { [EDITOR]: { since: Timestamp.fromMillis(since.toMillis() - 59 * MINUTE), count: 3 } }],
    ['writing something that is not a number', { [EDITOR]: { since, count: '3' } }],
    ['adding a field of its own', { [EDITOR]: { since, count: 3, note: 'x' } }],
    ["using up somebody else's", { [EDITOR]: next, [OWNER1]: { since: others.since, count: 30 } }],
    ["giving somebody else's back", { [EDITOR]: next, [OWNER1]: { since: serverTimestamp(), count: 0 } }],
    ['making one up for somebody who has not published yet', { [EDITOR]: next, [OWNER2]: { since: serverTimestamp(), count: 30 } }],
    ["counting it as somebody else's", { [OWNER1]: { since: others.since, count: 2 } }],
  ];
  for (const [what, recent] of bent) await refused(`publishing while ${what}`, publish(ed, EDITOR, 4, { counterExtra: { recent } }));
  await allowed('publishing with the tally one further on', publish(ed, EDITOR, 4));

  await allowed('publishing 30 times within the hour', (async () => {
    for (let rev = 5; rev <= 31; rev++) await publish(ed, EDITOR, rev);
  })());
  await stored('all of them are counted', async () => (await recentOf())[EDITOR].count === 30);
  await refused('publishing once more', publish(ed, EDITOR, 32));
  await refused('…or another page', publish(ed, EDITOR, 1, { id: 'page.contact' }));
  await refused('…or starting the hour again', publish(ed, EDITOR, 32, { counterExtra: { recent: { [EDITOR]: { since: serverTimestamp(), count: 1 } } } }));
  await refused('…or taking the page off', publish(ed, EDITOR, 32, { action: 'remove' }));
  await refused('the same person with another sign-in, just made', publish(as(EDITOR, { hoursAgo: 0.001 }), EDITOR, 32));
  await allowed('somebody else publishing in the meantime', publish(owner, OWNER1, 32));
  await allowed('and taking the page off', publish(owner, OWNER1, 33, { action: 'remove' }));
  await refused('an editor at the limit putting it back', publish(ed, EDITOR, 34, { action: 'restore' }));

  await plantTally(OWNER1, 30, 59);
  await refused('an owner at the limit publishing', publish(owner, OWNER1, 34));
  await refused('…or taking a page off', publish(owner, OWNER1, 1, { action: 'remove', id: 'page.contact' }));
  await allowed('an owner at the limit putting a page back', publish(owner, OWNER1, 34, { action: 'restore' }));
  await stored('that is counted all the same', async () => (await recentOf())[OWNER1].count === 31);
  await refused('an owner at the limit calling something else putting a page back', publish(owner, OWNER1, 35, { action: 'restore' }));

  await plantTally(EDITOR, 30, 59);
  await refused('publishing when the hour is almost over', publish(ed, EDITOR, 35, { counterExtra: { recent: { [EDITOR]: { since: serverTimestamp(), count: 1 } } } }));
  await plantTally(EDITOR, 4, 61);
  const { since: long } = (await recentOf())[EDITOR];
  await refused('publishing when the hour is over, as if it were not', publish(ed, EDITOR, 35, { counterExtra: { recent: { [EDITOR]: { since: long, count: 5 } } } }));
  await allowed('publishing when the hour is over, which begins a new one', publish(ed, EDITOR, 35));
  await stored('that one begins at one', async () => (await recentOf())[EDITOR].count === 1 && Math.abs((await recentOf())[EDITOR].since.toMillis() - Date.now()) < 2 * MINUTE);

  // the counter as it was before there was a limit
  await byHand((db) => setDoc(doc(db, 'sites', SITE, 'state', 'publish'), { seq: 60, doc: ID, by: EDITOR2, at: madeUp }));
  await allowed('publishing with a counter that has no tally yet', publish(ed, EDITOR, 36));
  await stored('it has one then, and has moved on by one', async () => (await recentOf())[EDITOR].count === 1 && (await peek('sites', SITE, 'state', 'publish')).seq === 61);

  // each website by itself
  const both = as(EDITOR2);
  await plantTally(EDITOR2, 30, 5);
  await refused('someone who works on both websites publishing on the one where they are at the limit', publish(both, EDITOR2, 37));
  await allowed('…and on the other', publish(both, EDITOR2, 1, { site: 'hek', id: 'page.index', kind: 'hek' }));
}

/* =============================================================== 4. taking a page off the website and putting it back */
await reset();
{
  const ed = as(EDITOR);
  const old = as(EDITOR, { hoursAgo: 13 });
  /** Takes the page off (or puts it back) while also giving the website new words. */
  const slipIn = async (action, rev, withVersion, markedAs = rev) => {
    const b = await addPublish(writeBatch(ed), ed, EDITOR, rev, { action });
    b.set(doc(metaRef(ed), 'content', 'published'), { json: '{"title":"Slipped in"}', rev: markedAs, ...stamp(EDITOR) });
    if (withVersion) b.set(doc(metaRef(ed), 'versions', String(rev)), { json: '{"title":"Slipped in"}', ...stamp(EDITOR) });
    return b.commit();
  };
  await allowed('publishing the page these checks are about', publish(ed, EDITOR, 1));
  const published = await peek('sites', SITE, 'docs', ID, 'content', 'published');
  const publishedCopy = async (db) => {
    const p = (await getDoc(doc(metaRef(db), 'content', 'published'))).data();
    return p.json === published.json && p.rev === 1 && p.at.isEqual(published.at);
  };

  // Names and times are held to the truth here too, each on its own account: no new copy of the page is written in this
  // step, so nothing else would give a forged one away.
  const forged = [
    ['with the record naming someone else as the one who did it', { metaExtra: { publishedBy: OWNER1 } }],
    ["with the history line in someone else's name", { historyExtra: { by: OWNER1 } }],
    ['with a history line that names someone else as the author', { historyExtra: { author: OWNER1 } }],
    ["with the activity line in someone else's name", { log: { by: OWNER1 } }],
    ["with the publish counter moved in someone else's name (the email would name them)", { counterExtra: { by: OWNER1 } }],
    ['with the publish counter naming another page', { counterExtra: { doc: 'page.other' } }],
    ['with the publish counter set by hand', { counterExtra: { seq: 9 } }],
    ['with a made-up time', { metaExtra: { publishedAt: madeUp } }],
    ['with a time a day ahead (so that a picture added later would pass)', { metaExtra: { publishedAt: tomorrow() } }],
    ['with a made-up time on the history line', { historyExtra: { at: madeUp } }],
    ['with a made-up time on the activity line', { log: { at: madeUp } }],
    ['with a made-up time on the publish counter', { counterExtra: { at: madeUp } }],
    ['with the record pointing at the revision before', { metaExtra: { publishedRev: 1 } }],
  ];
  for (const [what, options] of forged) await refused(`taking a page off ${what}`, publish(ed, EDITOR, 2, { action: 'remove', ...options }));

  await refused('taking a page off with a sign-in from 13 hours ago', publish(old, EDITOR, 2, { action: 'remove' }));
  await refused('someone not on the list taking a page off', publish(as(OUTSIDER), OUTSIDER, 2, { action: 'remove' }));
  await refused('taking a page off but leaving the record saying it is on', publish(ed, EDITOR, 2, { action: 'remove', metaExtra: { deleted: false } }));
  await refused('taking a page off without its line in the history', publish(ed, EDITOR, 2, { action: 'remove', skip: ['history'] }));
  await refused('taking a page off without its line in the activity log', publish(ed, EDITOR, 2, { action: 'remove', skip: ['log'] }));
  await refused('taking a page off without moving the publish counter', publish(ed, EDITOR, 2, { action: 'remove', skip: ['counter'] }));
  await refused('taking a page off, logged as throwing a draft away', publish(ed, EDITOR, 2, { action: 'remove', log: { action: 'discard' } }));
  await refused('taking a page off, logged as publishing it', publish(ed, EDITOR, 2, { action: 'remove', log: { action: 'publish' } }));
  await refused('taking a page off, recorded and logged as a put-back', publish(ed, EDITOR, 2, { action: 'remove', historyExtra: { action: 'restore' }, log: { action: 'restore' } }));
  await refused('taking a page off, recorded and logged as publishing it', publish(ed, EDITOR, 2, { action: 'remove', historyExtra: { action: 'publish' }, log: { action: 'publish' } }));
  await refused('taking a page off while changing what the website shows', slipIn('remove', 2));
  await refused('taking a page off while changing what the website shows, marked as the revision published before', slipIn('remove', 2, false, 1));
  await refused('taking a page off while adding a version of the page', slipIn('remove', 2, true));
  await refused('taking a page off while adding a "version" of the page as it stands', publishAnd(ed, EDITOR, 2, (b, m) => b.set(doc(m, 'versions', '2'), { json: published.json, ...stamp(EDITOR) }), { action: 'remove' }));
  await refused('putting back a page that is on the website', publish(ed, EDITOR, 2, { action: 'restore' }));
  await refused('doing something else entirely to a page', publish(ed, EDITOR, 2, { action: 'delete-everything' }));
  await allowed('an editor taking a page off the website, on their own', publish(ed, EDITOR, 2, { action: 'remove' }));
  await stored('the record says so, and what the page said is still kept', async (db) => (await getDoc(metaRef(db))).data().deleted === true && (await publishedCopy(db)));

  for (const [what, options] of forged) await refused(`putting a page back ${what}`, publish(ed, EDITOR, 3, { action: 'restore', ...options }));
  await refused('taking off a page that is off already', publish(ed, EDITOR, 3, { action: 'remove' }));
  await refused('putting a page back with a sign-in from 13 hours ago', publish(old, EDITOR, 3, { action: 'restore' }));
  await refused('putting a page back but leaving the record saying it is off', publish(ed, EDITOR, 3, { action: 'restore', metaExtra: { deleted: true } }));
  await refused('putting a page back without its line in the history', publish(ed, EDITOR, 3, { action: 'restore', skip: ['history'] }));
  await refused('putting a page back without moving the publish counter', publish(ed, EDITOR, 3, { action: 'restore', skip: ['counter'] }));
  await refused('putting a page back, recorded as publishing it', publish(ed, EDITOR, 3, { action: 'restore', historyExtra: { action: 'publish' }, log: { action: 'publish' } }));
  await refused('putting a page back while changing what the website shows', slipIn('restore', 3));
  await refused('putting a page back while adding a version of the page', slipIn('restore', 3, true));
  await allowed('someone else putting the page back', publish(as(EDITOR2), EDITOR2, 3, { action: 'restore' }));
  // taking off and putting back move the record's time; the published copy keeps the moment its own words were published
  await stored('the page is back with the very words it had, still carrying the moment they were published', async (db) => {
    const m = (await getDoc(metaRef(db))).data();
    return m.deleted === false && m.publishedRev === 3 && m.publishedBy === EDITOR2 && !m.publishedAt.isEqual(published.at) && (await publishedCopy(db));
  });
  await allowed('taking it off again', publish(ed, EDITOR, 4, { action: 'remove' }));
  await allowed('publishing new words for a page that is off, which puts it on the website again', publish(ed, EDITOR, 5, { json: SECOND }));

  await allowed('taking off a page that was never edited here (it has no record yet)', publish(ed, EDITOR, 1, { action: 'remove', id: 'page.never-edited' }));
  await refused('putting back a page that was never taken off (it has no record yet)', publish(ed, EDITOR, 1, { action: 'restore', id: 'page.never-touched' }));
  await refused('removing the homepage', publish(as(OWNER1), OWNER1, 1, { action: 'remove', id: 'settings.home', kind: 'home' }));
  await refused('removing the menus', publish(as(OWNER1), OWNER1, 1, { action: 'remove', id: 'settings.site', kind: 'site' }));
  await refused('removing a Humrahe Khair page', publish(as(OWNER1), OWNER1, 1, { action: 'remove', site: 'hek', id: 'page.index', kind: 'hek' }));
}

/* =============================================================== 5. a change left waiting from when a second person had to approve */
{
  const ed = as(EDITOR);
  const other = as(EDITOR2);
  const owner = as(OWNER1);
  const waits = { pendingRev: 2, pendingBy: EDITOR, pendingAt: madeUp, pendingAction: 'publish' };
  const waitingIs = (json) => async (db) => {
    const waiting = await getDoc(doc(metaRef(db), 'content', 'pending'));
    return waiting.exists() && waiting.data().json === json && (await getDoc(metaRef(db))).data().pendingBy === EDITOR;
  };

  // ---- no new request can be made
  await reset();
  await refused('asking for approval, as the editor used to', askAsBefore(ed, EDITOR, 1));
  await refused('asking for approval, logged as throwing a draft away', askAsBefore(ed, EDITOR, 1, { log: { action: 'discard' } }));
  await refused('asking for a page to be removed', askAsBefore(ed, EDITOR, 1, { action: 'remove' }));
  const claims = (rev) => ({ pendingRev: rev, pendingBy: EDITOR, pendingAt: serverTimestamp(), pendingAction: 'publish' });
  await leaveDraft(); // now at revision 1
  for (const action of ['request', 'save', 'discard']) await refused(`asking for approval of a draft from before, logged as "${action}"`, askAsBefore(ed, EDITOR, 2, { log: { action } }));

  // ---- its author publishes it
  await reset();
  await seedWaiting();
  await allowed('the author reading what they had asked to publish', getDoc(doc(metaRef(ed), 'content', 'pending')));
  await refused('the author publishing it with a sign-in from 13 hours ago', publish(as(EDITOR, { hoursAgo: 13 }), EDITOR, 3, { clears: ['pending'] }));
  await refused('publishing it while the record still says a request is waiting', publish(ed, EDITOR, 3, { metaExtra: waits }));
  await allowed('the author publishing their own waiting change, on their own', publish(ed, EDITOR, 3, { clears: ['pending'] }));
  await stored('it is on the website in their name, and nothing waits any more', async (db) => {
    const m = (await getDoc(metaRef(db))).data();
    const p = (await getDoc(doc(metaRef(db), 'content', 'published'))).data();
    return p.json === '{"title":"About us"}' && p.by === EDITOR && m.publishedRev === 3 && m.pendingRev === 0 && !('pendingBy' in m) && !(await getDoc(doc(metaRef(db), 'content', 'pending'))).exists();
  });
  await reset();
  await seedWaiting();
  await allowed('the author publishing something else in its place', publish(ed, EDITOR, 3, { json: SECOND, clears: ['pending'] }));

  // ---- the largest step there is: it clears both a stored draft and the author's own waiting change, on a page with the
  //      longest name and the most words allowed. (Google stops the rules after so many steps of working; the emulator does too.)
  await reset();
  const LONG = `page.${'a'.repeat(175)}`;
  const TITLE = 'A'.repeat(400);
  const most = (word) => JSON.stringify({ title: word, body: 'x'.repeat(799900) });
  await byHand(async (db) => {
    const m = metaRef(db, SITE, LONG);
    await setDoc(m, { kind: 'page', title: TITLE, rev: 7, publishedRev: 5, publishedBy: OWNER2, publishedAt: madeUp, hasDraft: true, deleted: false, ...waits, pendingRev: 6, pendingBy: MEMBER, by: EDITOR2, at: madeUp });
    for (const [which, rev] of [['published', 5], ['pending', 6], ['draft', 7]]) await setDoc(doc(m, 'content', which), { json: most(which), rev, by: MEMBER, at: madeUp });
    // with everybody's tally of the hour in the counter, and the last change of theirs that is still within it
    const since = Timestamp.fromMillis(Date.now() - 59 * 60_000);
    const recent = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`person.${i}@example.org`, { since, count: 30 }]));
    await setDoc(doc(db, 'sites', SITE, 'state', 'publish'), { seq: 41, doc: LONG, by: OWNER2, at: madeUp, recent: { ...recent, [MEMBER]: { since, count: 29 } } });
  });
  await allowed(
    'the author publishing the longest page there can be, clearing a stored draft and their own waiting change in the same step',
    publish(as(MEMBER, { provider: 'saml.fd' }), MEMBER, 8, { id: LONG, json: most('new'), clears: ['draft', 'pending'], metaExtra: { title: TITLE }, historyExtra: { title: TITLE }, log: { title: TITLE } }),
  );
  await stored('it is published, and neither the draft nor the waiting change is left', async (db) => {
    const m = metaRef(db, SITE, LONG);
    const left = await Promise.all(['draft', 'pending'].map(async (which) => (await getDoc(doc(m, 'content', which))).exists()));
    return !left.includes(true) && (await getDoc(doc(m, 'content', 'published'))).data().rev === 8 && (await getDoc(doc(db, 'sites', SITE, 'state', 'publish'))).data().seq === 42;
  });

  // ---- nobody else can take it over, wipe it, or publish it by the back door
  await reset();
  await seedWaiting();
  for (const [who, db, email] of [['another editor', other, EDITOR2], ['an owner', owner, OWNER1]]) {
    await refused(`${who} publishing a change of their own and wiping the one that waits`, publish(db, email, 3, { json: SECOND, clears: ['pending'] }));
    await refused(`${who} wiping it from the record only`, publish(db, email, 3, { json: SECOND }));
    await refused(`${who} deleting its words while the record says it still waits`, publish(db, email, 3, { json: SECOND, clears: ['pending'], metaExtra: waits }));
    await refused(`${who} putting their own name on it`, publish(db, email, 3, { json: SECOND, metaExtra: { ...waits, pendingBy: email } }));
    await refused(`${who} overwriting its words`, setDoc(doc(metaRef(db), 'content', 'pending'), { json: '{"title":"Swapped"}', rev: 2, ...stamp(email) }));
    await refused(`${who} taking the page off the website and wiping it`, publish(db, email, 3, { action: 'remove', clears: ['pending'] }));
  }
  const swapWords = (rev) => (b, m) => b.set(doc(m, 'content', 'pending'), { json: '{"title":"Swapped"}', rev, ...stamp(EDITOR) });
  await refused('another editor throwing it away', discard(other, EDITOR2, 3, { clears: ['pending'] }));
  await refused('an owner throwing it away', discard(owner, OWNER1, 3, { clears: ['pending'] }));
  await refused('its author deleting its words while the request stays', discard(ed, EDITOR, 3, { clears: ['pending'], metaExtra: waits }));
  await refused('its author publishing and writing new words there', publishAnd(ed, EDITOR, 3, swapWords(3), { metaExtra: waits }));
  await leaveDraft({ by: OWNER1 }); // beside it, at revision 3
  await refused('another editor throwing the waiting change away together with an old draft', discard(other, EDITOR2, 4, { clears: ['draft', 'pending'] }));
  await refused('another editor throwing the old draft away and wiping the request from the record', discard(other, EDITOR2, 4, { metaExtra: { pendingRev: 0, pendingBy: undefined, pendingAt: undefined, pendingAction: undefined } }));
  await stored("after all that it is still there, in its author's name", waitingIs('{"title":"About us"}'));
  await allowed('another editor throwing the old draft away, leaving it alone', discard(other, EDITOR2, 4));
  await allowed('someone else publishing a change of their own, leaving it alone', publish(other, EDITOR2, 5, { json: SECOND, metaExtra: waits }));
  await stored('it is still waiting for its author', waitingIs('{"title":"About us"}'));
  await allowed('its author publishing it after that', publish(ed, EDITOR, 6, { clears: ['pending'] }));

  // ---- taking the page off the website, or putting it back, changes no words: what waits stays, whoever does it
  await reset();
  await seedWaiting();
  await allowed('someone else taking the page off the website, leaving it alone', publish(other, EDITOR2, 3, { action: 'remove', metaExtra: waits }));
  await refused('someone else putting the page back and wiping it', publish(other, EDITOR2, 4, { action: 'restore', clears: ['pending'] }));
  await refused('its author putting the page back and making it look newly asked for', publish(ed, EDITOR, 4, { action: 'restore', metaExtra: claims(4) }));
  await refused('its author putting the page back and clearing only half of the request', publish(ed, EDITOR, 4, { action: 'restore', metaExtra: { pendingBy: EDITOR } }));
  await allowed('its author putting the page back', publish(ed, EDITOR, 4, { action: 'restore', metaExtra: waits }));
  await stored('their change still waits for them', waitingIs('{"title":"About us"}'));
  await allowed('its author publishing it then', publish(ed, EDITOR, 5, { clears: ['pending'] }));
  await refused('taking a page off with a new request for approval slipped in', publish(ed, EDITOR, 6, { action: 'remove', metaExtra: claims(6) }));
  await refused('the same for a page that has no record yet', publish(ed, EDITOR, 1, { action: 'remove', id: 'page.never-edited', metaExtra: claims(1) }));

  // ---- its author can throw it away instead; that is not publishing, so the remembered sign-in will do. It cannot become a
  //      draft any more.
  const remembered = as(EDITOR, { hoursAgo: 29 * 24 });
  const gone = async (db) => !(await getDoc(doc(metaRef(db), 'content', 'pending'))).exists() && !(await getDoc(doc(metaRef(db), 'content', 'draft'))).exists() && (await getDoc(metaRef(db))).data().pendingRev === 0;
  await reset();
  await seedWaiting();
  for (const [who, db, email] of [['its author', ed, EDITOR], ['an owner', owner, OWNER1], ['another editor', other, EDITOR2]]) await refused(`${who} turning it into the draft, as before`, sendBack(db, email, 3));
  await refused('its author throwing it away without the activity line', discard(ed, EDITOR, 3, { clears: ['pending'], skipLog: true }));
  await refused('its author throwing it away while also publishing', discard(ed, EDITOR, 3, { clears: ['pending'], metaExtra: { publishedRev: 3, publishedBy: EDITOR, publishedAt: serverTimestamp() } }));
  await refused("its author leaving it there, but in somebody else's name", discard(ed, EDITOR, 3, { clears: [], metaExtra: { ...waits, pendingBy: OWNER1 } }));
  await refused('its author throwing it away with a draft left in its place', discard(ed, EDITOR, 3, { clears: ['pending'], metaExtra: { hasDraft: true } }));
  await stored('after all those attempts, what was waiting is still there', waitingIs('{"title":"About us"}'));
  await allowed('its author throwing it away, with a remembered sign-in from 29 days ago', discard(remembered, EDITOR, 3, { clears: ['pending'] }));
  await stored('nothing waits any more', gone);
  await reset();
  await seedWaiting();
  await leaveDraft(); // beside it, at revision 3
  await allowed('its author throwing it away together with an old draft, in one step', discard(ed, EDITOR, 4, { clears: ['draft', 'pending'] }));
  await stored('neither is left', gone);

  // ---- one that asked to remove a page, or to put it back, has no content of its own
  await reset();
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  await refused('someone else taking the page off and clearing the request to do so', publish(other, EDITOR2, 3, { action: 'remove' }));
  await allowed('the person who asked for the page to be removed taking it off themselves', publish(ed, EDITOR, 3, { action: 'remove' }));
  await reset();
  await seedWaiting({ action: 'remove', published: '{"title":"About"}' });
  await allowed('the person who asked for the page to be removed dropping that instead', discard(ed, EDITOR, 3, { clears: ['pending'] }));
  await reset();
  await seedWaiting({ action: 'restore', published: '{"title":"About"}' });
  await allowed('the person who asked for the page to be put back doing it themselves', publish(ed, EDITOR, 3, { action: 'restore' }));
}

/* =============================================================== 6. who may edit: two owners, always, each with a recent sign-in */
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
  // the sign-in must be as recent as for publishing (two sessions stolen long ago could otherwise add an owner of their own)
  for (const [when, hoursAgo] of [['12 hours and a minute', 12 + 1 / 60], ['29 days', 29 * 24]]) {
    const old1 = as(OWNER1, { hoursAgo });
    const old2 = as(OWNER2, { hoursAgo });
    await refused(`asking to add someone with a sign-in from ${when} ago`, request(old1, OWNER1, NEW));
    await allowed('asking for it with a recent one', request(o1, OWNER1, NEW));
    await refused(`changing that request with a sign-in from ${when} ago`, request(old1, OWNER1, NEW, { role: 'owner' }));
    await refused(`declining it with a sign-in from ${when} ago`, deleteDoc(doc(old2, 'peopleRequests', NEW)));
    await refused(`approving it with a sign-in from ${when} ago`, grant(old2, OWNER2, NEW));
    await allowed('looking at the list and the requests with that sign-in', Promise.all([getDocs(collection(old2, 'editors')), getDocs(collection(old2, 'peopleRequests'))]));
    await allowed('approving it with a recent one', grant(o2, OWNER2, NEW));
    await refused(`asking to remove someone with a sign-in from ${when} ago`, request(old1, OWNER1, NEW, { action: 'remove' }));
    await allowed('asking for that with a recent one', request(o1, OWNER1, NEW, { action: 'remove' }));
    await refused(`approving a removal with a sign-in from ${when} ago`, remove(old2, OWNER2, NEW));
    await allowed('approving it with one from 11 hours 59 minutes ago', remove(as(OWNER2, { hoursAgo: 12 - 1 / 60 }), OWNER2, NEW));
  }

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
  // (the "solo" flag of the old testing mode no longer does anything)
  await byHand((db) => setDoc(doc(db, 'editors', OWNER1), { name: 'Test', role: 'owner', sites: ['zh', 'hek'], solo: true }));
  await refused('the owner who asked approving it themselves, with the old testing flag on their entry', grant(o1, OWNER1, NEW));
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

/* =============================================================== 7. pictures and the other log lines */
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
  // publish step refuses a picture stored after the page that shows it was published
  await refused('a picture stamped with a made-up time', setDoc(media(ed, fingerprint(pixels(13))), picture(pixels(13), { at: Timestamp.fromMillis(1795000000000) })));
  await refused('a picture stamped a minute early, to look as if it was there before a page was published', setDoc(media(ed, fingerprint(pixels(14))), picture(pixels(14), { at: Timestamp.fromMillis(Date.now() - 60000) })));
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

  // the emails waiting to be sent hold everyone's address: only the Cloud Function touches them
  const letter = { to: [OWNER1], message: { subject: 'Zahra Hasanaat: About was changed', text: 'x', html: 'x' } };
  await byHand((db) => setDoc(doc(db, 'mail', 'zh.1'), letter));
  for (const [who, db] of [['a stranger', anonymous()], ['someone not on the list', as(OUTSIDER)], ['an editor', ed], ['an owner', as(OWNER1)]]) {
    await refused(`${who} reading an email that waits to be sent`, getDoc(doc(db, 'mail', 'zh.1')));
    await refused(`${who} listing the emails`, getDocs(collection(db, 'mail')));
    await refused(`${who} writing an email`, setDoc(doc(db, 'mail', 'mine'), letter));
    await refused(`${who} changing one`, updateDoc(doc(db, 'mail', 'zh.1'), { to: [OUTSIDER] }));
    await refused(`${who} deleting one`, deleteDoc(doc(db, 'mail', 'zh.1')));
  }
  await refused('an editor slipping an email of their own in while publishing', publishAnd(ed, EDITOR, 1, (b) => b.set(doc(ed, 'mail', 'zh.2'), letter)));
  await stored('the email is still there, exactly as it was, and there is no other', async (db) => {
    const all = (await getDocs(collection(db, 'mail'))).docs;
    return all.length === 1 && all[0].id === 'zh.1' && JSON.stringify(all[0].data().to) === JSON.stringify([OWNER1]);
  });

  // what became of the last notice: every owner may see it, and nobody can make it look better than it is
  const notice = (db, site = SITE) => doc(db, 'sites', site, 'state', 'notice');
  await byHand((db) => setDoc(notice(db), { state: 'failed', at: madeUp, since: madeUp }));
  await allowed('an owner seeing what became of the last notice', getDoc(notice(as(OWNER1))));
  await refused('an editor seeing it', getDoc(notice(ed)));
  await refused('someone not on the list seeing it', getDoc(notice(as(OUTSIDER))));
  await refused('an owner seeing one of a made-up site', getDoc(notice(as(OWNER1), 'other')));
  for (const [who, db] of [['an editor', ed], ['an owner', as(OWNER1)]]) {
    await refused(`${who} saying that it was sent`, updateDoc(notice(db), { state: 'sent' }));
    await refused(`${who} writing a new one`, setDoc(notice(db, 'hek'), { state: 'sent', at: serverTimestamp(), since: null }));
    await refused(`${who} deleting it`, deleteDoc(notice(db)));
  }
}

/* =============================================================== 8. holes found by the security reviews, now closed */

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

// ---- documents: someone who has lost their access can no longer publish, however fresh their sign-in
await reset();
{
  const o1 = as(OWNER1);
  const o2 = as(OWNER2);
  const o3 = as(OWNER3);
  const nothingPublished = async (db) => !(await getDoc(doc(metaRef(db), 'content', 'published'))).exists() && (await getDoc(metaRef(db))).data().publishedRev === 0;

  await seedWaiting(); // EDITOR has a change waiting from before
  await allowed('an owner asking to remove that editor', askPerson(o1, OWNER1, EDITOR, { name: 'Test', role: 'editor', sites: ['zh'], action: 'remove' }));
  await allowed('another owner approving that removal', approvePerson(o2, OWNER2, EDITOR));
  await refused('the removed editor publishing their waiting change', publish(as(EDITOR), EDITOR, 3, { clears: ['pending'] }));
  await refused('the removed editor publishing something else', publish(as(EDITOR), EDITOR, 1, { id: 'page.contact' }));
  await refused('the removed editor throwing their waiting change away', discard(as(EDITOR), EDITOR, 3, { clears: ['pending'] }));
  await stored('nothing was published', nothingPublished);
  await allowed('an owner publishing that page, which leaves what waits alone', publish(o3, OWNER3, 3, { metaExtra: { pendingRev: 2, pendingBy: EDITOR, pendingAt: madeUp, pendingAction: 'publish' } }));

  await reset();
  await seedWaiting({ by: EDITOR2 }); // EDITOR2 works on both sites
  await allowed('an owner asking to move an editor off this site', askPerson(o1, OWNER1, EDITOR2, { name: 'Test', role: 'editor', sites: ['hek'], action: 'add' }));
  await allowed('another owner approving the move', approvePerson(o2, OWNER2, EDITOR2));
  await refused('that editor publishing their waiting change on the site they were moved off', publish(as(EDITOR2), EDITOR2, 3, { clears: ['pending'] }));
  await stored('again nothing was published', nothingPublished);
  await allowed('that editor publishing on the site they still have', publish(as(EDITOR2), EDITOR2, 1, { site: 'hek', id: 'page.index', kind: 'hek' }));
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
  await refused('publishing with a log line that names a person', publish(as(EDITOR), EDITOR, 1, { log: { person: NEW } }));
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

// ---- lookups: Google limits how many other documents the rules may look up in one commit, and publishing is
//      up to eight writes. Looking the same document up two ways (exists and get) counts twice.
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

/* =============================================================== 9. what follows a publish: the email to everyone */
{
  await reset();
  const server = getFirestore(initializeApp({ projectId: 'demo-zh-editor' })); // as the Cloud Functions reach the database
  const EVERYONE = [OWNER1, OWNER2, OWNER3, EDITOR, EDITOR2, MEMBER].sort().join();
  const truth = (name, ok, detail = '') => check(`should be TRUE: ${name}`, ok ? Promise.resolve() : Promise.reject(new Error(String(detail) || 'it is not')));
  const letters = async () => (await server.collection('mail').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const noLetters = async () => Promise.all((await server.collection('mail').listDocuments()).map((d) => d.delete()));
  /** The publish counter as the function is handed it: as the change left it. */
  const counter = async (site = 'zh') => (await server.doc(`sites/${site}/state/publish`).get()).data();
  const tell = async (site = 'zh', more = {}) => tellEveryone(server, { site, change: await counter(site), editor: 'https://editor.example.org', ...more });
  /** What the editor is told about the last email, in words: state, whose time it has, and since when nobody was told. */
  const noticeNow = async (site = 'zh') => {
    const { state, at, since, ...more } = (await server.doc(`sites/${site}/state/notice`).get()).data() || {};
    return { state, at: at && at.toMillis(), since: since && since.toMillis(), more: Object.keys(more).join() };
  };
  const ed = as(EDITOR);

  await allowed('an editor publishing a page under a title that is meant to be HTML', publish(ed, EDITOR, 1, { historyExtra: { title: '<img src=x onerror=alert(1)> & "us"' } }));
  const first = await counter();
  const id = await tell();
  let [letter, ...more] = await letters();
  await truth('one publish is one email, named after it', !!letter && !more.length && letter.id === id && id === `zh.1.${first.at.toMillis()}`, id);
  await truth('it goes to everyone on the list', !!letter && [...letter.to].sort().join() === EVERYONE, letter && letter.to);
  await truth('it is in the form the extension reads, and holds nothing else', !!letter && Object.keys(letter).sort().join() === 'id,message,replyTo,to' && letter.replyTo === [OWNER1, OWNER2, OWNER3].sort().join(', ') && Object.keys(letter.message).sort().join() === 'html,subject,text');
  await truth('it says who, which website and which page', !!letter && letter.message.text.startsWith(`${EDITOR} published "<img src=x onerror=alert(1)> & "us"" (about.html) on the Zahra Hasanaat website.`), letter && letter.message.text);
  await truth('what the person typed is only ever text in it', !!letter && !letter.message.html.includes('<img') && letter.message.html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;us&quot;'), letter && letter.message.html);
  await truth('the same change announced twice is still one email', (await tell()) === null && (await letters()).length === 1);
  let notice = await noticeNow();
  await truth('the editor can see that an email is written, and not sent yet', notice.state === 'written' && notice.at === first.at.toMillis() && notice.since === notice.at && !notice.more, JSON.stringify(notice));

  await allowed('an owner taking the page off the website', publish(as(OWNER1), OWNER1, 2, { action: 'remove' }));
  await tell();
  [, letter] = (await letters()).sort((a, b) => a.id.localeCompare(b.id));
  await truth('the next change is an email of its own', !!letter && letter.message.text.startsWith(`${OWNER1} took "About" (about.html) off the Zahra Hasanaat website.`), letter && letter.message.text);
  await noLetters();
  await tellEveryone(server, { site: 'zh', change: first, editor: 'https://editor.example.org' });
  [letter] = await letters();
  await truth('an announcement that arrives late still tells of its own change, not of the newest', !!letter && letter.message.text.startsWith(`${EDITOR} published `), letter && letter.message.text);
  const second = await counter();
  notice = await noticeNow();
  await truth('and the editor keeps to the newest', notice.at === second.at.toMillis() && notice.since === first.at.toMillis(), JSON.stringify(notice));

  // what is new in the page, compared with what the website had before
  await noLetters();
  const words = (...links) => JSON.stringify({ title: 'About us', body: { type: 'root', children: links.map((url) => ({ type: 'a', url, children: [{ type: 'text', text: 'here' }] })) } });
  const latest = async () => (await letters()).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).at(-1)?.message.text || '';
  await allowed('an editor publishing a page with a link to another website', publish(ed, EDITOR, 3, { json: words('https://known.example/a') }));
  await tell();
  await allowed('an owner taking it off again', publish(as(OWNER1), OWNER1, 4, { action: 'remove' }));
  await allowed('and putting it back', publish(as(OWNER1), OWNER1, 5, { action: 'restore' }));
  await tell();
  await truth('putting a page back adds no words, so none are listed', (await latest()).includes('back on the') && !/new|known/i.test(await latest()), await latest());
  await allowed('an editor publishing it with one more link', publish(ed, EDITOR, 6, { json: words('https://known.example/a', 'https://evil.example/pay', 'mailto:pay@evil.example') }));
  await tell();
  await truth(
    'the email lists what the page did not have when it was last published, however often it was taken off in between',
    (await latest()).includes('New links to other websites:\n- evil[.]example/pay\n') && (await latest()).includes('New email addresses:\n- pay(at)evil[.]example\n') && !(await latest()).includes('known'),
    await latest(),
  );
  await allowed('an editor publishing a page for the first time', publish(ed, EDITOR, 1, { id: 'page.new-page', json: words('https://known.example/a') }));
  await tell();
  await truth('of a page that is new, everything is', (await latest()).includes('This is its first version from the editor') && (await latest()).includes('- known[.]example/a'), await latest());
  await allowed('an editor publishing something that cannot be read', publish(ed, EDITOR, 7, { json: '{"title":' }));
  await tell();
  await truth('of a page that cannot be read, the email says so, and goes out all the same', (await latest()).startsWith(`${EDITOR} published `) && (await latest()).includes('What is new in it could not be listed.'), await latest());
  await allowed('an editor putting it right', publish(ed, EDITOR, 8, { json: words('https://known.example/a') }));
  await tell();
  await truth('and of the version after that one, everything is new', (await latest()).includes('- known[.]example/a'), await latest());
  await allowed('an editor publishing a page that is nested without end', publish(ed, EDITOR, 9, { json: `${'['.repeat(60_000)}"https://evil.example"${']'.repeat(60_000)}` }));
  await tell();
  await truth('a page nested without end hides nothing', (await latest()).includes('- evil[.]example'), await latest());

  await noLetters();
  await truth('a change from more than a day ago (a copied database) is not news', (await tell('zh', { now: Date.now() + 25 * 60 * 60_000 })) === null && !(await letters()).length);
  let said = '';
  for (const [site, change] of [['zh-rehearsal', first], ['zh', { ...first, doc: 'page.about/history/1' }], ['zh', { ...first, doc: 'activity' }], ['zh', { doc: 'page.about' }]]) {
    if (await tellEveryone(server, { site, change, editor: 'https://editor.example.org' })) said += `${site}/${change.doc} `;
  }
  await truth('and nothing is written for anything that is not a page of one of the two websites', !said && !(await letters()).length, said);

  // when the database does not answer: an error, so that Google runs the function again; and nothing is half done
  const unable = { doc: (path) => server.doc(path), collection: (path) => server.collection(path), runTransaction: async () => Promise.reject(new Error('the database does not answer')) };
  await server.doc('sites/zh/state/notice').delete();
  const failed = await tellEveryone(unable, { site: 'zh', change: await counter(), editor: 'https://editor.example.org' }).then(() => '', (e) => e.message);
  await truth('an email that cannot be written now is an error, so it is tried again', failed === 'the database does not answer' && !(await letters()).length && !(await noticeNow()).state, failed);
  await truth('and the next try writes it, once', !!(await tell()) && (await tell()) === null && (await letters()).length === 1 && (await noticeNow()).state === 'written');

  // what became of it: the extension writes that beside the email, under "delivery"
  {
    const waited = [];
    const newest = await counter();
    const ours = `zh.${newest.seq}.${newest.at.toMillis()}`;
    /** The extension says something about an email, and the function follows. */
    const delivered = async (state, attempts, name = ours) => {
      await server.doc(`mail/${name}`).set({ delivery: { state, attempts, error: state === 'ERROR' ? `Error: no mailbox ${EDITOR}` : null } }, { mergeFields: ['delivery'] });
      return followDelivery(server, name, async (ms) => waited.push(ms));
    };
    const stateOf = async (name = ours) => (await server.doc(`mail/${name}`).get()).data().delivery.state;
    await truth('while it is being sent there is nothing to tell', (await delivered('PROCESSING', 0)) === null && (await delivered('PENDING', 0)) === null && (await noticeNow()).state === 'written');
    let what = await delivered('ERROR', 1);
    notice = await noticeNow();
    await truth('when it could not be sent, the editor is told at once', what === 'failed' && notice.state === 'failed' && notice.since === newest.at.toMillis(), JSON.stringify([what, notice]));
    await truth('without the reason, which can hold an address', !JSON.stringify((await server.doc('sites/zh/state/notice').get()).data()).includes('@'));
    await truth('and a minute later it is tried again', waited.join() === '60000' && (await stateOf()) === 'RETRY', waited.join());
    await delivered('ERROR', 2);
    await truth('and once more, after two', waited.join() === '60000,120000' && (await stateOf()) === 'RETRY', waited.join());
    await delivered('ERROR', 3);
    await truth('but not without end', waited.length === 2 && (await stateOf()) === 'ERROR', waited.join());
    // tried by hand meanwhile (the console, or the extension itself): not a second time
    await server.doc(`mail/${ours}`).update({ 'delivery.state': 'ERROR', 'delivery.attempts': 1 });
    await followDelivery(server, ours, async () => server.doc(`mail/${ours}`).update({ 'delivery.state': 'SUCCESS', 'delivery.attempts': 2 }));
    await truth('one that was sent while this waited is not sent again', (await stateOf()) === 'SUCCESS');
    what = await delivered('SUCCESS', 2);
    notice = await noticeNow();
    await truth('once it is sent, the editor has nothing to warn of', what === 'sent' && notice.state === 'sent' && !notice.since, JSON.stringify([what, notice]));

    await allowed('one more change', publish(ed, EDITOR, 10));
    await tell();
    const later = await counter();
    notice = await noticeNow();
    await truth('the next change waits for its own email', notice.state === 'written' && notice.at === later.at.toMillis() && notice.since === later.at.toMillis(), JSON.stringify(notice));
    await delivered('ERROR', 3);
    await truth('news of an older email does not touch it', (await noticeNow()).state === 'written');
    await server.doc('mail/a-try').set({ to: [OWNER1], message: { subject: 'A try', text: 'A try' } });
    await truth('an email added by hand, to try the extension, is no news either', (await delivered('ERROR', 1, 'a-try')) === null && (await stateOf('a-try')) === 'ERROR' && (await noticeNow()).state === 'written');
  }

  // a change to the People list: an email to everyone on it, and to the person concerned, wherever the change was made
  const NEW = 'new.person@example.org';
  const entry = async () => (await server.doc(`editors/${NEW}`).get()).data();
  {
    let count = 0;
    /** Makes one change to that person's entry, and tells of it as the function does; answers the email. */
    const changed = async (how) => {
      const was = await entry();
      await how();
      const change = { person: NEW, was, is: await entry(), at: Date.now(), id: `change/${++count}`, editor: 'https://editor.example.org' };
      const id = await tellOfAccess(server, change);
      await truth('the same change announced twice is still one email', (await tellOfAccess(server, change)) === null);
      return id && (await server.doc(`mail/${id}`).get()).data();
    };
    const [o1, o2] = [as(OWNER1), as(OWNER2)];
    const approved = (body) => async () => {
      await askPerson(o1, OWNER1, NEW, body);
      await approvePerson(o2, OWNER2, NEW);
    };
    let it = await changed(approved());
    await truth('someone added is an email to everyone, and to them', it.to.slice().sort().join() === [...EVERYONE.split(','), NEW].sort().join() && it.replyTo === [OWNER1, OWNER2, OWNER3].sort().join(', '), JSON.stringify(it));
    await truth('which says who did it, and at whose wish', it.message.text.startsWith(`${OWNER2} added ${NEW} as an editor of Zahra Hasanaat, as ${OWNER1} had asked.`), it.message.text);
    it = await changed(approved({ role: 'owner', sites: ['zh', 'hek'] }));
    await truth('so is someone given other rights', it.message.text.startsWith(`${OWNER2} made ${NEW} an owner`), it.message.text);
    await truth('a new name alone is no news', (await changed(approved({ role: 'owner', sites: ['zh', 'hek'], name: 'Another name' }))) === null);
    it = await changed(() => server.doc(`editors/${NEW}`).update({ role: 'editor', sites: ['hek'] }));
    await truth('a change made in the console, soon after one in the editor, is said to be that', it.message.text.startsWith(`${NEW} was made an editor of Humrahe Khair. This was not done in the editor`), it.message.text);
    it = await changed(approved({ action: 'remove', sites: ['hek'] }));
    await truth('someone taken off hears of it as well', it.to.includes(NEW) && it.message.text.startsWith(`${OWNER2} took ${NEW} off the list, as ${OWNER1} had asked.`), JSON.stringify(it));
    const [last] = (await letters()).filter((l) => l.id.startsWith('people.')).slice(-1);
    const before = await noticeNow();
    await server.doc(`mail/${last.id}`).update({ delivery: { state: 'ERROR', attempts: 1 } });
    const waited = [];
    await truth('and such an email is tried again too', (await followDelivery(server, last.id, async (ms) => waited.push(ms))) === 'failed' && waited.join() === '60000' && (await server.doc(`mail/${last.id}`).get()).data().delivery.state === 'RETRY');
    await truth('without a word about the websites', JSON.stringify(await noticeNow()) === JSON.stringify(before));
  }

  // the functions themselves, with GitHub played by the test
  if (fs.existsSync('cms/functions/node_modules/firebase-functions/package.json')) {
    const log = [];
    const real = { fetch: globalThis.fetch, info: console.info, error: console.error };
    console.info = console.error = (...line) => log.push(line.join(' '));
    const TOKEN = 'only_a_test_0123456789';
    process.env.GITHUB_PUBLISH_TOKEN = TOKEN;
    const { followEmail, startPublish, tellOfAccess: onAccess, tellPeople } = await import('../functions/index.js');
    Object.assign(console, { info: real.info, error: real.error });
    let asked = [];
    let github = () => new Response(null, { status: 204 });
    globalThis.fetch = async (url, options) => {
      if (!String(url).startsWith('https://api.github.com/')) return real.fetch(url, options);
      asked.push(JSON.parse(options.body));
      return github();
    };
    const FILES = 'projects/demo-zh-editor/databases/(default)/documents';
    /** A document in the database's own form, as Google puts it in an announcement. */
    const now = async (path) => (await real.fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/${FILES}/${path}`, { headers: { Authorization: 'Bearer owner' } })).json();
    /** Announces one change to a document to one function, as Google does. */
    const announce = (to, document, value, oldValue) =>
      to({
        specversion: '1.0',
        id: 'a-test',
        type: 'google.cloud.firestore.document.v1.written',
        source: '//firestore.googleapis.com/projects/demo-zh-editor/databases/(default)',
        subject: `documents/${document}`,
        time: new Date().toISOString(),
        datacontenttype: 'application/json',
        project: 'demo-zh-editor',
        location: 'asia-south1',
        database: '(default)',
        namespace: '(default)',
        document,
        data: value ? { value, ...(oldValue && { oldValue }) } : { oldValue: oldValue || { name: `${FILES}/${document}`, fields: {} } },
      });
    /** Tells both of them of one change to the publish counter; answers what GitHub was asked, and the emails there are then. */
    const published = async (site, value) => {
      await noLetters();
      asked = [];
      for (const to of [startPublish, tellPeople]) await announce(to, `sites/${site}/state/publish`, value);
      return { asked: JSON.stringify(asked), letters: await letters() };
    };
    try {
      const counted = await now('sites/zh/state/publish');
      let done = await published('zh', counted);
      await truth('a change starts the publish workflow and writes its email', done.asked === '[{"ref":"main"}]' && done.letters.length === 1, JSON.stringify(done));
      await truth("the email leads to this project's editor", done.letters.length === 1 && done.letters[0].message.text.includes('https://demo-zh-editor.web.app'), JSON.stringify(done.letters));

      await noLetters();
      asked = [];
      await announce(startPublish, 'sites/zh/state/publish', counted);
      await truth('the two are functions of their own: one starts the workflow', asked.length === 1 && !(await letters()).length);
      asked = [];
      await announce(tellPeople, 'sites/zh/state/publish', counted);
      await truth('and the other writes the email', !asked.length && (await letters()).length === 1);
      const how = [startPublish, tellPeople, onAccess, followEmail].map(({ __endpoint: e }) => `${e.eventTrigger.retry} ${(e.secretEnvironmentVariables || []).map((s) => s.key).join()} ${e.region}`);
      await truth('Google runs the ones about the email again when they fail, and only the first is given the GitHub token', how.join('; ') === 'false GITHUB_PUBLISH_TOKEN asia-south1; true  asia-south1; true  asia-south1; true  asia-south1', how.join('; '));

      github = () => {
        throw new Error(`GitHub cannot be reached with ${TOKEN}`);
      };
      done = await published('zh', counted);
      await truth('when GitHub cannot be reached, the email is written all the same', done.letters.length === 1 && log.some((line) => line.includes('GitHub could not be reached')), log.join(' | '));
      github = () => new Response(null, { status: 204 });

      // the function's own connection to the database, made to fail
      const itsOwn = createRequire(new URL('../functions/index.js', import.meta.url))('firebase-admin/firestore').getFirestore();
      await noLetters();
      itsOwn.runTransaction = async () => Promise.reject(new Error('the database does not answer'));
      const answer = await announce(tellPeople, 'sites/zh/state/publish', counted).then(() => 'fine', (e) => e.message);
      delete itsOwn.runTransaction;
      await truth('when the email cannot be written, the function fails, so Google runs it again', answer === 'the database does not answer' && !(await letters()).length, answer);
      await announce(tellPeople, 'sites/zh/state/publish', counted);
      await announce(tellPeople, 'sites/zh/state/publish', counted);
      await truth('and then there is one email', (await letters()).length === 1);
      done = await published('zh', { ...counted, fields: { ...counted.fields, doc: { stringValue: 'no such page' } } });
      await truth('one that can never be written is not tried for ever, and the publish workflow is started all the same', done.asked === '[{"ref":"main"}]' && !done.letters.length, JSON.stringify(done));

      await announce(tellPeople, 'sites/zh/state/publish', counted);
      const [{ id: name }] = await letters();
      await server.doc(`mail/${name}`).update({ delivery: { state: 'ERROR', attempts: 3, error: `Error: no mailbox ${EDITOR}` } });
      await announce(followEmail, `mail/${name}`, await now(`mail/${name}`));
      await truth('an email that could not be sent is passed on to the editor, and is an error in the log', (await noticeNow()).state === 'failed' && log.some((line) => line.includes(`mail/${name} could not be sent`)), log.at(-1));
      await server.doc(`mail/${name}`).update({ 'delivery.state': 'SUCCESS' });
      await announce(followEmail, `mail/${name}`, await now(`mail/${name}`));
      await truth('and so is one that was sent', (await noticeNow()).state === 'sent');
      await announce(followEmail, `mail/${name}`, null);
      await truth('an email that is deleted changes nothing', (await noticeNow()).state === 'sent');

      await allowed('an editor of both websites publishing a Humrahe Khair page', publish(as(EDITOR2), EDITOR2, 1, { site: 'hek', id: 'page.atlas', kind: 'hek' }));
      done = await published('hek', await now('sites/hek/state/publish'));
      await truth('a Humrahe Khair change only writes its email (that website is published another way)', done.asked === '[]' && done.letters.length === 1 && done.letters[0].message.text.includes('(atlas.html) on the Humrahe Khair website.'), JSON.stringify(done));
      await truth('each website has its own word about its last email', (await noticeNow('hek')).state === 'written' && (await noticeNow()).state === 'sent');

      await noLetters();
      await server.doc(`editors/${NEW}`).set({ name: 'x', role: 'editor', sites: ['zh'] });
      const added = await now(`editors/${NEW}`);
      for (let i = 0; i < 2; i++) await announce(onAccess, `editors/${NEW}`, added);
      let [note, ...others] = await letters();
      await truth('someone put on the list in the console is one email, which leads to the editor', !!note && !others.length && note.message.subject === `Site editor: ${NEW} was added` && note.message.text.includes('https://demo-zh-editor.web.app') && !asked.length, JSON.stringify(note));
      await noLetters();
      await server.doc(`editors/${NEW}`).update({ role: 'owner' });
      await announce(onAccess, `editors/${NEW}`, await now(`editors/${NEW}`), added);
      [note] = await letters();
      await truth('and so is one made an owner there', !!note && note.message.subject === `Site editor: ${NEW} was given other rights`, JSON.stringify(note));
      await noLetters();
      await server.doc(`editors/${NEW}`).delete();
      await announce(onAccess, `editors/${NEW}`, null, added);
      [note] = await letters();
      await truth('and one taken off there', !!note && note.message.subject === `Site editor: ${NEW} was taken off the list` && note.to.includes(NEW), JSON.stringify(note));

      done = await published('zh-rehearsal', { ...counted, name: `${FILES}/sites/zh-rehearsal/state/publish` });
      await truth('a rehearsal asks GitHub for a rehearsal, and tells nobody', done.asked === '[{"ref":"main","inputs":{"rehearse":"true"}}]' && !done.letters.length, JSON.stringify(done));
      done = await published('zh', null);
      await truth('a counter that is deleted does nothing', done.asked === '[]' && !done.letters.length, JSON.stringify(done));
      await truth("nobody's address is ever in the functions' log, nor the GitHub token", log.length > 5 && !log.some((line) => line.includes('@') || line.includes(TOKEN)), log.find((line) => line.includes('@') || line.includes(TOKEN)));
    } finally {
      globalThis.fetch = real.fetch;
    }
  } else console.log('(the Cloud Functions themselves were not tried: their packages are not installed, see CMS-SETUP.md)');
}

await env.cleanup();
console.log(`database rules: ${passed} checks passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAIL', f);
process.exit(failures.length ? 1 : 0);
