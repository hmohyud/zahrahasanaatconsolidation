import { useTina } from 'tinacms/dist/react';
import { SiteSettings } from '../components/Layout';
import HomeView, { StoryMeta } from '../components/HomeView';
import { getHome, getSite, listStoriesMeta, tilesFor, HOME_QUERY, Tile } from '../lib/content';

export default function HomePage(props: {
  site: SiteSettings;
  data: any;
  query: string;
  variables: { relativePath: string };
  featured: StoryMeta[];
  tiles: Record<string, Tile>;
}) {
  const { data } = useTina({ query: props.query, variables: props.variables, data: props.data });
  return <HomeView site={props.site} home={data.home} featured={props.featured} tiles={props.tiles} />;
}

export async function getStaticProps() {
  const home = getHome();
  const all = listStoriesMeta();
  const featured = (home.featuredStories || [])
    .map((slug: string) => all.find((s) => s.slug === slug))
    .filter(Boolean)
    .slice(0, 3);
  return {
    props: {
      site: getSite(),
      data: { home },
      query: HOME_QUERY,
      variables: { relativePath: 'home.json' },
      featured,
      tiles: tilesFor((home.programs || []).map((p: any) => p.href)),
    },
  };
}
