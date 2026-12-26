/**
 * Runs after `next build` (npm "postbuild") and adds to out/ what the pages
 * themselves cannot make:
 *
 *   - a small page at every address of the old WordPress site that sends the
 *     visitor on to the page that replaced it (scripts/old-addresses.json), or
 *     to the homepage once that page has been taken off the website;
 *   - the pictures that shared links show, cut from the header photos;
 *   - in each page's head, a request to fetch its two main fonts straight away,
 *     the part of the stylesheet that the page needs (scripts/page-styles.mjs),
 *     and the address of the site's script as it is now;
 *   - robots.txt, and sitemap.xml with the pages the site's own search lists.
 *
 * It only ever writes inside out/.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import sharp from 'sharp';
import pageStyles from './page-styles.mjs';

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
  let page = /^([a-z0-9-]+\.html)(#theme=[A-Za-z0-9%]+)?$/.exec(to);
  if (!page && !/^https:\/\/([a-z0-9-]+\.)*zahrahasanaat\.org\/[a-z0-9./-]*$/.test(to)) throw new Error(`old-addresses.json: ${from} leads to ${to}, which is no address of ours`);
  if (page && !fs.existsSync(path.join(OUT, page[1]))) {
    // any page can be taken off the website in the editor, so this must not stop the build (GitHub shows the line on the run's page)
    console.warn(`::warning::The old address ${from} led to ${page[1]}, which is no longer on the website: now it leads to the homepage.`);
    page = ['', ''];
  }
  const go = page ? `${BASE}/${page[0]}` : to;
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
for (const dir of ['pages', 'stories'].map((name) => path.join(ROOT, 'content', name)).filter((dir) => fs.existsSync(dir))) {
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.mdx'))) {
    const { data } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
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
const { look } = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'settings', 'site.json'), 'utf8'));
const EARLY = look?.titles === 'amiri' ? /Amiri|Inter/ : /Cormorant Garamond|Inter/;
const SLANTED = /font-style:\s*italic/;   // only quotations are set in these: they come when one is there
const facesIn = (css) => (css.match(/@font-face\s*\{[^}]*\}/g) || []).filter((face) => /\.woff2\)/.test(face) && !face.includes('<'));

/** The fonts that the address of a list asks for and the list does not have: "Inter 400" */
function missing(faces, address) {
  return new URL(address).searchParams.getAll('family').flatMap((family) => {
    // "500;600", or where slanted letters are wanted too "0,500;1,500": 1 stands for those
    const [name, given = '400'] = family.split(/:(?:ital,)?wght@/);
    return given.split(';').map((one) => one.split(',').reverse())
      .filter(([weight, slanted]) => !faces.some((face) => face.includes(`'${name}'`) && face.replace(/\s/g, '').includes(`font-weight:${weight};`) && SLANTED.test(face) === (slanted === '1') && face.includes('U+0000-00FF')))
      .map(([weight, slanted]) => `${name} ${weight}${slanted === '1' ? ' italic' : ''}`);
  });
}

/** A connection that breaks while the site is built leaves half a list, and the site would go out in the
    wrong letters. Then the list is fetched again; without a whole one there is no new site. */
const lists = new Map();
async function wholeList(css, address) {
  if (lists.has(address)) return lists.get(address);
  let faces = facesIn(css);
  for (let go = 1; missing(faces, address).length; go++) {
    if (go > 5) throw new Error(`Google's list of fonts lacks ${missing(faces, address).join(', ')}. Build the site again.`);
    if (go > 1) await new Promise((done) => setTimeout(done, go * 1000));
    try {
      const answer = await fetch(address, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(15000) });
      if (answer.ok) faces = facesIn((await answer.text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ''));
    } catch { /* again */ }
  }
  lists.set(address, faces);
  return faces;
}

let hurried = 0;
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  const list = /<style data-href="(https:\/\/fonts\.googleapis\.com[^"]*)"[^>]*>([\s\S]*?)<\/style>/.exec(html);
  if (!list) continue;
  const faces = await wholeList(list[2], list[1].replace(/&amp;/g, '&'));
  const fonts = new Set();
  for (const face of faces) {
    const url = EARLY.test(face) && !SLANTED.test(face) && /unicode-range:\s*U\+0000-00FF/i.test(face) && /url\((https:\/\/fonts\.gstatic\.com\/[A-Za-z0-9/._-]+\.woff2)\)/.exec(face);
    if (url) fonts.add(url[1]);
  }
  const early = [...fonts].map((url) => `<link rel="preload" as="font" type="font/woff2" href="${url}" crossorigin="anonymous">`).join('');
  // a function, so that nothing in the list is read as a replacement pattern
  fs.writeFileSync(path.join(OUT, f), html.replace(list[0], () => `${early}<style data-href="${list[1]}">${faces.join('')}</style>`));
  hurried++;
}

/* ---- the styles and the script ---- */

// For ten minutes a browser uses a file again without asking. So that a new page never meets the script from before,
// the script has another address when it has changed: site.js?1a2b3c4d (and site.js asks for search.js in the same way).
const [script, search] = ['site.js', 'search.js'].map((name) => fs.readFileSync(path.join(OUT, name), 'utf8'));
const stamp = createHash('sha256').update(script + search).digest('hex').slice(0, 8);

// The whole sheet no longer holds up the first look at a page: it comes as if it were for paper, which a browser
// doesn't wait for, and public/site.js puts it to use when it is there. (What a search finds comes later still, so
// a page's own part has nothing for what public/search.js draws.)
const sheets = new Map();
let dressed = 0;
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  const link = /<link rel="preload" href="([^"]+)" as="style"\/><link rel="stylesheet" href="\1" (data-n-g="")\/>/.exec(html);
  if (!link) continue;
  const [all, address, mark] = link;
  if (!sheets.has(address)) {
    const file = path.resolve(OUT, decodeURIComponent(address.slice(BASE.length)).replace(/^\/+/, ''));
    if (!address.startsWith(`${BASE}/_next/`) || !inside(OUT, file)) throw new Error(`${f}: ${address} is not the site's own stylesheet`);
    sheets.set(address, pageStyles(fs.readFileSync(file, 'utf8'), script));
  }
  const own = sheets.get(address)(html);
  fs.writeFileSync(
    path.join(OUT, f),
    html.replace(`src="${BASE}/site.js"`, `src="${BASE}/site.js?${stamp}"`).replace(all, () => `<style>${own}</style><link rel="stylesheet" href="${address}" ${mark} media="print"/>`)
  );
  dressed++;
}

/* ---- for search engines ---- */

write('robots.txt', `User-agent: *\nDisallow:\n${LISTED && HOME ? `\nSitemap: ${HOME}/sitemap.xml\n` : ''}`);
if (HOME) {
  // the index of the search also holds the other sites in the menu
  const pages = JSON.parse(fs.readFileSync(path.join(OUT, 'search-index.json'), 'utf8')).map((d) => d.u).filter((u) => !/^[a-z]+:/i.test(u));
  const urls = ['', ...pages].map((u) => `  <url><loc>${esc(`${HOME}/${u}`)}</loc></url>`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

console.log(`finished out/: ${Object.keys(moved).length} old addresses, ${photos.length} pictures for shared links, fonts fetched early on ${hurried} pages, ${dressed} with their own styles`);
