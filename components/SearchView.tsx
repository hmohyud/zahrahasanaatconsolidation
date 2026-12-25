/**
 * The search page as visitors see it. Its wording is editable under
 * "Menus & footer". The page file supplies the content.
 */
import Head from 'next/head';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import SearchBox from './SearchBox';

export default function SearchView({ site }: { site: SiteSettings }) {
  const sp = site.searchPage || {};
  return (
    <>
      <Head>
        <title>{`${sp.title || 'Search'} — ${site.siteTitle}`}</title>
      </Head>
      <Layout site={site}>
        <PageHero
          ornament="roundel"
          eyebrow={sp.eyebrow}
          title={sp.title || 'Search'}
          subtitle={sp.subtitle}
        />
        <main className="page-main">
          <div className="container container-narrow">
            <SearchBox placeholder={sp.placeholder} noResultsText={sp.noResults} autoFocus />
          </div>
        </main>
      </Layout>
    </>
  );
}
