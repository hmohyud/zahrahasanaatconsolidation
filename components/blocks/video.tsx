/** Videos behind their covers, other sites in a frame, and the application portal (styles/looks/pieces.css) */
import React, { useEffect, useRef, useState } from 'react';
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
 * A video behind its cover. Nothing is asked of the place it is kept until the cover is pressed; then the
 * player, given as `children`, takes the cover's place. Without JavaScript the cover is a link to `page`.
 */
function Film({ page, title, poster, picture, children, ...frame }: { page: string; title: string; poster?: string; picture?: Picture; children: React.ReactNode; [prop: string]: any }) {
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  useEffect(() => {
    const el = playing && player.current?.querySelector<HTMLElement>('iframe, video');
    if (!el) return;
    el.focus();
    if (el instanceof HTMLVideoElement) el.play().catch(() => {}); // where that is not allowed, its own button starts it
  }, [playing]);
  const play = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setPlaying(true);
  };
  const about = title || frame.caption || textOf(frame.captions);
  // a title stands on a drawn cover, if it is short; on a photo or longer, under it, unless a caption is there
  const onCover = !poster && title.length <= 40;

  return (
    <Framed {...frame} caption={frame.caption || (!onCover && !frame.captions?.length && title) || undefined}>
      {playing ? (
        <div className="video-player" ref={player}>
          {children}
        </div>
      ) : (
        <a
          className={`video-cover video-cover--${poster ? 'photo' : COVERS[turnOf(page) % COVERS.length]}`}
          href={page}
          target="_blank"
          rel="noopener noreferrer"
          role={ready ? 'button' : undefined}
          aria-label={about ? `Play video: ${about}` : 'Play video'}
          onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey) && play(e)}
          onKeyDown={(e) => e.key === ' ' && play(e)}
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
      )}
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
  return (
    <Film {...rest} title={named(title)} page={`https://www.youtube.com/watch?v=${video}`}>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&playsinline=1&rel=0`}
        title={named(title) || rest.caption || textOf(rest.captions) || 'Video'}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </Film>
  );
};

export const VideoFile: Block = ({ src, ...rest }: any) =>
  src ? (
    <Film {...rest} title="" page={asset(src)!}>
      <video src={asset(src)} poster={asset(rest.poster)} controls playsInline />
    </Film>
  ) : null;

/** The form of another site of the charity. Its page has no ground of its own: it stands on this one */
export const PortalEmbed: Block = ({ url, title, minHeight }: any) => <Portal url={url} title={title || 'Application portal'} minHeight={minHeight} />;
function Portal({ url, title, minHeight }: { url?: string; title: string; minHeight?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  // it may have opened before this script ran: then its page can no longer be looked into
  useEffect(() => setOpen(frame.current?.contentDocument === null), []);
  // when somebody goes into the form, this window loses the focus to it
  useEffect(() => {
    const look = () => setTimeout(() => { if (frame.current && document.activeElement === frame.current) setUsed(true); });
    look();
    window.addEventListener('blur', look);
    return () => window.removeEventListener('blur', look);
  }, []);
  if (!url) return null;
  const height = Number(minHeight) > 0 ? Number(minHeight) : undefined;
  return (
    <section className={used && !height ? 'portal portal--used' : 'portal'} aria-label={title}>
      <div className="portal-head">
        <p className="portal-title">{title}</p>
        <a className="portal-link" href={link(url)} target="_blank" rel="noopener noreferrer">
          Open in a new tab
        </a>
      </div>
      <div className="portal-frame">
        {!open && <p className="portal-wait">Opening the form&hellip;</p>}
        <iframe ref={frame} src={link(url)} title={title} style={height ? { height } : undefined} loading="lazy" onLoad={() => setOpen(true)} />
      </div>
    </section>
  );
}
