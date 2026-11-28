/**
 * A made-up publish, for rehearsing the whole publish workflow without reading
 * any document from the database and without changing the repository
 * (GitHub: Actions > Publish edits from the site editor > Run workflow, with
 * "rehearse" ticked). It writes a file in the format cms/pipeline/fetch.mjs
 * produces: one new page with one small picture, so that writing a page,
 * cleaning a picture and carrying both to the commit step are all exercised.
 * In GitHub it also says, as fetch.mjs does, which files the commit job may
 * accept from this run (the step outputs "allowed" and "expected").
 *
 *   node cms/tests/rehearsal.mjs --out <file>
 *
 * Node's own modules only: it runs in the job that holds the database access,
 * and only if it is exactly the reviewed file. The publish workflow
 * (.github/workflows/cms-publish.yml) holds its SHA-256: after ANY change
 * here, put the new value there (npm run cms:test says what it is).
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const NL = String.fromCharCode(10);
const args = process.argv.slice(2);
const out = args.includes('--out') ? String(args[args.indexOf('--out') + 1] || '') : '';
if (!out) {
  console.error('--out <file> is required');
  process.exit(1);
}
const manifestFile = path.join(process.cwd(), 'content', '.cms-manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { seq: 0 };

// a 16 x 16 green square, as WebP
const picture = Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABwAQCdASoQABAAAUAmJaACdAF1AAD+7tNgw/+QY/0Nf4K7sAAAAA==', 'base64');
const hash = crypto.createHash('sha256').update(picture).digest('hex').slice(0, 40);
const text = (t) => ({ type: 'text', text: t });
const name = 'cms-publish-rehearsal';

const fixture = {
  project: process.env.CMS_FIREBASE_PROJECT || manifest.project || 'rehearsal',
  seq: (Number(manifest.seq) || 0) + 1,
  docs: [
    {
      id: `page.${name}`,
      kind: 'page',
      publishedRev: 1,
      publishedAt: '2026-01-01T09:10:00Z', // approved ten minutes after its picture was added (see below)
      deleted: false,
      data: {
        title: 'Publishing rehearsal',
        body: {
          type: 'root',
          children: [
            { type: 'p', children: [text('This page exists only in a rehearsal of the publish step. It is never committed.')] },
            { type: 'p', children: [{ type: 'img', url: `/assets/uploads/cms/${hash}.webp`, alt: 'A green square', caption: null, children: [text('')] }] },
          ],
        },
      },
    },
  ],
  // "at" is when the picture was added: the publish step refuses a picture added after its page was approved
  media: { [hash]: { type: 'image/webp', at: '2026-01-01T09:00:00Z', base64: picture.toString('base64') } },
};
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(fixture));

// What the commit job may accept from this run, as fetch.mjs says it for a real one: this page (and where it
// would be kept if it were removed), its picture and the record of what has been applied; nothing else.
if (process.env.GITHUB_OUTPUT) {
  const allowed = ['content/.cms-manifest.json', `content/pages/${name}.mdx`, `content/.removed/pages/${name}.mdx`, `public/assets/uploads/cms/${hash}.webp`];
  const expected = JSON.stringify({ project: fixture.project, seq: fixture.seq, docs: { [fixture.docs[0].id]: fixture.docs[0].publishedRev } });
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `allowed<<END-OF-ALLOWED-FILES${NL}${allowed.join(NL)}${NL}END-OF-ALLOWED-FILES${NL}expected=${expected}${NL}`);
}
console.log(`Rehearsal: one made-up page (${fixture.docs[0].id}) with one picture (${hash}.webp).`);
