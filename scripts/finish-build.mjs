/**
 * Runs after `next build` (npm "postbuild") and adds to out/ what the pages
 * themselves cannot make:
 *
 *   - a small page at every address of the old WordPress site that sends the
 *     visitor on to the page that replaced it (scripts/old-addresses.json);
 *   - the pictures that shared links show, cut from the header photos;
 *   - in each page's head, a request to fetch its two main fonts straight away;
 *   - robots.txt, and sitemap.xml with the pages the site's own search lists.
 *
 * It only ever writes inside out/.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'out');
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const HOME = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
const LISTED = process.env.NEXT_PUBLIC_SITE_INDEXABLE === '1';

const inside = (dir, file) => file === dir || file.startsWith(dir + path.sep);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function write(name, content) {
  const file = path.resolve(OUT, name);
  if (!inside(OUT, file)) throw new Error(`${name} would land outside out/`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

/* ---- the old site's addresses ---- */

const moved = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'old-addresses.json'), 'utf8'));
for (const [from, to] of Object.entries(moved)) {
  if (!/^\/[a-z0-9_-]+(\/[a-z0-9_-]+)*\/$/.test(from)) throw new Error(`old-addresses.json: ${from} is not an address of the old site`);
  const page = /^([a-z0-9-]+\.html)(#theme=[A-Za-z0-9%]+)?$/.exec(to);
  if (page ? !fs.existsSync(path.join(OUT, page[1])) : !/^https:\/\/([a-z0-9-]+\.)*zahrahasanaat\.org\/[a-z0-9./-]*$/.test(to)) {
    throw new Error(`old-addresses.json: ${from} leads to ${to}, which does not exist`);
  }
  const go = page ? `${BASE}/${to}` : to;
  write(
    `${from.slice(1)}index.html`,
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>This page has moved | Zahra Hasanaat</title>
${LISTED ? '' : '<meta name="robots" content="noindex, nofollow">\n'}${HOME && page ? `<link rel="canonical" href="${esc(`${HOME}/${page[1]}`)}">\n` : ''}<meta http-equiv="refresh" content="0; url=${esc(go)}">
<script>location.replace(${JSON.stringify(go)});</script>
</head>
<body>
<p>This page has moved. <a href="${esc(go)}">Go to the new page</a>.</p>
</body>
</html>
`
  );
}

/* ---- pictures for shared links ---- */

const WIDE = 1200;
const HIGH = 630;
const share = path.join(OUT, 'assets', 'share');
const plain = path.join(share, 'zahra-hasanaat.jpg');
fs.mkdirSync(share, { recursive: true });

/** Where the photo's focus lies, as shares of its width and height: "50% 20%", "center top" */
function focusOf(value) {
  const word = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  const [x, y] = String(value || '').trim().toLowerCase().split(/\s+/).map((p) => (/^\d+(\.\d+)?%$/.test(p) ? parseFloat(p) / 100 : word[p]));
  return [x ?? 0.5, y ?? 0.5].map((n) => Math.min(1, Math.max(0, n)));
}

async function picture(name, photo, focus) {
  let jpg;
  try {
    const from = path.resolve(ROOT, 'public', decodeURIComponent(photo).replace(/^\/+/, ''));
    if (!inside(path.join(ROOT, 'public', 'assets'), from)) throw new Error('not one of the site’s own pictures');
    const { data, info } = await sharp(fs.readFileSync(from)).rotate().toBuffer({ resolveWithObject: true });
    const scale = Math.max(WIDE / info.width, HIGH / info.height);
    const width = Math.ceil(info.width * scale);
    const height = Math.ceil(info.height * scale);
    const [x, y] = focusOf(focus);
    jpg = await sharp(data)
      .resize(width, height)
      .extract({ left: Math.round((width - WIDE) * x), top: Math.round((height - HIGH) * y), width: WIDE, height: HIGH })
      .flatten({ background: '#F7F0E2' })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
  } catch (e) {
    // The page says it has a picture, so there must be one: the site's own.
    console.warn(`  ${name}: ${photo} could not be used for shared links (${e.message})`);
    jpg = fs.readFileSync(plain);
  }
  fs.writeFileSync(path.join(share, `${name}.jpg`), jpg);
}

const photos = [];
for (const dir of ['pages', 'stories']) {
  for (const f of fs.readdirSync(path.join(ROOT, 'content', dir)).filter((f) => f.endsWith('.mdx'))) {
    const { data } = matter(fs.readFileSync(path.join(ROOT, 'content', dir, f), 'utf8'));
    if (data.heroImage) photos.push([f.replace(/\.mdx$/, ''), data.heroImage, data.heroFocus]);
  }
}
const home = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'settings', 'home.json'), 'utf8'));
if (home.hero.image) photos.push(['index', home.hero.image, null]);
const queue = [...photos];
await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = queue.shift()); ) await picture(...p); }));

/* ---- the fonts ---- */

// Next writes Google's list of fonts into each page. A browser would only fetch
// a font once it had read the styles and found text that needs it. The list also
// has whole fonts for Internet Explorer (.woff): other browsers load those too,
// for any letter the rest of the list lacks, so they are taken out.
const EARLY = /Cormorant Garamond|Inter/;
let hurried = 0;
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  const list = /<style data-href="https:\/\/fonts\.googleapis\.com[^>]*>([\s\S]*?)<\/style>/.exec(html);
  if (!list) continue;
  const faces = (list[1].match(/@font-face\s*\{[^}]*\}/g) || []).filter((face) => /\.woff2\)/.test(face));
  if (!faces.length) continue;
  const fonts = new Set();
  for (const face of faces) {
    const url = EARLY.test(face) && /unicode-range:\s*U\+0000-00FF/i.test(face) && /url\((https:\/\/fonts\.gstatic\.com\/[A-Za-z0-9/._-]+\.woff2)\)/.exec(face);
    if (url) fonts.add(url[1]);
  }
  const early = [...fonts].map((url) => `<link rel="preload" as="font" type="font/woff2" href="${url}" crossorigin="anonymous">`).join('');
  // functions, so that nothing in the list is read as a replacement pattern
  fs.writeFileSync(path.join(OUT, f), html.replace(list[0], () => early + list[0].replace(list[1], () => faces.join(''))));
  hurried++;
}

/* ---- for search engines ---- */

write('robots.txt', `User-agent: *\nDisallow:\n${LISTED && HOME ? `\nSitemap: ${HOME}/sitemap.xml\n` : ''}`);
if (HOME) {
  const pages = JSON.parse(fs.readFileSync(path.join(OUT, 'search-index.json'), 'utf8')).map((d) => d.u);
  const urls = ['', 'stories.html', ...pages].map((u) => `  <url><loc>${esc(`${HOME}/${u}`)}</loc></url>`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

console.log(`finished out/: ${Object.keys(moved).length} old addresses, ${photos.length} pictures for shared links, fonts fetched early on ${hurried} pages`);
