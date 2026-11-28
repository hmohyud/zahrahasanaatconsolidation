/**
 * URL rules for everything an editor can type or paste.
 *
 * Content is never trusted: the editor checks it before saving, and the publish
 * step checks it again before anything is written to the website. A value that
 * fails here never reaches a page.
 *
 *   link    where a link or button goes   https, http, mailto, tel, or a page on this site
 *   image   a picture                     a file under assets/, or https
 *   video   a video file                  a file under assets/, or https
 *   iframe  another site shown in a frame https, and only the hosts listed below
 */

import { BAD_URL_CHARS } from './chars.mjs';

/** Sites that may be shown inside a frame on a page. Add a host here to allow it. */
export const IFRAME_HOSTS = [
  'www.youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'docs.google.com',
  'apply.zahrahasanaat.org',
  'contribute.zahrahasanaat.org',
];

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
const VIDEO_EXT = /\.(mp4|webm)$/i;

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/;

const RULES = {
  link: { schemes: ['https', 'http', 'mailto', 'tel'] },
  image: { schemes: ['https'] },
  video: { schemes: ['https'] },
  iframe: { schemes: ['https'] },
  hekimage: { schemes: ['https'] }, // a picture on a Humrahe Khair page: a file under images/, or https
};

/**
 * Returns null when `value` is an acceptable URL of the given kind, otherwise a
 * short sentence saying what is wrong with it.
 */
export function urlProblem(value, kind) {
  const rule = RULES[kind];
  if (!rule) return 'unknown kind of link';
  if (typeof value !== 'string') return 'must be text';
  if (value === '') return 'is empty';
  if (value.length > 2000) return 'is too long';
  if (value !== value.trim()) return 'has spaces at the start or end';
  if (BAD_URL_CHARS.test(value)) return 'contains characters that are not allowed in a link';
  if (value.startsWith('//')) return 'must start with https://';

  const scheme = SCHEME.exec(value);
  if (scheme) {
    const s = scheme[1].toLowerCase();
    if (!rule.schemes.includes(s)) {
      return kind === 'link'
        ? 'must be an https link, an email (mailto:), a phone number (tel:) or a page on this site'
        : 'must be an https link';
    }
    if (s === 'mailto') {
      return /^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+(\?[^\s]*)?$/i.test(value) ? null : 'is not a valid email link';
    }
    if (s === 'tel') {
      return /^tel:\+?[0-9][0-9 ().\-]{3,30}$/i.test(value) ? null : 'is not a valid phone link';
    }
    let u;
    try {
      u = new URL(value);
    } catch {
      return 'is not a valid link';
    }
    if (u.protocol !== `${s}:`) return 'is not a valid link';
    if (u.username || u.password) return 'must not contain a user name or password';
    if (!/^[a-z0-9.\-]+\.[a-z]{2,}$/i.test(u.hostname)) return 'does not have a valid site name';
    if (kind === 'iframe' && !IFRAME_HOSTS.includes(u.hostname.toLowerCase())) {
      return `can only show these sites in a frame: ${IFRAME_HOSTS.join(', ')}`;
    }
    return null;
  }

  // no scheme: a path on this site
  if (kind === 'iframe') return 'must be a full https link';
  if (value.split(/[/?#]/).includes('..')) return 'must not contain ".."';
  if (kind === 'link') {
    return /^[A-Za-z0-9\-._~!$&'()*+,;=@%/?# ]+$/.test(value) ? null : 'contains characters that are not allowed in a link';
  }
  if (kind === 'hekimage') {
    if (!/^images\/[A-Za-z0-9._~()+,@% /-]+$/.test(value)) return 'must be an uploaded image or an https link';
    return IMAGE_EXT.test(value) ? null : 'must be a JPG, PNG, WebP, GIF or AVIF image';
  }
  if (!/^\/?assets\/[A-Za-z0-9\-._~!$&'()+,;=@% /]+$/.test(value)) {
    return kind === 'image' ? 'must be an uploaded image or an https link' : 'must be an uploaded video or an https link';
  }
  if (kind === 'image' && !IMAGE_EXT.test(value)) return 'must be a JPG, PNG, WebP, GIF or AVIF image';
  if (kind === 'video' && !VIDEO_EXT.test(value)) return 'must be an MP4 or WebM video';
  return null;
}

export const isSafeUrl = (value, kind) => urlProblem(value, kind) === null;
