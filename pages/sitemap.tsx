/**
 * Site index. The markup lives in components/SitemapView.tsx; this file only
 * gathers the content at build time.
 */
import { SiteSettings } from '../components/Layout';
import SitemapView, { SitemapColumn, sitemapColumns } from '../components/SitemapView';
import { getSite, listStoriesMeta } from '../lib/content';

export default function Sitemap(props: { site: SiteSettings; columns: SitemapColumn[]; stories: { label: string; href: string }[] }) {
  return <SitemapView site={props.site} columns={props.columns} stories={props.stories} />;
}

export async function getStaticProps() {
  const site = getSite();
  const stories = listStoriesMeta().map((s) => ({
    label: s.title,
    href: `${s.slug}.html`,
  }));
  return { props: { site, columns: sitemapColumns(site.nav), stories } };
}
