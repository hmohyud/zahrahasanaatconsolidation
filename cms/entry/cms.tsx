/**
 * The editor's page. This file is NOT part of the public website: it is copied
 * into pages/ only by `npm run cms:dev` and `npm run cms:build`, and the
 * public build removes any stray copy before it starts (cms/scripts/clean.mjs).
 * The second check below is a backstop in case it is ever built by mistake.
 */
import Head from 'next/head';
import dynamic from 'next/dynamic';

const enabled = process.env.NEXT_PUBLIC_CMS_BUILD === '1';
const AdminApp = enabled ? dynamic(() => import('../cms/admin/AdminApp'), { ssr: false }) : () => null;

export default function CmsPage() {
  return (
    <>
      <Head>
        <title>Site editor</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AdminApp />
    </>
  );
}

export async function getStaticProps() {
  return enabled ? { props: {} } : { notFound: true };
}
