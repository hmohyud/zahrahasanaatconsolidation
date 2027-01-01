/**
 * Proves that nothing published in the editor can keep the website from being
 * built: the scripts that run before and after the build, and the code that
 * gathers and draws each page, on pages that the publish step accepts and that
 * are as awkward as they may be, with pictures of impossible shapes, and with
 * most of the site taken off.
 * Everything happens in a throwaway folder. Run: npx tsx cms/tests/build.test.mjs
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import nextConfig from '../../next.config.mjs';
import { render } from '../pipeline/format.ts';
import { LIMITS } from '../shared/schema.mjs';
import { validateDoc } from '../shared/validate.mjs';

let failures = 0;
const check = (ok, what) => {
  if (ok) return;
  failures++;
  console.log('  FAIL', what);
};
const repo = process.cwd();
const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-build-'));
const put = (rel, content) => {
  fs.mkdirSync(path.dirname(path.join(lab, rel)), { recursive: true });
  fs.writeFileSync(path.join(lab, rel), content);
};
const read = (rel) => fs.readFileSync(path.join(lab, rel), 'utf8');

const t = (text) => ({ type: 'text', text });
const p = (...children) => ({ type: 'p', children });
const block = (name, props) => ({ type: 'mdxJsxFlowElement', name, children: [t('')], props });
const publish = (name, { title = 'x', ...rest }, ...children) => {
  const [kind, folder] = name.startsWith('story-') ? ['story', 'stories'] : ['page', 'pages'];
  const doc = { title, ...rest, body: { type: 'root', children } };
  const problems = validateDoc(kind, doc);
  check(!problems.length, `"${name}" is a ${kind} that can be published (${problems[0]})`);
  put(`content/${folder}/${name}.mdx`, render(kind, doc));
};

// ---- words that look like the beginnings of many blocks, on as much text as a page may have
const paragraphs = Math.floor(LIMITS.richChars / LIMITS.richBlockChars);
const starts = Math.floor(LIMITS.richBrackets / paragraphs);
const awkward = {
  photos: ['<MediaText', ' image="x"'],
  descriptions: ['![', '(a '],
  sections: ['<Section ', ' art'],
};
for (const [name, [start, more]] of Object.entries(awkward)) {
  const some = start.repeat(Math.floor(starts / (start.length - start.replace(/[[<]/g, '').length)));
  const text = some + more.repeat(Math.floor((LIMITS.richBlockChars - some.length) / more.length));
  publish(name, { look: { header: 'joined' } }, ...Array.from({ length: paragraphs }, () => p(t(text))));
}
// ...a list that takes long to read
const items = { type: 'ul', children: Array.from({ length: LIMITS.richChars / 100 }, () => ({ type: 'li', children: [{ type: 'lic', children: [t('_'.repeat(100))] }] })) };
publish('items', {}, items);
// ...and a page that leads to them again and again
const links = Array.from({ length: LIMITS.listItems }, (_, i) => ({ label: 'x', href: `${Object.keys(awkward)[i % 3]}.html` }));
publish('leads', { related: [{ title: 'More', links }, { title: 'And more', links }] }, p(t('x')));

// ---- pictures one dot wide or high, wherever a page can show one
const shapes = { [`${'a'.repeat(39)}1`]: [1, LIMITS.pictureEdge], [`${'a'.repeat(39)}2`]: [LIMITS.pictureEdge, 1], [`${'a'.repeat(39)}3`]: [1, 1] };
for (const [name, [width, height]] of Object.entries(shapes)) put(`public/assets/uploads/cms/${name}.webp`, await sharp({ create: { width, height, channels: 3, background: { r: 30, g: 120, b: 90 } } }).webp().toBuffer());
const pictures = Object.keys(shapes).map((name) => `/assets/uploads/cms/${name}.webp`);
const img = (url) => p({ type: 'img', url, alt: 'x', caption: null, children: [t('')] });
const album = { type: 'root', children: [...pictures, ...pictures].map(img) };
pictures.forEach((picture, i) =>
  publish(
    `shapes-${i}`,
    { heroImage: picture },
    block('Section', { image: picture }),
    p(t('Words.')),
    ...pictures.map(img),
    block('Section', { text: 'left' }),
    img(picture),
    ...['split', 'wide', 'inset'].map((layout) => block('MediaText', { layout, image: picture, alt: 'x', frame: 'arch', children: { type: 'root', children: [p(t('Words.'))] } })),
    ...['rows', 'feature', 'grid'].map((style) => block('Gallery', { style, children: album })),
    block('Carousel', { children: album }),
    block('VideoFile', { src: '/assets/video/a.mp4', poster: picture }),
  ),
);

// ---- drawings: black lines, on white or on nothing, are drawn in the site's gold; red ones and white ones are not
const white = '<rect width="900" height="600" fill="#fff"/>';
const drawings = await Promise.all(
  [['#111', white], ['#111', ''], ['#a33', white], ['#fff', '']].map(async ([colour, ground], i) => {
    const file = `assets/uploads/cms/${'b'.repeat(39)}${i}.png`;
    put(`public/${file}`, await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600">${ground}<path d="M50 300C200 100 400 500 850 280" fill="none" stroke="${colour}" stroke-width="5"/></svg>`)).png().toBuffer());
    return `/${file}`;
  }),
);
publish('drawings', {}, ...drawings.map((image) => block('MediaText', { layout: 'inset', image, alt: 'x', illustration: true, children: { type: 'root', children: [p(t('Words.'))] } })));

// ...and two that could move, of which one does
const still = '/assets/uploads/still.gif';
const moving = '/assets/uploads/moving.gif';
const frames = (count) => sharp(Buffer.from(Array.from({ length: 900 * 600 * count * 3 }, (_, i) => 125 + 120 * Math.sin(i / 700))), { raw: { width: 900, height: 600 * count, channels: 3, pageHeight: 600 } }).gif().toBuffer();
put(`public${still}`, await frames(1));
put(`public${moving}`, await frames(3));
publish('gifs', {}, img(still), img(moving));

// ---- the rest of the site: no story is left, and most pages that old addresses lead to are gone
fs.cpSync(path.join(repo, 'content', 'settings'), path.join(lab, 'content', 'settings'), { recursive: true });
{
  // words as somebody copies them from a page, with marks that nobody sees, or types them on another keyboard; and an entry that is not filled in
  const site = JSON.parse(read('content/settings/site.json'));
  site.languages.names.push({ name: ' Two  words ', hi: ' \u095b ', ur: '', note: 'x' }, {});
  site.languages.corrections.push({ language: 'ur', from: ' \u2066QJSP\u2069\u200f  \u06a9', to: '\u200e+91', endings: false }, { language: 'hi', to: 'x' }, { language: 'mr', from: 'x' });
  put('content/settings/site.json', JSON.stringify(site));
}
fs.cpSync(path.join(repo, 'scripts', 'old-addresses.json'), path.join(lab, 'scripts', 'old-addresses.json'));
publish('connect', { title: 'Connect' }, p(t('Write to us.')));
const names = fs.readdirSync(path.join(lab, 'content', 'pages')).map((f) => f.replace(/[.]mdx$/, ''));

// every page asks for the stylesheet the way Next writes it, and finish-build.mjs puts the part that the page needs in its place;
// for the site's script, whose address has to change whenever the script does; and for what puts a visitor's own settings on it
const sheet = '/base/_next/static/css/site.css';
const asksForStyles = `<link rel="preload" href="${sheet}" as="style"/><link rel="stylesheet" href="${sheet}" data-n-g=""/><script defer="" src="/base/site.js"></script><script src="/base/view.js"></script>`;
put(`out/${sheet.slice('/base/'.length)}`, fs.readdirSync(path.join(repo, 'styles'), { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(repo, 'styles', f), 'utf8')).join('\n'));
for (const name of ['site.js', 'view.js', 'settings.js', 'languages.js', 'languages.css', 'search.js', 'draw.js']) fs.copyFileSync(path.join(repo, 'public', name), path.join(lab, 'out', name));

// the drawings are there as Next and the site's own folder have them
const DRAWINGS = [['styles/art', 'out/_next/static/media'], ['public/assets/emblems', 'out/assets/emblems']];
for (const [from, to] of DRAWINGS) fs.cpSync(path.join(repo, from), path.join(lab, to), { recursive: true });
const ours = DRAWINGS.flatMap(([from, to]) => fs.readdirSync(path.join(repo, from)).filter((f) => f.endsWith('.svg')).map((f) => [f, fs.readFileSync(path.join(repo, from, f), 'utf8'), `${to}/${f}`]));
const styles = () => read(`out/${sheet.slice('/base/'.length)}`);
const stylesBefore = styles();

let slowest = 0;
/** Something the build does: it has to be done in seconds. */
const timed = async (what, work) => {
  const began = Date.now();
  const result = await work();
  const seconds = (Date.now() - began) / 1000;
  slowest = Math.max(slowest, seconds);
  check(seconds < 30, `${what} took ${seconds.toFixed(1)} seconds`);
  return result;
};
const run = (script) =>
  timed(`scripts/${script}`, () => {
    const r = spawnSync(process.execPath, [path.join(repo, 'scripts', script)], { cwd: lab, encoding: 'utf8', timeout: 60000, env: { ...process.env, NEXT_PUBLIC_BASE_PATH: '/base', NEXT_PUBLIC_SITE_URL: 'https://site.example/base', NEXT_PUBLIC_CMS_BUILD: '' } });
    return { status: r.status, said: `${r.stdout}${r.stderr}` };
  });

const index = await run('build-search-index.mjs');
check(index.status === 0 && JSON.parse(read('public/search-index.json')).some(({ u }) => u === 'photos.html'), `the search is made (${index.said})`);
const light = await run('photos.mjs');
check(light.status === 0 && pictures.every((picture) => picture in JSON.parse(read('public/assets/light/photos.json'))), `so are the lighter copies of the photos (${light.said})`);
const { [still]: { copies }, [moving]: moves } = JSON.parse(read('public/assets/light/photos.json'));
check(copies.length > 1 && copies.every(([copy]) => copy.endsWith('.webp')), 'also of a GIF that stands still');
check(JSON.stringify(moves) === JSON.stringify({ w: 900, h: 600, copies: [[moving, 900]] }), 'one that moves stays as it is, and its size is known');

// each page, gathered and drawn as pages/[slug].tsx has it done. (lib/content.ts reads the site in the folder it is started
// in. It is only told that it is there: Windows would keep a folder that a program really was started in from being deleted.)
process.cwd = () => lab;
const { draw } = await import('../pipeline/check.ts');
const { getPage, getSite, listStoriesMeta, tilesFor, withPictures } = await import('../../lib/content.ts');
const { relatedOf } = await import('../../lib/related.ts');
const { default: ContentView } = await import('../../components/ContentView.tsx');
const { default: StoriesView } = await import('../../components/StoriesView.tsx');
for (const name of names) {
  put(
    `out/${name}.html`,
    await timed(`"${name}"`, () => {
      const doc = withPictures(getPage(name));
      check(!name.startsWith('shapes') || JSON.stringify(doc).split('"copies"').length > 20, `"${name}" is drawn with the sizes of its pictures`);
      return asksForStyles + draw(ContentView, { kind: 'page', doc, site: getSite(), tiles: tilesFor(relatedOf({ doc, file: name, site: getSite() }).flatMap(({ links }) => links.map(({ href }) => href))) });
    }).catch((e) => (check(false, `"${name}" cannot be drawn: ${e.message}`), '')),
  );
}
// The homepage, the list of stories, the site index and every story ask for all the stories, so a build must read
// those once; and Next must give the page that has to wait for it more than its usual minute.
for (const name of ['story-a', 'story-b', 'story-c']) publish(name, { tags: ['all', 'x'] }, items);
process.env.NODE_ENV = 'production';
const began = Date.now();
const stories = listStoriesMeta();
const once = Date.now() - began;
for (let i = 0; i < 20; i++) listStoriesMeta();
check(stories.length === 3 && Date.now() - began < 2 * once + 50, `the stories are read once for the whole build (${once} ms, and ${Date.now() - began - once} ms for twenty more pages)`);
check(draw(StoriesView, { site: getSite(), stories, themes: ['all', 'x'] }).split('<article').length === 4, 'and their list is drawn');
check(nextConfig.staticPageGenerationTimeout >= 600, 'a page may take ten minutes');

check(read('out/drawings.html').split('media-row--art').length === 5 && read('out/drawings.html').split('media-row--ink').length === 3, 'drawings of black lines, and only those, are drawn in gold');

fs.copyFileSync(path.join(lab, 'public', 'search-index.json'), path.join(lab, 'out', 'search-index.json'));
const finish = await run('finish-build.mjs');
check(finish.status === 0, `the build is finished (${finish.said})`);
check(finish.said.includes(` ${names.length} with their own styles`) && names.every((name) => read(`out/${name}.html`).startsWith('<style>')), 'and every page has the styles it needs');
const scripts = new Set(names.map((name) => /<script defer="" src="([^"]*)"/.exec(read(`out/${name}.html`))[1]));
check(scripts.size === 1 && /^[/]base[/]site[.]js[?][0-9a-f]{8}$/.test([...scripts][0]), `and asks for the site's script as it is now (${[...scripts].join(', ')})`);
const inPage = new Set(names.map((name) => /<script>([^]*?)<[/]script>/.exec(read(`out/${name}.html`))?.[1]));
const oneLine = (words = '') => words.replace(/\s+/g, ' ').trim();
const [{ clearer, names: known, corrections }, { clearer: wanted, ...settled }] = [JSON.parse(read('out/languages.json')), JSON.parse(read('content/settings/site.json')).languages];
const oneOf = ({ name, hi, mr, gu, ur, ar }) => JSON.stringify([name, { hi, mr, gu, ur, ar }]);
check(JSON.stringify(known.slice(0, -2)) === `[${settled.names.slice(0, -2).map(oneOf)}]` && JSON.stringify(known.slice(-2)) === '[["Two words",{"hi":"\u091c\u093c"}],["",{}]]', `with it goes how each language writes the names (${JSON.stringify(known.slice(-3))})`);
check(JSON.stringify(corrections.slice(0, -1)) === JSON.stringify(settled.corrections.slice(0, -3).map(({ language, from, to, endings }) => [language, from, to, ...(endings ? [1] : [])])) && JSON.stringify(corrections.slice(-1)) === '[["ur","QJSP \u06a9","+91"]]', `and what is put right in the answers of Google (${JSON.stringify(corrections.slice(-3))})`);
check(corrections.some((one) => one[3] === 1), 'some of it also with an ending');
check(clearer.length === wanted.length && clearer.every(([from, to, isInside], i) => from === oneLine(wanted[i].from) && to === oneLine(wanted[i].to) && !!isInside === !!wanted[i].inside), 'the clearer English for Google is in a file of its own');
check(inPage.size === 1 && [...inPage][0]?.includes('window.zhView = ') && !/[/][*]|[/][/] /.test([...inPage][0]) && !names.some((name) => read(`out/${name}.html`).includes('view.js')), 'what a visitor chose waits for no file: that script stands in the page');
check(names.every((name) => ['.letters--plain', '.titles--inter', '.colours--indigo'].every((look) => /^<style>[^]*?<[/]style>/.exec(read(`out/${name}.html`))[0].includes(look))), 'and so do the looks that they can choose');
// Safari on a fine screen has a second file of each drawing with lines in its masks; all others have the drawing as it was made
check(!finish.said.includes('stays as it was drawn'), `every drawing can be made sharp for Safari (${finish.said})`);
const seconds = new Set();
for (const [name, before, file] of ours) {
  const lines = [...before.matchAll(/<mask\b[^]*?<\/mask>/g)].some(([mask]) => /<use\b|\sclass='|\sstroke='(?!none)|\sstroke-width=/.test(mask));
  const second = file.replace(/svg$/, 'fine.svg');
  check(read(file) === before && fs.existsSync(path.join(lab, second)) === lines, `${name} stays as it is, and has ${lines ? 'a' : 'no'} second file`);
  if (!lines) continue;
  seconds.add(path.basename(second));
  const fine = read(second);
  check(!fine.includes('<mask') && /<image\b[^>]* href="data:image\/svg[+]xml,%3Csvg /.test(fine), `${name}: in the second it is a picture`);
  check(/viewBox='[^']+'/.exec(fine)[0] === /viewBox='[^']+'/.exec(before)[0] && ['garden', 'tile', 'indigo', 'wine', 'ink'].every((scheme) => fine.includes(`<g id='${scheme}'>`) === before.includes(`<g id='${scheme}'>`)), `${name}: and has its size, and the names the colour schemes ask for`);
}
const forSafari = /@media[(]-webkit-min-device-pixel-ratio:1[.]5[)][{]@supports[(]hanging-punctuation:first[)][{]([^{}]*)[{]([^{}]*)[}][}][}]/g;
const close = (css) => css.replace(/\s/g, '');
const stylesNow = styles();
const added = [...close(stylesNow).matchAll(forSafari)];
check(close(stylesNow).replace(forSafari, '') === close(stylesBefore), 'the stylesheet is as it was, but for the rules for Safari');
check(added.length > 50 && added.every(([, selector, lines]) => close(stylesBefore).includes(`${selector}{`) && lines.includes('.fine.svg')), 'and each of those gives something the site has its second drawing');
const { default: sharpened, safari } = await import('../../scripts/sharp-drawings.mjs');
const ring = ({ root = '', style = '', line = '', cuts = " stroke='#000' stroke-width='2'", ink = '#c9a545' } = {}) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30'${root}>${style}<mask id='m'><rect width='60' height='30' fill='#fff'/><circle r='9'${cuts}/></mask><g mask='url(#m)' fill='none' stroke='${ink}'><circle r='20'${line}/></g></svg>`;
check([{}, { style: '<style>.l{stroke:#000}</style>', cuts: " class='l'" }].every((one) => sharpened(ring(one)).includes('<image')), 'a drawing with a line in its mask becomes a picture');
for (const [what, one] of Object.entries({
  'a colour of the schemes in its styles': { style: '<style>.l{fill:var(--a)}</style>' },
  'a colour of the schemes that lies elsewhere in the file': { ink: 'url(#shade)' },
  'an ink that its <svg> gives to all': { root: " stroke='#c9a545'" },
  'lines that are as wide at every size': { line: " vector-effect='non-scaling-stroke'" },
})) {
  let refused = '';
  try { sharpened(ring(one)); } catch (e) { refused = e.message; }
  check(refused, `a drawing with ${what} stays as it was drawn, and the build says so`);
}
const twice = safari('.a{color:red;mask:url(x.svg) 0 0;mask-size:9px;--b:url(y.svg)}.c{--d:url(x.svg);color:red}', new Map([['x.svg', 'x.fine.svg']]));
check(twice.endsWith('{.a{mask:url(x.fine.svg) 0 0;mask-size:9px;--b:url(y.svg)}}}.c{--d:url(x.svg);color:red}@media(-webkit-min-device-pixel-ratio:1.5){@supports(hanging-punctuation:first){.c{--d:url(x.fine.svg)}}}'), `what follows a drawing in its rule holds for the second one, too (${twice})`);
check([...stylesNow.matchAll(/[\w-]+[.]fine[.]svg/g)].every(([name]) => seconds.has(name)) && [...seconds].filter((name) => !stylesNow.includes(name)).every((name) => fs.existsSync(path.join(lab, 'out', 'assets', 'emblems', name))), 'and there is a file for each, and none too many');
check(read('out/connect.html').includes('.fine.svg') && names.every((name) => !close(/^<style>([^]*?)<[/]style>/.exec(read(`out/${name}.html`))[1]).replace(forSafari, '').includes('.fine.')), 'so does the part of it that stands in a page');
if (finish.status === 0) {
  check(fs.statSync(path.join(lab, 'out', 'assets', 'share', 'zahra-hasanaat.jpg')).size > 20000, 'the picture that stands for the whole site is made');
  check(/url=[/]base[/]connect[.]html"/.test(read('out/connect/index.html')) && read('out/connect/index.html').includes('href="https://site.example/base/connect.html"'), 'an old address leads to the page that replaced it');
  check(/url=[/]base[/]"/.test(read('out/about-us/index.html')) && read('out/about-us/index.html').includes('href="https://site.example/base/"') && /::warning::The old address [/]about-us[/] led to about[.]html, which is no longer on the website/.test(finish.said), `and to the homepage, with a warning, once that page has been taken off the website (${read('out/about-us/index.html')})`);
}
const media = () => DRAWINGS.flatMap(([, to]) => fs.readdirSync(path.join(lab, to)).sort().map((f) => read(`${to}/${f}`)));
const made = media();
put('content/settings/site.json', JSON.stringify({ ...JSON.parse(read('content/settings/site.json')), languages: { title: 'Language', names: null, clearer: null, corrections: null } }));
check((await run('finish-build.mjs')).status === 0 && media().join() === made.join() && styles() === stylesNow, 'and finishing a build twice leaves the drawings and the stylesheet alone');
check(read('out/languages.json') === '{"clearer":[],"names":[],"corrections":[]}', `lists that are empty or gone stop nothing (${read('out/languages.json').slice(0, 80)})`);
// ...while an address that is not ours still stops it: nobody types those in the editor
put('scripts/old-addresses.json', JSON.stringify({ '/about-us/': 'https://zahrahasanaat.org.evil.example/' }));
const astray = await run('finish-build.mjs');
check(astray.status !== 0 && /is no address of ours/.test(astray.said), `an old address cannot lead to another site (${astray.said.slice(0, 300)})`);

fs.rmSync(lab, { recursive: true, force: true });
console.log(failures ? `build: ${failures} FAILURES` : `build: ALL PASSED (${names.length} awkward pages; the slowest step took ${slowest.toFixed(1)} seconds)`);
process.exit(failures ? 1 : 0);
