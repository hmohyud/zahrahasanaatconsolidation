/**
 * The page frame the editor shows: the website itself, drawn by its own
 * components, editable where it stands (cms/frame/SiteFrame.tsx).
 *
 * Like cms.tsx, this file is NOT part of the public website: it is copied into
 * pages/ only by `npm run cms:dev` and `npm run cms:build`, and is served from
 * a different address than the editor.
 */
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { getHome, getSite, listPageSlugs, listStoriesMeta, listStorySlugs, tilesFor } from '../lib/content';

const enabled = process.env.NEXT_PUBLIC_CMS_BUILD === '1';
const SiteFrame: any = enabled ? dynamic(() => import('../cms/frame/SiteFrame'), { ssr: false }) : () => null;

export default function CmsFrame(props: { site: any; home: any; stories: any[]; tiles: any }) {
  return (
    <>
      <Head>
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <SiteFrame {...props} />
    </>
  );
}

export async function getStaticProps() {
  if (!enabled) return { notFound: true };
  // a link may lead to any page, so there is a photo or a motif for each
  const tiles = tilesFor(['stories', ...listPageSlugs(), ...listStorySlugs()].map((slug) => `${slug}.html`));
  return { props: { site: getSite(), home: getHome(), stories: listStoriesMeta(), tiles } };
}
