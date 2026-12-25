/**
 * Branded "page not found". The markup lives in components/NotFoundView.tsx;
 * this file only gathers the content at build time.
 */
import React from 'react';
import NotFoundView from '../components/NotFoundView';
import { getSite } from '../lib/content';

/** What moves on the page is public/site.js: it needs no scripts of the framework (cms/tests/moves.test.mjs) */
export const config = { unstable_runtimeJS: false };

export default function NotFound(props: React.ComponentProps<typeof NotFoundView>) {
  return <NotFoundView {...props} />;
}

export async function getStaticProps() {
  return { props: { site: getSite() } };
}
