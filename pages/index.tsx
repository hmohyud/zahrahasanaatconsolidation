import { SiteSettings } from '../components/Layout';
import HomeView, { StoryMeta } from '../components/HomeView';
import { getHome, getSite, listStoriesMeta, tilesFor, withPictures, Tile } from '../lib/content';

/** What moves on the page is public/site.js: it needs no scripts of the framework (cms/tests/moves.test.mjs) */
export const config = { unstable_runtimeJS: false };

export default function HomePage(props: {
  site: SiteSettings;
  home: any;
  featured: StoryMeta[];
  tiles: Record<string, Tile>;
}) {
  return <HomeView {...props} />;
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
      home: withPictures(home),
      featured,
      tiles: tilesFor((home.programs || []).map((p: any) => p.href)),
    },
  };
}
