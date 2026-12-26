/**
 * Checks the supporting tools that do not need a live database:
 *   - where two versions of a page differ ("Earlier versions");
 *   - by which words a picture is found, and in which order the pictures stand;
 *   - the export/import format, which must bring dates and pictures back exactly;
 *   - that the workflow files are well-formed, and that the publish workflow
 *     still holds each job to what it needs (including the SHA-256 of the
 *     scripts that run beside the database access) and has the time and the
 *     facts to get past anything that is published;
 *   - the email that tells everyone about a change: plain words, in which
 *     nothing a person typed can be anything but text, and what is new in the
 *     page (links, addresses, embeds), of which nothing can be clicked;
 *   - that the token which starts the publish workflow is never in a log;
 *   - that the editor and the database rules agree on the limits: how recent a
 *     sign-in has to be, how long it is remembered, how often one can publish.
 * Run: npx tsx cms/tests/tools.test.mjs
 */
import crypto from 'crypto';
import fs from 'fs';
import yaml from 'js-yaml';
import { Timestamp } from 'firebase-admin/firestore';
import { PUBLISHES_AN_HOUR, PUBLISH_HOURS, REMEMBER_DAYS } from '../backend/types';
import { SHOWN, whatIsNew } from '../functions/changes.js';
import { startWorkflow } from '../functions/github.js';
import { accessMail, escapeHtml, publishMail, titleLine } from '../functions/mail.js';
import { changedParts, changedPlaces } from '../shared/changed.mjs';
import { describeChanges } from '../shared/describe.mjs';
import { pictureList, saidOf } from '../shared/pictures.mjs';
import { readBack } from '../shared/format';
import { BLOCKS, KINDS, LIMITS } from '../shared/schema.mjs';
import { decode, encode } from '../scripts/lib/transfer.mjs';

let failures = 0;
const check = (ok, what) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};

// ---- where two versions differ
const before = readBack('page', fs.readFileSync('content/pages/education.mdx', 'utf8'));
const change = (how) => {
  const after = structuredClone(before);
  how(after, after.body.children);
  return [changedPlaces(before, after).map((path) => path.join('.')).join(' '), changedParts('page', before, after).join(', ')];
};
const isParagraph = (c) => c.type === 'p';
const nth = before.body.children.findIndex(isParagraph);
const later = before.body.children.findLastIndex(isParagraph);
const sentence = { type: 'p', children: [{ type: 'text', text: 'A new sentence.' }] };
const cases = [
  ['nothing', () => {}, '', ''],
  ['a title', (d) => (d.title = 'Another'), 'title', 'Title'],
  ['some words of a paragraph', (d, c) => (c[nth].children[0].text += ' More.'), `body.children.${nth}`, 'Page content'],
  ['a new paragraph, and one far below it', (d, c) => (c.splice(nth, 0, sentence), (c[later + 1].children[0].text += ' More.')), `body.children.${nth} body.children.${later + 1}`, 'Page content'],
  ['a paragraph that went: nothing of it is there any more', (d, c) => c.splice(nth, 1), '', 'Page content'],
  ['a paragraph in another place', (d, c) => c.push(c.splice(nth, 1)[0]), `body.children.${before.body.children.length - 1}`, 'Page content'],
  ['a setting that is empty now and one that says nothing', (d) => ((d.heroImageAlt = ''), (d.heroFocusPhone = null)), '', before.heroImageAlt ? 'Description of the photo' : ''],
];
for (const [what, how, places, parts] of cases) {
  const [at, named] = change(how);
  check(at === places && (named === parts || (parts && !!named && what.startsWith('a setting'))), `${what} ("${at}", "${named}")`);
}
// ---- the pictures to choose from
const photo = (name) => `/assets/uploads/${name}`;
const said = saidOf('Medical camp', {
  title: 'Medical camp',
  heroImage: photo('zh/2023/04/IMG_1.jpg'),
  heroImageAlt: 'A nurse and a child',
  body: { type: 'root', children: [{ type: 'mdxJsxFlowElement', name: 'Photos', props: { items: [{ src: photo('zh/2023/04/IMG_2.jpg'), caption: 'The queue at noon', look: 'wide' }] } }] },
});
saidOf('Homepage', { image: photo('zh/2023/04/IMG_1.jpg'), title: 'Health' }, said);
check(said.get(photo('zh/2023/04/IMG_2.jpg')).join() === 'The queue at noon,Medical camp', `a photo is known by its caption and its page, not by its settings (${said.get(photo('zh/2023/04/IMG_2.jpg'))})`);
check(['nurse', 'Medical', 'Health', 'Homepage'].every((word) => said.get(photo('zh/2023/04/IMG_1.jpg')).join().includes(word)), 'one that is used twice by both');
const inOrder = pictureList(['zh/2022/12/b.jpg', 'zh/2026/11/camp-10.jpg', 'hek2025/z.jpg', 'zh/2026/11/camp-9.jpg', 'cms/ab.webp', 'zh/2023/04/IMG_1.jpg', 'logo.png'].map((name) => ({ path: photo(name), bytes: 1 })), said);
check(inOrder.map(({ path }) => path.split('/').pop()).join() === 'ab.webp,camp-9.jpg,camp-10.jpg,z.jpg,IMG_1.jpg,b.jpg,logo.png', `they stand by the month in their address, the uploads of the editor first (${inOrder.map(({ path }) => path.split('/').pop())})`);
check(inOrder[4].said.includes('nurse') && !('said' in inOrder[1]) && !('month' in inOrder[1]), 'each with what is said of it, and no more');
let deep = { image: photo('a.jpg') };
for (let i = 0; i < 50_000; i++) deep = { children: [deep] };
check(saidOf('Deep', deep).size === 1, 'a page nested without end does not stop it');

const inOtherOrder = (v) => (Array.isArray(v) ? v.map(inOtherOrder) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, inOtherOrder(x)])) : v);
check(!changedPlaces(before, inOtherOrder(before)).length && !changedParts('page', before, inOtherOrder(before)).length, 'the order in which something is stored is no difference');
const home = readBack('home', fs.readFileSync('content/settings/home.json', 'utf8'));
const front = structuredClone(home);
front.programs[1].title = 'Another programme';
front.programs.unshift({ title: 'New', blurb: 'New.', href: 'new.html' });
front.hero.eyebrow = 'New';
check(changedPlaces(home, front).map((path) => path.join('.')).sort().join() === 'hero.eyebrow,programs.0,programs.2.title', `in a list, only the new one and the changed words of another (${changedPlaces(home, front).join(' | ')})`);
check(changedPlaces(undefined, before).length > 3 && !changedPlaces(before, undefined).length, 'a first version is new everywhere, and one that is empty has no places');
const endless = (how) => ({ body: { type: 'root', children: Array.from({ length: 20_000 }, (_, i) => ({ type: 'p', children: [{ type: 'text', text: how(i) }] })) } });
const from = Date.now();
const far = changedPlaces(endless((i) => `line ${i % 3}`), endless((i) => (i === 1 || i === 19_998 ? 'changed' : `line ${i % 3}`)));
check(far.length === 2 && Date.now() - from < 3000, `an endless page is compared in a moment, too (${far.length} places, ${Date.now() - from} ms)`);
const hek = describeChanges({ text: { 't-0123456789': [{ t: 'text', v: 'Hello ' }, { t: 'a', href: 'a.html', c: [{ t: 'text', v: 'there' }] }] }, links: { 'l-0123456789': 'mailto:x@example.org' } });
check(hek.join('|') === 'Text t-0123456789: Hello [there](a.html)|Link l-0123456789 goes to: mailto:x@example.org', `Humrahe Khair changes are described (${hek.join('|')})`);

// ---- export / import format
const original = {
  title: 'x',
  at: new Timestamp(1795778721, 43000000),
  nested: { list: [1, 'two', { when: new Timestamp(1, 2) }], bytes: Buffer.from([0, 1, 2, 250, 255]) },
  nothing: null,
  flag: false,
};
const line = JSON.stringify(encode(original));
const back = decode(JSON.parse(line));
check(back.at instanceof Timestamp && back.at.isEqual(original.at), 'dates come back exactly');
check(back.nested.list[2].when instanceof Timestamp && back.nested.list[2].when.seconds === 1 && back.nested.list[2].when.nanoseconds === 2, 'nested dates come back exactly');
check(Buffer.isBuffer(back.nested.bytes) && back.nested.bytes.equals(original.nested.bytes), 'picture bytes come back exactly');
check(back.title === 'x' && back.nothing === null && back.flag === false && back.nested.list[1] === 'two', 'plain values are unchanged');

// ---- workflow files
for (const file of ['.github/workflows/pages.yml', '.github/workflows/cms-publish.yml']) {
  try {
    const wf = yaml.load(fs.readFileSync(file, 'utf8'));
    check(wf && wf.jobs && Object.keys(wf.jobs).length > 0, `${file} has jobs`);
    for (const [name, job] of Object.entries(wf.jobs)) check(Array.isArray(job.steps) && job.steps.length > 0 && job['runs-on'], `${file}: job "${name}" is complete`);
  } catch (e) {
    check(false, `${file} is not valid YAML: ${e.message}`);
  }
}
const pages = yaml.load(fs.readFileSync('.github/workflows/pages.yml', 'utf8'));
check(pages.jobs['deploy-github-pages'].needs === 'build' && pages.jobs.build.steps.some((s) => s.uses && s.uses.startsWith('actions/upload-artifact')), 'building and deploying are separate, joined by the built site');

// ---- the publish workflow keeps each job to what it needs
const publish = yaml.load(fs.readFileSync('.github/workflows/cms-publish.yml', 'utf8'));
for (const [file, wf] of [['pages.yml', pages], ['cms-publish.yml', publish]]) {
  for (const [name, job] of Object.entries(wf.jobs)) {
    for (const step of job.steps.filter((s) => s.uses)) {
      const [, version] = step.uses.split('@');
      check(/^[0-9a-f]{40}$/.test(version || ''), `${file}: job "${name}" runs ${step.uses.split('@')[0]} pinned to an exact version`);
    }
  }
}
const runs = (job) => job.steps.filter((s) => s.run).map((s) => s.run).join(String.fromCharCode(10));
const perms = (job) => JSON.stringify(job.permissions || null);
check(JSON.stringify(publish.permissions) === '{}', 'the publish workflow grants nothing by default');
const { fetch: fetchJob, apply: applyJob, commit: commitJob } = publish.jobs;
check(perms(fetchJob) === JSON.stringify({ contents: 'read', 'id-token': 'write' }), 'only the fetch job can sign in to Google, and it cannot change the repository');
check(!/npm|npx|tsx/.test(runs(fetchJob)) && /node cms[/]pipeline[/]fetch[.]mjs/.test(runs(fetchJob)), 'the fetch job runs no installed packages');
check(fetchJob.steps.find((s) => s.id === 'auth').with.create_credentials_file === false, 'the Google access is never written to a file');
check(perms(applyJob) === JSON.stringify({ contents: 'read' }), 'the job that installs packages has no database access and cannot change the repository');
check(perms(commitJob) === JSON.stringify({ contents: 'write', actions: 'write' }), 'only the commit job can change the repository');
check(!/npm|npx|tsx|node /.test(runs(commitJob)), 'the commit job runs no installed packages');
check(/grep -v -E/.test(runs(commitJob)) && /100644/.test(runs(commitJob)), 'the commit job refuses files outside the content folders, and anything but ordinary files');
for (const job of Object.values(publish.jobs)) {
  for (const step of job.steps.filter((s) => s.run)) check(!/[$][{][{]/.test(step.run), 'no workflow value is pasted into a script (they go through the environment)');
}
// the two scripts that run beside the database access use Node's own modules only
for (const file of ['cms/pipeline/fetch.mjs', 'cms/tests/rehearsal.mjs']) {
  const source = fs.readFileSync(file, 'utf8');
  const modules = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  check(modules.length > 0 && modules.every((m) => ['fs', 'path', 'crypto'].includes(m)), `${file} uses Node's own modules only (${modules.join(', ')})`);
  check(!source.includes('require(') && !source.includes('import('), `${file} loads nothing else at run time`);
}

// ---- the fetch job runs those scripts only as they were reviewed
// Whatever can push to main can change the scripts, but not the workflow file: so the workflow holds the
// SHA-256 of each one and stops, before signing in to Google, if a file differs.
const LF = String.fromCharCode(10);
const CRLF = String.fromCharCode(13, 10);
const fetchSteps = fetchJob.steps;
const reviewedAt = fetchSteps.findIndex((s) => s.id === 'reviewed');
const reviewed = reviewedAt >= 0 ? String(fetchSteps[reviewedAt].run || '') : '';
check(reviewedAt > fetchSteps.findIndex((s) => s.uses && s.uses.startsWith('actions/checkout@')) && reviewedAt < fetchSteps.findIndex((s) => s.id === 'auth'), 'the scripts are compared with their reviewed versions after the checkout and before signing in to Google');
check(reviewedAt >= 0 && fetchSteps.slice(0, reviewedAt).every((s) => !s.run), 'and nothing from the repository runs before that');
check(/^sha256sum --check --strict </.test(reviewed), 'a file that differs, a missing file or an unreadable list stops the job');
const pinned = Object.fromEntries([...reviewed.matchAll(/^([0-9a-f]{64})  (.+)$/gm)].map((m) => [m[2], m[1]]));
// every repository file the job runs: the scripts its steps name (which load nothing else, as checked above)
const ran = [...new Set([...runs(fetchJob).matchAll(/node (cms[/][a-z0-9/._-]+)/g)].map((m) => m[1]))].sort();
check(ran.includes('cms/pipeline/fetch.mjs') && ran.includes('cms/tests/rehearsal.mjs') && JSON.stringify(Object.keys(pinned).sort()) === JSON.stringify(ran), `the workflow holds the SHA-256 of every script the fetch job runs, and of nothing else (runs: ${ran.join(', ')}; holds: ${Object.keys(pinned).join(', ')})`);
const named = [...new Set([...runs(fetchJob).matchAll(/[a-z0-9_/-]+[.](?:mjs|cjs|js|ts|sh|py)(?![a-z])/g)].map((m) => m[0]))].sort();
check(JSON.stringify(named) === JSON.stringify(ran), `and no other script is named in that job's steps (${named.join(', ')})`);
for (const file of ran) {
  // hashed as Git stores the file and as the runner sees it: with plain line ends, however this computer checked it out
  const stored = Buffer.from(fs.readFileSync(file).toString('latin1').split(CRLF).join(LF), 'latin1');
  const sha = crypto.createHash('sha256').update(stored).digest('hex');
  check(pinned[file] === sha, `${file} is not the version the publish workflow will run. Once the change has been reviewed, put this line in .github/workflows/cms-publish.yml (job "fetch", step "reviewed"):${LF}        ${sha}  ${file}`);
}
const setupNode = fetchSteps.find((s) => s.uses && s.uses.startsWith('actions/setup-node@'));
check(setupNode && setupNode.with['package-manager-cache'] === false && !('cache' in setupNode.with) && !fetchSteps.some((s) => s.uses && s.uses.startsWith('actions/cache')), 'nothing is restored from a cache in the job that holds the database access');
const reader = fs.readFileSync('cms/pipeline/fetch.mjs', 'utf8');
check(reader.includes(':runQuery') && reader.includes("fieldPath: 'publishedRev' }, op: 'GREATER_THAN'") && !/pageSize|pageToken/.test(reader), 'the reader asks the database only for documents that have a published version; it never goes through them all');
check(reader.includes('CMS_ACCESS_TOKEN=$(gcloud auth print-access-token) CMS_QUOTA_PROJECT=<project id> node cms/pipeline/fetch.mjs') && !/export +CMS_ACCESS_TOKEN/.test(reader), 'its notes for running it by hand give the access token to that one command, and never export it');

// ---- nothing anyone publishes holds up the rest (cms/tests/pipeline.test.ts and fetch.test.mjs try it)
const publisher = fs.readFileSync('cms/pipeline/publish.ts', 'utf8');
const number = (source, pattern) => Number((pattern.exec(source) || [])[1]);
check(number(reader, /^const MAX_CHARACTERS = ([0-9]+);/m) === LIMITS.docBytes && number(reader, /^const MAX_PICTURES = ([0-9]+);/m) === LIMITS.pictures, 'the reader and the editor agree on how large a document may be and how many pictures it may show (LIMITS in cms/shared/schema.mjs)');
const atOnce = number(reader, /^const RUN_DOCUMENTS = ([0-9]+);/m);
const secondsEach = number(publisher, /'--seconds'[)] [+] 1. : '([0-9]+)'/);
check(atOnce * secondsEach * 2 <= applyJob['timeout-minutes'] * 60, `the apply job has time for the most that one run can bring: ${atOnce} documents of ${secondsEach} seconds, and as long again to check what was written (${applyJob['timeout-minutes']} minutes)`);
const sources = fetchSteps.find((s) => s.uses && s.uses.startsWith('actions/checkout@')).with;
check(sources['sparse-checkout'].trim().split(LF).sort().join(' ') === ['/content/.cms-manifest.json', ...ran.map((file) => `/${file}`)].sort().join(' ') && sources['sparse-checkout-cone-mode'] === false, 'the fetch job has those two scripts and the record of what has been dealt with, without which it would read everything on every run, and no other file');
check(fetchJob.outputs.more === '${{ steps.fetch.outputs.more }}' && commitJob.env.MORE === '${{ needs.fetch.outputs.more }}', 'the commit job is told when more is waiting than one run takes on');
const committing = runs(commitJob);
const nextRun = committing.indexOf('if [ "$MORE" = "true" ]; then gh workflow run cms-publish.yml --ref main; fi');
check(nextRun > committing.indexOf('git push origin HEAD:main') && committing.indexOf('git push origin HEAD:main') > 0, 'and starts the next run, once what this one did is on main');
const ownCommits = (/^const COMMIT_MESSAGE = '([^']+)';/m.exec(fs.readFileSync('cms/pipeline/by-hand.ts', 'utf8')) || [])[1];
check(ownCommits && committing.includes(`git commit -q -m "${ownCommits}"`), `the publish step knows the commits of this workflow by their message (${ownCommits})`);
const history = applyJob.steps.find((s) => s.uses && s.uses.startsWith('actions/checkout@')).with;
check(history['fetch-depth'] === 0 && history['persist-credentials'] === false, "and has the repository's whole history to look for them in");
check(applyJob.steps.some((s) => s.run === 'npx tsx cms/tests/content.test.mjs --changed'), 'the check before the commit looks only at what was just written');
check(pages.concurrency['cancel-in-progress'] === false && publish.concurrency['cancel-in-progress'] === false, 'a run in progress is finished, however often someone publishes');

// ---- a run that writes no page can still be packaged
const packaging = String((applyJob.steps.find((s) => s.id === 'package') || {}).run || '');
const makesFolder = packaging.indexOf('mkdir -p public/assets/uploads/cms');
check(makesFolder >= 0 && makesFolder < packaging.indexOf('git add -A -- content public/assets/uploads/cms'), 'the picture folder is made before the changes are packaged (cms/tests/pipeline.test.ts runs the step)');

// ---- what the commit job accepts is tied to what the fetch job read (cms/tests/pipeline.test.ts runs the check)
check(JSON.stringify(commitJob.needs) === JSON.stringify(['fetch', 'apply']), 'the commit job waits for the fetch job as well as the apply job');
check(fetchJob.outputs.allowed === '${{ steps.fetch.outputs.allowed }}' && fetchJob.outputs.expected === '${{ steps.fetch.outputs.expected }}', 'the fetch job says what it read as job outputs, which a later job cannot replace');
const checking = commitJob.steps.find((s) => s.id === 'check') || { run: '', env: {} };
check(checking.env.FETCH_ALLOWED === '${{ needs.fetch.outputs.allowed }}' && checking.env.FETCH_EXPECTED === '${{ needs.fetch.outputs.expected }}', "and the commit job's check is given exactly that");
check(checking.run.includes('name not in allowed') && checking.run.includes('not (agrees(was, name) or agrees(read, name))') && checking.run.includes('name not in now'), 'the check refuses files that were not read in this run, versions that were not read, and entries that go missing');
const pythonLines = runs(commitJob).split(LF).filter((l) => /^ *python/.test(l));
check(pythonLines.length === 1 && pythonLines[0].startsWith('python3 -I - <<'), 'the check is written out in the workflow file, and python loads nothing from the repository (-I)');
check(!/[.](mjs|js|ts|sh|py)([^a-z]|$)/m.test(runs(commitJob)), 'the commit job runs no script from the repository');

// ---- the email that tells everyone about a change (cms/functions/mail.js; the rules tests check it with the real database)
const EDITOR_AT = 'https://editor.example.org';
const mail = (over = {}) =>
  publishMail({ to: ['one@example.org', 'two@example.org'], site: 'zh', doc: 'page.about', action: 'publish', title: 'About us', by: 'someone@example.org', at: Date.UTC(2026, 11, 25, 14, 5), editor: EDITOR_AT, ...over });
const { to, message } = mail();
check(JSON.stringify(Object.keys(mail())) === '["to","message"]' && JSON.stringify(Object.keys(message)) === '["subject","text","html"]' && to.length === 2, 'the email has the form the "Trigger Email from Firestore" extension reads');
check(message.subject === 'Zahra Hasanaat website: "About us" was published', `its subject says which website, which page and what (${message.subject})`);
for (const part of [message.text, message.html.replace(/&quot;/g, '"').replace(/<[^>]+>/g, '')]) {
  check(part.includes('someone@example.org published "About us" (about.html) on the Zahra Hasanaat website.'), 'it says who changed which page on which website');
  check(part.includes('Friday, 25 December 2026, 14:05 UTC (19:35 in India)'), 'it says when');
  check(part.includes('If you did not expect this change, reply to this email: it goes to the owners of the list.'), 'it says what to do when the change was not expected');
}
check(mail({ owners: ['one@example.org', 'three@example.org'] }).replyTo === 'one@example.org, three@example.org', 'and the answers do go to the owners');
check(message.text.includes(`${LF}${EDITOR_AT}/#about${LF}`) && message.html.includes(`<a href="${EDITOR_AT}/#about">`), 'it leads to the page in the editor');
for (const [more, place] of [
  [{ doc: 'settings.home' }, '/#index'],
  [{ doc: 'settings.site' }, '/#menus/index'],
  [{ doc: 'story.story-camp' }, '/#story-camp'],
  [{ site: 'hek', doc: 'page.atlas' }, '/#hek/atlas'],
  [{ doc: 'page.call-9820000000' }, ''],
]) check(mail(more).message.text.includes(`${LF}${EDITOR_AT}${place}${LF}`), `and so it does for "${more.doc}" (${mail(more).message.text})`);
check(!/<(img|script|style|link|iframe)/i.test(message.html) && message.html.split('href=').length === 2, 'it loads nothing from anywhere, and has that one link only');
check(mail({ action: 'remove' }).message.text.includes('took "About us" (about.html) off the Zahra Hasanaat website.'), 'taking a page off the website is said as such');
check(mail({ action: 'restore' }).message.text.includes('put "About us" (about.html) back on the Zahra Hasanaat website.'), 'and so is putting it back');
check(mail({ site: 'hek', doc: 'page.atlas', title: 'The Atlas' }).message.text.includes('"The Atlas" (atlas.html) on the Humrahe Khair website.') && mail({ site: 'hek' }).message.text.includes('next publish run'), 'a Humrahe Khair change says so, and that the website follows later');
check(mail({ doc: 'settings.home', title: 'Homepage' }).message.text.includes('"Homepage" (index.html)') && mail({ doc: 'settings.site', title: 'Menus & footer' }).message.text.includes('published "Menus & footer" on the'), 'the homepage and the menus are named too');

// what a person typed is text and nothing else, whatever it is
const TAB = String.fromCharCode(9);
const TURNED = String.fromCharCode(0x202e); // writes what follows it from right to left
const nasty = mail({ title: `</strong><script>alert("1")</script> & 'more'`, by: '"><img src=x>@example.org', editor: 'https://editor.example.org/"><b>' });
check(!/<(script|img|b)[ >]/i.test(nasty.message.html) && nasty.message.html.includes('&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt; &amp; &#39;more&#39;'), `HTML in a title, a name or an address is only ever shown as text (${nasty.message.html})`);
check(nasty.message.html.includes('&quot;&gt;&lt;img src=x&gt;@example.org') && nasty.message.html.includes('href="https://editor.example.org/&quot;&gt;&lt;b&gt;/#about"'), 'also where it could end a link early');
check(escapeHtml(`&<>"'`) === '&amp;&lt;&gt;&quot;&#39;', 'every character that means something in HTML is escaped');
const lines = mail({ title: `About us${CRLF}Bcc: someone@else` }).message;
check(!lines.subject.includes(LF) && !lines.subject.includes(CRLF[0]) && !lines.text.includes('Bcc'), 'a line end in a title cannot add a line to the subject');
check(titleLine(`  One${CRLF}two${TAB}${TURNED}three  `) === 'One two three', 'a title is one line, without characters that cannot be seen');
check(titleLine('x'.repeat(500)).length === 100 && titleLine(undefined) === '' && titleLine(null) === '', 'a long title is cut short, and a missing one is left out');
for (const address of ['Sign in at https://evil.example/now', 'evil.example', 'evil .example', 'evil。example', 'evil․example', 'evil[.]example', 'write to someone@evil', 'write to someone＠evil', 'www.evil.example/login today', 'mailto:x@y']) {
  const { subject, text, html } = mail({ title: address }).message;
  check(titleLine(address) === '' && ![subject, text, html].some((part) => part.includes('evil')) && subject === 'Zahra Hasanaat website: about.html was published', `a title that holds an address is left out, so the email cannot hand people a link ("${address}")`);
}
const CALL = ['Security alert: call +91 98200 00000', 'WhatsApp +91-98200-00000', '98 20 00', '٩٨٢٠٠٠', '①②③④⑤⑥', 'Call 2026 98 20 00'];
for (const title of CALL) check(titleLine(title) === '' && !/[0-9]{2} [0-9]{2} [0-9]{2}|98200/.test(mail({ title }).message.subject), `nor a number to call ("${title}")`);
const inName = mail({ title: CALL[0], doc: 'page.security-alert-call-9820000000' }).message;
check(!`${inName.subject}${inName.text}${inName.html}`.includes('98200') && inName.subject === 'Zahra Hasanaat website: a page with a long number in its name was published', `also not in the name of the page's file (${inName.subject})`);
for (const title of ['Day 1. The start (part 2)', 'What next...', 'Annual report 2025-26', 'Medical camp, 12 to 14 December 2026']) check(titleLine(title) === title, `an ordinary full stop is no address, and a year or a date no number to call ("${title}")`);

// what is new in the page: found however it is written, and shown so that nothing in the email can be clicked
const typed = (text) => ({ type: 'text', text });
const link = (url) => ({ type: 'a', url, children: [typed(' here ')] });
const embed = (url) => ({ type: 'mdxJsxFlowElement', name: 'Embed', props: { url, title: 'A film' }, children: [] });
const page = (...pieces) => ({ title: 'About us', body: { type: 'root', children: pieces } });
const listed = (...pieces) => Object.fromEntries(whatIsNew(page(...pieces), page()));
const NEW = { link: 'New links to other websites', shown: 'New: other websites shown inside the page', mail: 'New email addresses', payment: 'New addresses for payments', number: 'New long numbers, such as a phone or account number', picture: 'New pictures' };
const BACK = String.fromCharCode(92);
for (const [written, shown] of [
  ['https://evil.example/pay?to=1', 'evil[.]example/pay?to=1'],
  ['HTTPS://EVIL.example', 'evil[.]example'],
  ['//evil.example/pay', 'evil[.]example/pay'],
  [`/${BACK}evil.example/pay`, 'evil[.]example/pay'],
  [`https:${BACK}${BACK}evil.example`, 'evil[.]example'],
  [` ${TAB}https://evil.example`, 'evil[.]example'],
  ['http:evil.example', 'evil[.]example'],
  ['https://contribute.zahrahasanaat.org@evil.example/', 'evil[.]example'],
  ['https://contribute.zahrahasanaat.org.evil.example/', 'contribute[.]zahrahasanaat[.]org[.]evil[.]example'],
  ['https://contribute.z\u0430hrahasanaat.org/', 'contribute[.]xn--zhrahasanaat-x9j[.]org'],
  ['https://evil.example/go?to=https://bank.example/a@b', 'evil[.]example/go?to=https: bank[.]example/a(at)b'],
  ['https://wa.me/919820000000', 'wa[.]me/(number)'],
  [`https://evil.example/${'x'.repeat(5000)}`, `evil[.]example/${'x'.repeat(74)}…`],
]) {
  check(listed(link(written))[NEW.link]?.join('|') === shown, `a link to another website is listed as text: "${written.slice(0, 60)}" (${JSON.stringify(listed(link(written)))})`);
}
check(listed(typed('Pay at www.evil.example/now, or http://worse.example.'))[NEW.link].join() === 'worse[.]example,www[.]evil[.]example/now', 'also one that is only written in the text');
check(!whatIsNew(page(link('education.html'), link('/#food'), link('https://contribute.zahrahasanaat.org/?campaign=11530'), link('https://www.zahrahasanaat.org/')), null).length, "a link within the charity's own websites is not listed");
check(listed(embed('https://www.youtube.com/embed/abc'))[NEW.shown].join() === 'www[.]youtube[.]com/embed/abc' && !listed(embed('https://www.youtube.com/embed/abc'))[NEW.link], 'another website shown inside the page is listed as that');
for (const [written, shown] of [
  ['mailto:pay@evil.example', 'pay(at)evil[.]example'],
  ['mailto:info@zahrahasanaat.org?cc=pay%40evil.example', 'info(at)zahrahasanaat[.]org,pay(at)evil[.]example'],
  ['Write to Pay＠Evil.Example, please', 'pay(at)evil[.]example'],
  ['info@z\u0430hrahasanaat.org', 'info(at)xn--zhrahasanaat-x9j[.]org'],
]) {
  check(listed(link(written))[NEW.mail]?.join() === shown && listed(typed(written))[NEW.mail]?.join() === shown, `an email address is listed: "${written}" (${JSON.stringify(listed(typed(written)))})`);
}
const ONE = '1 (not repeated here: look at the page)';
const bold = (text) => ({ ...typed(text), bold: true });
const [NOT_SEEN, SOFT, JOINED] = [0x200b, 0xad, 0x200d].map((c) => String.fromCharCode(c));
for (const [how, ...pieces] of [
  ['with spaces', typed('+91 98200 00000')],
  ['as a link', typed('tel:+91-98200-00000')],
  ['after a word', typed('Account 1234 5678 9012')],
  ['in other digits', typed('٠٢٢ ١٢٣٤ ٥٦٧٨')],
  ['with long dashes', typed('Account 1234–5678—9012')],
  ['with slashes', typed('1234/5678/9012')],
  ['with commas and dots', typed('1234, 5678 ... 9012')],
  ['with signs that are not seen', typed(`12${NOT_SEEN}34${SOFT}56${JOINED}78${NOT_SEEN}9012`)],
  ['straight after letters', typed('HDFC0001234A/c50100123456789')],
  ['with some of it in bold', typed('A/c 1234'), bold('56'), bold('78'), typed('9012')],
  ['with some of it in a link', typed('A/c 1234'), { type: 'a', url: 'education.html', children: [typed('5678')] }, typed('9012')],
  ['over three lines', typed('1234'), { type: 'break' }, typed('5678'), { type: 'break' }, typed('9012')],
  ['with a part that could be a year', typed('Phone 022 2026 3456')],
]) check(listed({ type: 'p', children: pieces })[NEW.number]?.join() === ONE, `a long number is counted, and not repeated: ${how} (${JSON.stringify(listed({ type: 'p', children: pieces }))})`);
for (const harmless of ['In 2025-26 it was 1,20,000 people, from 12/12/2025.', '12/01/2026 - 14/01/2026', '2021–22, 2022–23, 2023–24', '10:30 - 12:30, 14:30 - 16:30', '2016 / 2017 / 2018', '14, 15, 16 and 17 February 2027', '10,00,000 meals', 'Quran 2:255, 3:134']) {
  check(!whatIsNew(page(typed(harmless)), null).length, `years, dates, times and amounts are none ("${harmless}": ${JSON.stringify(whatIsNew(page(typed(harmless)), null))})`);
}
for (const [written, shown] of [
  ['Give by UPI: zahrahasanaat.fund@okaxis', 'zahrahasanaat[.]fund(at)okaxis'],
  ['9820000000@upi', '(number)(at)upi'],
  ['Name＠OkAxis.', 'name(at)okaxis'],
]) check(listed(typed(written))[NEW.payment]?.join() === shown && !listed(typed(written))[NEW.mail], `an address for payments is listed: "${written}" (${JSON.stringify(listed(typed(written)))})`);
check(!listed(typed('info@mail-host.org, @zahra.hasanaat, 5 @ 20'))[NEW.payment], 'and an email address or a name with an @ is none');

// a website is named without "https://", too
for (const [written, shown] of [
  ['Give at zahra-giving.example/donate', 'zahra-giving[.]example/donate'],
  ['EVIL.EXAMPLE', 'evil[.]example'],
  ['Evil.Com', 'evil[.]com'],
  ['(uk.evil.example)', 'uk[.]evil[.]example'],
  ['t.me/evil', 't[.]me/evil'],
  ['here:https://evil.example/x', 'evil[.]example/x'],
]) check(listed(typed(written))[NEW.link]?.join() === shown, `a website is listed however it is written: "${written}" (${JSON.stringify(listed(typed(written)))})`);
check(listed({ type: 'p', children: [typed('zahra-'), bold('giving'), typed('.example/donate')] })[NEW.link]?.join() === 'zahra-giving[.]example/donate', 'also with some of it in bold');
for (const harmless of ['See education.html or report.pdf', 'The school.The pupils', 'B.Com, Ph.D. and M.Sc.', 'e.g. at 9 a.m. or 12.30', 'zahrahasanaat.org', 'www.zahrahasanaat.org/education.html', 'Rs.500 to Dr.Ahmed']) check(!listed(typed(harmless))[NEW.link], `"${harmless}" names none (${JSON.stringify(listed(typed(harmless)))})`);

// pictures: nobody can tell from here what one says
const picture = (letter) => ({ type: 'img', url: `/assets/uploads/cms/${`${letter}123456789`.repeat(4)}.webp`, alt: 'x', children: [typed('')] });
check(JSON.stringify(whatIsNew(page(picture('a'), picture('b'), picture('c')), page(picture('a')))) === JSON.stringify([[NEW.picture, ['2 (one can hold a code to pay with: look at the page)']]]), `new pictures are counted, and their names are no numbers (${JSON.stringify(whatIsNew(page(picture('a'), picture('b'), picture('c')), page(picture('a'))))})`);

// a Humrahe Khair page keeps its words and pictures another way
const hekPage = { text: { 't-0123456789': [{ t: 'text', v: 'A/c 1234' }, { t: 'b', c: [{ t: 'text', v: '5678' }] }, { t: 'br' }, { t: 'text', v: '9012' }] }, images: { 'i-0123456789': { src: `images/cms/${'1234567890'.repeat(4)}.webp` } }, base: '1234567890abcdef'.repeat(4) };
check(JSON.stringify(whatIsNew(hekPage, { base: hekPage.base })) === JSON.stringify([[NEW.number, [ONE]], [NEW.picture, ['1 (one can hold a code to pay with: look at the page)']]]), `and is read just the same (${JSON.stringify(whatIsNew(hekPage, null))})`);
const known = [link('https://old.example/a'), embed('https://www.youtube.com/embed/abc'), typed('old@old.example, +91 98200 00000')];
check(!whatIsNew(page(...known, typed('Nothing to see here')), page(...known)).length, 'what the page had before is not listed again');
check(JSON.stringify(whatIsNew(page(link('https://old.example/b'), ...known), page(...known))) === JSON.stringify([[NEW.link, ['old[.]example/b']]]), 'a new address on a website it already led to is');
const many = listed(...Array.from({ length: 500 }, (_, i) => link(`https://a.example/${i}`)), ...Array.from({ length: 30 }, (_, i) => link(`https://b${i}.example/`)));
check(many[NEW.link].length === 21 && many[NEW.link][0] === 'a[.]example (500 links)' && many[NEW.link][20] === 'and 11 more', `many links are listed by website, and only so many (${many[NEW.link][0]}, …, ${many[NEW.link][20]})`);

const inSchema = new Set();
for (const rest = [BLOCKS, KINDS]; rest.length; ) {
  const value = rest.pop();
  if (!value || typeof value !== 'object') continue;
  if (['iframe', 'image', 'video'].includes(value.type)) inSchema.add(value.name);
  rest.push(...Object.values(value));
}
check(inSchema.size > 5 && [...inSchema].sort().join() === [...SHOWN].sort().join(), `every field that shows something in a page is known to the email (${[...inSchema].join(', ')})`);

const news = whatIsNew(page(link('https://evil.example/pay'), embed('https://film.example/x'), typed('pay@evil.example +91 98200 00000 <b>')), page());
const told = mail({ news }).message;
check(told.text.includes([`${NEW.link}:`, '- evil[.]example/pay', '', `${NEW.shown}:`, '- film[.]example/x', '', `${NEW.mail}:`, '- pay(at)evil[.]example', '', `${NEW.number}:`, '- 1 (not repeated here: look at the page)', ''].join(LF)), `the email lists what is new in the page (${told.text})`);
const plain = told.html.replace(/<[^>]+>/g, ' ');
for (const part of [told.text.replace(EDITOR_AT, ''), plain]) check(!/:[/][/]|evil[.]example|film[.]example|98200/.test(part) && part.includes('evil[.]example/pay') && part.split('@').length === 2, 'and nothing it lists can be clicked or called');
check(told.html.split('href=').length === 2 && told.html.includes('<li>evil[.]example/pay</li>'), 'in either form of the email');
check(mail({ news: [[NEW.link, ['<img src=x>']]] }).message.html.includes('<li>&lt;img src=x&gt;</li>'), 'and it is escaped like everything else');
const LOOK = 'This email cannot tell whether the words and pictures are right, so please look at the page.';
for (const what of [{ news: [] }, { news }, { news: [], first: true }, { news: null }]) for (const part of [mail(what).message.text, mail(what).message.html]) check(part.includes(LOOK) && !/no (new )?links|nothing/i.test(part), `it never says that all is well, but asks to look at the page (${part})`);
check([{ news }, { news: [] }].every((what) => mail({ ...what, first: true }).message.text.includes('This is its first version from the editor, so all of it counts as new.')), 'when there was no version before, it says that');
check([mail({ news: null }).message.text, mail({ news: null }).message.html].every((part) => part.includes('What is new in it could not be listed.')), 'and when it could not be worked out');
check(!/new|could not|look at the page/i.test(mail({ action: 'remove' }).message.text), 'taking a page off adds no words, so nothing is said of any');

// the email about a change to the People list
const access = (over = {}) => accessMail({ to: ['one@example.org'], owners: ['one@example.org'], person: 'new@example.org', at: Date.UTC(2026, 11, 25, 14, 5), editor: EDITOR_AT, ...over });
const LINE = { by: 'two@example.org', detail: 'add new@example.org as editor for zh, hek, asked for by one@example.org' };
const AN_EDITOR = { role: 'editor', sites: ['zh', 'hek'] };
for (const [what, subject, sentence] of [
  [{ is: AN_EDITOR, line: LINE }, 'was added', 'two@example.org added new@example.org as an editor of Zahra Hasanaat and Humrahe Khair, as one@example.org had asked.'],
  [{ was: AN_EDITOR, is: { role: 'owner', sites: ['zh'] }, line: LINE }, 'was given other rights', 'two@example.org made new@example.org an owner, who may change everything, as one@example.org had asked.'],
  [{ was: AN_EDITOR, line: LINE }, 'was taken off the list', 'two@example.org took new@example.org off the list, as one@example.org had asked.'],
  [{ is: { role: 'owner' } }, 'was added', 'new@example.org was added as an owner, who may change everything. This was not done in the editor, but in the Google project behind it.'],
  [{ was: AN_EDITOR }, 'was taken off the list', 'new@example.org was taken off the list. This was not done in the editor, but in the Google project behind it.'],
]) {
  const { replyTo, message: said } = access(what);
  check(said.subject === `Site editor: new@example.org ${subject}` && replyTo === 'one@example.org', `a change to the People list has an email of its own (${said.subject})`);
  for (const part of [said.text, said.html]) check(part.includes(sentence) && part.includes('14:05 UTC') && part.includes('If you did not expect this, ring an owner you know at once.'), `it says what was done, by whom, and what to do (${part})`);
  check(said.text.includes('new@example.org: please sign in today and link your authenticator app.') === !what.was, 'and asks somebody new to finish signing up at once');
}
const odd = access({ person: '<b>98200 00000', is: { role: 'owner' } }).message;
check(!/98200|<b>/.test(`${odd.subject}${odd.text}${odd.html}`) && odd.subject === 'Site editor: an entry that is no address was added', `an entry that is no address cannot hand people a number to call (${odd.subject})`);
check(!access({ is: { role: 'owner' }, line: { by: '<img src=x>', detail: '' } }).message.html.includes('<img'), 'and what it does show is escaped');

// a page made to keep the email from being written, or to keep it waiting
let layers = {};
for (let i = 0; i < 200_000; i++) layers = { children: [typed('1'), layers] };
const NASTY = {
  'nested without end': JSON.parse('['.repeat(400_000) + ']'.repeat(400_000)),
  'a line within a line, without end': layers,
  'one digit at a time': { a: '1....'.repeat(160_000) },
  'names and names': { a: 'aa@bbb'.repeat(130_000) },
  'a website that never ends': { a: `${'a.'.repeat(400_000)}aa@` },
  'websites one after another': { a: 'abc.de '.repeat(110_000) },
  'one row of dots': { a: `${'.'.repeat(800_000)}a` },
  'one long word': { a: `${'a'.repeat(800_000)}@` },
  'one row of digits': { a: `${'1 '.repeat(400_000)}a` },
  'one letter that becomes many': { a: String.fromCharCode(0xfdfa).repeat(260_000) },
  'one address after another': { a: Array.from({ length: 30_000 }, (_, i) => `https://a.example/${i}`).join(' ') },
};
for (const [name, value] of Object.entries(NASTY)) {
  const started = Date.now();
  whatIsNew(value, value);
  check(Date.now() - started < 10_000, `a page made to be hard to read is read in time: ${name} (${Date.now() - started} ms)`);
}

// ---- the token that starts the publish workflow (cms/functions/github.js): in no log, whatever it is
{
  const real = globalThis.fetch;
  const GOOD = `github_pat_${'A1b2'.repeat(20)}`;
  let asked = [];
  let answer = () => new Response(null, { status: 204 });
  globalThis.fetch = async (url, options) => {
    asked.push([String(url), new Headers(options.headers).get('authorization'), options.body]);
    return answer();
  };
  try {
    for (const stored of [GOOD, `${GOOD}${LF}`, ` ${GOOD}${CRLF}`]) {
      asked = [];
      const { done, problem } = await startWorkflow(stored, false);
      check(done && !problem && asked.length === 1 && asked[0][0].startsWith('https://api.github.com/repos/') && asked[0][1] === `Bearer ${GOOD}` && asked[0][2] === '{"ref":"main"}', 'the workflow is started, also when the token was stored with a line end after it');
    }
    // as the real thing answers a header it cannot send: with the header in its message
    answer = () => {
      throw new TypeError(`Headers.append: "Bearer ${GOOD}" is an invalid header value.`);
    };
    const answers = [await startWorkflow(GOOD, false)];
    asked = [];
    const HALF = GOOD.slice(0, 40);
    for (const stored of [`${HALF}${LF}${GOOD.slice(40)}`, `${HALF}${TAB}x`, `${HALF} ${GOOD}`, `${HALF}\u200b`, `"${GOOD}"`, 'short', '', undefined]) answers.push(await startWorkflow(stored, false));
    check(!asked.length, 'what is not a token is never sent');
    answer = () => new Response(GOOD, { status: 401, statusText: 'Bad' });
    answers.push(await startWorkflow(GOOD, true));
    check(answers.every((a) => a.problem && !a.done && !/github_pat|A1b2/.test(JSON.stringify(a))), `and no answer holds the token, or a part of it (${JSON.stringify(answers)})`);
    check(answers[1].problem.includes('Store it again') && answers.at(-1).problem.includes('status 401'), 'but each says what to do about it');
  } finally {
    globalThis.fetch = real;
  }
}

// ---- the limits: one number for each in the rules, and the same one in the editor
const rules = fs
  .readFileSync('cms/firebase/firestore.rules', 'utf8')
  .split(LF)
  .map((line) => line.split('//')[0])
  .join(' ')
  .replace(/\s+/g, ' ');
for (const [name, inEditor, wanted] of [['publishHours', PUBLISH_HOURS, 12], ['rememberDays', REMEMBER_DAYS, 30], ['publishesAnHour', PUBLISHES_AN_HOUR, 30]]) {
  const [, inRules] = new RegExp(`function ${name}[(][)] [{] return ([0-9]+); [}]`).exec(rules) || [];
  check(Number(inRules) === inEditor && inEditor === wanted, `the editor and the rules have the same number for ${name} (rules: ${inRules}, editor: ${inEditor})`);
  check(rules.split(`${name}()`).length === 3, `${name} is used in one place in the rules`);
}
// publishing, asking for a change to the list of people, declining one, and the two ways of approving one
check(rules.split('&& signedInRecently()').length === 5 && rules.includes('return signedInRecently() && d.publishedRev == d.rev'), 'publishing and every change to the list of people need a recent sign-in');

console.log(failures ? `\n${failures} FAILURES` : 'tools: ALL PASSED');
process.exit(failures ? 1 : 0);
