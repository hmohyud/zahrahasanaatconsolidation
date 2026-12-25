/**
 * Renders every standard page and story at its original flat URL
 * (e.g. /get-involved, /story-medical-camp → exported as <slug>.html).
 * `useTina` makes the page live-editable inside /admin once Tina Cloud is
 * connected; regular visitors just get the build-time content.
 */
import { useTina } from 'tinacms/dist/react';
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
  Tile,
  PAGE_QUERY,
  STORY_QUERY,
} from '../lib/content';
import { moreStories, StoryMeta } from '../lib/stories';

type Props = {
  kind: 'page' | 'story';
  slug: string;
  site: SiteSettings;
  data: any;
  query: string;
  variables: { relativePath: string };
  more?: StoryMeta[];
  tiles?: Record<string, Tile>;
};

export default function ContentPage(props: Props) {
  const { data } = useTina({
    query: props.query,
    variables: props.variables,
    data: props.data,
  });
  const doc = props.kind === 'page' ? data.page : data.story;
  return <ContentView kind={props.kind} doc={doc} site={props.site} more={props.more} tiles={props.tiles} />;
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
        slug: params.slug,
        site,
        data: { page },
        query: PAGE_QUERY,
        variables: { relativePath: `${params.slug}.mdx` },
        tiles: tilesFor((page.related || []).flatMap((s: any) => (s?.links || []).map((l: any) => l.href))),
      },
    };
  }
  const story = getStory(params.slug);
  return {
    props: {
      kind: 'story',
      slug: params.slug,
      site,
      data: { story },
      query: STORY_QUERY,
      variables: { relativePath: `${params.slug}.mdx` },
      more: moreStories(listStoriesMeta(), params.slug),
    },
  };
}
