/**
 * The site index as visitors see it: the menu as a tree, the pages that are not in it, and every story from
 * A to Z. It is made from the menu and the stories themselves, so it cannot go out of date.
 * The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { SiteSettings } from './Layout';
import SiteLink from './SiteLink';
import { link } from '../lib/url';

type Entry = { label: string; href?: string };
export type SitemapColumn = Entry & { links: SitemapColumn[] };

/** The menu's items, each with those beneath it. An address that comes twice is listed the first time only. */
export function sitemapColumns(nav: any[]): SitemapColumn[] {
  const seen = new Set<string>();
  const tree = (items: any[]): SitemapColumn[] =>
    (items || []).flatMap((item: any) => {
      if (!item) return [];
      const { label = '', href = '' } = item;
      const known = !href || seen.has(href);
      seen.add(href);
      const links = tree(item.children);
      return label && (!known || links.length) ? [{ label, href, links }] : [];
    });
  return tree(nav);
}

const Tree = ({ links }: { links: SitemapColumn[] }) =>
  links.length > 0 && (
    <ul>
      {links.map((l, i) => (
        <li key={i}>
          <SiteLink href={l.href}>{l.label}</SiteLink>
          <Tree links={l.links} />
        </li>
      ))}
    </ul>
  );

/** Under the letter each begins with; those that begin with a number or a sign come first, under # */
function byLetter(stories: Entry[]): [string, Entry[]][] {
  const letters = new Map<string, Entry[]>();
  for (const story of stories) {
    const [first = '#'] = /[\p{L}\p{N}]/u.exec(story.label || '') || [];
    const letter = /\p{L}/u.test(first) ? first.toUpperCase() : '#';
    letters.set(letter, [...(letters.get(letter) || []), story]);
  }
  return Array.from(letters).sort(([a], [b]) => a.localeCompare(b));
}

export default function SitemapView({ site, columns, others = [], stories }: { site: SiteSettings; columns: SitemapColumn[]; others?: Entry[]; stories: Entry[] }) {
  const mp = site.sitemapPage || {};
  const groups: SitemapColumn[] = others.length ? [...columns, { label: 'Other pages', links: others.map((page) => ({ ...page, links: [] })) }] : columns;
  // one list that holds other lists is as long as all the rest together, so wide screens set it beside them
  const tall = groups.filter((group) => group.links.some(({ links }) => links.length));
  const beside = tall.length === 1 && groups.length > 1;
  return (
    <>
      <PageMeta site={site} title={mp.title} description={mp.subtitle} file="sitemap.html" />
      <Layout site={site}>
        <div className="index-page">
          <div className="container">
            <div className="index-head">
              {mp.eyebrow && <div className="eyebrow">{mp.eyebrow}</div>}
              <h1>{mp.title || 'Site index'}</h1>
              {mp.subtitle && <p>{mp.subtitle}</p>}
            </div>
            <div className={beside ? 'index-menu has-tall' : 'index-menu'}>
              {groups.map((group, i) => (
                <div key={i} className={beside && group === tall[0] ? 'tall' : undefined}>
                  <h2>{group.href ? <SiteLink href={group.href}>{group.label}</SiteLink> : group.label}</h2>
                  <Tree links={group.links} />
                </div>
              ))}
            </div>
          </div>
          <div className="index-stories">
            <div className="container">
              <h2>
                {mp.storiesHeading} ({stories.length})
              </h2>
              <div>
                {byLetter(stories).map(([letter, list]) => (
                  <section key={letter}>
                    <h3 translate="no">{letter}</h3>
                    <ul>
                      {list.map((s, i) => (
                        <li key={i}>
                          <a href={link(s.href)}>{s.label}</a>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Layout>
    </>
  );
}
