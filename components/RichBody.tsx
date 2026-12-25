/**
 * Draws a page's text inside .page-content: RichText does the plain elements,
 * and `components` below the site's own blocks (tina/templates.ts lists them).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import RichText, { Around, type Blocks } from './RichText';
import Contents from './Contents';
import { areas } from './areas';
import type { Area } from '../lib/area';
import { compose, isArabic, textOf, withTopics, type Part, type Run } from '../lib/compose';
import { ornamentFor, type Ornament } from '../lib/ornament';
import { asset, link } from '../lib/url';
import { pictureProps, type Picture } from '../lib/picture';

/** How wide a photo is drawn, by where it stands: across a phone, and so many pixels on a wide screen */
const WIDTHS = {
  text: '(max-width: 959px) 100vw, 600px',
  split: '(max-width: 899px) 100vw, 720px',
  wide: '(max-width: 1440px) 100vw, 1280px',
  inset: '(max-width: 639px) 100vw, 500px',
  gallery: '(max-width: 639px) 100vw, 560px',
  quotes: '(max-width: 719px) 100vw, 378px',
};


/** Slug ids for headings so in-page anchors like #food work. */
function textOfNode(node: any): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOfNode).join('');
  if (typeof node === 'object') {
    // a piece of text
    if (typeof node.text === 'string') return node.text;
    // an element of the tree
    if (node.children) return textOfNode(node.children);
    // a React element: its children, or the piece of the tree RichText was given
    if (node.props) return textOfNode(node.props.children ?? node.props.content);
  }
  return '';
}
function slugId(children: any): string | undefined {
  const t = textOfNode(children).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return t || undefined;
}

/** A page's own sections, its h2 headings, for the list of contents at the top of a long page */
export const sectionsOf = (content: any): { id: string; title: string }[] =>
  (content?.children || [])
    .filter((n: any) => n?.type === 'h2')
    .map((n: any) => ({ id: slugId(n.children) || '', title: textOfNode(n.children).trim() }))
    .filter((s: any) => s.id);

/** Every image node inside a rich-text subtree, in document order. */
function collectImages(node: any, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => collectImages(n, out));
    return out;
  }
  if (node.type === 'img' && node.url) out.push({ url: node.url, alt: node.alt || '', picture: node.picture });
  if (node.children) collectImages(node.children, out);
  return out;
}

const heading = (Tag: any) => (props: any) => <Tag id={slugId(props?.children)}>{props?.children}</Tag>;

/**
 * Links to the contribution page (contribute.zahrahasanaat.org). Its own
 * embed.js opens them in a centred pop-up window (a new tab on phones, the same
 * tab if pop-ups are blocked). That page needs to know which site the visitor
 * came from, so these links must not carry rel="noreferrer" or be forced into a
 * new tab like the other external links.
 */
const CONTRIBUTE_ORIGIN = 'https://contribute.zahrahasanaat.org';
const isContributeUrl = (url: string) =>
  url === CONTRIBUTE_ORIGIN || url.startsWith(`${CONTRIBUTE_ORIGIN}/`) || url.startsWith(`${CONTRIBUTE_ORIGIN}?`);

function ContributeLink({ url, children }: { url: string; children: React.ReactNode }) {
  useEffect(() => {
    // One copy of the script per page; it wires every marked link when it loads.
    if (document.querySelector('script[data-dx-script]')) return;
    const s = document.createElement('script');
    s.src = `${CONTRIBUTE_ORIGIN}/embed.js`;
    s.async = true;
    s.setAttribute('data-dx-script', '');
    document.body.appendChild(s);
  }, []);
  return (
    <a href={url} data-dx-contribute="">
      {children}
    </a>
  );
}


/**
 * Sliding gallery. The track is a native scroll-snap container (so touch
 * swiping and no-JS both work); React adds arrows, dots and keyboard control.
 */
function CarouselBlock({ slides, variant }: { slides: any[]; variant?: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  // how many places the track can stop at: fewer than slides where two show at once
  const [stops, setStops] = useState(slides.length);

  const sync = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const slide = el.querySelector('.carousel-slide') as HTMLElement | null;
    const w = slide?.getBoundingClientRect().width || 1;
    setIndex(Math.round(el.scrollLeft / w));
    setStops(Math.max(1, Math.round((el.scrollWidth - el.clientWidth) / w) + 1));
    setAtStart(el.scrollLeft <= 2);
    setAtEnd(el.scrollLeft >= el.scrollWidth - el.clientWidth - 2);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        sync();
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', sync);
    sync();
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', sync);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [sync]);

  const goTo = (i: number) => {
    const el = trackRef.current;
    if (!el) return;
    const slide = el.querySelector('.carousel-slide') as HTMLElement | null;
    const w = slide?.getBoundingClientRect().width || 1;
    const target = Math.max(0, Math.min(i, slides.length - 1));
    el.scrollTo({ left: target * w, behavior: 'smooth' });
  };

  return (
    <div className={`carousel${variant === 'quotes' ? ' carousel--quotes' : ''}`}>
      <div
        className="carousel-track"
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="Image gallery"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            goTo(index + 1);
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goTo(index - 1);
          }
        }}
      >
        {slides.map((s: any, i: number) => (
          <figure className="carousel-slide" key={i}>
            <img {...pictureProps(s.url, s.picture, variant === 'quotes' ? WIDTHS.quotes : WIDTHS.text)} alt={s.alt} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
            {s.alt && <figcaption>{s.alt}</figcaption>}
          </figure>
        ))}
      </div>
      <button
        className="carousel-nav carousel-prev"
        type="button"
        aria-label="Previous image"
        disabled={atStart}
        onClick={() => goTo(index - 1)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
          <path d="M15 5L8 12l7 7" />
        </svg>
      </button>
      <button
        className="carousel-nav carousel-next"
        type="button"
        aria-label="Next image"
        disabled={atEnd}
        onClick={() => goTo(index + 1)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
      <div className="carousel-dots">
        {Array.from({ length: stops }, (_, i) => (
          <button
            key={i}
            type="button"
            className={`carousel-dot${i === index ? ' active' : ''}`}
            aria-label={`Go to image ${i + 1}`}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </div>
  );
}

type PhotoNode = { url?: string; alt?: string; picture?: Picture };
/** A photo standing in the text: its width and shape (--w, --r) keep its place until it has loaded */
const TextPhoto = ({ url, alt, picture }: PhotoNode) => (
  <img
    {...pictureProps(url || '', picture, WIDTHS.text)}
    alt={alt || ''}
    loading="lazy"
    style={picture && ({ '--w': `${picture.w}px`, '--r': +(picture.w / picture.h).toFixed(4) } as React.CSSProperties)}
  />
);
const GalleryPhoto = ({ url, alt, picture }: PhotoNode) => (
  <img {...pictureProps(url || '', picture, WIDTHS.gallery)} alt={alt || ''} loading="lazy" />
);

const components: Blocks = {
  h1: heading('h1'),
  h2: heading('h2'),
  h3: heading('h3'),
  h4: heading('h4'),
  h5: heading('h5'),
  h6: heading('h6'),
  /* Layouts: split (side by side), wide (photo across the page, text below) and
     inset (a smaller photo beside its text). `ratio` crops the photo to a fixed
     shape, `focus` picks what stays in frame. `before` and `after` are words
     around the photo in the page, which compose() gave it to stand together. */
  MediaText: (props: any) => {
    const layout = ['wide', 'inset'].includes(props?.layout) ? props.layout : 'split';
    // crop shape and focal point travel as CSS variables, so phones can drop the
    // crop (see globals.css) where a panorama or narrow inset would be too small
    const imgStyle = {
      ...(props?.ratio ? { '--ratio': props.ratio } : {}),
      ...(props?.focus ? { '--focus': props.focus } : {}),
    } as React.CSSProperties;
    return (
      <div
        className={`media-row media-row--${layout}${props?.mediaRight ? ' media-row--right' : ''}${
          props?.illustration ? ' media-row--art' : ''
        }`}
      >
        {props?.before?.length > 0 && (
          <div className="media-row-before">
            <RichText content={props.before} />
          </div>
        )}
        {props?.image && (
          <figure className="media-row-media">
            <img
              {...pictureProps(props.image, props.picture, WIDTHS[layout as 'split' | 'wide' | 'inset'])}
              alt={props?.alt || ''}
              loading="lazy"
              className={props?.ratio ? 'is-cropped' : undefined}
              style={imgStyle}
            />
            {props?.caption && <figcaption>{props.caption}</figcaption>}
          </figure>
        )}
        <div className={`media-row-body${layout === 'wide' ? ` prose--${textOf([props?.children, props?.after]).length < 300 ? 'line' : 'columns'}` : ''}`}>
          <RichText content={props?.children} />
          {props?.after?.length > 0 && <RichText content={props.after} />}
        </div>
      </div>
    );
  },
  /* Not in the content: withTopics() gathers short topics into it */
  Topics: (props: any) => (
    <div className="topics">
      {props.topics.map((topic: any, i: number) => (
        <section className="topic" key={i}>
          <RichText content={topic} />
        </section>
      ))}
    </div>
  ),
  /* A list in it is set in columns, as many as suit the number of its points */
  CoverCard: (props: any) => {
    const nodes: any[] = props?.children?.children || props?.children || [];
    const points = nodes.find((n) => /^[ou]l$/.test(n?.type))?.children.length;
    return (
      <div
        className={`highlight-card highlight-card--${points ? 'list' : 'words'}`}
        style={points && ({ '--cols': [0, 1, 2, 3, 4, 5, 3, 4, 4, 3][points] || 3 } as React.CSSProperties)}
      >
        <RichText content={props?.children} />
      </div>
    );
  },
  Gallery: (props: any) => (
    <>
      <div className="img-gallery">
        <RichText content={props?.children} blocks={galleryComponents} />
      </div>
      {props?.caption && <p className="gallery-caption">{props.caption}</p>}
    </>
  ),
  Carousel: (props: any) => {
    const slides = collectImages(props?.children);
    if (!slides.length) return null;
    return <CarouselBlock slides={slides} variant={props?.variant} />;
  },
  PortalEmbed: (props: any) => (
    <div className="portal-embed">
      <div className="portal-embed-bar">
        <span>{props?.title || 'Application portal'}</span>
        <a href={props?.url} target="_blank" rel="noopener noreferrer">
          Open in a new tab &#8599;
        </a>
      </div>
      <iframe
        src={props?.url}
        title={props?.title || 'Application portal'}
        style={props?.minHeight ? { minHeight: props.minHeight } : undefined}
        loading="lazy"
      />
    </div>
  ),
  Embed: (props: any) => (
    <div className="video-panel">
      <div
        className="video-embed"
        style={props?.aspect ? { aspectRatio: `100 / ${props.aspect}` } : undefined}
      >
        <iframe src={props?.url} title={props?.title || 'Embedded content'} allowFullScreen />
      </div>
    </div>
  ),
  VideoFile: (props: any) => ( // asset(): a video is a file of this site (assets/video/...), found under the site's own address like every picture
    <figure className="video-figure">
      <video controls preload="none" poster={asset(props?.poster)} src={asset(props?.src)} style={{ width: '100%' }} />
    </figure>
  ),
  ButtonRow: (props: any) => (
    <div className="btn-row">
      <RichText content={props?.children} />
    </div>
  ),
  ContactCard: (props: any) => {
    const rows: [string, React.ReactNode][] = [];
    if (props?.email)
      rows.push(['Email', <a href={`mailto:${props.email}`}>{props.email}</a>]);
    if (props?.phone)
      rows.push([
        'Phone',
        <>
          <a href={`tel:${String(props.phone).replace(/[^\d+]/g, '')}`}>{props.phone}</a>
          {props?.hours && <span className="contact-hours">{props.hours}</span>}
        </>,
      ]);
    if (props?.address)
      rows.push([
        'Address',
        <span className="contact-address">{props.address}</span>,
      ]);
    if (!rows.length) return null;
    return (
      <div className="contact-card">
        {props?.heading && <h3 className="contact-card-heading">{props.heading}</h3>}
        <dl className="contact-rows">
          {rows.map(([label, value]) => (
            <div className="contact-row" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {props?.note && <p className="contact-note">{props.note}</p>}
      </div>
    );
  },
  /* Arabic is cursive, so the drop cap on the opening paragraph mangles it —
     ::first-letter detaches the leading letter and it loses its joined form.
     Mark those paragraphs so the CSS can opt them out and set them in the
     display size used for scripture elsewhere on the site. */
  p: (props: any) => <p className={isArabic({ text: textOfNode(props?.children) }) ? 'arabic-line' : undefined}>{props?.children}</p>,
  img: TextPhoto,
  a: (props: any) =>
    isContributeUrl(props?.url || '') ? (
      <ContributeLink url={props.url}>{props.children}</ContributeLink>
    ) : /^https?:\/\//.test(props?.url || '') ? (
      <a href={props.url} target="_blank" rel="noopener noreferrer">
        {props.children}
      </a>
    ) : (
      <a href={link(props?.url)}>{props.children}</a>
    ),
  // Raw HTML in content is never rendered. No page uses it, the editor cannot
  // produce it, and the publish check refuses it; this is the last line of defence.
  html: () => null,
  html_inline: () => null,
};

const galleryComponents: Blocks = { ...components, img: GalleryPhoto };

/** The runs of a part, in its order. The page's opening words start with a large letter */
const Runs = ({ runs, first }: { runs: Run[]; first?: boolean }) => (
  <>
    {runs.map((run, i) =>
      run.look === 'whole' ? (
        <RichText content={run.nodes} key={i} />
      ) : (
        <div
          key={i}
          className={
            run.look === 'cells' || run.look === 'cards'
              ? `${run.look} ${run.look}--${run.nodes.length}`
              : `prose prose--${run.look}${first && i === 0 ? ' prose--first' : ''}`
          }
        >
          <RichText content={run.nodes} />
        </div>
      ),
    )}
  </>
);

/** A page that opens with a few words has room beside them on a wide screen: for the list of its sections, or a drawing */
const opensWithWords = ({ heading, runs }: Part) =>
  !heading &&
  runs.every((run) => /line|columns/.test(run.look) || run.nodes[0].name === 'ButtonRow') &&
  !/"type":"img"/.test(JSON.stringify(runs)) &&
  textOf(runs.map((run) => run.nodes)).length < 1100;

const DRAWINGS: Ornament[] = ['rosette', 'roundel', 'vine', 'keel'];

/** The text of a page or a story, laid out in the way of its part of the site */
export default function RichBody({ content, area = 'about', kind = 'page', doc }: { content: any; area?: Area; kind?: 'page' | 'story'; doc?: any }) {
  const { arrange, blocks } = areas[area];
  const nodes = withTopics(content?.children || []);
  const parts = compose(arrange ? arrange(nodes, doc) : nodes);
  const sections = kind === 'page' ? sectionsOf(content) : [];
  const contents = sections.length > 6 && <Contents sections={sections} />;
  // the medallions at the headings, and the drawing, start from a different one on each page
  const turn = Array.from(String(doc?.title || '')).reduce((n, c) => n + c.charCodeAt(0), 0);
  const drawings = DRAWINGS.filter((d) => doc?.heroImage || d !== ornamentFor(kind, doc || {}));
  const many = parts.filter((p) => p.heading).length > 1;
  let medal = turn;

  return (
    <Around.Provider value={blocks ? { ...components, ...blocks } : components}>
      {parts.map((part, i) => {
        const opening = i === 0 && kind === 'page' && opensWithWords(part);
        const long = part.heading && textOf(part.heading).length > 90;
        const look = [
          part.heading && 'part--headed',
          long ? 'part--quote' : part.heading && many && `medal medal-${(medal++ % 5) + 1}`,
          opening && 'part--opening',
          i % 2 === 1 && 'part--tint',
        ];
        return (
          <div className={['part', ...look].filter(Boolean).join(' ')} key={i}>
            {i === 0 && !opening && contents}
            {part.heading && <RichText content={[part.heading]} />}
            {opening ? (
              <>
                <div className="opening-words">
                  <Runs runs={part.runs} first />
                </div>
                {contents || <div className={`opening-art opening-art--${drawings[turn % drawings.length]}`} aria-hidden="true" />}
              </>
            ) : (
              <Runs runs={part.runs} first={i === 0 && !part.heading} />
            )}
          </div>
        );
      })}
    </Around.Provider>
  );
}
