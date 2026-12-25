/**
 * The "page not found" page as visitors see it, reached by old addresses of
 * removed pages or any typo. Its wording is editable under "Menus & footer".
 * The page file supplies the content.
 */
import Head from 'next/head';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';

export default function NotFoundView({ site }: { site: SiteSettings }) {
  const np = site.notFoundPage || {};
  return (
    <>
      <Head>
        <title>{`${np.title || 'Page not found'} — ${site.siteTitle}`}</title>
      </Head>
      <Layout site={site}>
        <PageHero
          ornament="roundel"
          eyebrow={np.eyebrow}
          title={np.title || 'Page not found'}
          subtitle={np.subtitle}
        />
        <main className="page-main">
          <div className="container container-narrow">
            <div className="related">
              <h3 className="related-title">{np.linksHeading || 'Try one of these'}</h3>
              <div className="related-links">
                {(np.links || []).map((l, i) => (
                  <a href={l.href} key={i}>
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </main>
      </Layout>
    </>
  );
}
