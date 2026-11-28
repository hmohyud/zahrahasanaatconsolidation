/**
 * Branded "page not found". The markup lives in components/NotFoundView.tsx;
 * this file only gathers the content at build time.
 */
import { SiteSettings } from '../components/Layout';
import NotFoundView from '../components/NotFoundView';
import { getSite } from '../lib/content';

export default function NotFound({ site }: { site: SiteSettings }) {
  return <NotFoundView site={site} />;
}

export async function getStaticProps() {
  return { props: { site: getSite() } };
}
