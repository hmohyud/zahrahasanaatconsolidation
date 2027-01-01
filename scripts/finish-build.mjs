/**
 * Runs after `next build` (npm "postbuild") and adds to out/ what the pages
 * themselves cannot make:
 *
 *   - a small page at every address of the old WordPress site that sends the
 *     visitor on to the page that replaced it (scripts/old-addresses.json), or
 *     to the homepage once that page has been taken off the website;
 *   - the pictures that shared links show: cut from the header photos, and drawn for the pages that have none
 *     (scripts/share-pictures.mjs);
 *   - a second file for each drawing that Safari would show coarsely on a fine screen, and the rules by which
 *     only Safari there asks for it (scripts/sharp-drawings.mjs);
 *   - in each page's head, a request to fetch its two main fonts straight away,
 *     the part of the stylesheet that the page needs (scripts/page-styles.mjs),
 *     and the address of the site's script as it is now; and where the page begins,
 *     what puts a visitor's own settings on it (public/view.js);
 *   - what the settings know about the site in other languages: names, clearer English for words that Google Translate
 *     misunderstands, and what is to be put right in its answers (languages.json, for public/languages.js);
 *   - robots.txt, and sitemap.xml with the pages the site's own search lists.
 *
 * It only ever writes inside out/.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Script } from 'vm';
import matter from 'gray-matter';
import sharp from 'sharp';
import { LANGUAGES, lettersOf } from '../lib/languages.mjs';
import pageStyles from './page-styles.mjs';
import sharpened, { SECOND, safari, safariHere } from './sharp-drawings.mjs';
import sharePictures, { drawnWith, takeTurns, HIGH, WIDE } from './share-pictures.mjs';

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

const settings = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'settings', 'site.json'), 'utf8'));
const { look } = settings;
const drawn = sharePictures(look);
const share = path.join(OUT, 'assets', 'share');
fs.mkdirSync(share, { recursive: true });
const common = await drawn.common();
fs.writeFileSync(path.join(share, 'zahra-hasanaat.jpg'), common);

/** Where the photo's focus lies, as shares of its width and height: "50% 20%", "center top" */
function focusOf(value) {
  const word = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  const [x, y] = String(value || '').trim().toLowerCase().split(/\s+/).map((p) => (/^\d+(\.\d+)?%$/.test(p) ? parseFloat(p) / 100 : word[p]));
  return [x ?? 0.5, y ?? 0.5].map((n) => Math.min(1, Math.max(0, n)));
}

/** How much of the photo's width is shown. WhatsApp often shows only the middle of a picture, as a small square: where the
 *  focus lies near one side, some of the other is left out, so that it comes into that square */
const shown = (x) => (Math.min(x, 1 - x) < 0.3 ? Math.max(0.62, Math.min(x, 1 - x) / 0.38) : 1);

async function picture(name, photo, focus) {
  let jpg;
  try {
    const from = path.resolve(ROOT, 'public', decodeURIComponent(photo).replace(/^\/+/, ''));
    if (!inside(path.join(ROOT, 'public', 'assets'), from)) throw new Error('not one of the site’s own pictures');
    const { data, info } = await sharp(fs.readFileSync(from)).rotate().toBuffer({ resolveWithObject: true });
    const [x, y] = focusOf(focus);
    const scale = Math.max(WIDE / info.width / shown(x), HIGH / info.height);
    const width = Math.ceil(info.width * scale);
    const height = Math.ceil(info.height * scale);
    const left = Math.min(width - WIDE, Math.max(0, Math.round(width * x - WIDE / 2)));
    jpg = await sharp(data)
      .resize(width, height)
      .extract({ left, top: Math.round((height - HIGH) * y), width: WIDE, height: HIGH })
      .flatten({ background: '#F7F0E2' })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
  } catch (e) {
    // The page says it has a picture, so there must be one: the site's own.
    console.warn(`  ${name}: ${photo} could not be used for shared links (${e.message})`);
    jpg = common;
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

// The other pages: the drawing each of them has. A page says in its head which picture it shows, and that is made for it.
// (Those of the mazaar and the Du'aat stay quiet: they show the picture that stands for the whole site)
const QUIET = /^(mazaar|syedna-)/;
const without = {};
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  const name = /<meta property="og:image" content="[^"]*\/assets\/share\/([a-z0-9-]+)\.jpg"/.exec(html)?.[1];
  if (name && name !== 'zahra-hasanaat' && !photos.some(([one]) => one === name)) without[name] = QUIET.test(name) ? {} : drawnWith(f, html);
}
// in the order of the list of all stories, newest first
const listed = fs.existsSync(path.join(OUT, 'stories.html')) ? [...fs.readFileSync(path.join(OUT, 'stories.html'), 'utf8').matchAll(/href="[^"#]*?([a-z0-9-]+)\.html"/g)].map(([, name]) => name) : [];
const last = (name) => (listed.includes(name) ? listed.indexOf(name) : listed.length);
const drawnFor = (story) => Object.entries(without).filter(([, page]) => !!page.story === story).sort(([a], [b]) => last(a) - last(b) || (a < b ? -1 : 1)).map(([, page]) => page);
takeTurns(drawnFor(true), drawnFor(false));
const undrawn = Object.entries(without);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let one; (one = undrawn.shift()); ) {
    const [name, page] = one;
    const jpg = await drawn.page(page).catch((e) => console.warn(`  ${name}: no picture could be made of ${page.art} (${e.message})`));
    fs.writeFileSync(path.join(share, `${name}.jpg`), jpg || common);
  }
}));

/* ---- the fonts ---- */

// Next writes Google's list of fonts into each page. A browser would only fetch
// a font once it had read the styles and found text that needs it. The list also
// has whole fonts for Internet Explorer (.woff): other browsers load those too,
// for any letter the rest of the list lacks, so they are taken out.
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

const ask = async (address) => {
  const answer = await fetch(address, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(15000) });
  return answer.ok ? (await answer.text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '') : '';
};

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
      faces = facesIn(await ask(address));
    } catch { /* again */ }
  }
  lists.set(address, faces);
  return faces;
}

// Each of the other languages stands in their list by its own name and in its own letters (lib/languages.mjs). Those are a few
// kilobytes, which a browser only fetches when it shows the list; if Google has none for us, it takes the letters of the device
let inTheList;
const forTheList = async () => (inTheList ??= (await ask(lettersOf(settings)).catch(() => '')).match(/@font-face\s*\{[^}<]*format\('woff2'\)[^}<]*\}/g)?.join('') || '');

let hurried = 0;
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  const list = /<style data-href="(https:\/\/fonts\.googleapis\.com[^"]*)"[^>]*>([\s\S]*?)<\/style>/.exec(html);
  if (!list) continue;
  const faces = await wholeList(list[2], list[1].replace(/&amp;/g, '&'));
  const names = html.includes(' data-language=') ? await forTheList() : '';
  const fonts = new Set();
  for (const face of faces) {
    const url = EARLY.test(face) && !SLANTED.test(face) && /unicode-range:\s*U\+0000-00FF/i.test(face) && /url\((https:\/\/fonts\.gstatic\.com\/[A-Za-z0-9/._-]+\.woff2)\)/.exec(face);
    if (url) fonts.add(url[1]);
  }
  const early = [...fonts].map((url) => `<link rel="preload" as="font" type="font/woff2" href="${url}" crossorigin="anonymous">`).join('');
  // (the few letters of the names before the page's own typefaces: of two with one name the last counts, and verses need all of Amiri.)
  // A function, so that nothing in the list is read as a replacement pattern
  fs.writeFileSync(path.join(OUT, f), html.replace(list[0], () => `${early}<style data-href="${list[1]}">${names}${faces.join('')}</style>`));
  hurried++;
}

/* ---- the drawings ---- */

// the name of a drawing -> the name of its second file
const finer = new Map();
for (const dir of [['_next', 'static', 'media'], ['assets', 'emblems']].map((names) => path.join(OUT, ...names)).filter((dir) => fs.existsSync(dir))) {
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.svg') && !f.endsWith(SECOND))) {
    const drawing = fs.readFileSync(path.join(dir, f), 'utf8');
    try {
      const sharper = sharpened(drawing);
      if (sharper === drawing) continue;
      const second = f.replace(/\.svg$/, SECOND);
      fs.writeFileSync(path.join(dir, second), sharper);
      finer.set(f, second);
    } catch (e) {
      console.warn(`  ${f} stays as it was drawn (${e.message})`);
    }
  }
}

/* ---- the styles and the script ---- */

// For ten minutes a browser uses a file again without asking. So that a new page never meets the script from before,
// the script has another address when it has changed: site.js?1a2b3c4d (and site.js asks for the others in the same way).
const [script, view, ...others] = ['site.js', 'view.js', 'settings.js', 'languages.js', 'languages.css', 'search.js', 'draw.js'].map((name) => fs.readFileSync(path.join(OUT, name), 'utf8'));
const plain = (words) => String(words || '').replace(/\s+/g, ' ').trim(); // copied from a page they may have spaces in them that don't break
const [clearer, names, corrections] = ['clearer', 'names', 'corrections'].map((list) => settings.languages?.[list] || []);
/** In other letters: written as Google writes them, and without the marks for the direction, which are copied from a page as well */
const foreign = (words) => plain(words).normalize('NFC').replace(/[\u200e\u200f\u2066-\u2069]/g, '');
const known = JSON.stringify({
  clearer: clearer.map((one) => [plain(one?.from), plain(one?.to), ...(one?.inside ? [1] : [])]).filter(([from]) => from),
  names: names.map((one) => [plain(one?.name), Object.fromEntries(Object.keys(LANGUAGES).flatMap((code) => (foreign(one?.[code]) ? [[code, foreign(one[code])]] : [])))]),
  corrections: corrections.map((one) => [one?.language, foreign(one?.from), foreign(one?.to), ...(one?.endings ? [1] : [])]).filter(([, from, to]) => from && to),
});
write('languages.json', known);
const stamp = createHash('sha256').update([script, view, ...others, known].join('')).digest('hex').slice(0, 8);

// What a visitor chose has to be on the page before it is seen, so it doesn't wait for a file: without its comments
const first = view.replace(/\/\*[^]*?\*\/|(^|\s)\/\/ .*$/gm, '').replace(/\s*\n\s*/g, '\n').trim();
new Script(first); // or the build ends here
if (/<\/?script/i.test(first)) throw new Error('view.js cannot hold a tag');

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
    const css = safari(fs.readFileSync(file, 'utf8'), finer);
    fs.writeFileSync(file, css);
    sheets.set(address, pageStyles(css, script + view));
  }
  const own = sheets.get(address)(html) + safariHere(html, finer);
  fs.writeFileSync(
    path.join(OUT, f),
    html.replace(`src="${BASE}/site.js"`, `src="${BASE}/site.js?${stamp}"`).replace(`<script src="${BASE}/view.js"></script>`, () => `<script>${first}</script>`).replace(all, () => `<style>${own}</style><link rel="stylesheet" href="${address}" ${mark} media="print"/>`)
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

console.log(`finished out/: ${Object.keys(moved).length} old addresses, ${photos.length} photos and ${Object.keys(without).length} drawings for shared links, fonts fetched early on ${hurried} pages, ${dressed} with their own styles, ${finer.size} drawings with a second file for Safari`);
