/**
 * The links that close a page. A page in the menu always leads on: where it has none of its own it takes some of the
 * menu's (content/settings/site.json: nav). An editor can choose others, another title or look, or none at all
 * (RELATED in looks.mjs). A page that is not in the menu has only its own.
 */
import { compose, isDrawn } from './compose';
import { unsigned } from './words';

type Item = { label?: string | null; href?: string | null; children?: (Item | null)[] | null };
/** A group of links, as a page's file has it */
export type Links = { title?: string | null; look?: string | null; links?: (Item | null)[] | null };
/** The page, the name of its file, and the site with its menu */
type About = { doc: any; file?: string; site: { nav?: any; labels?: { relatedDefault?: string } } };

/** With so many links there are enough, and no more than so many are taken: they fit side by side */
const ENOUGH = 3;
const MOST = 4;
/** Longer names than this are read more easily below each other than on a picture */
const LONG = 60;

const named = (items?: (Item | null)[] | null) => (items || []).filter((item): item is Item => !!item?.label);
/** The page an item leads to. The homepage, the search and the list of all pages lead back to everything */
const pageOf = ({ href }: Item) => /^(?!(?:index|search|sitemap)[.])([a-z0-9-]+)[.]html$/.exec(href || '')?.[1];

type Way = { list: Item[]; at: number }[];
/** The way to a page through the menu: each list, and which of its items is on the way. A page with others below it is one of them */
function wayTo(page: string, list: Item[]): Way {
  for (const [at, item] of Array.from(list.entries())) {
    const below = named(item.children);
    const way = wayTo(page, below);
    if (way.length) return [{ list, at }, ...way];
    if (pageOf(item) === page) return [{ list, at }, ...(below.length ? [{ list: below, at: 0 }] : [])];
  }
  return [];
}

/** The pages nearest to this one in the menu, in its order, and then the page above them. Where these are few, the same one step up */
function fromMenu(page: string, way: Way): Item[] {
  const links: Item[] = [];
  const isNew = (item: Item) => !!pageOf(item) && ![page, ...links.map(pageOf)].includes(pageOf(item));
  for (let i = way.length - 1; i >= 0 && links.length < ENOUGH; i--) {
    const { list, at } = way[i];
    const top = way[i - 1]?.list[way[i - 1].at];
    const pages = list.filter((item, j) => isNew(item) && list.findIndex((other) => pageOf(other) === pageOf(item)) === j);
    // (the menu may have the page above once more in the list, under a name that says what is on it)
    const [above] = top && isNew(top) ? [...pages.filter((item) => pageOf(item) === pageOf(top)), top] : [];
    const far = (item: Item) => Math.abs(list.indexOf(item) - at);
    const near = pages.filter((item) => item !== above).sort((a, b) => far(a) - far(b)).slice(0, MOST - links.length - (above ? 1 : 0));
    links.push(...pages.filter((item) => near.includes(item)), ...(above ? [above] : []));
  }
  return links;
}

/** How links from the menu look: not as on the page before and the page after, and quieter below a drawing. (A list has two columns) */
function lookFor(at: number, count: number, body: any): string {
  const [last] = compose(body?.children || []).slice(-1);
  const isBelow = isDrawn(last?.look);
  if (at % 2) return isBelow ? 'tall' : 'rising';
  return isBelow && count % 2 === 0 ? 'list' : 'tiles';
}

/** The groups of links of a page, with all that is needed to draw them. One without a link is not drawn */
export function relatedOf({ doc, file, site }: About) {
  const related: (Links | null)[] = doc.related?.length ? doc.related : [{}];
  const links = related.map((group) => named(group?.links));
  const way = file && links.every((own) => !own.length) ? wayTo(file, named(site.nav)) : [];
  if (way.length) links[0] = fromMenu(file!, way);
  return related.map((group, i) => {
    const look = group?.look || (links[i].some(({ label }) => unsigned(label).length > LONG) ? 'list' : way.length ? lookFor(way[way.length - 1].at, links[i].length, doc.body) : 'tiles');
    return { title: group?.title || site.labels?.relatedDefault, look, links: look === 'none' ? [] : links[i] };
  });
}
