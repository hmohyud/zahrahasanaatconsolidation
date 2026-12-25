import { CSSProperties, Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Arrow from './Arrow';
import Layout, { SiteSettings } from './Layout';
import PageMeta from './PageMeta';
import StoryCard from './StoryCard';
import { asset, cssUrl, link } from '../lib/url';
import { DARK_GROUNDS, drawsGold, GROUNDS, HOME_ART, HOME_FIGURES, HOME_PLATES } from '../lib/looks.mjs';
import { filling, pictureProps, sizes, type Picture } from '../lib/picture';
import type { Tile } from '../lib/content';
import type { StoryMeta } from '../lib/stories';
import { said } from '../lib/words';

/** The looks a section may have been given (lib/looks.mjs), as classes. Left empty, a section has its
 *  own ground and the drawing made for it (styles/home.css); anything not on the lists counts as empty. */
type SectionLook = { background?: string; art?: string; rows?: string };
const known = (list: { value: string }[], value?: string) => list.some((c) => c.value === value) && value;
function band(site: SiteSettings, name: string, own: string, look?: SectionLook | null): string {
  const ground = known(GROUNDS, look?.background) || own;
  const art = known(HOME_ART, look?.art);
  const classes = ['home', `home-${name}`, `part--${ground}`];
  if (DARK_GROUNDS.includes(ground)) classes.push('on-dark');
  if (drawsGold(site.look)) classes.push(art ? `art art--${art}` : 'home--drawn');
  return classes.join(' ');
}

/** The programmes after the first in rows of two, a narrow photo and a wide one that change sides from row to
 *  row. `span` is how many of the twelve columns each has; one that is left over has the whole row. */
function rowsOf(list: any[], even?: boolean): { item: any; span: number }[][] {
  const rows: { item: any; span: number }[][] = [];
  for (let i = 0; i < list.length; i += 2) {
    const [a, b] = even ? [6, 6] : i % 4 ? [7, 5] : [5, 7];
    rows.push(i + 1 < list.length ? [{ item: list[i], span: a }, { item: list[i + 1], span: b }] : [{ item: list[i], span: 12 }]);
  }
  return rows;
}

/** The statement: what follows its first sentence is said in green */
function statement(text: string): ReactNode {
  const [, words, sign] = /^([^]*?)([\u2061-\u2064]*)$/.exec(text) || [];
  const [, first, rest] = /^(.+?[.!?])\s+(\S[^]*)$/.exec(words) || [];
  if (!rest) return said(text, 24);
  return <>{said(first, 24)} <span className="home-answer">{said(rest, 24)}</span>{sign}</>;
}

/** Which part of a photo shows, and how close it comes */
const crop = (focus?: string, zoom?: string) => ({
  objectPosition: focus || undefined,
  transformOrigin: focus || undefined,
  scale: Number(zoom) ? `${Number(zoom)}` : undefined,
});

/** The place of a photo, [wide, high] in hundredths of the window: on a phone, in windows up to 959px, and in wider ones (styles/home.css) */
type Places = [wide: number, high: number][];
const FIRST: Places = [[112, 88], [72, 65], [72, 48]];
const FEATURE: Places = [[100, 67], [48, 76], [57, 52]];
function drawnAt(places: Places, picture?: Picture | null, zoom?: string): string {
  const [phone, tablet, wide] = places.map(([w, h]) => filling(picture, w, h, zoom));
  return sizes([[[719, phone], [959, tablet]], { window: wide }]);
}

/** What stands in place of a photo: the drawing chosen for it, or only a field of green. The signs are one picture, --n the place in it. */
function plate(icon?: string): { className: string; style?: CSSProperties } {
  const n = HOME_PLATES.findIndex((c) => c.value === icon);
  if (n < 0) return { className: 'programme-photo' };
  return icon === 'stair' ? { className: 'programme-photo programme-photo--stair' } : { className: 'programme-photo programme-photo--sign', style: { '--n': n } as CSSProperties };
}

/** One programme: its photo, or what stands there without one, and its words. The whole of it is the link. */
function Programme({ item, tile, place, link: label, places, still }: { item: any; tile?: Tile; place: string; link: string; places: Places; still?: boolean }) {
  const photo = tile?.photo;
  return (
    <a className={`programme ${place}${still ? '' : ' reveal'}`} href={link(item.href)}>
      {photo ? (
        <span className="programme-photo">
          <img {...pictureProps(photo.src, photo.picture, drawnAt(places, photo.picture, item.zoom))} style={crop(item.focus || photo.focus, item.zoom)} alt="" loading="lazy" />
        </span>
      ) : (
        <span {...plate(item.icon)} />
      )}
      <div className="programme-words">
        <h3>{item.title}</h3>
        <p>{said(item.text)}</p>
        <span className="programme-link">
          {label} <Arrow />
        </span>
      </div>
    </a>
  );
}

function splitStat(value: string): { n: number; suffix: string } {
  const m = (value || '').match(/^(\d+)(.*)$/);
  return m ? { n: parseInt(m[1], 10), suffix: m[2] } : { n: 0, suffix: '' };
}

/** A small figure drawn so that it can be counted: a share as points out of a hundred; up to twelve things as
 *  points, each joined to all the others; up to sixty as rays, every one a little longer than the last.
 *  Nothing for other numbers. */
function Counted({ value }: { value?: string }) {
  const [, digits, sign] = String(value || '').match(/^\s*(\d+)\s*([+%]?)(?![\d.,/])/) || [];
  const n = Number(digits);
  const on = (r: number, turn: number) => [r * Math.sin(2 * Math.PI * turn), -r * Math.cos(2 * Math.PI * turn)].map((v) => v.toFixed(1));
  const dots = (points: string[][]) => points.map((p) => `M${p.join(' ')}h0`).join('');
  const each = <T,>(count: number, draw: (i: number) => T) => Array.from({ length: count }, (_, i) => draw(i));
  let art = null;
  if (sign === '%' && n > 0 && n <= 100) {
    const hundred = each(100, (i) => on(i % 2 ? 51 : 60, i / 100));
    art = (
      <>
        <path className="counted-rest" d={dots(hundred.slice(n))} />
        <path className="counted-dots" d={dots(hundred.slice(0, n))} />
      </>
    );
  } else if (sign !== '%' && n > 2 && n <= 12) {
    const points = each(n, (i) => on(56, i / n));
    // six points joined every other way would make a star with six rays: those lines are left out
    const lines = points.flatMap((a, i) => points.slice(i + 1).filter((_, j) => n !== 6 || j % 2 === 0).map((b) => `M${a.join(' ')}L${b.join(' ')}`));
    art = (
      <>
        <path className="counted-lines" d={lines.join('')} />
        <path className="counted-points" d={dots(points)} />
      </>
    );
  } else if (sign !== '%' && n > 12 && n <= 60) {
    const ends = each(n, (i) => on(20 + (40 * (i + 1)) / n, i / n));
    art = (
      <>
        <path className="counted-lines" d={ends.map((p, i) => `M${on(10, i / n).join(' ')}L${p.join(' ')}`).join('')} />
        <path className="counted-dots" d={dots(ends)} />
      </>
    );
  }
  return art && <svg className="counted" viewBox="-66 -66 132 132" aria-hidden="true">{art}</svg>;
}

/** How many letters the largest number has: the longer it is, the smaller it is set */
const letters = (value?: string) => Array.from(String(value || '')).filter((c) => c > ' ' && c < '~').length || 1;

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
  const look = home.look || {};
  const even = look.programs?.rows === 'even';
  const programmes: any[] = (home.programs || []).filter(Boolean);
  const { feature, cta } = home;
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

  const opening = asset((home.hero.video && home.hero.videoPoster) || home.hero.image);

  return (
    <>
      <PageMeta site={site} description={home.hero.text} file="" picture={!!home.hero.image} />
      {/* the largest thing on the first screen, so the browser fetches it before the drawings further down */}
      {opening && (
        <Head>
          <link key="hero" rel="preload" as="image" href={opening} />
        </Head>
      )}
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
          <div className="hero-pattern"></div>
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
            <p className="hero-anim">{said(home.hero.text)}</p>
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

        {/* ---------- WELCOME ---------- */}
        <section className={band(site, 'welcome', 'ivory', look.welcome)} id="welcome">
          <div className="container">
            <div className="home-words">
              {home.why?.heading && <h2>{statement(home.why.heading)}</h2>}
              <p>{said(home.why?.intro)}</p>
            </div>
            <div className="home-points">
              {home.why?.differentiators?.map((d: any, i: number) => (
                <div className={`drawn--${known(HOME_FIGURES, d.figure) || HOME_FIGURES[i % HOME_FIGURES.length].value} reveal`} key={i}>
                  <h3>{d.heading}</h3>
                  <p>{said(d.text)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- FILM ---------- */}
        {home.film?.src && (
          <section className={band(site, 'film', 'night', look.film)} id="film">
            <div className="container">
              <div className="home-words reveal">
                <h2>{home.film.title}</h2>
                {home.film.text && <p>{said(home.film.text)}</p>}
              </div>
              {/* preload="none" so the film costs nothing until it is played; its cover, far
                  below the first screen, waits for the rest of the page like the film above */}
              <div className="home-film-frame reveal">
                <video controls playsInline preload="none" poster={filmDue ? asset(home.film.poster) : undefined}>
                  <source src={asset(home.film.src)} type="video/mp4" />
                </video>
                {home.film.caption && <p>{home.film.caption}</p>}
              </div>
            </div>
          </section>
        )}

        {/* ---------- PROGRAMS ---------- */}
        <section className={band(site, 'programs', 'sand', look.programs)} id="programs">
          <div className="container">
            {/* The first one opens the section, its photo beside the heading and running off the window */}
            <div className={even ? undefined : 'programmes-opening'}>
              <div className="home-head reveal">
                <h2>{sec.programsTitle}</h2>
                <p>{said(sec.programsSubtitle)}</p>
              </div>
              {!even && programmes[0] && (
                <Programme item={programmes[0]} tile={tiles[programmes[0].href]} place="programme--first" link={sec.cardLinkLabel} places={FIRST} still />
              )}
            </div>
            {rowsOf(even ? programmes : programmes.slice(1), even).map((row, r) => (
              <div className={`programmes-row${r % 2 ? ' is-back' : ''}`} key={r}>
                {row.map(({ item, span }, i) => (
                  <Programme item={item} tile={tiles[item.href]} place={`programme--${span}`} link={sec.cardLinkLabel} places={[[100, 59], [span * 8, 33], [span * 8, 33]]} key={i} />
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* ---------- IMPACT ---------- */}
        <section className={band(site, 'figures', 'green', look.figures)}>
          <div className="container">
            <h2 className="reveal">{sec.impactTitle}</h2>
            {home.impact?.map((s: any, i: number) => {
              const { n, suffix } = splitStat(s.number);
              return (
                <div className={`figure${i ? '' : ' figure--first'} reveal`} style={{ ['--letters' as any]: i ? undefined : letters(s.number) }} key={i}>
                  {i > 0 && <Counted value={s.number} />}
                  <h3 data-count={n} data-suffix={suffix}>
                    {s.number}
                  </h3>
                  <p>{s.label}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---------- FEATURE ---------- */}
        {feature && (
          <section className={band(site, 'feature', 'ivory', look.feature)}>
            <div className="container">
              <div className="feature-media reveal">
                <img {...pictureProps(feature.image, feature.picture, drawnAt(FEATURE, feature.picture))} style={crop(feature.focus)} alt={feature.title} loading="lazy" />
              </div>
              <div className="home-words reveal">
                <div className="eyebrow">{feature.eyebrow}</div>
                <h2>{feature.title}</h2>
                <p>{said(feature.text)}</p>
                <a href={link(feature.buttonHref)} className="btn btn-primary">
                  {feature.buttonLabel}
                </a>
              </div>
            </div>
          </section>
        )}

        {/* ---------- LATEST STORIES ---------- */}
        <section className={band(site, 'stories', 'sand', look.stories)}>
          <div className="container">
            <div className="home-head reveal">
              <h2>{sec.storiesTitle}</h2>
              <p>{said(sec.storiesSubtitle)}</p>
            </div>
            <div className="story-grid">
              {featured.map((s) => (
                <StoryCard story={s} key={s.slug} />
              ))}
            </div>
            <a href={link('stories.html')} className="btn btn-outline-primary">
              {sec.storiesButtonLabel}
            </a>
          </div>
        </section>

        {/* ---------- CALL ---------- */}
        {cta && (
          <section className={band(site, 'call', 'green', look.call)} id="connect">
            <div className="container">
              <div className="home-words reveal">
                <h2>{cta.title}</h2>
                <p>{said(cta.text)}</p>
                <div className="btn-group">
                  {cta.buttons?.map((b: any, i: number) => (
                    <a href={link(b.href)} className={`btn ${b.outline ? 'btn-outline' : 'btn-primary'}`} key={i}>
                      {b.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </Layout>
    </>
  );
}
