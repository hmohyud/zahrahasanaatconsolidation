/**
 * Writes public/search-index.json, which the site's search (public/search.js) looks through: the words of every
 * page and story, section by section, and the other sites that the menu leads to. Pages come before stories.
 * It runs before every build (npm "prebuild"), so the search always knows what the pages say.
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { parseMDX } from '@tinacms/mdx';
import { bodyField } from '../lib/blocks.mjs';

const read = (...file) => fs.readFileSync(path.join(process.cwd(), 'content', ...file), 'utf8');
const site = JSON.parse(read('settings', 'site.json'));
const home = JSON.parse(read('settings', 'home.json'));

const INLINE = ['text', 'a', 'break', 'img'];
/** What a block shows besides the text in it. The description of a photo is not here: only screen readers have it */
const SHOWN = ['heading', 'email', 'phone', 'hours', 'address', 'note', 'caption'];

const tidy = (text) => String(text).replace(/\s+/g, ' ').trim();
const textOf = (node) => (node.type === 'break' ? ' ' : node.text ?? (node.children || []).map(textOf).join(''));

/** The words of a page as its readers see them: headings, paragraphs, points of a list, details of a block */
function* piecesOf(node) {
  if (node.name === 'Section') return; // only settings
  if (node.name === 'ButtonRow') return; // the names of other pages
  const children = node.props?.children?.children || node.children || [];
  if (children.some((child) => INLINE.includes(child.type))) {
    const text = tidy(textOf({ children }));
    // a whole sentence set as a heading is a quotation; a verse in Arabic would be cut short in a result
    if (!/^[\u0600-\u06ff]/.test(text)) yield { heading: /^h[1-6]$/.test(node.type) && text.length <= 90, text };
  } else for (const child of children) yield* piecesOf(child);
  for (const field of SHOWN) if (node.props?.[field]) yield { text: tidy(node.props[field]) };
}

/** The sections of a page, each [heading, text]. What stands before the first heading has none */
function sectionsOf(body) {
  const sections = [['', '']];
  for (const { heading, text } of piecesOf(body)) {
    const last = sections[sections.length - 1];
    if (heading) sections.push([text, '']);
    else if (text) last[1] += `${last[1] && (/[.!?:;,]$/.test(last[1]) ? ' ' : ' · ')}${text}`;
  }
  return sections.filter(([heading, text]) => heading || text);
}

/** A page for the index: its address, the small line over its title, the title, and its sections */
const doc = (u, over, t, sections) => ({ u, e: over.flat().filter(Boolean).join(' · '), t: tidy(t), b: sections });

function docsIn(folder) {
  const dir = path.join(process.cwd(), 'content', folder);
  if (!fs.existsSync(dir)) return []; // every page in it was taken off the website
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mdx'));
  return files.map((file) => {
    const slug = file.replace(/[.]mdx$/, '');
    const { data, content } = matter(read(folder, file));
    const lead = data.subtitle ? [['', tidy(data.subtitle)]] : [];
    const over = [data.eyebrow, (data.tags || []).join(', '), data.date];
    return doc(`${slug}.html`, over, data.title || slug, [...lead, ...sectionsOf(parseMDX(content, bodyField, (url) => url))]);
  });
}

/** The other sites in the menu, under the names of the items they are found in */
const otherSites = (items, over) =>
  (items || []).flatMap(({ label, href, children }) => [
    ...(label && /^https?:/.test(href) ? [doc(href, over, label, [])] : []),
    ...otherSites(children, [...over, label]),
  ]);

const { title = 'Stories', eyebrow, subtitle } = site.storiesPage || {};
const docs = [
  // the pages about the mazaar and the Syednas are kept at their addresses, but nothing leads to them
  ...docsIn('pages').filter(({ u }) => !/^(mazaar|syedna-)/.test(u)),
  doc('stories.html', [eyebrow], title, subtitle ? [['', tidy(subtitle)]] : []),
  ...otherSites(site.nav, []),
  ...docsIn('stories'),
].filter(({ u }, i, all) => all.findIndex((other) => other.u === u) === i); // the menu may lead to one site twice

fs.writeFileSync(path.join(process.cwd(), 'public', 'search-index.json'), JSON.stringify(docs));
console.log(`search index: ${docs.length} pages, stories and other sites -> public/search-index.json`);
