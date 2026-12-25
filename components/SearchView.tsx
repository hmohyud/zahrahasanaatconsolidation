/**
 * The search page as visitors see it. Until something is found it offers the pages of the menu, in the menu's
 * words. Its wording is editable under "Menus & footer". The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { kidsOf, SiteSettings } from './Layout';
import PageHero from './PageHero';
import SearchBox, { ListRow } from './SearchBox';
import SiteLink from './SiteLink';

export default function SearchView({ site }: { site: SiteSettings }) {
  const sp = site.searchPage || {};
  return (
    <>
      <PageMeta site={site} title={sp.title || 'Search'} />
      <Layout site={site}>
        <div className="search-page">
          <PageHero eyebrow={sp.eyebrow} title={sp.title || 'Search'} subtitle={sp.subtitle} />
          <div className="container">
            <SearchBox site={site}>
              {site.nav?.map((item, i) => {
                const pages = item ? kidsOf(item).filter((page) => page.href !== 'search.html') : [];
                return (
                  pages.length > 0 && (
                    <div className="search-group" key={i}>
                      <p className="search-over">{item.label}</p>
                      <ul aria-label={item.label}>
                        {pages.map((page, j) => (
                          <li key={j}>
                            <SiteLink href={page.href}>{page.label}</SiteLink>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                );
              })}
              <ListRow page={site.storiesPage} name="Stories" href="stories.html" />
            </SearchBox>
          </div>
        </div>
      </Layout>
    </>
  );
}
