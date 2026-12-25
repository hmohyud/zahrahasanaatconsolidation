/**
 * A standard page or a story as visitors see it. The page file supplies the
 * content; the editor's live preview renders this same component.
 */
import React from 'react';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import PageMeta from './PageMeta';
import Arrow from './Arrow';
import RichBody, { sectionsOf } from './RichBody';
import StoryCard from './StoryCard';
import { ornamentFor } from '../lib/ornament';
import { storiesOf, StoryMeta } from '../lib/stories';
import { summary } from '../lib/summary';
import { asset, link } from '../lib/url';
import type { Tile } from '../lib/content';

const medalsFrom = (title?: string) => Array.from(title || '').reduce((n, c) => n + c.charCodeAt(0), 0) % 5;

export default function ContentView({
  kind,
  doc,
  site,
  body,
  more,
  tiles = {},
}: {
  kind: 'page' | 'story';
  doc: any;
  site: SiteSettings;
  /** Only the site editor passes this: the text being edited, shown in place of the finished text. */
  body?: React.ReactNode;
  /** Other stories to go on to, under a story */
  more?: StoryMeta[];
  /** A photo or a motif for each related link, by its address */
  tiles?: Record<string, Tile>;
}) {
  const labels = site.labels || {};
  const sections = kind === 'page' ? sectionsOf(doc.body) : [];

  return (
    <>
      <PageMeta
        site={site}
        title={doc.title}
        description={summary(doc.subtitle, doc.body)}
        file={doc._sys?.filename ? `${doc._sys.filename}.html` : undefined}
        picture={!!doc.heroImage}
        article={kind === 'story'}
      />
      <Layout site={site}>
        <PageHero
          eyebrow={doc.eyebrow}
          title={doc.title}
          subtitle={kind === 'story' ? doc.date : doc.subtitle}
          heroImage={doc.heroImage}
          heroPicture={doc.heroPicture}
          heroFocus={kind === 'page' ? doc.heroFocus : null}
          // programme pages show their banner photo; stories, and old 1024px
          // WordPress derivatives (name-1024x683.jpg), keep the dark wash
          vivid={kind === 'page' && !/-\d+x\d+\.(jpe?g|png)$/i.test(doc.heroImage || '')}
          ornament={ornamentFor(kind, doc)}
        />
        <div className="page-main">
          <div className="container container-narrow">
            {sections.length > 6 && (
              // not a <nav>: the stylesheet lays every nav out as the main menu
              <div className="contents" role="navigation" aria-label="On this page">
                <div className="contents-title">On this page</div>
                <ol>
                  {sections.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`}>{s.title}</a>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* the medallions beside the headings start from a different one on each page */}
            <article className={`page-content medals-${medalsFrom(doc.title)} reveal`}>
              {kind === 'story' && (
                <p className="story-back">
                  <a href={link('stories.html')}>
                    <Arrow back /> {labels.backToStories}
                  </a>
                </p>
              )}
              {body !== undefined ? body : <RichBody content={doc.body} />}
              {kind === 'story' && doc.tags?.length > 0 && (
                <div className="story-tags">
                  {doc.tags.map((t: string) => (
                    <a className="story-tag" href={link(storiesOf(t))} key={t}>
                      {t}
                    </a>
                  ))}
                </div>
              )}
            </article>
            {kind === 'page' &&
              doc.related?.map(
                (section: any, si: number) =>
                  section?.links?.length > 0 && (
                    <div className="related" key={si}>
                      <h2 className="related-title">{section.title || labels.relatedDefault}</h2>
                      <div className="related-links">
                        {section.links.map((r: any, i: number) => (
                          <a href={link(r.href)} key={i}>
                            {tiles[r.href] && (
                              <span className={`tile tile--${tiles[r.href].photo ? 'photo' : tiles[r.href].ornament}`}>
                                {tiles[r.href].photo && (
                                  <img
                                    src={asset(tiles[r.href].photo!.src)}
                                    style={{ objectPosition: tiles[r.href].photo!.focus || undefined }}
                                    alt=""
                                    loading="lazy"
                                  />
                                )}
                              </span>
                            )}
                            {r.label}
                          </a>
                        ))}
                      </div>
                    </div>
                  ),
              )}
          </div>
        </div>
        {more && more.length > 0 && (
          <section className="section section-alt more-stories">
            <div className="container">
              <div className="section-header">
                <h2 className="section-title">{labels.relatedDefault}</h2>
              </div>
              <div className="story-grid story-grid--index">
                {more.map((s) => (
                  <StoryCard story={s} key={s.slug} />
                ))}
              </div>
            </div>
          </section>
        )}
      </Layout>
    </>
  );
}
