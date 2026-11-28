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
 *   node cms/pipeline/fetch.mjs --out <file> [--site zh|hek] [--root <site folder>]
 *   node cms/pipeline/fetch.mjs --check     only checks the access, and says whether anything is waiting
 *
 * Settings, from the environment:
 *   CMS_FIREBASE_PROJECT     the editor's Firebase project id
 *   CMS_ACCESS_TOKEN         a short-lived Google access token for a read-only account. In GitHub it comes
 *                            from Workload Identity Federation (.github/workflows/cms-publish.yml). By hand, an
 *                            owner can use their own:  CMS_ACCESS_TOKEN=$(gcloud auth print-access-token)
 *                            together with CMS_QUOTA_PROJECT=<project id>
 *   FIRESTORE_EMULATOR_HOST  use the local emulator instead (the tests do); no token is needed then
 *
 * When nothing has been published since the last run (content/.cms-manifest.json),
 * no file is written. In GitHub it also sets the step output changed=true|false.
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

// the same places as cms/pipeline/publish.ts
const CONTENT = path.join(root, siteId === 'zh' ? 'content' : 'cms-content');
const MANIFEST = path.join(CONTENT, '.cms-manifest.json');
const UPLOAD_DIR = siteId === 'zh' ? path.join(root, 'public', 'assets', 'uploads', 'cms') : path.join(root, 'images', 'cms');
const UPLOAD_REF = siteId === 'zh' ? /^[/]?assets[/]uploads[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/ : /^images[/]cms[/]([a-f0-9]{40})[.](webp|jpg)$/;
const MAX_DOCS = 5000;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One document, or one page of a collection; null if it does not exist. Busy or failed requests are tried again. */
async function read(parts, fields, extra = '') {
  const query = fields.map((f) => `mask.fieldPaths=${f}`).join('&') + extra;
  const url = `${BASE}/${parts.map((p) => encodeURIComponent(p)).join('/')}?${query}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  if (quotaProject) headers['x-goog-user-project'] = quotaProject;
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers, redirect: 'error' });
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
      reason = String((await res.json()).error.message || '');
    } catch {
      // no readable reason
    }
    throw new Error(`the database answered ${res.status} for ${parts.join('/')}${reason ? `: ${reason.slice(0, 200)}` : ''}`);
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

function output(changed) {
  if (process.env.GITHUB_OUTPUT && !checkOnly) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}${NL}`);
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
    console.log(`The database can be read. ${waiting ? 'Newly published edits are waiting.' : 'Nothing has been published since the last run.'}`);
    return;
  }
  if (!waiting) {
    console.log('Nothing has been published since the last run.');
    output(false);
    return;
  }

  // which documents have a published version this site does not have yet
  const listed = [];
  let pageToken = '';
  do {
    const page = await read(['sites', siteId, 'docs'], ['kind', 'publishedRev', 'deleted'], `&pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    for (const d of (page && page.documents) || []) {
      listed.push({ id: String(d.name).split('/').pop(), kind: String(field(d, 'kind') ?? ''), publishedRev: Number(field(d, 'publishedRev')) || 0, deleted: field(d, 'deleted') === true });
    }
    pageToken = (page && page.nextPageToken) || '';
    if (listed.length > MAX_DOCS) throw new Error(`more than ${MAX_DOCS} documents; stopping`);
  } while (pageToken);

  const docs = [];
  const media = {};
  for (const d of listed) {
    if (d.publishedRev <= 0 || done[d.id] === d.publishedRev) continue;
    const doc = { id: d.id, kind: d.kind, publishedRev: d.publishedRev, deleted: d.deleted, data: null };
    if (!d.deleted) {
      const copy = await read(['sites', siteId, 'docs', d.id, 'content', 'published'], ['json']);
      const json = field(copy, 'json');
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
      if (media[hash] || fs.existsSync(path.join(UPLOAD_DIR, name))) continue;
      const picture = await read(['sites', siteId, 'media', hash], ['type', 'bytes']);
      if (!picture) continue; // publish.ts refuses the document: the picture is not in the database
      const bytes = field(picture, 'bytes');
      media[hash] = { type: String(field(picture, 'type') ?? ''), base64: bytes && typeof bytes === 'object' ? bytes.base64 : '' };
    }
  }

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ project, seq, docs, media }));
  const pictures = Object.keys(media).length;
  console.log(`New since the last run: ${docs.length} document${docs.length === 1 ? '' : 's'}, ${pictures} new picture${pictures === 1 ? '' : 's'}.`);
  for (const d of docs) console.log(`  ${d.deleted ? '-' : '+'} ${d.id} (version ${d.publishedRev})`);
  output(true);
}

main().catch((e) => fail(e && e.message ? e.message : String(e)));
