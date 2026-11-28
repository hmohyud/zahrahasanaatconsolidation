/**
 * A made-up publish, for rehearsing the whole publish workflow without reading
 * any document from the database and without changing the repository
 * (GitHub: Actions > Publish edits from the site editor > Run workflow, with
 * "rehearse" ticked). It writes a file in the format cms/pipeline/fetch.mjs
 * produces: one new page with one small picture, so that writing a page,
 * cleaning a picture and carrying both to the commit step are all exercised.
 *
 *   node cms/tests/rehearsal.mjs --out <file>
 *
 * Node's own modules only: it runs in the job that holds the database access.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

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

const fixture = {
  project: process.env.CMS_FIREBASE_PROJECT || manifest.project || 'rehearsal',
  seq: (Number(manifest.seq) || 0) + 1,
  docs: [
    {
      id: 'page.cms-publish-rehearsal',
      kind: 'page',
      publishedRev: 1,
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
  media: { [hash]: { type: 'image/webp', base64: picture.toString('base64') } },
};
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(fixture));
console.log(`Rehearsal: one made-up page (${fixture.docs[0].id}) with one picture (${hash}.webp).`);
