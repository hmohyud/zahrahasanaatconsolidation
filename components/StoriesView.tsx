/**
 * The stories index as visitors see it: cards plus theme filter chips. Markup
 * ids/classes match the original static page so public/site.js's filter logic
 * works unchanged. The page file supplies the content.
 */
import Head from 'next/head';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import { asset } from '../lib/url';

export type StoryCard = {
  slug: string;
  title: string;
  date: string;
  tags: string[];
  heroImage: string | null;
};

export default function StoriesView({ site, stories, themes }: { site: SiteSettings; stories: StoryCard[]; themes: string[] }) {
  const sp = site.storiesPage || {};
  return (
    <>
      <Head>
        <title>{`${sp.title} — ${site.siteTitle}`}</title>
      </Head>
      <Layout site={site}>
        <PageHero ornament="vine" eyebrow={sp.eyebrow} title={sp.title} subtitle={sp.subtitle} />
        <main className="page-main">
          <div className="container">
            <div className="stories-filter" id="storyFilter">
              <div className="filter-chips">
                <button className="filter-chip active" data-filter="all">
                  {sp.allFilterLabel}
                </button>
                {themes.map((t) => (
                  <button className="filter-chip" data-filter={t} key={t}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="story-grid story-grid--index" id="storyGrid">
              {stories.map((s) => (
                <a
                  className="story-card reveal"
                  href={`${s.slug}.html`}
                  key={s.slug}
                  data-cats={s.tags.join('|')}
                >
                  {s.heroImage ? (
                    <div className="story-img-wrapper">
                      <img className="story-img" src={asset(s.heroImage)} alt={s.title} loading="lazy" />
                    </div>
                  ) : (
                    <div className="story-img-wrapper is-ph" />
                  )}
                  <div className="story-card-body">
                    {s.date && <div className="story-card-date">{s.date}</div>}
                    <div className="story-card-title">{s.title}</div>
                  </div>
                </a>
              ))}
            </div>
            <p className="stories-empty" id="storiesEmpty" hidden>
              {sp.emptyText}
            </p>
          </div>
        </main>
      </Layout>
    </>
  );
}
