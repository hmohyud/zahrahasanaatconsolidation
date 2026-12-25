/**
 * Runs the editor's own database code (cms/backend/firebase.ts) against the
 * real rules, in Google's Firestore emulator.
 *
 * The rules tests write by hand what the editor is meant to write. This runs
 * the editor's code itself, so that the two cannot drift apart without anyone
 * noticing until the database refuses a publish on the live project. At the
 * end of the chain it checks the email the Cloud Function makes of it.
 *
 * Only signing in is played by the test: Google's own sign-in cannot run here.
 *
 * Run:  npm run cms:test:rules      (needs Java; see CMS-SETUP.md)
 */
import fs from 'fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, disableNetwork, getFirestore } from 'firebase/firestore';
import { initializeApp as initializeServer } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore as serverFirestore } from 'firebase-admin/firestore';
import { createFirebaseBackend } from '../backend/firebase';
import { Backend, ConflictError, DocRef, PROBLEMS, PUBLISHES_AN_HOUR, Problem, storedChange } from '../backend/types';
import { whatIsWrong } from '../admin/NoEmail';
import { followDelivery, tellEveryone } from '../functions/mail.js';

const PROJECT = 'demo-zh-editor';
const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST;
if (!EMULATOR) {
  console.error('Run this inside the Firestore emulator: npm run cms:test:rules');
  process.exit(1);
}

let passed = 0;
let failures = 0;
const check = (ok: any, what: string) => {
  if (ok) passed++;
  else {
    failures++;
    console.log('  FAIL', what);
  }
};
const say = (e: any) => String(e && e.message ? e.message : e).slice(0, 200);
async function allowed<T>(what: string, work: Promise<T>): Promise<T | null> {
  try {
    const got = await work;
    check(true, what);
    return got;
  } catch (e) {
    check(false, `should be ALLOWED: ${what} (${say(e)})`);
    return null;
  }
}
/** Refused, and in the words meant for the person at the screen. */
async function refused(what: string, work: Promise<any>, saying: Problem) {
  try {
    await work;
    check(false, `should be REFUSED: ${what}`);
  } catch (e: any) {
    check(e instanceof Problem && e.message === saying.message && e.more === saying.more, `${what}: refused, and says why ("${say(e)}" | "${e.more}")`);
  }
}

const OWNER = 'owner.one@example.org';
const OWNER2 = 'owner.two@example.org';
const EDITOR = 'editor@example.org'; // may edit the Zahra Hasanaat site only
const NEW = 'new.person@example.org';

/** The editor as this person has it open: signed in `hoursAgo`, with an authenticator code unless `code` says otherwise. */
async function as(email: string, { hoursAgo = 0, code = 'totp' as string | null } = {}): Promise<Backend> {
  await Promise.all(getApps().map((a) => deleteApp(a)));
  const config = { apiKey: 'demo', authDomain: 'demo.localhost', projectId: PROJECT, appId: '1:1:web:demo' };
  const app = initializeApp(config); // createFirebaseBackend() is given this same app, already connected to the emulator
  const [host, port] = String(EMULATOR).split(':');
  const uid = email.replace(/[^a-z]/g, '');
  const token = { sub: uid, user_id: uid, email, email_verified: true, auth_time: Math.floor(Date.now() / 1000 - hoursAgo * 3600), firebase: { sign_in_provider: 'google.com', ...(code ? { sign_in_second_factor: code } : {}) } };
  connectFirestoreEmulator(getFirestore(app), host, Number(port), { mockUserToken: token as any });
  const auth = getAuth(app);
  await auth.authStateReady(); // first let it find that nobody is signed in, then play this person
  Object.defineProperty(auth, 'currentUser', { configurable: true, get: () => ({ uid, email }) });
  return createFirebaseBackend(config);
}

async function main() {
  const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: fs.readFileSync('cms/firebase/firestore.rules', 'utf8') } });
  const server = serverFirestore(initializeServer({ projectId: PROJECT })); // past the rules, as the Cloud Function and the console are
  const read = async (path: string) => (await server.doc(path).get()).data();
  await env.clearFirestore();
  for (const [email, role, sites] of [[OWNER, 'owner', ['zh', 'hek']], [OWNER2, 'owner', ['zh', 'hek']], [EDITOR, 'editor', ['zh']]] as const) await server.doc(`editors/${email}`).set({ name: 'Test', role, sites });

  const about: DocRef = { id: 'page.about', kind: 'page', title: 'About us' };
  const D = 'sites/zh/docs/page.about';
  const words = (title: string) => ({ title, body: { type: 'root', children: [] } });

  // ---- one person publishes: a page that was never in the database, then again by someone else
  let me = await as(EDITOR);
  const first = await allowed('an editor publishing a page', me.publish('zh', about, 'publish', words('One'), 0));
  check(first && first.rev === 1 && first.publishedRev === 1 && first.publishedBy === EDITOR && !first.hasDraft && first.pendingRev === 0, `the editor is told what the database has now (${JSON.stringify(first)})`);
  const [shown, kept, entry, note, count] = await Promise.all([`${D}/content/published`, `${D}/versions/1`, `${D}/history/1`, 'activity/zh.page.about.1', 'sites/zh/state/publish'].map(read));
  check(shown && JSON.parse(shown.json).title === 'One' && kept && kept.json === shown.json, 'what the website gets and the copy kept of it are the words that were published');
  check(entry && entry.action === 'publish' && entry.author === EDITOR && entry.by === EDITOR && note && note.action === 'publish' && note.by === EDITOR, 'the history and the activity log say who did it');
  check(count && count.seq === 1 && count.doc === 'page.about' && count.by === EDITOR, 'and the publish counter has moved');
  await tellEveryone(server, { site: 'zh', change: count as any, editor: 'https://editor.example.org' });
  const letters = (await server.collection('mail').get()).docs.map((d) => d.data());
  check(letters.length === 1 && [...letters[0].to].sort().join() === [EDITOR, OWNER, OWNER2].sort().join() && letters[0].message.text.startsWith(`${EDITOR} published "About us" (about.html) on the Zahra Hasanaat website.`), `everyone is told of it (${JSON.stringify(letters)})`);
  await refused('an editor asking what became of that email', me.lastEmail('zh'), PROBLEMS.refused());

  me = await as(OWNER);
  const told = await me.lastEmail('zh');
  check(told?.email?.state === 'written' && told.changedAt > Date.now() - 60_000 && told.email.at === told.changedAt && told.email.since === told.changedAt && whatIsWrong(told) === null, `an owner is told what became of it (${JSON.stringify(told)})`);
  check((await me.lastEmail('hek')) === null, 'and nothing of a website that was never changed');
  await server.doc(`mail/${(await server.collection('mail').get()).docs[0].id}`).update({ delivery: { state: 'ERROR', attempts: 3 } });
  await followDelivery(server, (await server.collection('mail').get()).docs[0].id);
  check(whatIsWrong(await me.lastEmail('zh')) === 'the email could not be sent', 'also when it could not be sent');
  await allowed('an owner publishing over it', me.publish('zh', about, 'publish', words('Two'), 1));
  const lines = await me.history('zh', 'page.about');
  check(lines.length === 2 && lines[0].by === OWNER && lines[1].by === EDITOR && (await me.loadVersion('zh', 'page.about', 1)).title === 'One', 'the history shows both, and the earlier version can be read');
  check((await me.history('zh', 'page.about', 2)).map((l) => l.rev).join() === '1' && !(await me.history('zh', 'page.about', 1)).length, 'and it can be asked for what came before one of them');
  const since = async (time: number) => (await me.loadContent('zh', 'page.about', 'published', time))?.title;
  check((await since(Date.now() - 60_000)) === 'Two' && (await since(Date.now() + 60_000)) === undefined, 'what was published before the file in the repository was changed is not the newest there is');
  const refusal = await me.publish('zh', about, 'publish', words('Late'), 1).catch((e) => e);
  check(refusal instanceof ConflictError, `a change made on an older version is not published over a newer one without the editor knowing (${say(refusal)})`);

  // ---- a draft an earlier version of the editor left (it cannot save one any more), and a sign-in that is too old to publish
  /** Plants what an earlier version left, on top of whatever is there: a draft, and a change that waits for approval. */
  async function leave(by: string, { draft, waiting }: { draft?: string; waiting?: string }) {
    const { rev, ...rest } = (await read(D))!;
    const stamp = { by, at: FieldValue.serverTimestamp() };
    if (draft) await server.doc(`${D}/content/draft`).set({ json: JSON.stringify(words(draft)), rev, ...stamp });
    if (waiting) await server.doc(`${D}/content/pending`).set({ json: JSON.stringify(words(waiting)), rev: rev + 1, ...stamp });
    await server.doc(D).set({ ...rest, rev: rev + 1, hasDraft: !!draft, ...(waiting ? { pendingRev: rev + 1, pendingBy: by, pendingAt: FieldValue.serverTimestamp(), pendingAction: 'publish' } : {}), ...stamp });
    return rev + 1;
  }
  let rev = await leave(OWNER, { draft: 'Left here' });
  me = await as(EDITOR, { hoursAgo: 12.1 });
  check(!('saveDraft' in me) && storedChange((await me.listDocs('zh')).find((d) => d.id === 'page.about'), EDITOR) === 'draft', 'the list shows that there is a draft');
  const whose = await me.draftBy('zh', 'page.about');
  check(whose && whose.by === OWNER && Date.now() - whose.at < 60_000, `and who left it, and when (${JSON.stringify(whose)})`);
  await refused('publishing it with a sign-in from more than 12 hours ago', me.publish('zh', about, 'publish', words('Left here'), rev), PROBLEMS.notPublished());
  await refused('taking the page off with it', me.publish('zh', about, 'remove', null, rev), PROBLEMS.notPublished());
  check(JSON.parse((await read(`${D}/content/published`))!.json).title === 'Two' && (await read('sites/zh/state/publish'))!.seq === 2, 'nothing on the website has changed');
  me = await as(EDITOR, { hoursAgo: 29 * 24 });
  const without = await allowed('throwing it away with a sign-in from 29 days ago', me.discardDraft('zh', { ...about, title: 'A name from this computer' }, rev));
  check(without && !without.hasDraft && without.title === 'About us' && !(await read(`${D}/content/draft`)) && (await me.draftBy('zh', 'page.about')) === null, 'it is gone, and the list keeps the name it had');
  me = await as(EDITOR, { hoursAgo: 30 * 24 + 1 });
  await refused('reading anything with a sign-in from more than 30 days ago', me.listDocs('zh'), PROBLEMS.refused());
  rev = await leave(OWNER, { draft: 'Left here' });
  me = await as(EDITOR, { hoursAgo: 11.9 });
  await allowed('publishing with a sign-in from less than 12 hours ago', me.publish('zh', about, 'publish', words('Three'), rev));
  check(!(await read(`${D}/content/draft`)) && (await read(D))!.hasDraft === false, 'which takes the place of a draft that was left');
  me = await as(EDITOR, { code: null });
  await refused('publishing without an authenticator code', me.publish('zh', about, 'publish', words('x'), rev + 1), PROBLEMS.notPublished());

  // ---- off the website and back
  me = await as(EDITOR);
  const off = await allowed('taking the page off the website', me.publish('zh', about, 'remove', null, rev + 1));
  check(off && off.deleted && off.publishedRev === rev + 2, 'it is marked as taken off');
  const back = await allowed('putting it back', me.publish('zh', about, 'restore', null, rev + 2));
  check(back && !back.deleted && JSON.parse((await read(`${D}/content/published`))!.json).title === 'Three', 'and is back with the words it had');

  // ---- a change that was still waiting when approvals ended
  rev = await leave(EDITOR, { waiting: 'Waiting' });
  const listed = (await me.listDocs('zh')).find((d) => d.id === 'page.about');
  check(listed && storedChange(listed, EDITOR) === 'pending' && storedChange(listed, OWNER) === null, 'it shows as an unpublished change of the person who made it, and only to them');
  check((await me.loadContent('zh', 'page.about', 'pending')).title === 'Waiting', 'its words open in the editor');
  const published = await allowed('its author publishing it', me.publish('zh', about, 'publish', words('Waiting'), rev));
  check(published && published.pendingRev === 0 && !(await read(`${D}/content/pending`)) && !('pendingBy' in (await read(D))!), 'nothing is left waiting');

  rev = await leave(EDITOR, { waiting: 'Waiting again', draft: 'An older draft' });
  await allowed('its author publishing over a waiting change and an old draft at once (the largest step there is)', me.publish('zh', about, 'publish', words('Instead'), rev));
  check(!(await read(`${D}/content/pending`)) && !(await read(`${D}/content/draft`)), 'both are gone');

  rev = await leave(EDITOR, { waiting: 'Not wanted', draft: 'An older draft' });
  const thrown = await allowed('its author throwing it away, with an old draft', me.discardDraft('zh', about, rev));
  check(thrown && thrown.rev === rev + 1 && thrown.pendingRev === 0 && !thrown.hasDraft && !(await read(`${D}/content/pending`)) && !(await read(`${D}/content/draft`)), 'both are gone, in one step');
  check(JSON.parse((await read(`${D}/content/published`))!.json).title === 'Instead', 'and the website keeps what it had');

  rev = await leave(EDITOR, { waiting: 'Not yours', draft: 'An older draft' });
  me = await as(OWNER);
  const cleared = await allowed('someone else throwing the old draft away while it waits', me.discardDraft('zh', about, rev++));
  check(cleared && !cleared.hasDraft && cleared.pendingRev === rev - 1 && cleared.pendingBy === EDITOR && !!(await read(`${D}/content/pending`)), 'which leaves it alone');
  const over = await allowed("someone else publishing a change of their own while it waits", me.publish('zh', about, 'publish', words('Mine'), rev));
  check(over && over.pendingRev === rev - 1 && over.pendingBy === EDITOR && JSON.parse((await read(`${D}/content/pending`))!.json).title === 'Not yours', 'the waiting change stays where it is, for its author');
  await allowed('someone else taking the page off while it waits', me.publish('zh', about, 'remove', null, rev + 1));
  me = await as(EDITOR);
  const again = await allowed('its author putting the page back', me.publish('zh', about, 'restore', null, rev + 2));
  check(again && storedChange(again, EDITOR) === 'pending' && JSON.parse((await read(`${D}/content/pending`))!.json).title === 'Not yours', 'their change is still there');
  await allowed('and publishing it', me.publish('zh', about, 'publish', words('Not yours'), rev + 3));
  check(!(await read(`${D}/content/pending`)) && (await read(D))!.pendingRev === 0, 'after which nothing waits');

  // ---- only so often: PUBLISHES_AN_HOUR times within an hour, on each website
  rev += 4;
  const MINUTE = 60_000;
  /** Sets how often someone has published on the Zahra Hasanaat site, and how long ago their hour began. */
  const tally = (who: string, count: number, minutesAgo: number) =>
    server.doc('sites/zh/state/publish').set({ recent: { [who]: { since: Timestamp.fromMillis(Date.now() - minutesAgo * MINUTE), count } } }, { merge: true });
  const counted = async (who: string) => (await read('sites/zh/state/publish'))!.recent[who];
  const before = await counted(EDITOR);
  await allowed('publishing', me.publish('zh', about, 'publish', words('Once more'), rev++));
  check(before.count > 5 && (await counted(EDITOR)).count === before.count + 1 && (await counted(EDITOR)).since.isEqual(before.since), 'every publish counts towards the same hour');
  check((await counted(OWNER)).count > 0 && (await counted(OWNER)).count < before.count, "and everyone's are counted apart");
  await tally(EDITOR, PUBLISHES_AN_HOUR - 1, 10);
  await allowed('publishing for the last time within an hour', me.publish('zh', about, 'publish', words('The last'), rev++));
  const hourLater = ({ since }: { since: Timestamp }) => new Date(since.toMillis() + 60 * MINUTE).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const next = hourLater(await counted(EDITOR));
  await refused('publishing once more', me.publish('zh', about, 'publish', words('Too many'), rev), PROBLEMS.tooMany(next));
  await refused('taking a page off after that', me.publish('zh', about, 'remove', null, rev), PROBLEMS.tooMany(next));
  check(JSON.parse((await read(`${D}/content/published`))!.json).title === 'The last', 'nothing has changed on the website');
  me = await as(OWNER);
  await allowed('somebody else taking it off meanwhile', me.publish('zh', about, 'remove', null, rev++));
  await tally(OWNER, PUBLISHES_AN_HOUR + 3, 10);
  await refused('an owner publishing after as many', me.publish('zh', about, 'publish', words('Too many'), rev), PROBLEMS.tooMany(hourLater(await counted(OWNER))));
  await allowed('but an owner can still put a page back', me.publish('zh', about, 'restore', null, rev++));
  me = await as(EDITOR);
  await tally(EDITOR, PUBLISHES_AN_HOUR, 61);
  await allowed('publishing when the hour is over', me.publish('zh', about, 'publish', words('Later'), rev++));
  check((await counted(EDITOR)).count === 1 && Date.now() - (await counted(EDITOR)).since.toMillis() < MINUTE, 'and a new hour begins');
  // the hour is counted by the database's clock, so it must not matter that this computer's is wrong
  const clock = Date.now;
  await tally(EDITOR, 5, 10);
  Date.now = () => clock() + 120 * MINUTE;
  await allowed("publishing from a computer whose clock is two hours fast", me.publish('zh', about, 'publish', words('Fast'), rev++));
  Date.now = clock;
  check((await counted(EDITOR)).count === 6, 'the hour goes on');
  await tally(EDITOR, 5, 61);
  Date.now = () => clock() - 120 * MINUTE;
  await allowed('publishing from one whose clock is two hours slow', me.publish('zh', about, 'publish', words('Slow'), rev++));
  Date.now = clock;
  check((await counted(EDITOR)).count === 1, 'a new hour begins');

  // ---- a picture, and the other website
  const picture = { bytes: new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]), type: 'image/webp' as const, width: 10, height: 10, name: 'photo.webp' };
  const added = await allowed('adding a picture', me.uploadImage('zh', picture));
  check(added && /^data:image[/]webp;base64,/.test((await (await as(EDITOR)).imageUrl('zh', added.path)) || ''), 'another person sees it');
  const atlas: DocRef = { id: 'page.atlas', kind: 'hek', title: 'Atlas Project page' };
  me = await as(EDITOR);
  await refused('publishing on a website this person may not edit', me.publish('hek', atlas, 'publish', { text: {} }, 0), PROBLEMS.notPublished());
  me = await as(OWNER2);
  await allowed('publishing on Humrahe Khair', me.publish('hek', atlas, 'publish', { text: {} }, 0));

  // ---- the people list: still two owners
  const wanted = { email: NEW, name: 'New Person', role: 'editor' as const, sites: ['zh' as const], action: 'add' as const };
  me = await as(OWNER2, { hoursAgo: 12.1 });
  await refused('asking to add someone with a sign-in from more than 12 hours ago', me.requestPerson(wanted), PROBLEMS.refused());
  me = await as(OWNER2);
  await allowed('one owner asking to add someone', me.requestPerson(wanted));
  let [asked] = await me.listPersonRequests();
  await refused('the same owner approving it', me.approvePerson(asked), PROBLEMS.ownRequest());
  await refused('nor does the database let them, if the editor is made to say someone else asked', me.approvePerson({ ...asked, by: OWNER }), PROBLEMS.requestChanged());
  me = await as(OWNER, { hoursAgo: 12.1 });
  await refused('a second owner approving it with a sign-in from more than 12 hours ago', me.approvePerson((await me.listPersonRequests())[0]), PROBLEMS.requestChanged());
  await refused('or declining it', me.declinePerson(NEW), PROBLEMS.refused());
  check(!(await read(`editors/${NEW}`)) && !!(await read(`peopleRequests/${NEW}`)), 'nobody has been added, and the request is still there');
  me = await as(OWNER);
  [asked] = await me.listPersonRequests();
  await allowed('a second owner approving it', me.approvePerson(asked));
  check((await read(`editors/${NEW}`))!.role === 'editor' && (await me.activity(20)).some((l) => l.action === 'person-approved' && l.person === NEW), 'then they are on the list, and the log says so');
  const log = (await me.activity(20)).map((l) => l.id);
  check(log.length > 4 && (await me.activity(2, log[1])).map((l) => l.id).join() === log.slice(2, 4).join(), 'the log goes on after any of its lines');

  // ---- no connection
  await disableNetwork(getFirestore());
  const offline = await me.loadContent('zh', 'page.about', 'published').catch((e) => e);
  check(offline instanceof Problem && offline.message.startsWith('No connection') && offline.more.includes('still on this computer'), `without a connection it says so, in plain words (${say(offline)})`);
  const lists: [string, Promise<unknown>][] = [['versions', me.history('zh', 'page.about')], ['activity', me.activity(5)], ['people', me.listEditors()], ['requests', me.listPersonRequests()]];
  for (const [what, list] of lists) {
    const said = await list.catch((e) => e);
    check(said instanceof Problem && said.message.startsWith('No connection'), `a list that cannot be loaded is not an empty one: ${what} (${say(said)})`);
  }

  await Promise.all(getApps().map((a) => deleteApp(a)));
  await env.cleanup();
}

main()
  .catch((e) => {
    failures++;
    console.log('  FAIL the test itself stopped:', e && e.stack ? e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ') : e);
  })
  .finally(() => {
    console.log(failures ? `editor's database code: ${failures} FAILURES (${passed} passed)` : `editor's database code: ALL ${passed} PASSED`);
    process.exit(failures ? 1 : 0);
  });
