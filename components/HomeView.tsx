import { Fragment, useEffect, useRef, useState } from 'react';
import Arrow from './Arrow';
import Layout, { SiteSettings } from './Layout';
import PageMeta from './PageMeta';
import StoryCard from './StoryCard';
import { asset, cssUrl, link } from '../lib/url';
import { pictureProps } from '../lib/picture';
import type { Tile } from '../lib/content';
import type { StoryMeta } from '../lib/stories';

const ICONS: Record<string, JSX.Element> = {
  book: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  ),
  globe: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  ),
  heart: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.42 4.58a5.4 5.4 0 0 0-7.65 0l-.77.78-.77-.78a5.4 5.4 0 0 0-7.65 0C1.46 6.7 1.33 10.28 4 13l8 8 8-8c2.67-2.72 2.54-6.3.42-8.42z" />
    </svg>
  ),
  coin: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  shield: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  leaf: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  ),
  users: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  sun: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  ),
  hands: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5l4-7h9" />
      <path d="M13 7a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v5l-4 7h-9" />
    </svg>
  ),
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
};

function splitStat(value: string): { n: number; suffix: string } {
  const m = (value || '').match(/^(\d+)(.*)$/);
  return m ? { n: parseInt(m[1], 10), suffix: m[2] } : { n: 0, suffix: '' };
}

export type { StoryMeta };

/** The homepage as visitors see it. The page file supplies the content. */
export default function HomeView({
  site,
  home,
  featured,
  tiles = {},
}: {
  site: SiteSettings;
  home: any;
  featured: StoryMeta[];
  /** The photos for the programme cards, by the address each one leads to */
  tiles?: Record<string, Tile>;
}) {
  const sec = home.sections || {};
  const film = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  // The film is fetched once the rest of the page is there: until then it would only slow it down
  const [filmDue, setFilmDue] = useState(false);
  useEffect(() => {
    const due = () => setFilmDue(true);
    if (document.readyState === 'complete') return due();
    window.addEventListener('load', due);
    return () => window.removeEventListener('load', due);
  }, []);
  // Some phones never start a film on their own (low battery, data saver) and say nothing about it
  useEffect(() => {
    if (!filmDue) return;
    const t = setTimeout(() => film.current && setPaused(film.current.paused), 2500);
    return () => clearTimeout(t);
  }, [filmDue]);

  return (
    <>
      <PageMeta site={site} description={home.hero.text} file="" picture={!!home.hero.image} />
      <Layout site={site}>
        {/* ---------- HERO ---------- */}
        <section
          className={`hero hero--photo${home.hero.video ? ' hero--video' : ''}`}
          // cssUrl keeps the address inside its own url("..."): it can never add CSS to the page
          style={{ ['--hero-img' as any]: cssUrl(home.hero.image) }}
        >
          {/* Silent cut of the introductory film. The still photo stays as the
              poster and as the reduced-motion fallback, so the hero reads the
              same when the video is blocked or never loads. */}
          {home.hero.video && (
            <video
              ref={film}
              className="hero-video"
              autoPlay
              muted
              loop
              playsInline
              poster={asset(home.hero.videoPoster || home.hero.image)}
              aria-hidden="true"
              tabIndex={-1}
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
            >
              {/* Phones get a small upright cut. With no source to match, people
                  who ask for less motion download no film at all. */}
              {filmDue && home.hero.videoPhone && (
                <source
                  media="(max-width: 767px) and (prefers-reduced-motion: no-preference)"
                  src={asset(home.hero.videoPhone)}
                  type="video/mp4"
                />
              )}
              {filmDue && (
                <source
                  media={`${home.hero.videoPhone ? '(min-width: 768px) and ' : ''}(prefers-reduced-motion: no-preference)`}
                  src={asset(home.hero.video)}
                  type="video/mp4"
                />
              )}
            </video>
          )}
          <div className="hero-bg"></div>
          {/* A gold frame with a fan of the keel arch's shell in each corner */}
          <div className="hero-frame" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </div>
          <div className="hero-inner">
            <div className="eyebrow hero-anim">{home.hero.eyebrow}</div>
            <div className="hero-divider hero-anim"></div>
            {/* Each line of the headline is written as text, with a line break
                between them. Never as HTML: what an editor types is only ever text. */}
            <h1 className="hero-anim">
              {String(home.hero.title || '')
                .split('\n')
                .map((line, i) => (
                  <Fragment key={i}>
                    {i > 0 && <br />}
                    {line}
                  </Fragment>
                ))}
            </h1>
            <p className="hero-anim">{home.hero.text}</p>
            <div className="btn-group hero-anim">
              {home.hero.buttons?.map((b: any, i: number) => (
                <a href={link(b.href)} className={`btn ${b.outline ? 'btn-outline' : 'btn-primary'}`} key={i}>
                  {b.label}
                </a>
              ))}
            </div>
          </div>
          <a href="#welcome" className="hero-scroll" aria-label="Scroll to content">
            <span></span>
          </a>
          {home.hero.video && (
            <button
              type="button"
              className="hero-pause"
              aria-label={paused ? 'Play the background film' : 'Pause the background film'}
              onClick={() => (film.current?.paused ? film.current.play() : film.current?.pause())}
            >
              <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <path d={paused ? 'M3 1.2v9.6L10.6 6z' : 'M2.6 1.5h2.2v9H2.6zM7.2 1.5h2.2v9H7.2z'} />
              </svg>
            </button>
          )}
        </section>

        {/* ---------- WHY WE EXIST ---------- */}
        <section className="section welcome" id="welcome">
          <div className="container">
            <p className="welcome-lead">{home.why?.heading}</p>
            <p className="welcome-body">{home.why?.intro}</p>
          </div>
          <div className="container">
            <div className="card-grid why-grid">
              {home.why?.differentiators?.map((d: any, i: number) => (
                <div className="card card--static reveal" key={i}>
                  <h3>{d.heading}</h3>
                  <p>{d.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- FILM ---------- */}
        {home.film?.src && (
          <section className="section section-primary film-section" id="film">
            <div className="container">
              <div className="section-header reveal">
                <h2 className="section-title">{home.film.title}</h2>
                {home.film.text && <p className="section-subtitle">{home.film.text}</p>}
              </div>
              {/* preload="none" so the film costs nothing until it is played; its cover, far
                  below the first screen, waits for the rest of the page like the film above */}
              <div className="film-frame reveal">
                <video controls playsInline preload="none" poster={filmDue ? asset(home.film.poster) : undefined}>
                  <source src={asset(home.film.src)} type="video/mp4" />
                </video>
              </div>
              {home.film.caption && <p className="film-caption reveal">{home.film.caption}</p>}
            </div>
          </section>
        )}

        {/* ---------- PROGRAMS ---------- */}
        <section className="section section-alt section--merlons" id="programs">
          <div className="container">
            <div className="section-header reveal">
              <h2 className="section-title">{sec.programsTitle}</h2>
              <p className="section-subtitle">{sec.programsSubtitle}</p>
            </div>
            <div className="card-grid">
              {home.programs?.map((p: any, i: number) => (
                <a className="card card--program reveal" href={link(p.href)} key={i}>
                  {/* The programme's photo through a keel arch; goldsmiths' work where there is no photo */}
                  <span className="card-arch">
                    <span className="card-opening">
                      {tiles[p.href]?.photo && (
                        <img
                          src={asset(tiles[p.href].photo!.src)}
                          style={{ objectPosition: tiles[p.href].photo!.focus || undefined }}
                          alt=""
                          loading="lazy"
                        />
                      )}
                    </span>
                    <span className="card-icon">{ICONS[p.icon] || ICONS.book}</span>
                  </span>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                  <span className="card-link">{sec.cardLinkLabel} <Arrow /></span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- IMPACT ---------- */}
        <section className="section section-primary impact-section">
          <div className="container">
            <div className="section-header reveal">
              <h2 className="section-title" style={{ color: 'white' }}>
                {sec.impactTitle}
              </h2>
            </div>
            <div className="impact-grid reveal">
              {home.impact?.map((s: any, i: number) => {
                const { n, suffix } = splitStat(s.number);
                return (
                  <div className="impact-item" key={i}>
                    <h3 data-count={n} data-suffix={suffix}>
                      {s.number}
                    </h3>
                    <p>{s.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- FEATURE ---------- */}
        <section className="feature">
          <div className="feature-media reveal">
            <img {...pictureProps(home.feature.image, home.feature.picture, '(max-width: 899px) 100vw, 50vw')} alt={home.feature.title} loading="lazy" />
          </div>
          <div className="feature-body reveal">
            <div className="eyebrow">{home.feature.eyebrow}</div>
            <h2>{home.feature.title}</h2>
            <p>{home.feature.text}</p>
            <a href={link(home.feature.buttonHref)} className="btn btn-primary">
              {home.feature.buttonLabel}
            </a>
          </div>
        </section>

        {/* ---------- LATEST STORIES ---------- */}
        <section className="section section-alt">
          <div className="container">
            <div className="section-header reveal">
              <h2 className="section-title">{sec.storiesTitle}</h2>
              <p className="section-subtitle">{sec.storiesSubtitle}</p>
            </div>
            <div className="story-grid">
              {featured.map((s) => (
                <StoryCard story={s} key={s.slug} />
              ))}
            </div>
            <div className="stories-cta reveal">
              <a href={link('stories.html')} className="btn btn-outline-primary">
                {sec.storiesButtonLabel}
              </a>
            </div>
          </div>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="section cta-section" id="connect">
          <div className="container">
            <div className="cta reveal">
              <h2>{home.cta.title}</h2>
              <p>{home.cta.text}</p>
              <div className="btn-group">
                {home.cta.buttons?.map((b: any, i: number) => (
                  <a href={link(b.href)} className={`btn ${b.outline ? 'btn-outline' : 'btn-primary'}`} key={i}>
                    {b.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>
      </Layout>
    </>
  );
}
