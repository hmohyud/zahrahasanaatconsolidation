/** Photos: beside their text, in the text, in a gallery, or to page through (styles/looks/photos.css) */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Arrow from '../Arrow';
import RichText from '../RichText';
import { textOf } from '../../lib/compose';
import { arrange, WIDTH, type Seat } from '../../lib/gallery';
import { isDocument, isScreen } from '../../lib/photo.mjs';
import { filling, pictureProps, sizes, type Picture, type Place } from '../../lib/picture';

type Block = (props: any) => React.ReactNode;

/** How wide a photo is, by where it stands: in the text, or by the layout of its row; without a frame it reaches the window's edge */
const PLACES: Record<string, Place> = {
  text: [[[959, 90]], { page: 0.46 }],
  inset: [[[759, 90], [959, 38]], { page: 0.4 }],
  'inset none': [[[759, 90], [959, 38]], { window: 42 }],
  'inset art': [[[759, 90], [959, 44]], { page: 0.46 }], // several drawings stand two by two
  'inset plain': [[[759, 90], [959, 38]], { page: 0.58 }],
  'inset plain none': [[[759, 90], [959, 38]], { window: 57 }],
  'inset plain under': [[[959, 90]], { window: 57 }], // on a tablet it stands under its words
  split: [[[1023, 90]], { page: 0.56 }],
  'split none': [[[1023, 90]], { window: 55 }],
  'split line': [[[639, 100], [1023, 90]], { page: 0.87 }],
  wide: [[], { page: 1 }],
  'wide none': [[[959, 90]], { window: 100 }],
};

type PhotoNode = { url?: string; alt?: string; picture?: Picture };
type Vars = React.CSSProperties & Record<`--${string}`, string | number | undefined>;
const shapeOf = (picture: Picture) => +(picture.w / picture.h).toFixed(4);

/** A photo standing in the text: its width and shape (--w, --r) keep its place until it has loaded */
export const TextPhoto = ({ url, alt, picture }: PhotoNode) => (
  <img
    {...pictureProps(url || '', picture, sizes(PLACES.text))}
    alt={alt || ''}
    loading="lazy"
    className={isDocument(alt, url) && !isScreen(alt) ? 'sheet' : undefined}
    style={picture && ({ '--w': `${picture.w}px`, '--r': shapeOf(picture) } as Vars)}
  />
);
/** A photo in the text, and the line right under it that says what it shows (lib/compose.ts) */
export const CaptionedPhoto: Block = ({ children, caption }) => (
  <figure className="text-photo">
    {children}
    <figcaption>
      <RichText content={caption} />
    </figcaption>
  </figure>
);

/** An arch over a panorama, or over a photo whose subject stands at its top, would cut heads: that photo has the gold line instead */
const archFits = (shape = 1.5, focus = '') => shape < 1.95 && !(parseFloat(focus.trim().split(/\s+/)[1]) < 25);

/* Layouts: split (side by side), wide (photo across the page, text below) and
   inset (a smaller photo beside its text). `ratio` crops the photo to a fixed
   shape, `focus` picks what stays in frame, `zoom` brings it closer. `before` and `after` are words
   around the photo in the page, which compose() gave it to stand together;
   `plain` says that the photo stood by itself in the text, `note` that beside it
   stands its own long caption. Drawings, posters and calligraphy are no photos:
   whole, and without a frame. A drawing of black lines is shown in the site's gold. */
export const MediaText: Block = (props: any) => {
  const layout: string = ['wide', 'inset'].includes(props?.layout) ? props.layout : 'split';
  const sheet = !props?.illustration && isDocument(props?.alt, props?.image);
  const ratio = sheet ? '' : props?.ratio || '';
  const [across, down = 1] = ratio.split('/').map(Number);
  const whole = props?.picture ? shapeOf(props.picture) : undefined;
  const shape = across ? across / down : whole;
  let frame = props?.illustration ? 'art' : sheet ? 'sheet' : props?.frame || 'none';
  if (frame === 'arch') frame = !archFits(shape, props.focus) ? 'gold' : shape && shape < 1 ? 'arch arch--high' : 'arch';
  // a picture of one single line of writing stands over its words (--line)
  const line = frame === 'sheet' && layout === 'split' && !!shape && shape > 3;
  // a drawing of black lines is drawn in gold (--ink)
  const look = frame === 'art' ? `media-row--art${props.picture?.ink ? ' media-row--ink' : ''}` : `frame--${frame}${line ? ' media-row--line' : ''}`;
  const words = textOf([props?.before, props?.children, props?.after]).length;
  const plain = props?.plain ? ` media-row--plain${props.note ? ' media-row--note' : words > 800 ? ' media-row--even' : ''}` : '';
  // all of them come before it, and are not very many
  const last = props?.mediaRight && shape && words <= 800 && !props.caption && !textOf([props.children, props.after]) ? ' media-row--last' : '';
  // on a tablet several lines of them would stand under the photo beside them, not just the last
  const flow = layout === 'inset' && frame !== 'art' && words > 250 + 480 / (shape || 1.5) ? ` media-row--flow${last}` : '';
  const zoom = !sheet && Number(props?.zoom) ? props.zoom : undefined;
  const place = props?.plain ? 'inset plain' : layout;
  const under = flow && !last && !textOf([props.children, props.after]);
  const drawn = sizes(PLACES[`${place} ${line ? 'line' : under ? 'under' : frame}`] || PLACES[place], filling(props?.picture, 1, 1 / (shape || 1), zoom));
  return (
    <div
      className={`media-row media-row--${layout}${plain}${flow}${props?.mediaRight ? ' media-row--right' : ''} ${look}`}
      style={{ '--r': shape, '--w': props?.plain && props.picture ? `${props.picture.w}px` : undefined } as Vars}
    >
      {props?.before?.length > 0 && (
        <div className="media-row-before">
          <RichText content={props.before} />
        </div>
      )}
      {props?.image && (
        <figure className="media-row-media">
          <div className="frame">
            <div className="photo" style={{ '--focus': props?.focus || undefined, '--zoom': zoom, ...(shape && shape > 2 && whole && { '--phone': whole, '--phone-zoom': zoom && ((+zoom * shape) / whole).toFixed(2) }) } as Vars}>
              <img {...pictureProps(props.image, props.picture, drawn)} alt={props?.alt || ''} loading="lazy" />
            </div>
          </div>
          {props?.caption && <figcaption>{props.plain ? <RichText content={props.caption} /> : props.caption}</figcaption>}
        </figure>
      )}
      <div className={`media-row-body${layout === 'wide' && !props?.before?.length ? ` prose--${textOf([props?.children, props?.after]).length < 300 ? 'centre' : 'columns'}` : ''}`}>
        <RichText content={props?.children} />
        {props?.after?.length > 0 && <RichText content={props.after} />}
      </div>
    </div>
  );
};

/** A photo's width in its row: a little less than its share, or rounding could break the row. The photos grow to fill it */
const seatWidth = ({ share, of }: Seat, beside?: string) =>
  `calc((100% - var(--gap) * ${beside ? `1 - ${beside}` : of - 1}) * ${(share * 0.98).toFixed(4)})`;
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

const shapesOf = (photos: PhotoNode[]) => photos.map(({ picture }) => (picture ? shapeOf(picture) : 1.5));
/** Can the first of these bear to be large? */
function leads(photos: PhotoNode[]): boolean {
  const [{ alt, url, picture }] = photos;
  const shapes = shapesOf(photos);
  return shapes[0] > 0.9 && !isDocument(alt, url) && !(picture?.w < 1.1 * WIDTH * arrange(shapes, 'feature').wide[0].part);
}

/** `captions` are the lines right under the gallery (lib/compose.ts): one for each photo, or a few for all */
export const Gallery: Block = ({ children, style: chosen, caption, captions }) => {
  const photos = collectImages(children);
  if (!photos.length) return null;
  const each = captions?.length === photos.length;
  // rows need the shape of every photo. Until it is known (in the editor, before they have loaded), tiles show them whole.
  // Unless someone chose, the first photo is large where it can bear it
  const style = photos.some(({ picture }) => !picture) ? 'grid' : chosen || (!each && leads(photos) ? 'feature' : 'rows');
  // halfway through very many of them another one is large
  const half = style === 'feature' && !each && photos.length > 16 ? Math.floor(photos.length / 2) : photos.length;
  const others = photos.slice(half);
  return (
    <figure className="gallery">
      <PhotoRows photos={photos.slice(0, half)} style={style} captions={each ? captions : undefined} />
      {others.length > 0 && <PhotoRows photos={others} style={leads(others) ? 'feature' : 'rows'} second />}
      {(caption || (captions && !each)) && (
        <figcaption>
          {!each && captions?.map((line: any, i: number) => <p key={i}><RichText content={line} /></p>)}
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

function PhotoRows({ photos, style, captions, second }: { photos: PhotoNode[]; style: string; captions?: any[]; second?: boolean }) {
  const shapes = shapesOf(photos);
  const { wide, phone, feature } = arrange(shapes, style);
  if (captions) phone.fill({ share: 1, of: 1, part: 1 }); // words of its own need a photo as wide as a phone
  const drawn = photos.map(({ url, alt, picture }, i) => {
    const place = { '--r': shapes[i], '--wide': seatWidth(wide[i], i ? '' : feature?.width), '--phone': seatWidth(phone[i]) } as Vars;
    const img = (
      <img
        {...pictureProps(url, picture, sizes([[[666, 90 * phone[i].part]], { page: wide[i].part }]))}
        alt={alt}
        loading="lazy"
        style={captions ? undefined : place}
        key={i}
      />
    );
    if (!captions) return img;
    return (
      <figure style={place} key={i}>
        {img}
        <figcaption>
          <RichText content={captions[i]} />
        </figcaption>
      </figure>
    );
  });
  const beside = feature ? feature.beside + 1 : 1;
  return (
    <div
      className={`img-gallery img-gallery--${style}${second ? ' img-gallery--second' : ''}`}
      style={{ '--all': shapes.reduce((a, b) => a + b), '--tile': style === 'grid' ? middle(shapes) : undefined } as Vars}
    >
      {drawn[0]}
      {feature && (
        <div className="img-gallery-beside" style={{ '--wide': feature.width } as Vars}>
          {drawn.slice(1, beside)}
        </div>
      )}
      {drawn.slice(beside)}
    </div>
  );
}

/** Every image node inside a rich-text subtree, in document order. */
function collectImages(node: any, out: PhotoNode[] = []): PhotoNode[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => collectImages(n, out));
    return out;
  }
  if (node.type === 'img' && node.url) out.push({ url: node.url, alt: node.alt || '', picture: node.picture });
  if (node.children) collectImages(node.children, out);
  return out;
}

/** How wide a slide is: they are all as high as a part of the page's width, on a phone, up to 959px and beyond, and as wide as their
 *  shape asks for, up to the whole of it (styles/looks/pieces.css) */
const HIGH = { photos: [0.574, 1 / 3, 1 / 3], quotes: [0.82, 1 / 2, 1 / 3] };
function slideOf(picture: Picture | undefined, high: number[]): string {
  const [phone, tablet, wide] = high.map((part) => Math.min(1, filling(picture, 0, part)));
  return sizes([[[719, 90 * phone], [959, 90 * tablet]], { page: wide }]);
}

/** Where each slide begins, counted from the first, and how much of the track lies before that */
function measure(track: HTMLElement) {
  const slides = Array.from(track.children) as HTMLElement[];
  const lefts = slides.map((s) => s.offsetLeft - slides[0].offsetLeft);
  const rights = slides.map((s, i) => lefts[i] + s.offsetWidth);
  return { lefts, rights, before: parseFloat(getComputedStyle(track).paddingLeft), room: track.scrollWidth - track.clientWidth };
}

/**
 * Photos to page through. The track scrolls by itself, by touch, wheel or key, and without JavaScript. The bar under
 * it goes on by as many slides as are in view and says which ones they are; there is none where all of them fit.
 */
function CarouselBlock({ slides, variant }: { slides: PhotoNode[]; variant?: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  // the slides in view, the last one that can stand first, and whether there is anything to page to
  const [view, setView] = useState({ first: 0, last: 0, end: slides.length - 1, fits: false });
  const { first, last, end, fits } = view;

  const sync = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const { lefts, rights, before, room } = measure(track);
    const firstAt = (scrolled: number) => {
      const i = lefts.findIndex((left) => left >= scrolled - before - 2);
      return i < 0 ? lefts.length - 1 : i;
    };
    const now = firstAt(track.scrollLeft);
    const inView = rights.filter((right) => right <= track.scrollLeft - before + track.clientWidth + 2).length - 1;
    const next = { first: now, last: Math.max(now, inView), end: firstAt(room), fits: room <= 2 };
    setView((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const resized = new ResizeObserver(sync); // also when a photo has loaded and shows its shape
    [track, ...Array.from(track.children)].forEach((el) => resized.observe(el));
    track.addEventListener('scroll', sync, { passive: true });
    return () => {
      resized.disconnect();
      track.removeEventListener('scroll', sync);
    };
  }, [sync, slides.length]);

  const goTo = (i: number, behavior: ScrollBehavior = 'smooth') => {
    const track = trackRef.current;
    if (!track) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: measure(track).lefts[Math.max(0, Math.min(i, end))], behavior: calm ? 'auto' : behavior });
  };
  const back = () => goTo(first - (last - first + 1));
  const on = () => goTo(last + 1);
  const shown = first === last ? `${first + 1}` : `${first + 1}–${last + 1}`;

  return (
    <div className={`carousel${variant === 'quotes' ? ' carousel--quotes' : ''}`} role="group" aria-label="Photos to page through">
      <div
        className="carousel-track"
        ref={trackRef}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          if (e.key === 'ArrowRight') on();
          else back();
        }}
      >
        {slides.map(({ url, alt, picture }, i) => (
          <figure className="carousel-slide" key={i}>
            <img {...pictureProps(url || '', picture, slideOf(picture, variant === 'quotes' ? HIGH.quotes : HIGH.photos))} alt={alt || ''} loading="lazy" decoding="async" />
            {/* the same words as the photo's description; those of a card stand on the card */}
            {alt && variant !== 'quotes' && <figcaption aria-hidden="true">{alt}</figcaption>}
          </figure>
        ))}
      </div>
      {!fits && (
        <div className="carousel-bar">
          <p className="carousel-count" aria-live="polite">
            {`${shown} `}<span>{`/ ${slides.length}`}</span>
          </p>
          <input type="range" min={0} max={end} value={Math.min(first, end)} onChange={(e) => goTo(+e.target.value, 'auto')} aria-label="Photo" aria-valuetext={`${shown} / ${slides.length}`} />
          <button type="button" aria-label="Previous" aria-disabled={first === 0} onClick={back}>
            <Arrow back />
          </button>
          <button type="button" aria-label="Next" aria-disabled={last === slides.length - 1} onClick={on}>
            <Arrow />
          </button>
        </div>
      )}
    </div>
  );
}

export const Carousel: Block = (props: any) => {
  const slides = collectImages(props?.children);
  if (!slides.length) return null;
  return <CarouselBlock slides={slides} variant={props?.variant} />;
};
