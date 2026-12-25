/**
 * What the check of the website's content (cms/tests/content.test.mjs) asks of
 * each document on it. The publish workflow runs that check before it commits
 * anything, so one document that failed it would hold up everybody's changes.
 * The publish step therefore asks the same of every document by itself, with
 * the same code, and refuses that one.
 */
import './react';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import matter from 'gray-matter';
import * as tmdx from '@tinacms/mdx';
import ContentView from '../../components/ContentView';
import HomeView from '../../components/HomeView';
import NotFoundView from '../../components/NotFoundView';
import SearchView from '../../components/SearchView';
import SitemapView, { sitemapColumns } from '../../components/SitemapView';
import StoriesView from '../../components/StoriesView';
import { bodyField } from '../../lib/blocks.mjs';
import { cardOf } from '../../lib/stories';
import { editorToStored, storedToEditor } from '../shared/convert.mjs';
import { readBack, readBackProblems, render } from '../shared/format';
import { KINDS } from '../shared/schema.mjs';
import { slugProblem, validateDoc } from '../shared/validate.mjs';

const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const write = (ast: any): string => String(tmdx.serializeMDX(ast, bodyField as any, (u: string) => u));
const canon = (value: any): string =>
  JSON.stringify(value, (key, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/** A page's text without the empty lines at its two ends, as the publish step writes it. */
function withoutBlankLines(text: string): string {
  let from = 0;
  let to = text.length;
  while (from < to && (text[from] === LF || text[from] === CR)) from++;
  while (to > from && (text[to - 1] === LF || text[to - 1] === CR)) to--;
  return text.slice(from, to);
}

/** Everything that is asked of one page or story file, given its text: what is wrong with it (nothing, for a sound file). */
export function fileProblems(kind: 'page' | 'story', name: string, raw: string): { found: string[]; differsInLayout: boolean } {
  const found: string[] = [];
  // Read the publish step's way first: it reads nothing whose opening line names another format, one of
  // which gray-matter would run as a program.
  let mine: any;
  try {
    mine = readBack(kind, raw);
  } catch (e: any) {
    return { found: [`cannot be read by the publish step (${String(e?.message || e).slice(0, 120)})`], differsInLayout: false };
  }
  const { data, content } = matter(raw);
  const ast = tmdx.parseMDX(content, bodyField as any, (u: string) => u);
  const doc: any = { ...data, body: ast };
  const errors = validateDoc(kind, doc);
  if (errors.length) found.push(`does not validate: ${errors.slice(0, 3).join(' | ')}`);
  if (slugProblem(name, kind)) found.push(`file name refused (${slugProblem(name, kind)})`);
  const back = editorToStored(storedToEditor(ast));
  if (canon(back) !== canon(ast)) {
    const a = canon(ast);
    const b = canon(back);
    let i = 0;
    while (a[i] === b[i]) i++;
    found.push(`changes in the editor round trip near: ${a.slice(Math.max(0, i - 80), i + 120)}  =/=  ${b.slice(Math.max(0, i - 80), i + 120)}`);
  }
  const text = write(ast);
  if (write(back) !== text) found.push('would be written out differently after an editor round trip');
  const file = render(kind, doc);
  const misread = readBackProblems(kind, doc, file);
  if (misread.length) found.push(`does not read back the same once published: ${misread.slice(0, 3).join(' | ')}`);

  // The publish step writes and reads the settings at the top of a file with parts of gray-matter, not
  // its front door (cms/shared/format.ts says why). The site's build reads with gray-matter itself, so
  // the two must agree, on this file and on the file the publish step would write for it.
  if (canon(mine) !== canon(doc)) found.push("is not read by the publish step the way the site's build reads it");
  const front: Record<string, any> = {};
  for (const field of (KINDS as any)[kind].fields) if (field.name !== 'body' && data[field.name] !== undefined && data[field.name] !== null) front[field.name] = data[field.name];
  if (file !== matter.stringify(`${LF}${withoutBlankLines(text)}${LF}`, front)) found.push('would not be written the way gray-matter writes it');
  const undrawn = drawProblem(kind, doc);
  if (undrawn) found.push(undrawn);
  return { found, differsInLayout: text.trim() !== content.trim() };
}

export const draw = (view: any, props: any): string => renderToStaticMarkup(React.createElement(view, props));
const STORIES = ['one', 'two', 'three'].map((name) => ({ slug: `story-${name}`, title: name, date: '', tags: [], heroImage: null }));

/** Draws every kind of page with the given menus and homepage. Throws if the page code cannot. */
export function drawSite(site: any, home: any): string {
  const photo = '/assets/uploads/zh/2023/04/MG_0268-1024x683.jpg';
  const samplePage = { title: 'x', body: { type: 'root', children: [] as any[] }, heroImage: photo };
  const tiles = Object.fromEntries((home.programs || []).map((p: any) => [p?.href, { photo: { src: photo, focus: null, zoom: null }, ornament: 'lattice' }]));
  return [
    draw(HomeView, { site, home, featured: STORIES, tiles }),
    draw(HomeView, { site, home, featured: [] }), // and without the photos of its programmes
    draw(ContentView, { kind: 'page', doc: samplePage, file: 'x', site }), // (which looks for itself in the menu)
    draw(ContentView, { kind: 'story', doc: { ...samplePage, tags: ['x'], date: 'July 2022' }, site }),
    draw(StoriesView, { site, stories: STORIES, themes: [] }),
    draw(SitemapView, { site, columns: sitemapColumns(site.nav), stories: [] }),
    draw(SearchView, { site }),
    draw(NotFoundView, { site }),
  ].join('');
}

// Each document is drawn with the least the others may be, so that nothing else on the website decides whether it passes.
const HOME = { hero: {}, feature: {}, cta: {} };
const SITE = { siteTitle: 'x', nav: [] as any[], footer: {} };
/** A few words can stand for a large drawing, and GitHub takes no website of more than 1 GB. No page of ours comes to 50 kB. */
const LARGEST = 2_000_000;

/**
 * Why the website could not be built with this document on it, or '' when it
 * can. The site is made anew as a whole, so a page that its own code cannot
 * draw would keep every other change off the website as well.
 */
export function drawProblem(kind: string, doc: any): string {
  try {
    const drawn = kind === 'home' ? drawSite(SITE, doc) : kind === 'site' ? drawSite(doc, HOME) : draw(ContentView, { kind, doc, site: SITE });
    if (drawn.length > LARGEST) return `drawn, it comes to ${Math.ceil(drawn.length / 1e6)} MB: a page may have ${LARGEST / 1e6}`;
    if (kind === 'story') draw(StoriesView, { site: SITE, stories: [cardOf('story-x', doc)], themes: doc.tags || [] });
    return '';
  } catch (e: any) {
    return `the website cannot show it (${String(e?.message || e).slice(0, 200)})`;
  }
}
