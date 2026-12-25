/**
 * The page frame the editor shows: the website itself, drawn by its own
 * components, editable where it stands (cms/frame/SiteFrame.tsx).
 *
 * Like cms.tsx, this file is NOT part of the public website: it is copied into
 * pages/ only by `npm run cms:dev` and `npm run cms:build`, and is served from
 * a different address than the editor.
 */
import fs from 'fs';
import path from 'path';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import sharp from 'sharp';
import { getHome, getSite, listPageSlugs, listStoriesMeta, listStorySlugs, tilesFor } from '../lib/content';

const enabled = process.env.NEXT_PUBLIC_CMS_BUILD === '1';
const SiteFrame: any = enabled ? dynamic(() => import('../cms/frame/SiteFrame'), { ssr: false }) : () => null;

type Props = { site: any; home: any; stories: any[]; tiles: any; photos: Record<string, [w: number, h: number]> };
export default function CmsFrame(props: Props) {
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

/** How large every photo on the website is, so that a page keeps its place for it from the start, as the website does */
let photos: Promise<Props['photos']> | undefined;
async function photoSizes(): Promise<Props['photos']> {
  const folder = path.join(process.cwd(), 'public');
  const list: { path: string }[] = JSON.parse(fs.readFileSync(path.join(folder, 'cms-data', 'zh', 'media.json'), 'utf8'));
  const sizes = await Promise.all(list.map(({ path: src }) => sharp(path.join(folder, src)).metadata().then(({ autoOrient: { width, height } }) => [src, [width, height]], () => null)));
  return Object.fromEntries(sizes.filter((size) => size !== null));
}

export async function getStaticProps() {
  if (!enabled) return { notFound: true };
  // a link may lead to any page, so there is a photo or a motif for each
  const tiles = tilesFor(['stories', ...listPageSlugs(), ...listStorySlugs()].map((slug) => `${slug}.html`));
  photos ||= photoSizes();
  return { props: { site: getSite(), home: getHome(), stories: listStoriesMeta(), tiles, photos: await photos } };
}
