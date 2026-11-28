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
import { getHome, getSite, listStoriesMeta } from '../lib/content';

const enabled = process.env.NEXT_PUBLIC_CMS_BUILD === '1';
const SiteFrame: any = enabled ? dynamic(() => import('../cms/frame/SiteFrame'), { ssr: false }) : () => null;

export default function CmsFrame(props: { site: any; home: any; stories: any[] }) {
  return (
    <>
      <Head>
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <SiteFrame site={props.site} home={props.home} stories={props.stories} />
    </>
  );
}

export async function getStaticProps() {
  if (!enabled) return { notFound: true };
  return { props: { site: getSite(), home: getHome(), stories: listStoriesMeta() } };
}
