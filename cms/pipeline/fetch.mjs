/**
 * Reads what has been published in the site editor's database, for the publish
 * step (cms/pipeline/publish.ts --from <file>).
 *
 * This is the only part of publishing that can reach the database, so it is
 * small and uses nothing but Node's own modules: no installed package ever runs
 * while that access exists. It reads only what is going on the website (the
 * published copy of each document and the pictures those copies show), never
 * drafts, the people list or the activity log, and it cannot write to the
 * database.
 *
 * In GitHub this file runs only if it is exactly the reviewed one: the publish
 * workflow (.github/workflows/cms-publish.yml) holds its SHA-256 and stops if
 * the file differs. After ANY change here, put the new value there
 * (npm run cms:test says what it is).
 *
 *   node cms/pipeline/fetch.mjs --out <file> [--site zh|hek] [--root <site folder>] [--seconds <how long it may take>]
 *   node cms/pipeline/fetch.mjs --check     only checks the access, and says whether anything is waiting
 *
 * Anyone who may edit can publish a document that is made to be too much for
 * this step. It must never hold up the others. So each document is looked at
 * before anything is done with it, and one that is too large, nested too
 * deeply or shows too many pictures is handed on as "unreadable": publish.ts
 * refuses that one, and remembers that it did. And a run takes on only as much
 * as it can finish; what is left waits for the next one, which the publish
 * workflow starts at once.
 *
 * Settings, from the environment:
 *   CMS_FIREBASE_PROJECT     the editor's Firebase project id
 *   CMS_ACCESS_TOKEN         a short-lived Google access token for a read-only account. In GitHub it comes
 *                            from Workload Identity Federation (.github/workflows/cms-publish.yml). By hand, an
 *                            owner can use their own. Give it to this one command only, written in front of
 *                            it on the same line; never "export" it, or everything run in that terminal
 *                            afterwards (the publish step and its installed packages) could read it:
 *                              CMS_ACCESS_TOKEN=$(gcloud auth print-access-token) CMS_QUOTA_PROJECT=<project id> node cms/pipeline/fetch.mjs ...
 *   CMS_QUOTA_PROJECT        with an owner's own token: the project the requests are counted against
 *   FIRESTORE_EMULATOR_HOST  use the local emulator instead (the tests do); no token is needed then
 *
 * When nothing has been published since the last run (content/.cms-manifest.json),
 * no file is written. In GitHub it also sets the step outputs
 *   changed    true or false
 *   more       whether something is left for the next run
 *   allowed    the only files the commit job may accept from this run, one per line
 *   expected   the database, the publish count and the document versions this run read, as JSON
 * (the last three only when something has been published).
 */
import fs from 'fs';
import path from 'path';

const NL = String.fromCharCode(10);
const args = process.argv.slice(2);
const option = (name, fallback = '') => (args.includes(`--${name}`) ? String(args[args.indexOf(`--${name}`) + 1] || '') : fallback);
function fail(message) {
  console.error(`fetch: ${message}`);
  process.exit(1);
}

const siteId = option('site', 'zh');
if (siteId !== 'zh' && siteId !== 'hek') fail('--site must be zh or hek');
const checkOnly = args.includes('--check');
const out = option('out');
if (!checkOnly && !out) fail('--out <file> is required');
const root = path.resolve(option('root', process.cwd()));

const PROJECT_ID = /^[a-z0-9-]{4,40}$/;
const project = process.env.CMS_FIREBASE_PROJECT || '';
if (!PROJECT_ID.test(project)) fail('CMS_FIREBASE_PROJECT must be set to the project id');
const emulator = process.env.FIRESTORE_EMULATOR_HOST || '';
// the real access token is never sent to the emulator, and the emulator is only ever on this computer
if (emulator && !/^(127[.]0[.]0[.]1|localhost):[0-9]{2,5}$/.test(emulator)) fail('FIRESTORE_EMULATOR_HOST must be a local address');
const token = emulator ? 'owner' : process.env.CMS_ACCESS_TOKEN || '';
if (!token) fail('CMS_ACCESS_TOKEN is not set');
const quotaProject = process.env.CMS_QUOTA_PROJECT || '';
if (quotaProject && !PROJECT_ID.test(quotaProject)) fail('CMS_QUOTA_PROJECT is not a project id');
const BASE = `${emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`;

// the same places as cms/pipeline/publish.ts, as they are written in the repository
const CONTENT_DIR = siteId === 'zh' ? 'content' : 'cms-content';
const UPLOAD_PATH = siteId === 'zh' ? 'public/assets/uploads/cms' : 'images/cms';
const CONTENT = path.join(root, CONTENT_DIR);
const MANIFEST = path.join(CONTENT, '.cms-manifest.json');
const UPLOAD_DIR = path.join(root, ...UPLOAD_PATH.split('/'));
const UPLOAD_REF = siteId === 'zh' ? /^[/]?assets[/]uploads[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/ : /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;
// What one document may be. The editor holds a page to the same size and number of pictures (LIMITS in
// cms/shared/schema.mjs; a test compares the two), and nothing it accepts is nested this deeply.
const MAX_CHARACTERS = 400000;
const MAX_PICTURES = 100;
const MAX_DEPTH = 100;
// What one run takes on, so that the publish step is done in time as well: it gives every document up to a
// minute, and redraws every picture. (A run always takes at least one document.) It also keeps the two lists
// for the commit job short enough, however long the names are: they reach its script as environment values,
// which Linux limits to about 128,000 bytes each.
const RUN_DOCUMENTS = 15;
const RUN_PICTURES = 200;
// The access lasts five minutes in GitHub. No document is begun once well over half of the time is gone.
const seconds = Number(option('seconds', '240'));
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400) fail('--seconds must be a whole number of seconds');
const end = Date.now() + seconds * 1000;
const lastStart = Date.now() + seconds * 600;
const PORTION = 1000; // documents asked for at a time
const AT_ONCE = 8; // pictures read side by side

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const has = (object, name) => Object.prototype.hasOwnProperty.call(object, name);

/** One request to the database; null if what it asks for does not exist. Busy or failed requests are tried again. */
async function call(url, what, body) {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  if (quotaProject) headers['x-goog-user-project'] = quotaProject;
  const request = { headers, redirect: 'error' };
  if (body) {
    headers['Content-Type'] = 'application/json';
    request.method = 'POST';
    request.body = JSON.stringify(body);
  }
  for (let attempt = 1; ; attempt++) {
    const left = end - Date.now();
    if (left <= 0) throw new Error('there was no time left in this run');
    const again = attempt < 4 ? () => pause(Math.min(left, 1000 * 3 ** (attempt - 1))) : null;
    let res;
    try {
      res = await fetch(url, { ...request, signal: AbortSignal.timeout(Math.min(left, 30000)) });
      if (res.ok) return await res.json();
    } catch (e) {
      if (again) {
        await again();
        continue;
      }
      throw new Error(`the database could not be reached (${e && e.message ? e.message : e})`);
    }
    if (res.status === 404) return null;
    if ([429, 500, 502, 503, 504].includes(res.status) && again) {
      await again();
      continue;
    }
    let reason = '';
    try {
      const answer = await res.json();
      reason = String((Array.isArray(answer) ? answer[0] : answer).error.message || '');
    } catch {
      // no readable reason
    }
    throw new Error(`the database answered ${res.status} for ${what}${reason ? `: ${reason.slice(0, 200)}` : ''}`);
  }
}

/** One document, with the given fields only; null if it does not exist. */
function read(parts, fields) {
  const query = fields.map((f) => `mask.fieldPaths=${f}`).join('&');
  return call(`${BASE}/${parts.map((p) => encodeURIComponent(p)).join('/')}?${query}`, parts.join('/'));
}

/**
 * The documents of this site that have a published version, with the given
 * fields only. The database is asked for exactly those (publishedRev > 0)
 * instead of being read through from end to end: drafts, however many anyone
 * saves, are never read, cost nothing and cannot get in the way of publishing.
 * They are given in portions, each beginning after the last one before it.
 * ("above" is only ever raised by --check, to ask the same question in a form
 * that no document can answer.)
 */
async function published(fields, above = 0) {
  const what = `the published documents of "${siteId}"`;
  const found = [];
  for (let last = null; ; last = found[found.length - 1]) {
    const structuredQuery = {
      from: [{ collectionId: 'docs' }],
      where: { fieldFilter: { field: { fieldPath: 'publishedRev' }, op: 'GREATER_THAN', value: { integerValue: String(above) } } },
      select: { fields: ['publishedRev', ...fields].map((fieldPath) => ({ fieldPath })) },
      orderBy: ['publishedRev', '__name__'].map((fieldPath) => ({ field: { fieldPath }, direction: 'ASCENDING' })),
      ...(last ? { startAt: { values: [last.fields.publishedRev, { referenceValue: last.name }], before: false } } : {}),
      limit: PORTION,
    };
    const rows = await call(`${BASE}/sites/${siteId}:runQuery`, what, { structuredQuery });
    if (!Array.isArray(rows)) throw new Error(`the database gave no usable answer for ${what}`);
    const before = found.length;
    for (const row of rows) {
      if (row && row.error) throw new Error(`the database could not give ${what}: ${String(row.error.message || '').slice(0, 200)}`);
      if (row && row.document) found.push(row.document);
    }
    if (found.length - before < PORTION) return found;
  }
}

/** A plain value from the database's typed JSON (only the kinds used here). */
function plain(value) {
  if (!value || typeof value !== 'object') return undefined;
  if ('stringValue' in value) return String(value.stringValue);
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue === true;
  if ('nullValue' in value) return null;
  if ('bytesValue' in value) return { base64: String(value.bytesValue) };
  if ('timestampValue' in value) return String(value.timestampValue); // a time, as text: "2026-11-28T11:58:44.983123Z"
  return undefined;
}
const field = (document, name) => (document && document.fields ? plain(document.fields[name]) : undefined);

/**
 * What a published copy says, and the editor's uploaded pictures it shows (as
 * cms/pipeline/publish.ts finds them); or why it cannot be used. It may be
 * nested without end, so nothing here calls itself.
 */
function readCopy(json) {
  if (typeof json !== 'string') return {};
  if (json.length > MAX_CHARACTERS) return { problem: 'it is too large' };
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    return { problem: 'the published copy could not be read' };
  }
  const pictures = new Set();
  const rest = [[data, 0]];
  while (rest.length) {
    const [value, depth] = rest.pop();
    if (typeof value === 'string') {
      const m = UPLOAD_REF.exec(value);
      if (m) pictures.add(`${m[1]}.${m[2]}`);
    } else if (value && typeof value === 'object') {
      if (depth === MAX_DEPTH) return { problem: 'it is nested too deeply' };
      for (const inner of Object.values(value)) rest.push([inner, depth + 1]);
    }
  }
  if (pictures.size > MAX_PICTURES) return { problem: `it shows more than ${MAX_PICTURES} uploaded pictures` };
  return { data, pictures: [...pictures] };
}

/** One document, as the publish step needs it: what it says, without the pictures it shows (their names are given beside it). */
async function readDocument({ id, kind, publishedRev, deleted, since }) {
  const doc = { id, kind, publishedRev, publishedAt: since, deleted, data: null };
  // taken off the website, or for no place on it: publish.ts needs no words to deal with it
  if (deleted || !filesOf(id, kind).length) return { doc, pictures: [] };
  const copy = await read(['sites', siteId, 'docs', id, 'content', 'published'], ['json', 'at']);
  // When these exact words were published: the time on the published copy itself. (The document's record
  // also has a time of publishing, but that one moves again when a page is taken off the website and put
  // back, and a put-back shows nobody the pictures.)
  doc.publishedAt = String(field(copy, 'at') ?? '');
  const { problem, data = null, pictures = [] } = readCopy(field(copy, 'json'));
  if (problem) doc.unreadable = problem;
  else doc.data = data;
  return { doc, pictures };
}

/** The pictures a document shows, by fingerprint, each with when it was added. (Those the run has already are left out.) */
async function readPictures(names, known) {
  const media = {};
  const rest = [...names];
  const readNext = async () => {
    while (rest.length) {
      const name = rest.shift();
      const hash = name.slice(0, 40);
      // a picture the website already has is not fetched again: of that one, only when it was added is read
      const saved = fs.existsSync(path.join(UPLOAD_DIR, name));
      const had = media[hash] || known[hash];
      if (had && (saved || typeof had.base64 === 'string')) continue;
      const picture = await read(['sites', siteId, 'media', hash], saved ? ['at'] : ['type', 'bytes', 'at']);
      if (!picture) continue; // not in the database: publish.ts refuses the document, unless the website has the picture
      // "at" is when the picture was added. publish.ts refuses a document that shows a picture added after
      // the document was published: whoever published it could not have seen that picture.
      const at = String(field(picture, 'at') ?? '');
      const bytes = field(picture, 'bytes');
      media[hash] = saved ? { at } : { type: String(field(picture, 'type') ?? ''), at, base64: bytes && typeof bytes === 'object' ? bytes.base64 : '' };
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, readNext)).catch((e) => {
    rest.length = 0; // the others stop as well
    throw e;
  });
  return media;
}

/**
 * The files one published document may change on the website: its own file
 * and, for a page or story, the place it is kept while it is off the website
 * (where cms/pipeline/publish.ts puts them). They are worked out here from the
 * document's name alone, with this file's own strict pattern. A name that does
 * not fit gets no file at all: the publish step refuses such a document, and
 * the commit job then accepts nothing for it.
 */
function filesOf(id, kind) {
  if (siteId === 'hek') return (id === 'page.index' || id === 'page.atlas') && kind === 'hek' ? [`${CONTENT_DIR}/${id}.json`] : [];
  const named = /^(page|story)[.]([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(id);
  if (named && named[1] === kind) {
    const folder = kind === 'page' ? 'pages' : 'stories';
    return [`${CONTENT_DIR}/${folder}/${named[2]}.mdx`, `${CONTENT_DIR}/.removed/${folder}/${named[2]}.mdx`];
  }
  if (id === 'settings.home' && kind === 'home') return [`${CONTENT_DIR}/settings/home.json`];
  if (id === 'settings.site' && kind === 'site') return [`${CONTENT_DIR}/settings/site.json`];
  return [];
}

/**
 * What the commit job may accept from this run, said by the one job that saw
 * the database: the exact files (the documents read, the pictures carried and
 * the record of what has been applied), and what that record may then show
 * (which database, which publish count, which version of which document).
 * The job in between installs packages; without this it could hand on changes
 * to any page or setting, or mark later versions as already applied.
 */
function handover(docs, pictures, seq) {
  const files = [`${CONTENT_DIR}/.cms-manifest.json`, ...docs.flatMap((d) => filesOf(d.id, d.kind)), ...[...pictures].map((name) => `${UPLOAD_PATH}/${name}`)];
  return { allowed: files.join(NL), expected: JSON.stringify({ project, seq, docs: Object.fromEntries(docs.map((d) => [d.id, d.publishedRev])) }) };
}

function output(changed, more = false, handed = null) {
  if (!process.env.GITHUB_OUTPUT || checkOnly) return;
  let text = `changed=${changed}${NL}`;
  if (handed) {
    // A value of several lines is written between two marks. No line of the list can be mistaken for the
    // mark: every file name in it is made of lower-case letters, digits, hyphens, dots and slashes.
    const mark = 'END-OF-ALLOWED-FILES';
    text += `more=${more}${NL}allowed<<${mark}${NL}${handed.allowed}${NL}${mark}${NL}expected=${handed.expected}${NL}`;
  }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, text);
}

const inOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

async function main() {
  let manifest = { seq: 0 };
  if (fs.existsSync(MANIFEST)) manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  // a record made from another database: everything published in this one is applied again, as publish.ts does
  if (manifest.project && manifest.project !== project) manifest = { seq: -1 };
  /** Whether publish.ts has dealt with this version already: put it on the website, or refused it. */
  const dealtWith = (d) => ['docs', 'refused'].some((list) => manifest[list] && has(manifest[list], d.id) && manifest[list][d.id] === d.publishedRev);

  // one read, every run: has anything been published since the last one?
  const recorded = Number.isInteger(manifest.seq) ? manifest.seq : 0;
  const state = await read(['sites', siteId, 'state', 'publish'], ['seq']);
  const count = Number(field(state, 'seq')) || 0;
  const waiting = count !== recorded;
  if (checkOnly) {
    // the question a real run asks must be allowed too. It is asked for a version number no document
    // can have, so the check still reads no documents.
    await published([], Number.MAX_SAFE_INTEGER);
    console.log(`The database can be read. ${waiting ? 'Newly published edits are waiting.' : 'Nothing has been published since the last run.'}`);
    return;
  }
  if (!waiting) {
    console.log('Nothing has been published since the last run.');
    output(false);
    return;
  }

  // which documents have a published version that has not been dealt with yet: what is to be taken off the
  // website first, then the others in the order they were published
  const wanted = (await published(['kind', 'deleted', 'publishedAt']))
    .map((d) => ({
      id: String(d.name).split('/').pop(),
      kind: String(field(d, 'kind') ?? ''),
      publishedRev: Number(field(d, 'publishedRev')) || 0,
      deleted: field(d, 'deleted') === true,
      since: String(field(d, 'publishedAt') ?? ''),
    }))
    .filter((d) => d.publishedRev > 0 && !dealtWith(d))
    .sort((a, b) => Number(b.deleted) - Number(a.deleted) || inOrder(a.since, b.since) || inOrder(a.id, b.id));

  const docs = [];
  const media = {};
  const shown = new Set(); // the pictures of these documents, by file name
  let failed = 0; // in a row: after three, the database is not answering
  for (const d of wanted) {
    if (failed === 3 || docs.length === RUN_DOCUMENTS || (docs.length && Date.now() > lastStart)) break;
    try {
      const next = await readDocument(d);
      const names = new Set([...shown, ...next.pictures]);
      if (docs.length && names.size > RUN_PICTURES) break;
      Object.assign(media, await readPictures(next.pictures, media));
      docs.push(next.doc);
      next.pictures.forEach((name) => shown.add(name));
      failed = 0;
    } catch (e) {
      failed += 1;
      console.log(`${d.id} is left for the next run: ${e && e.message ? e.message : e}`);
    }
  }
  const left = wanted.length - docs.length;
  if (left && !docs.length) throw new Error(`nothing of what is waiting could be read (${left} document${left === 1 ? '' : 's'})`);
  // Until everything has been dealt with, the record keeps the publish count it has: so the next run goes on.
  const seq = left ? recorded : count;
  const carried = [...shown].filter((name) => typeof media[name.slice(0, 40)]?.base64 === 'string').sort();
  const handed = handover(docs, carried, seq);

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ project, seq, docs, media }));
  const pictures = carried.length;
  console.log(`New since the last run: ${docs.length} document${docs.length === 1 ? '' : 's'}, ${pictures} new picture${pictures === 1 ? '' : 's'}.`);
  for (const d of docs) console.log(`  ${d.deleted ? '-' : '+'} ${d.id} (version ${d.publishedRev})`);
  if (left) console.log(`${left} more ${left === 1 ? 'is' : 'are'} left for the next run.`);
  output(true, left > 0, handed);
}

main().catch((e) => fail(e && e.message ? e.message : String(e)));
