/**
 * The list of stories as visitors see it: the newest one large, the themes beside it as an index, then
 * all the others (styles/stories.css). A theme shows only its own stories: public/site.js does that,
 * and without it every story is there. The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import StoryCardLink from './StoryCard';
import { newestFirst, type StoryMeta } from '../lib/stories';

export type StoryCard = StoryMeta;

export default function StoriesView({ site, stories, themes }: { site: SiteSettings; stories: StoryCard[]; themes: string[] }) {
  const sp = site.storiesPage || {};
  const theme = (value: string, label: string | undefined, count: number) => (
    <button type="button" className="theme" data-theme={value} aria-pressed={value === 'all'} key={value}>
      <span>{label}</span> <span className="theme-count">{count}</span>
    </button>
  );
  return (
    <>
      <PageMeta site={site} title={sp.title} description={sp.subtitle} file="stories.html" />
      <Layout site={site}>
        <PageHero ornament="plain" eyebrow={sp.eyebrow} title={sp.title} subtitle={sp.subtitle} />
        <div className="stories">
          <div className={`story-list${sp.list === 'rows' ? ' story-list--rows' : ''}`} id="storyList">
            <div className="themes" id="storyThemes" role="group" aria-label="Themes">
              {theme('all', sp.allFilterLabel, stories.length)}
              {themes.map((t) => theme(t, t, stories.filter((s) => s.tags.includes(t)).length))}
            </div>
            {newestFirst(stories).map((s, i) => (
              <StoryCardLink story={s} lead={i === 0} listed={sp.list === 'rows' ? 'rows' : 'cards'} key={s.slug} />
            ))}
          </div>
          <p className="stories-empty" id="storiesEmpty" hidden={stories.length > 0}>
            {sp.emptyText}
          </p>
        </div>
      </Layout>
    </>
  );
}
