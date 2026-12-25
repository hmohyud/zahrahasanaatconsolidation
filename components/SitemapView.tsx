/**
 * The site index as visitors see it, generated from the menu tree plus the
 * full story list, so it can never go stale when pages or stories are added.
 * The page file supplies the content.
 */
import Head from 'next/head';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';

export type SitemapColumn = { title: string; links: { label: string; href: string }[] };

/** One column per top-level menu item, listing every link beneath it once. */
export function sitemapColumns(nav: any[]): SitemapColumn[] {
  return (nav || []).map((item: any) => {
    const links: { label: string; href: string }[] = [];
    const walk = (n: any) => {
      if (n.href && n.label) links.push({ label: n.label, href: n.href });
      (n.children || []).forEach(walk);
    };
    walk(item);
    // de-dup hrefs (parent links often repeat as first child)
    const seen = new Set<string>();
    return {
      title: item.label || '', // a menu item saved without a label must not stop the site build
      links: links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true))),
    };
  });
}

export default function SitemapView({
  site,
  columns,
  stories,
}: {
  site: SiteSettings;
  columns: SitemapColumn[];
  stories: { label: string; href: string }[];
}) {
  const mp = site.sitemapPage || {};
  return (
    <>
      <Head>
        <title>{`${mp.title} — ${site.siteTitle}`}</title>
      </Head>
      <Layout site={site}>
        <PageHero ornament="lattice" eyebrow={mp.eyebrow} title={mp.title} subtitle={mp.subtitle} />
        <main className="page-main">
          <div className="container">
            <div className="sitemap-grid">
              {columns.map((col, i) => (
                <div className="sitemap-col" key={i}>
                  <h3>{col.title}</h3>
                  <ul>
                    {col.links.map((l, j) => (
                      <li key={j}>
                        <a href={l.href}>{l.label}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="sitemap-col sitemap-col--wide">
                <h3>
                  {mp.storiesHeading} ({stories.length})
                </h3>
                <ul>
                  {stories.map((s, i) => (
                    <li key={i}>
                      <a href={s.href}>{s.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </main>
      </Layout>
    </>
  );
}
