/**
 * The email that tells everyone on the editor's list about a change to a
 * website. One person publishes a change by themselves, so this is how the
 * others hear of it, and how a change nobody expected is noticed at once. It
 * says who, which page and when, and what is new in it (changes.js).
 *
 * Each change is one document in the database's `mail` collection, in the form
 * the Firebase extension "Trigger Email from Firestore" sends: who it goes to,
 * and a message as plain text and as HTML. Until that extension is installed
 * (CMS-SETUP.md, "Email to everyone") the documents simply stay there. The
 * database rules let nobody read or write them.
 *
 * Everything a person can have typed is treated as plain text: it is cut
 * short, kept to one line and escaped before it goes into the HTML.
 *
 * What became of the email about the newest change is kept beside the publish
 * counter (sites/<site>/state/notice), where the editor shows an owner that
 * none went out: at, that change; state, "written", "sent" or "failed"; since,
 * the first change nobody has been told of (none once an email is sent).
 */
import { whatIsNew } from './changes.js';

const SITES = { zh: 'Zahra Hasanaat', hek: 'Humrahe Khair' };
// what was done, for the sentence ("someone took this page off the website") and for the subject
const DID = { publish: ['published', 'on'], remove: ['took', 'off'], restore: ['put', 'back on'] };
const WAS = { publish: 'was published', remove: 'was taken off', restore: 'was put back' };
const NEXT = { zh: 'The website follows within a few minutes.', hek: 'The website follows with its next publish run.' };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const TRIES = 3; // to send one email

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Text on one line, without characters that are not seen (a line end, or one that turns the writing round). */
const oneLine = (text) =>
  String(text ?? '')
    .replace(/[\p{C}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .trim();

/** Whether there is room in it for a phone number: six digits or more, not counting one year. */
const holdsANumber = (text) =>
  text
    .normalize('NFKC')
    .replace(/(?<!\p{N})(13|14|19|20)[0-9]{2}(?!\p{N})/u, '')
    .replace(/\P{N}/gu, '').length >= 6;

/**
 * The page's title, or '' when there is none that can be shown. Whoever
 * publishes writes it, and this email is trusted, so it must not be a way to
 * hand people a link or a number to call: a title with a web or mail address in
 * it (many mail programs turn one into a link by themselves) or with a long
 * number is left out. The page's file name is given as well.
 */
export function titleLine(title) {
  const line = oneLine(title);
  // an address: "://", "@", or a full stop (of any kind) with something straight after it
  if (/:[/][/]|@|[.。][^\s.。)"'”’]/u.test(line.normalize('NFKC')) || holdsANumber(line)) return '';
  return line.length > 100 ? `${line.slice(0, 99).trim()}…` : line;
}

/** The file a document is on the website; '' for the menus and footer, which are on every page, and for a name with a long number in it. */
const fileOf = (doc) => {
  const name = doc === 'settings.home' ? 'index' : doc === 'settings.site' ? '' : doc.slice(doc.indexOf('.') + 1);
  return name && !holdsANumber(name) ? `${name}.html` : '';
};

const clock = (ms, timeZone, options) => new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(ms);
const HOURS = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
/** The moment, where the servers count and where most of the people are. */
const whenLine = (ms) =>
  `${clock(ms, 'UTC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${clock(ms, 'UTC', HOURS)} UTC (${clock(ms, 'Asia/Kolkata', HOURS)} in India)`;

/**
 * One change, as a document for the extension to send. `at` is in
 * milliseconds; `editor` is the editor's address; `news` is what is new in the
 * page: lists as whatIsNew() makes them, null when they could not be made, or
 * undefined when no words changed. `first`: there was no version before it.
 */
export function publishMail({ to, site, doc, action, title, by, at, editor, news, first = false }) {
  const website = `${SITES[site]} website`;
  const file = fileOf(doc);
  const name = titleLine(title);
  const page = name ? `"${name}"${file ? ` (${file})` : ''}` : file || (doc === 'settings.site' ? 'the menus and footer' : 'a page with a long number in its name');
  const who = oneLine(by);
  const [did, where] = DID[action] || ['changed', 'on'];
  const place = `${where} the ${website}`;
  const when = whenLine(at);
  const next = `${NEXT[site]} To look at it or undo it, open the page in`;
  const unexpected = 'If you did not expect this change, contact the site owner straight away.';
  const about =
    news === undefined
      ? ''
      : !news
        ? 'What is new in it could not be listed. Look at it in the editor.'
        : first
          ? `This is its first version from the editor, so all of it counts as new.${news.length ? '' : ' It has no links to other websites, email addresses or long numbers.'}`
          : news.length
            ? ''
            : 'It has no new links to other websites, email addresses or long numbers.';
  const e = escapeHtml;
  return {
    to,
    message: {
      subject: `${website}: ${name ? `"${name}"` : page} ${WAS[action] || 'was changed'}`,
      text: [
        `${who} ${did} ${page} ${place}.`,
        when,
        '',
        ...(about ? [about, ''] : []),
        ...(news || []).flatMap(([what, items]) => [`${what}:`, ...items.map((item) => `- ${item}`), '']),
        `${next} the editor:`,
        editor,
        '',
        unexpected,
        '',
      ].join('\n'),
      html: [
        `<p><strong>${e(who)}</strong> ${e(did)} <strong>${e(page)}</strong> ${e(place)}.<br>${e(when)}</p>`,
        ...(about ? [`<p>${e(about)}</p>`] : []),
        ...(news || []).map(([what, items]) => `<p>${e(what)}:</p><ul>${items.map((item) => `<li>${e(item)}</li>`).join('')}</ul>`),
        `<p>${e(next)} <a href="${e(editor)}">the editor</a>.</p>`,
        `<p>${e(unexpected)}</p>`,
      ].join('\n'),
    },
  };
}

/** What is new in one version of a page since the version published before it, for publishMail(). */
async function newsOf(page, rev) {
  const earlier = (await page.collection('history').where('rev', '<', rev).orderBy('rev', 'desc').limit(20).get()).docs.map((d) => d.data());
  const before = earlier.find((line) => line.action === 'publish');
  // one that cannot be read is no version: then all of the next one counts as new
  const version = async (r) => {
    const json = r ? (await page.collection('versions').doc(String(r)).get()).data()?.json : null;
    try {
      return JSON.parse(json);
    } catch {
      return null;
    }
  };
  const [now, was] = await Promise.all([version(rev), version(before && before.rev)]);
  try {
    return { news: now && whatIsNew(now, was), first: !was };
  } catch {
    return { news: null }; // whatever is wrong with the page, the email about it goes out
  }
}

/** Notes what became of the email about one change (see the top), unless it is known of a later one. */
function note(tx, ref, last, at, state) {
  const was = last.data() || {};
  if (was.at && was.at.toMillis() > at) return;
  tx.set(ref, { at: new Date(at), state, since: state === 'sent' ? null : was.since || new Date(at) });
}
const noticeOf = (db, site) => db.doc(`sites/${site}/state/notice`);

/**
 * Writes the email for one change. `change` is the site's publish counter as
 * the change left it (sites/<site>/state/publish: seq, doc, by, at). Answers
 * the new document's name, or null when there was nothing to send. Anything it
 * cannot do now but might do later (the database not answering) is an error.
 */
export async function tellEveryone(db, { site, change, editor, now = Date.now() }) {
  const { seq, doc, by, at } = change;
  if (!SITES[site] || !/^(page|story|settings)[.][a-z0-9-]+$/.test(doc) || !at) return null;
  const when = at.toMillis();
  // copying the database to another project writes this counter too: that is not news
  if (now - when > DAY) return null;
  const page = db.doc(`sites/${site}/docs/${doc}`);
  const [lines, people] = await Promise.all([
    // the change's own line in the page's history: written in the same step, so with the very same time
    page.collection('history').where('at', '==', at).limit(1).get(),
    db.collection('editors').select().get(),
  ]);
  const to = people.docs.map((d) => d.id).filter((address) => /^[^@/ ]+@[^@/ ]+[.][^@/ ]+$/.test(address));
  if (!to.length) return null;
  const { action, title, rev } = lines.empty ? {} : lines.docs[0].data();
  const news = action === 'publish' ? await newsOf(page, rev) : {};
  // one name for one change: Google may announce a change twice, and it is still only one email
  const mail = db.collection('mail').doc(`${site}.${seq}.${when}`);
  return db.runTransaction(async (tx) => {
    const [written, last] = await tx.getAll(mail, noticeOf(db, site));
    if (written.exists) return null;
    tx.create(mail, publishMail({ to, site, doc, action, title, by, at: when, editor, ...news }));
    note(tx, noticeOf(db, site), last, when, 'written');
    return mail.id;
  });
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
/**
 * Passes on what became of one email, once the extension has sent it or could
 * not. One that could not be sent is tried again a minute or two later, TRIES
 * times in all. Answers "sent", "failed", or null when there is nothing to tell.
 */
export async function followDelivery(db, id, wait = pause) {
  const [, site, , at] = /^(zh|hek)[.]([0-9]+)[.]([0-9]+)$/.exec(id) || [];
  if (!site) return null; // one that somebody added by hand, to try the extension
  const mail = db.collection('mail').doc(id);
  const deliveryOf = (snapshot) => snapshot.data()?.delivery || {};
  const { state, tries } = await db.runTransaction(async (tx) => {
    const [letter, last] = await tx.getAll(mail, noticeOf(db, site));
    const delivery = deliveryOf(letter);
    const became = { SUCCESS: 'sent', ERROR: 'failed' }[delivery.state] || null;
    if (became) note(tx, noticeOf(db, site), last, Number(at), became);
    return { state: became, tries: delivery.attempts || 1 };
  });
  if (state === 'failed' && tries < TRIES) {
    await wait(tries * MINUTE);
    await db.runTransaction(async (tx) => {
      const delivery = deliveryOf(await tx.get(mail));
      if (delivery.state === 'ERROR' && (delivery.attempts || 1) === tries) tx.update(mail, { 'delivery.state': 'RETRY' }); // which the extension takes as a new request
    });
  }
  return state;
}
