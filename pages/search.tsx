/**
 * Site search. The markup lives in components/SearchView.tsx; this file only
 * gathers the content at build time.
 */
import { SiteSettings } from '../components/Layout';
import SearchView from '../components/SearchView';
import { getSite } from '../lib/content';

export default function SearchPage({ site }: { site: SiteSettings }) {
  return <SearchView site={site} />;
}

export async function getStaticProps() {
  return { props: { site: getSite() } };
}
