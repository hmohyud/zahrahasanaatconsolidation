/**
 * Stories index. The markup lives in components/StoriesView.tsx; this file
 * only gathers the content at build time.
 */
import { SiteSettings } from '../components/Layout';
import StoriesView, { StoryCard } from '../components/StoriesView';
import { getSite, listStoriesMeta } from '../lib/content';

export default function StoriesIndex(props: { site: SiteSettings; stories: StoryCard[]; themes: string[] }) {
  return <StoriesView site={props.site} stories={props.stories} themes={props.themes} />;
}

export async function getStaticProps() {
  const stories = listStoriesMeta();
  const themes = Array.from(new Set(stories.flatMap((s) => s.tags))).sort();
  return { props: { site: getSite(), stories, themes } };
}
