/**
 * The stories index as visitors see it: cards plus theme filter chips. Markup
 * ids/classes match the original static page so public/site.js's filter logic
 * works unchanged. The page file supplies the content.
 */
import PageMeta from './PageMeta';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import StoryCardLink from './StoryCard';
import type { StoryMeta } from '../lib/stories';

export type StoryCard = StoryMeta;

export default function StoriesView({ site, stories, themes }: { site: SiteSettings; stories: StoryCard[]; themes: string[] }) {
  const sp = site.storiesPage || {};
  return (
    <>
      <PageMeta site={site} title={sp.title} description={sp.subtitle} file="stories.html" />
      <Layout site={site}>
        <PageHero ornament="vine" eyebrow={sp.eyebrow} title={sp.title} subtitle={sp.subtitle} />
        <div className="page-main">
          <div className="container">
            <div className="stories-filter" id="storyFilter">
              <div className="filter-chips">
                <button className="filter-chip active" data-filter="all" aria-pressed="true">
                  {sp.allFilterLabel}
                </button>
                {themes.map((t) => (
                  <button className="filter-chip" data-filter={t} aria-pressed="false" key={t}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="story-grid story-grid--index" id="storyGrid">
              {stories.map((s) => (
                <StoryCardLink story={s} key={s.slug} />
              ))}
            </div>
            <p className="stories-empty" id="storiesEmpty" hidden>
              {sp.emptyText}
            </p>
          </div>
        </div>
      </Layout>
    </>
  );
}
