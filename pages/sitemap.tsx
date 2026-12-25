/**
 * Site index. The markup lives in components/SitemapView.tsx; this file only
 * gathers the content at build time.
 */
import React from 'react';
import SitemapView, { SitemapColumn, sitemapColumns } from '../components/SitemapView';
import { getSite, listStoriesMeta, publicPages } from '../lib/content';

/** What moves on the page is public/site.js: it needs no scripts of the framework (cms/tests/moves.test.mjs) */
export const config = { unstable_runtimeJS: false };

export default function Sitemap(props: React.ComponentProps<typeof SitemapView>) {
  return <SitemapView {...props} />;
}

export async function getStaticProps() {
  const site = getSite();
  const columns = sitemapColumns(site.nav);
  const stories = listStoriesMeta().map((s) => ({ label: s.title, href: `${s.slug}.html` }));
  const inMenu = (items: SitemapColumn[]): string[] => items.flatMap((item) => [(item.href || '').split('#')[0], ...inMenu(item.links)]);
  const named = new Set([...inMenu(columns), ...stories.map((s) => s.href)]);
  const others = publicPages().filter(({ u }) => !named.has(u)).map(({ u, t }) => ({ label: t, href: u }));
  return { props: { site, columns, others, stories } };
}
