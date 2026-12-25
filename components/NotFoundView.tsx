/**
 * The "page not found" page as visitors see it, reached by old addresses of removed pages or any typo. The pages
 * whose names come closest to the address are looked for in the browser (public/search.js) and stand first; the
 * address itself is not shown. Its wording is editable under "Menus & footer". The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { SiteSettings } from './Layout';
import { link } from '../lib/url';

export default function NotFoundView({ site }: { site: SiteSettings }) {
  const np = site.notFoundPage || {};
  return (
    <>
      <PageMeta site={site} title={np.title || 'Page not found'} />
      <Layout site={site}>
        <div className="lost-page">
          <div className="container">
            {np.eyebrow && <div className="eyebrow">{np.eyebrow}</div>}
            <h1>{np.title || 'Page not found'}</h1>
            {np.subtitle && <p>{np.subtitle}</p>}
            <h2 className="eyebrow">{np.linksHeading || 'Try one of these'}</h2>
            <ul data-closest="">
              {np.links?.filter((l) => l?.href).map((l) => <li key={l.href}><a href={link(l.href)}>{l.label}</a></li>)}
            </ul>
          </div>
        </div>
      </Layout>
    </>
  );
}
