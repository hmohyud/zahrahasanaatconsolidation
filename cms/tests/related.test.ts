/**
 * Proves that no page of the menu is a dead end (lib/related.ts):
 *   1. on the site as it is, each of them leads on: with links of its own, or to three or four of its neighbours in the
 *      menu, all of them pages that there are; one that is not in the menu has no others than its own;
 *   2. two neighbours that both take their links from the menu do not end alike;
 *   3. the nearest come first, then the page above; an editor's own links, title and look go before all that, "none" as well;
 *   4. a menu may be empty, half written, or name a page twice.
 * Run: npx tsx cms/tests/related.test.ts
 */
import { getPage, getSite, listPageSlugs, listStorySlugs } from '../../lib/content';
import { relatedOf } from '../../lib/related';

let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};
const hrefs = (group: { links: { href?: string | null }[] }) => group.links.map((l) => l.href || '').join(' ');

/* ---- 1 + 2. the site as it is */

const site = getSite();
const pages = listPageSlugs().filter((slug) => !slug.startsWith('specimen'));
const fromMenu = new Map<string, string>();
let own = 0;
for (const file of pages) {
  const doc = getPage(file);
  const inMenu = JSON.stringify(site.nav).includes(`"${file}.html"`);
  const groups = relatedOf({ doc, file, site });
  if (relatedOf({ doc, site }).some((group) => group.links.length) || doc.related?.some((group: any) => group?.look === 'none')) {
    own++;
    continue;
  }
  const [{ title, look, links }] = groups;
  check(groups.length === 1 && !!title, `${file}: its links stand under one title`);
  check(inMenu ? links.length > 1 && links.length < 5 : !links.length, `${file} is ${inMenu ? '' : 'not '}in the menu and has ${links.length} links from there`);
  const to = links.map(({ href }) => String(href).replace(/[.]html$/, ''));
  check(new Set([file, ...to]).size === to.length + 1, `${file} leads to itself, or twice to one page: ${to}`);
  for (const slug of to) check(pages.includes(slug) || listStorySlugs().includes(slug) || slug === 'stories', `${file} leads to a page that there is not: ${slug}`);
  if (inMenu) fromMenu.set(`${file}.html`, look);
}
check(own + fromMenu.size > 20, `only ${own + fromMenu.size} pages lead on`);
const walk = (list: any[]): void => {
  const looks = list.map((item) => fromMenu.get(item.href));
  looks.forEach((look, i) => check(!look || look !== looks[i - 1], `${list[i].href} ends like ${list[i - 1]?.href}`));
  list.forEach((item) => walk(item.children || []));
};
walk(site.nav);

/* ---- 3. a menu made for this */

const item = (name: string, ...children: any[]) => ({ label: name.toUpperCase(), href: `${name}.html`, ...(children.length && { children }) });
const nav = [item('index'), item('about'), { label: 'Programmes', href: 'index.html#programs', children: [item('food'), item('school', { label: 'All about it', href: 'school.html' }, item('a'), item('b'), item('c'), item('d'), item('e')), item('hut', item('hut'), { label: 'Elsewhere', href: 'https://example.org/' })] }, item('stories'), item('search')];
const words = { children: [{ type: 'p', children: [{ type: 'text', text: 'Words.' }] }] };
const drawing = { children: [{ type: 'mdxJsxFlowElement', name: 'Section', props: { art: 'vine' }, children: [{ type: 'text', text: '' }] }, ...words.children] };
const ending = (file: string, doc: any = {}, menu: any = nav) => relatedOf({ doc: { body: words, ...doc }, file, site: { nav: menu, labels: { relatedDefault: 'Go on' } } });
const EXPECTED: [file: string, leadsTo: string, look: string][] = [
  ['a', 'b.html c.html d.html school.html', 'rising'],
  ['b', 'a.html c.html d.html school.html', 'tiles'],
  ['e', 'b.html c.html d.html school.html', 'rising'],
  ['school', 'a.html b.html c.html d.html', 'tiles'],
  ['food', 'school.html hut.html about.html stories.html', 'tiles'],
  ['hut', 'food.html school.html about.html stories.html', 'tiles'],
  ['about', 'stories.html', 'rising'],
  ['elsewhere', '', 'tiles'],
];
for (const [file, leadsTo, look] of EXPECTED) {
  const [group] = ending(file);
  check(hrefs(group) === leadsTo && group.look === look && group.title === 'Go on', `“${file}” leads to ${hrefs(group) || 'nothing'} (${group.look}), not to ${leadsTo || 'nothing'} (${look})`);
}
check(ending('a')[0].links[3].label === 'All about it', 'the page above has the name that the menu gives it in the list');
check(ending('b', { body: drawing })[0].look === 'list' && ending('a', { body: drawing })[0].look === 'tall', 'below a drawing the links are quieter');
const links = [{ label: 'One', href: 'one.html' }];
check(hrefs(ending('a', { related: [{ links }] })[0]) === 'one.html', 'links of its own go before those of the menu');
const [titled] = ending('a', { related: [{ title: 'Then', look: 'court', links: [] }] });
check(titled.title === 'Then' && titled.look === 'court' && titled.links.length === 4, 'a title and a look can be chosen for the links of the menu');
check(!hrefs(ending('a', { related: [{ look: 'none' }] })[0]) && !hrefs(ending('a', { related: [{ look: 'none', links }] })[0]), 'there can be none');
check(ending('a', { related: [{ title: 'x' }, { title: 'y', links }] }).map(hrefs).join() === ',one.html', 'a group without links is not filled when another has some');
check(ending('a', { related: [{ links: [{ label: 'x'.repeat(61), href: 'one.html' }] }] })[0].look === 'list', 'long names stand below each other');

/* ---- 4. menus that somebody is still writing */

for (const menu of [null, [], [null], [{}], [{ label: 'A' }], [{ label: 'A', href: null, children: null }], [{ label: 'A', children: [null, {}, item('a')] }], [item('a')]]) check(!hrefs(ending('a', {}, menu)[0]), `with the menu ${JSON.stringify(menu)} there is nowhere to go`);
check(relatedOf({ doc: {}, file: 'a', site: {} })[0].links.length === 0, 'nor without one');
check(hrefs(ending('a', {}, [item('a'), item('b'), item('b'), item('a'), item('c')])[0]) === 'b.html c.html', 'a page that the menu names twice is one link');
check(hrefs(ending('a', { related: null }, nav)[0]).length > 0 && hrefs(ending('a', { related: [null] }, nav)[0]).length > 0 && hrefs(ending('a', { body: null }, nav)[0]).length > 0, 'nothing chosen can be written in several ways');

console.log(`${fromMenu.size} pages lead on by the menu, ${own} by links of their own`);
console.log(failures ? `${failures} FAILURES` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
