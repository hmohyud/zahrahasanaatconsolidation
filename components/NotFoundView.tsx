/**
 * The "page not found" page as visitors see it, reached by old addresses of
 * removed pages or any typo. Its wording is editable under "Menus & footer".
 * The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import { link } from '../lib/url';

export default function NotFoundView({ site }: { site: SiteSettings }) {
  const np = site.notFoundPage || {};
  return (
    <>
      <PageMeta site={site} title={np.title || 'Page not found'} />
      <Layout site={site}>
        <PageHero
          ornament="roundel"
          eyebrow={np.eyebrow}
          title={np.title || 'Page not found'}
          subtitle={np.subtitle}
        />
        <div className="page-main">
          <div className="container container-narrow">
            <div className="related">
              <h2 className="related-title">{np.linksHeading || 'Try one of these'}</h2>
              <div className="related-links">
                {(np.links || []).map((l, i) => (
                  <a href={link(l.href)} key={i}>
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Layout>
    </>
  );
}
