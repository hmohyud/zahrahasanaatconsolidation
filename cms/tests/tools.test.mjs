/**
 * Checks the supporting tools that do not need a live database:
 *   - "What changed" (describing a document and comparing two versions);
 *   - the export/import format, which must bring dates and pictures back exactly;
 *   - that the workflow files are well-formed, and that the publish workflow
 *     still holds each job to what it needs (including the SHA-256 of the
 *     scripts that run beside the database access).
 * Run: npx tsx cms/tests/tools.test.mjs
 */
import crypto from 'crypto';
import fs from 'fs';
import yaml from 'js-yaml';
import { Timestamp } from 'firebase-admin/firestore';
import { getPage, getHome } from '../../lib/content';
import { describeDoc, diffLines, summariseDiff } from '../shared/describe.mjs';
import { decode, encode } from '../scripts/lib/transfer.mjs';

let failures = 0;
const check = (ok, what) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};

// ---- what changed
const before = getPage('education');
const after = JSON.parse(JSON.stringify(before));
after.title = 'Education and Learning';
after.body.children[0].children[0].text += ' Added sentence.';
after.body.children.splice(2, 1);
const a = describeDoc('page', before);
const b = describeDoc('page', after);
check(a.length > 20 && a[0] === `Title: ${before.title}`, 'a page is described in readable lines');
const diff = diffLines(a, b);
const added = diff.filter((d) => d.op === 'add').map((d) => d.text);
const removed = diff.filter((d) => d.op === 'del').map((d) => d.text);
check(added.includes('Title: Education and Learning') && removed.includes(`Title: ${before.title}`), 'the title change is shown as one line out, one line in');
check(added.some((t) => t.endsWith('Added sentence.')), 'the added sentence is shown');
check(removed.length === 3 && added.length === 2, `only what changed is marked (${removed.length} out, ${added.length} in)`);
check(diff.filter((d) => d.op !== 'del').map((d) => d.text).join('\n') === b.join('\n'), 'the comparison reads as the new version when removals are left out');
check(diff.filter((d) => d.op !== 'add').map((d) => d.text).join('\n') === a.join('\n'), 'and as the old version when additions are left out');
check(summariseDiff(diff).some((d) => d.op === 'gap'), 'long unchanged stretches are folded away');
check(diffLines(a, a).every((d) => d.op === 'same') && summariseDiff(diffLines(a, a)).length === 0, 'identical versions show no changes');
check(describeDoc('home', getHome()).some((l) => l.startsWith('Hero › Headline:')), 'the homepage is described by section');
const hek = describeDoc('hek', { text: { 't-0123456789': [{ t: 'text', v: 'Hello ' }, { t: 'a', href: 'a.html', c: [{ t: 'text', v: 'there' }] }] }, links: { 'l-0123456789': 'mailto:x@example.org' } });
// (each line now carries the label of the piece it changes, as cms/tests/hek.test.ts also expects)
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

console.log(failures ? `\n${failures} FAILURES` : 'tools: ALL PASSED');
process.exit(failures ? 1 : 0);
