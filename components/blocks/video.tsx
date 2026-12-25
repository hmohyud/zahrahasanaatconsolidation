/** Videos behind their covers, other sites in a frame, and the application portal (styles/looks/pieces.css) */
import React from 'react';
import RichText from '../RichText';
import { textOf } from '../../lib/compose';
import { turnOf } from '../../lib/ornament';
import { filling, pictureProps, sizes, type Picture } from '../../lib/picture';
import { asset, link } from '../../lib/url';
import { youtubeId } from '../../lib/video';

type Block = (props: any) => React.ReactNode;

/** The covers drawn for videos without a picture; they take turns */
const COVERS = ['lotus', 'binding', 'petals'];

/** A title such as "Video" or "Embedded content" says nothing, and is left out */
const named = (title?: string): string => (/^((embedded|youtube) )?(content|video|film)?( player)?$/i.test((title || '').trim()) ? '' : title!);

/** `aspect` is the height as a percentage of the width; `captions` are lines the text had under it (lib/compose.ts) */
function Framed({ aspect, caption, captions, children }: { aspect?: number; caption?: string; captions?: any[]; children: React.ReactNode }) {
  return (
    <figure className="video" style={Number(aspect) > 0 ? ({ '--shape': `100 / ${Number(aspect)}` } as React.CSSProperties) : undefined}>
      <div className="video-frame">{children}</div>
      {captions?.map((line, i) => (
        <figcaption key={i}>
          <RichText content={line} />
        </figcaption>
      ))}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/**
 * A video behind its cover. Nothing is asked of the place it is kept until the cover is pressed; then its player takes
 * the cover's place (data-moves: public/site.js). Without JavaScript the cover is a link to `page`.
 */
function Film({ page, title, poster, picture, ...frame }: { page: string; title: string; poster?: string; picture?: Picture; [prop: string]: any }) {
  const about = title || frame.caption || textOf(frame.captions);
  // a title stands on a drawn cover, if it is short; on a photo or longer, under it, unless a caption is there
  const onCover = !poster && title.length <= 40;

  return (
    <Framed {...frame} caption={frame.caption || (!onCover && !frame.captions?.length && title) || undefined}>
      <a
        className={`video-cover video-cover--${poster ? 'photo' : COVERS[turnOf(page) % COVERS.length]}`}
        href={page}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={about ? `Play video: ${about}` : 'Play video'}
        data-moves="film"
      >
        {poster && <img {...pictureProps(poster, picture, sizes([[], { page: 1 }], filling(picture, 1, 9 / 16)))} alt="" loading="lazy" />}
        <svg className="video-play" viewBox="-60 -60 120 120" aria-hidden="true">
          <circle className="video-play-ring" r="58.5" />
          <circle className="video-play-beads" r="51.5" />
          <circle className="video-play-face" r="44" />
          <path d="M-11-18.5 21 0-11 18.5Z" />
        </svg>
        {title && onCover && <span className="video-title">{title}</span>}
      </a>
    </Framed>
  );
}

export const Embed: Block = ({ url, title, ...rest }: any) => {
  if (!url) return null;
  const video = youtubeId(url);
  if (!video)
    return (
      <Framed {...rest}>
        <iframe src={link(url)} title={named(title) || 'Embedded content'} loading="lazy" allowFullScreen />
      </Framed>
    );
  return <Film {...rest} title={named(title)} page={`https://www.youtube.com/watch?v=${video}`} />;
};

export const VideoFile: Block = ({ src, ...rest }: any) => (src ? <Film {...rest} title="" page={asset(src)!} /> : null);

/** The form of another site of the charity. Its page has no ground of its own: it stands on this one */
export const PortalEmbed: Block = ({ url, title: given, minHeight }: any) => {
  if (!url) return null;
  const title = given || 'Application portal';
  return (
    <section className="portal" aria-label={title}>
      <div className="portal-head">
        <p className="portal-title">{title}</p>
        <a className="portal-link" href={link(url)} target="_blank" rel="noopener noreferrer">
          Open in a new tab
        </a>
      </div>
      <div className="portal-frame">
        <p className="portal-wait">Opening the form&hellip;</p>
        <iframe src={link(url)} title={title} style={Number(minHeight) > 0 ? { height: Number(minHeight) } : undefined} loading="lazy" data-moves="form" />
      </div>
    </section>
  );
};
