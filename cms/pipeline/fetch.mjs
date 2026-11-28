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
 *   node cms/pipeline/fetch.mjs --out <file> [--site zh|hek] [--root <site folder>]
 *   node cms/pipeline/fetch.mjs --check     only checks the access, and says whether anything is waiting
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
 *   allowed    the only files the commit job may accept from this run, one per line
 *   expected   the database, the publish count and the document versions this run read, as JSON
 * (the last two only when something has been published).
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
// Only an owner's approval gives a document a published version, so no editor
// acting alone can reach this number.
const MAX_DOCS = 5000;
// The two lists handed to the commit job travel as GitHub job outputs (1 MB at
// most) and reach its script as environment values, which Linux limits to
// about 128,000 bytes each. Past that they would arrive cut short or not at
// all, so this stops well before.
const MAX_OUTPUT = 100000;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    let res;
    try {
      res = await fetch(url, request);
    } catch (e) {
      if (attempt < 4) {
        await pause(1000 * 3 ** (attempt - 1));
        continue;
      }
      throw new Error(`the database could not be reached (${e && e.message ? e.message : e})`);
    }
    if (res.status === 404) return null;
    if (res.ok) return res.json();
    if ([429, 500, 502, 503, 504].includes(res.status) && attempt < 4) {
      await pause(1000 * 3 ** (attempt - 1));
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
 * ("above" is only ever raised by --check, to ask the same question in a form
 * that no document can answer.)
 */
async function published(fields, limit, above = 0) {
  const structuredQuery = {
    from: [{ collectionId: 'docs' }],
    where: { fieldFilter: { field: { fieldPath: 'publishedRev' }, op: 'GREATER_THAN', value: { integerValue: String(above) } } },
    select: { fields: fields.map((fieldPath) => ({ fieldPath })) },
    limit,
  };
  const what = `the published documents of "${siteId}"`;
  const rows = await call(`${BASE}/sites/${siteId}:runQuery`, what, { structuredQuery });
  if (!Array.isArray(rows)) throw new Error(`the database gave no usable answer for ${what}`);
  const found = [];
  for (const row of rows) {
    if (row && row.error) throw new Error(`the database could not give ${what}: ${String(row.error.message || '').slice(0, 200)}`);
    if (row && row.document) found.push(row.document);
  }
  return found;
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

/** The editor's uploaded pictures that a document shows (as cms/pipeline/publish.ts finds them). */
function pictureRefs(data, found = new Set()) {
  if (typeof data === 'string') {
    const m = UPLOAD_REF.exec(data);
    if (m) found.add(`${m[1]}.${m[2]}`);
  } else if (Array.isArray(data)) data.forEach((v) => pictureRefs(v, found));
  else if (data && typeof data === 'object') Object.values(data).forEach((v) => pictureRefs(v, found));
  return found;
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
 * to any page or setting, or mark later approvals as already applied.
 */
function handover(docs, pictures, seq) {
  const files = [`${CONTENT_DIR}/.cms-manifest.json`];
  const versions = {};
  for (const d of docs) {
    const own = filesOf(d.id, d.kind);
    if (!own.length) continue;
    files.push(...own);
    versions[d.id] = d.publishedRev;
  }
  for (const name of pictures) files.push(`${UPLOAD_PATH}/${name}`);
  const allowed = files.join(NL);
  const expected = JSON.stringify({ project, seq, docs: versions });
  if (process.env.GITHUB_OUTPUT && (Buffer.byteLength(allowed) > MAX_OUTPUT || Buffer.byteLength(expected) > MAX_OUTPUT)) {
    throw new Error(
      `too much has been published since the last run to hand over in one go (${docs.length} documents); nothing was written. An owner can apply it by hand instead: run this script and then cms/pipeline/publish.ts on their own computer, where there is no such limit, and commit what they write`,
    );
  }
  return { allowed, expected };
}

function output(changed, handed) {
  if (!process.env.GITHUB_OUTPUT || checkOnly) return;
  let text = `changed=${changed}${NL}`;
  if (handed) {
    // A value of several lines is written between two marks. No line of the list can be mistaken for the
    // mark: every file name in it is made of lower-case letters, digits, hyphens, dots and slashes.
    const mark = 'END-OF-ALLOWED-FILES';
    text += `allowed<<${mark}${NL}${handed.allowed}${NL}${mark}${NL}expected=${handed.expected}${NL}`;
  }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, text);
}

async function main() {
  let manifest = { seq: 0, docs: {} };
  if (fs.existsSync(MANIFEST)) manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  // a record made from another database: everything published in this one is applied again, as publish.ts does
  if (manifest.project && manifest.project !== project) manifest = { seq: -1, docs: {} };
  const done = manifest.docs && typeof manifest.docs === 'object' ? manifest.docs : {};

  // one read, every run: has anything been published since the last one?
  const state = await read(['sites', siteId, 'state', 'publish'], ['seq']);
  const seq = Number(field(state, 'seq')) || 0;
  const waiting = seq !== manifest.seq;
  if (checkOnly) {
    // the question a real run asks must be allowed too. It is asked for a version number no document
    // can have, so the check still reads no documents.
    await published(['__name__'], 1, Number.MAX_SAFE_INTEGER);
    console.log(`The database can be read. ${waiting ? 'Newly published edits are waiting.' : 'Nothing has been published since the last run.'}`);
    return;
  }
  if (!waiting) {
    console.log('Nothing has been published since the last run.');
    output(false);
    return;
  }

  // which documents have a published version this site does not have yet
  const rows = await published(['kind', 'publishedRev', 'deleted'], MAX_DOCS + 1);
  if (rows.length > MAX_DOCS) throw new Error(`this site has more than ${MAX_DOCS} published documents, more than the publish step is set to handle (MAX_DOCS in cms/pipeline/fetch.mjs); stopping`);
  const listed = rows.map((d) => ({
    id: String(d.name).split('/').pop(),
    kind: String(field(d, 'kind') ?? ''),
    publishedRev: Number(field(d, 'publishedRev')) || 0,
    deleted: field(d, 'deleted') === true,
  }));
  listed.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const wanted = listed.filter((d) => d.publishedRev > 0 && done[d.id] !== d.publishedRev);
  handover(wanted, [], seq); // stops here, before anything more is read, if this run could not be handed over whole

  const docs = [];
  const media = {};
  const carried = new Set(); // the pictures this run's file carries, by file name
  for (const d of wanted) {
    const doc = { id: d.id, kind: d.kind, publishedRev: d.publishedRev, publishedAt: '', deleted: d.deleted, data: null };
    if (!d.deleted) {
      const copy = await read(['sites', siteId, 'docs', d.id, 'content', 'published'], ['json', 'at']);
      const json = field(copy, 'json');
      // When these exact words were approved: the time on the published copy itself. (The document's record
      // also has a time of approval, but that one moves again when a page is taken off the website and put
      // back, and a put-back shows nobody the pictures.)
      doc.publishedAt = String(field(copy, 'at') ?? '');
      if (typeof json === 'string') {
        try {
          doc.data = JSON.parse(json);
        } catch {
          doc.unreadable = true; // publish.ts refuses it
        }
      }
    }
    docs.push(doc);
    for (const name of pictureRefs(doc.data)) {
      const hash = name.slice(0, 40);
      // a picture the website already has is not fetched again: of that one, only when it was added is read
      const saved = fs.existsSync(path.join(UPLOAD_DIR, name));
      if (!media[hash] || (!saved && typeof media[hash].base64 !== 'string')) {
        const picture = await read(['sites', siteId, 'media', hash], saved ? ['at'] : ['type', 'bytes', 'at']);
        if (!picture) continue; // not in the database: publish.ts refuses the document, unless the website has the picture
        // "at" is when the picture was added. publish.ts refuses a document that shows a picture added after
        // the document was approved: nobody who approved it could have seen that picture.
        const at = String(field(picture, 'at') ?? '');
        const bytes = field(picture, 'bytes');
        media[hash] = saved ? { at } : { type: String(field(picture, 'type') ?? ''), at, base64: bytes && typeof bytes === 'object' ? bytes.base64 : '' };
      }
      if (!saved) carried.add(name);
    }
  }
  const handed = handover(docs, [...carried].sort(), seq);

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ project, seq, docs, media }));
  const pictures = carried.size;
  console.log(`New since the last run: ${docs.length} document${docs.length === 1 ? '' : 's'}, ${pictures} new picture${pictures === 1 ? '' : 's'}.`);
  for (const d of docs) console.log(`  ${d.deleted ? '-' : '+'} ${d.id} (version ${d.publishedRev})`);
  output(true, handed);
}

main().catch((e) => fail(e && e.message ? e.message : String(e)));
