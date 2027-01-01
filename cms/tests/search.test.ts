/**
 * Proves the site's search (public/search.js) on the field that the site really draws, in a stand-in for the browser:
 *   1. it finds other forms of a word, says so when a word was misspelt or is nowhere, and leads to the right place;
 *   2. whatever is typed, stands in the address or comes from the index is put into the page as words: markup in it
 *      is never alive, and a link leads to a page of this site or to another site over https, nowhere else;
 *   3. when the index cannot be fetched it says so, and the next letter tries again;
 *   4. at a wrong address the pages whose names come closest stand first.
 * Run: npx tsx cms/tests/search.test.ts
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// a small stand-in for the browser's page and events (it comes with the project's packages)
const domino: any = require('@mixmark-io/domino');
const g: any = globalThis;
g.React = React; // Next supplies it to the site's own code

let failures = 0;
const check = (ok: any, what: string) => {
  if (ok) return;
  failures++;
  console.log('  FAIL', what);
};
const moment = (ms = 60) => new Promise((done) => setTimeout(done, ms));

const MARKUP = '<img src=x onerror="alive()"><script>alive()</script>';
const TYPED = 'meals <svg onload="peep()"><style>bold</style>';
const INDEX = [
  { u: 'contribute.html', e: 'The centre', t: 'Contribute', b: [['', 'Each gift is used where it is given.']] },
  { u: 'connect.html', e: 'The centre', t: 'Connect with us', b: [['', 'Write or call.']] },
  { u: 'food.html', e: 'Programs', t: 'Nutrition & Ration', b: [['', 'Meals for families.'], ['Why it matters', 'Volunteers cook every day.']] },
  { u: 'story-kitchen.html', e: 'Stories', t: 'A kitchen opens', b: [['', 'Volunteers cook.']] },
  { u: 'odd.html', e: `Over ${MARKUP}`, t: `Oddity ${MARKUP}`, b: [[`Heading oddity ${MARKUP}`, `Text oddity ${MARKUP}`]] },
  { u: 'javascript:alive()', e: '', t: 'Trapdoor one', b: [] },
  { u: '//elsewhere.test/', e: '', t: 'Trapdoor two', b: [] },
  { u: 'http://event.example.org/x', e: 'Get involved', t: 'The event', b: [] },
];
const site: any = {
  siteTitle: 'The site',
  nav: [],
  footer: {},
  searchPage: { noResults: 'Nothing found.' },
  sitemapPage: { eyebrow: 'Over', title: 'All pages', subtitle: null },
  notFoundPage: { title: 'Page not found', links: [{ label: 'Home', href: 'index.html' }, { label: 'Our food', href: 'food.html' }] },
};

const HOME = 'https://site.test/base/';
const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-search-'));
const file = path.join(lab, 'search.mjs');
// it finds the site by its own address, which here is a made-up one
fs.writeFileSync(file, fs.readFileSync('public/search.js', 'utf8').replace(/import\.meta\.url/g, `'${HOME}search.js'`));

let index: () => Promise<any>;
let times = 0;
/** Opens a page of the site and has the script run on it */
async function visit(address: string, html: string) {
  const w = domino.createWindow(`<!doctype html><html><body>${html}</body></html>`, HOME + address);
  // what the stand-in lacks
  for (const list of [w.document.querySelectorAll('p'), w.document.body.children]) {
    Object.assign(Object.getPrototypeOf(list), { forEach: Array.prototype.forEach, [Symbol.iterator]: Array.prototype[Symbol.iterator] });
  }
  Object.defineProperty(w.HTMLElement.prototype, 'dataset', { configurable: true, get() { return { none: this.getAttribute('data-none'), instead: this.getAttribute('data-instead') }; } });
  w.HTMLElement.prototype.append = function (...inside: any[]) { inside.forEach((x) => this.appendChild(typeof x === 'object' ? x : w.document.createTextNode(String(x)))); };
  w.HTMLElement.prototype.prepend = function (...inside: any[]) { inside.reverse().forEach((x) => this.insertBefore(x, this.firstChild)); };
  g.document = w.document;
  g.location = new URL(HOME + address);
  g.history = { state: null, replaceState: (_: any, __: any, to: string) => (g.location = new URL(to, HOME)) };
  g.matchMedia = () => ({ matches: false });
  index = async () => ({ ok: true, json: async () => INDEX });
  g.fetch = (asked: string) => (check(asked === `${HOME}search-index.json`, `only the index is fetched, not ${asked}`), index());
  await import(`${pathToFileURL(file)}?${++times}`);
  await moment();
  const $ = (s: string) => w.document.querySelector(s);
  const type = async (words: string) => {
    $('input').value = words;
    $('input').dispatchEvent(new w.Event('input', { bubbles: true }));
    await moment();
  };
  return {
    $,
    type,
    said: () => $('.search-summary').textContent,
    rows: () => (Array.from(w.document.querySelectorAll('ol li')) as any[]).map((li) => `${li.querySelector('h2').textContent} → ${li.querySelector('a').getAttribute('href').replace(HOME, '')}`),
    /** The elements in the field's form that nobody drew on purpose, and what would run */
    alive: () => (Array.from(w.document.querySelectorAll('form *')) as any[])
      .filter((el) => !/^(DIV|SVG|CIRCLE|PATH|INPUT|P|OL|LI|H2|A|MARK|BUTTON)$/i.test(el.nodeName) || Array.from(el.attributes as any[]).some((a) => /^on/i.test(a.name)))
      .map((el) => el.nodeName),
  };
}

async function main() {
  const { default: SearchBox } = await import('../../components/SearchBox');
  const { default: QuickSearch } = await import('../../components/QuickSearch');
  const { default: NotFoundView } = await import('../../components/NotFoundView');
  const field = renderToStaticMarkup(React.createElement(SearchBox, { site }));
  const sheet = renderToStaticMarkup(React.createElement(QuickSearch, { site }));

  // what is found comes later than Google's translator, and its older one never looks again into what has a label that it has translated
  for (const [html, where] of [[field, 'the search page'], [sheet, 'the sheet']]) check(!/<(?:dialog|form|div)[^>]* aria-label=/.test(html), `what is found on ${where} stands in nothing with a label of its own`);
  check(/<dialog[^>]* aria-labelledby="searchName"/.test(sheet) && /<a[^>]* id="searchName"[^>]* aria-label="/.test(sheet), 'and the sheet has the name of what opens it');

  // without any script the field leads to the search page
  check(/<form[^>]* action="\/search\.html"/.test(sheet) && /<input[^>]* name="q"/.test(sheet) && !/method=/.test(sheet), 'the field leads to the search page by itself');

  let page = await visit('search.html', field);
  check(page.said() === '' && !page.$('div.search-results').hidden && !page.rows().length, 'the search page begins with rows to begin from');
  await page.type('v');
  check(page.said() === '', 'one letter asks nothing');
  await page.type('volunteering');
  check(page.said() === '2 results' && page.rows()[0] === 'Nutrition & Ration → food.html#why-it-matters', `volunteering finds volunteers, and pages before stories: ${page.said()} ${page.rows()}`);
  check(page.$('div.search-results').hidden && g.location.search === '?q=volunteering', 'the rows to begin from go, and the address holds what was asked');
  await page.type('donate');
  check(page.rows()[0] === 'Contribute → contribute.html', `donate leads to the page to contribute: ${page.rows()}`);
  await page.type('voluntear');
  check(page.said() === 'No page mentions “voluntear”. 2 results for “Volunteers”:', `a misspelt word: ${page.said()}`);
  await page.type('zakat');
  check(page.said() === 'No page mentions “zakat”. The closest:' && page.rows()[0] === 'Contribute → contribute.html', `a word that is on no page: ${page.said()} ${page.rows()}`);
  await page.type('qqq');
  check(page.said() === 'Nothing found.' && !page.rows().length && !page.$('div.search-results').hidden, 'nothing found: it says so, with the rows to begin from');
  await page.type('volunteers');
  const found = page.rows().join();
  check(page.$('ol mark')?.textContent === 'Volunteers', `what was looked for is marked (${page.$('ol').innerHTML})`);
  // on a page that Google translates it would be sent what is said here: not what somebody types (public/languages.js)
  for (const place of ['in', 'frame']) {
    g.document.documentElement.className = `words ${place}-other-letters in-arabic`;
    await page.type('zakat');
    check(page.said() === 'No page mentions that. The closest:', `a translated page keeps a word that is on no page to itself: ${page.said()}`);
    await page.type('voluntear');
    check(page.said() === 'No page mentions that. 2 results for similar words:', `and a misspelt one: ${page.said()}`);
    await page.type('volunteers');
    check(page.rows().join() === found && !page.$('ol mark') && page.$('ol p:last-child').childNodes.length === 1, `it finds the same, with nothing marked: each mark would be sent by itself (${page.$('ol').innerHTML})`);
  }
  g.document.documentElement.className = '';
  await page.type('');
  check(page.said() === '' && g.location.search === '', 'an empty field asks nothing');

  // markup, wherever it comes from
  await page.type(TYPED);
  check(!page.alive().length && page.said().includes('“onload”'), `markup typed into the field: ${page.alive()} ${page.said()}`);
  await page.type('oddity');
  check(!page.alive().length && page.rows()[0].startsWith(`Oddity ${MARKUP}`), `markup in the index: ${page.alive()} ${page.rows()}`);
  check(['.search-over', '.search-section', 'li p:last-child'].every((part) => page.$(`ol ${part}`).textContent.includes('<img src=x')), 'every part of a row is words');
  page = await visit(`search.html?q=${encodeURIComponent(TYPED)}`, field);
  check(!page.alive().length && page.$('input').value === TYPED && page.said().includes('“onload”'), `markup in the address: ${page.alive()} ${page.said()}`);

  // where links lead
  await page.type('trapdoor');
  check(page.rows().length === 2 && ['one', 'two'].every((n) => page.rows().some((row) => row.startsWith(`Trapdoor ${n} → `))) && (Array.from(page.$('ol').querySelectorAll('a')) as any[]).every((a) => a.getAttribute('href').startsWith(HOME)), `an address that is no page stays on this site: ${page.rows()}`);
  await page.type('event');
  const away = page.$('ol a');
  check(away.getAttribute('href') === 'https://event.example.org/x' && away.target === '_blank' && /noopener/.test(away.rel) && page.$('ol p:last-child').textContent === 'Another site: event.example.org', `another site opens apart, and says so: ${away.outerHTML}`);

  // the sheet, and an index that cannot be fetched
  page = await visit('food.html', sheet);
  index = () => Promise.reject(new Error('offline'));
  await page.type('meals');
  check(page.said() === 'The search could not be loaded.' && page.rows().join() === 'All pages → sitemap.html', `no index: ${page.said()} ${page.rows()}`);
  index = async () => ({ ok: false, status: 503 });
  await page.type('meal');
  check(page.said() === 'The search could not be loaded.', `an index that is out of order: ${page.said()}`);
  index = async () => ({ ok: true, json: async () => INDEX });
  await page.type('meals');
  check(page.said() === '1 result' && page.rows().join() === 'Nutrition & Ration → food.html', `the next letter tries again: ${page.said()} ${page.rows()}`);
  await page.type('qqq');
  check(page.said() === 'Nothing found.' && page.rows().join() === 'All pages → sitemap.html', `the sheet offers the list of all pages when it finds nothing: ${page.rows()}`);
  check(!page.$('ol').textContent.includes('null'), 'what the settings leave out is not written');

  // a prepared link with one long made-up word does not freeze the page
  const start = performance.now();
  await page.type('meals'.repeat(5000) + 'xqz');
  await page.type('mealmeals'.repeat(9) + 'xqz');
  check(performance.now() - start < 3000, `a word without end is looked for in ${Math.round(performance.now() - start)} ms`);

  // a wrong address
  const lost = renderToStaticMarkup(React.createElement(NotFoundView, { site })).replace(/href="\//g, `href="${HOME}`);
  const names = async (address: string) => {
    const { $ } = await visit(address, lost);
    return (Array.from($('.lost-page ul').children) as any[]).map((li) => `${li.className}${li.className && ' '}${li.textContent} → ${li.firstElementChild.getAttribute('href').replace(HOME, '')}`);
  };
  const near = await names('en/conect-us.htm');
  check(near.join() === 'closest Connect with us → connect.html,Home → index.html,Our food → food.html', `the closest page comes first: ${near}`);
  const own = await names('Food/');
  check(own.join() === 'closest Our food → food.html,Home → index.html', `one that is in the list moves up, under its own name: ${own}`);
  const odd = await names('%E0%A4%A');
  check(odd.length === 2, `an address that cannot be read leaves the list as it is: ${odd}`);

  fs.rmSync(lab, { recursive: true, force: true });
  console.log(failures ? `${failures} failed` : 'ok: the search finds what it should, and nothing it is given comes alive');
  process.exit(failures ? 1 : 0);
}
main();
