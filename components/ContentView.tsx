/**
 * A standard page or a story as visitors see it. The page file supplies the
 * content; the editor's live preview renders this same component.
 */
import React from 'react';
import Head from 'next/head';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import RichBody from './RichBody';
import { ornamentFor } from '../lib/ornament';

export default function ContentView({
  kind,
  doc,
  site,
  body,
}: {
  kind: 'page' | 'story';
  doc: any;
  site: SiteSettings;
  /** Only the site editor passes this: the text being edited, shown in place of the finished text. */
  body?: React.ReactNode;
}) {
  const labels = site.labels || {};

  return (
    <>
      <Head>
        <title>{`${doc.title} — ${site.siteTitle}`}</title>
      </Head>
      <Layout site={site}>
        <PageHero
          eyebrow={doc.eyebrow}
          title={doc.title}
          subtitle={kind === 'story' ? doc.date : doc.subtitle}
          heroImage={doc.heroImage}
          heroFocus={kind === 'page' ? doc.heroFocus : null}
          // programme pages show their banner photo; stories, and old 1024px
          // WordPress derivatives (name-1024x683.jpg), keep the dark wash
          vivid={kind === 'page' && !/-\d+x\d+\.(jpe?g|png)$/i.test(doc.heroImage || '')}
          ornament={ornamentFor(kind, doc)}
        />
        <main className="page-main">
          <div className="container container-narrow">
            <article className="page-content reveal">
              {kind === 'story' && (
                <p className="story-back">
                  <a href="stories.html">&larr; {labels.backToStories}</a>
                </p>
              )}
              {body !== undefined ? body : <RichBody content={doc.body} />}
              {kind === 'story' && doc.tags?.length > 0 && (
                <div className="story-tags">
                  {doc.tags.map((t: string) => (
                    <span className="story-tag" key={t}>
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </article>
            {kind === 'page' &&
              doc.related?.map(
                (section: any, si: number) =>
                  section?.links?.length > 0 && (
                    <div className="related" key={si}>
                      <h3 className="related-title">{section.title || labels.relatedDefault}</h3>
                      <div className="related-links">
                        {section.links.map((r: any, i: number) => (
                          <a href={r.href} key={i}>
                            {r.label}
                          </a>
                        ))}
                      </div>
                    </div>
                  ),
              )}
          </div>
        </main>
      </Layout>
    </>
  );
}
