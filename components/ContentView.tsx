/**
 * A standard page or a story as visitors see it. The page file supplies the
 * content; the editor's live preview renders this same component.
 */
import React from 'react';
import Layout, { SiteSettings } from './Layout';
import PageHero from './PageHero';
import PageMeta from './PageMeta';
import Arrow from './Arrow';
import Related from './Related';
import RichBody from './RichBody';
import StoryCard from './StoryCard';
import { drawsGold } from '../lib/looks.mjs';
import { endingFor, ornamentFor, turnOf } from '../lib/ornament';
import { relatedOf } from '../lib/related';
import { storiesOf, StoryMeta } from '../lib/stories';
import { summary } from '../lib/summary';
import { link } from '../lib/url';
import type { Tile } from '../lib/content';

/** The top of a page or a story */
export function Header({ kind, doc, site }: { kind: 'page' | 'story'; doc: any; site: SiteSettings }) {
  const look = doc.look || {};
  return (
    <PageHero
      eyebrow={doc.eyebrow}
      title={doc.title}
      subtitle={kind === 'story' ? doc.date : doc.subtitle}
      heroImage={doc.heroImage}
      heroPicture={doc.heroPicture}
      heroFocus={doc.heroFocus}
      heroFocusPhone={doc.heroFocusPhone}
      // unless chosen, a story shows the whole of its photo beside the title, and a page its banner photo;
      // old 1024px WordPress derivatives (name-1024x683.jpg) keep the dark wash there
      photo={look.photo || (kind === 'story' ? 'whole' : !/-\d+x\d+\.(jpe?g|png)$/i.test(doc.heroImage || '') ? 'clear' : 'dark')}
      ornament={drawsGold(site.look) || look.header === 'joined' ? ornamentFor(kind, doc) : 'plain'}
    />
  );
}

/** The text of a page or a story, in its bands */
export function Article({ kind, doc, site }: { kind: 'page' | 'story'; doc: any; site: SiteSettings }) {
  const ending = kind === 'story' && drawsGold(site.look) ? endingFor(doc) : 'none';
  const initial = drawsGold(site.look) && doc.look?.initial;
  return (
    <article className={`page-content page-content--${kind} ${kind === 'page' ? 'reveal ' : ''}rule-${(turnOf(doc.title) % 3) + 1}${ending === 'none' ? '' : ` ending ending--${ending}`}${initial ? ` initial initial--${initial}` : ''}`}>
      {kind === 'story' && (
        <div className="story-bar">
          <p className="story-back">
            <a href={link('stories.html')}>
              <Arrow back /> {site.labels?.backToStories}
            </a>
          </p>
          {doc.tags?.length > 0 && (
            <div className="story-tags">
              {doc.tags.map((t: string) => (
                <a className="story-tag" href={link(storiesOf(t))} key={t}>
                  {t}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      <RichBody content={doc.body} kind={kind} doc={doc} site={site} />
    </article>
  );
}

/** Passing a story on. public/site.js shows it where the browser can do that, and does it. On a phone, where the drawing at the
 *  story's end begins right beside it, its first word is enough for the eye. That the address was copied is said twice: in the
 *  button, for the eye, and after it, for a screen reader, which would not hear it from within a button */
function PassOn({ words, copied }: { words: string; copied?: string }) {
  const [first, ...rest] = words.split(' ');
  return (
    <p className="story-pass" data-pass-on={copied || ''} hidden>
      <button type="button" aria-label={words}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="2.7" />
          <circle cx="6" cy="12" r="2.7" />
          <circle cx="18" cy="19" r="2.7" />
          <path d="M8.4 10.6l7.2-4.2M8.4 13.4l7.2 4.2" />
        </svg>
        <span>
          {first}
          {rest.length > 0 && <i> {rest.join(' ')}</i>}
        </span>
      </button>
      <span className="story-told" role="status" />
    </p>
  );
}

/** The links that close a page. `file`: the name of its file, without which nothing is taken from the menu */
export function PageLinks({ doc, file, site, tiles }: { doc: any; file?: string; site: SiteSettings; tiles: Record<string, Tile> }) {
  return (
    <>
      {relatedOf({ doc, file, site }).map((group, i) => (
        <Related {...group} tiles={tiles} drawn={drawsGold(site.look)} key={i} />
      ))}
    </>
  );
}

export default function ContentView({
  kind,
  doc,
  site,
  file = doc._sys?.filename,
  body,
  more,
  tiles = {},
}: {
  kind: 'page' | 'story';
  doc: any;
  site: SiteSettings;
  /** The name of its file, where the document does not say it */
  file?: string;
  /** Only the site editor passes this: the article being edited, in place of the finished one */
  body?: React.ReactNode;
  /** Other stories to go on to, under a story */
  more?: StoryMeta[];
  /** A photo or a motif for each related link, by its address */
  tiles?: Record<string, Tile>;
}) {
  const labels = site.labels || {};

  return (
    <>
      <PageMeta
        site={site}
        title={doc.title}
        description={summary(doc.subtitle, doc.body)}
        file={file && `${file}.html`}
        article={kind === 'story'}
      />
      <Layout site={site} english={doc.english}>
        <Header kind={kind} doc={doc} site={site} />
        <div className="page-main">
          {body ?? <Article kind={kind} doc={doc} site={site} />}
          {kind === 'story' && labels.shareStory && <PassOn words={labels.shareStory} copied={labels.linkCopied} />}
          {kind === 'page' && <PageLinks doc={doc} file={file} site={site} tiles={tiles} />}
        </div>
        {more && more.length > 0 && (
          <section className="section section-alt more-stories">
            <div className="container">
              <div className="section-header">
                <h2 className="section-title">{labels.relatedDefault}</h2>
              </div>
              <div className="story-grid">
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
