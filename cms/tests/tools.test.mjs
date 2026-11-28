/**
 * Checks the supporting tools that do not need a live database:
 *   - "What changed" (describing a document and comparing two versions);
 *   - the export/import format, which must bring dates and pictures back exactly;
 *   - that the workflow files are well-formed.
 * Run: npx tsx cms/tests/tools.test.mjs
 */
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
check(hek.join('|') === 'Text: Hello [there](a.html)|Link goes to: mailto:x@example.org', 'Humrahe Khair changes are described');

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

console.log(failures ? `\n${failures} FAILURES` : 'tools: ALL PASSED');
process.exit(failures ? 1 : 0);
