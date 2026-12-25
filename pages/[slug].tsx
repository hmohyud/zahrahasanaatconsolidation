/**
 * Draws every standard page and story at its original flat address
 * (e.g. /get-involved, /story-medical-camp, exported as <slug>.html).
 */
import { SiteSettings } from '../components/Layout';
import ContentView from '../components/ContentView';
import {
  getPage,
  getStory,
  getSite,
  listPageSlugs,
  listStorySlugs,
  listStoriesMeta,
  tilesFor,
  withPictures,
  Tile,
} from '../lib/content';
import { relatedOf } from '../lib/related';
import { moreStories, StoryMeta } from '../lib/stories';

type Props = {
  kind: 'page' | 'story';
  doc: any;
  site: SiteSettings;
  more?: StoryMeta[];
  tiles?: Record<string, Tile>;
};

export default function ContentPage(props: Props) {
  return <ContentView {...props} />;
}

export async function getStaticPaths() {
  const paths = [...listPageSlugs(), ...listStorySlugs()].map((slug) => ({
    params: { slug },
  }));
  return { paths, fallback: false };
}

export async function getStaticProps({ params }: { params: { slug: string } }) {
  const site = getSite();
  const page = getPage(params.slug);
  if (page) {
    return {
      props: {
        kind: 'page',
        doc: withPictures(page),
        site,
        tiles: tilesFor(relatedOf({ doc: page, file: params.slug, site }).flatMap(({ links }) => links.map((l) => l.href || ''))),
      },
    };
  }
  return {
    props: {
      kind: 'story',
      doc: withPictures(getStory(params.slug)),
      site,
      more: moreStories(listStoriesMeta(), params.slug),
    },
  };
}
