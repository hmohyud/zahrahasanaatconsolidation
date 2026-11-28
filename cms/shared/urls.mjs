/**
 * URL rules for everything an editor can type or paste.
 *
 * Content is never trusted: the editor checks it before saving, and the publish
 * step checks it again before anything is written to the website. A value that
 * fails here never reaches a page.
 *
 *   link      where a link or button goes     https, http, mailto, tel, or a page on this site
 *   image     a picture                       a file of this site, under assets/
 *   video     a video file                    a file of this site, under assets/
 *   iframe    another site shown in a frame   one YouTube video, or the charity's own apply and contribute sites
 *   hekimage  a picture on a Humrahe Khair page   a file of that site, under images/
 *
 * Pictures and videos must come from the site itself. A file kept on another
 * site can be swapped after an owner has approved the page, and nothing would
 * record the swap; an uploaded picture is named after a fingerprint of its
 * contents, so what was approved is what stays on the website.
 */

import { BAD_URL_CHARS } from './chars.mjs';

/**
 * The only two files on another site that a page may use. The Mazaar page
 * (content/pages/mazaar-mausoleum.mdx) showed them before this rule existed.
 * Do not add to this list: copy the file into the site instead.
 */
export const KEPT_OFF_SITE = {
  image: ['https://www.mazaar-e-qutbi.org/wp-content/uploads/2022/10/Raudat-un-Noor-Dawn.jpg'],
  video: ['https://www.mazaar-e-qutbi.org/wp-content/uploads/2022/10/Sequence-01_1.mp4'],
};

/** The only sites that may be shown inside a frame. Each also has an exact shape, below. */
export const IFRAME_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'apply.zahrahasanaat.org', 'contribute.zahrahasanaat.org'];

// One YouTube video and nothing after it. A playlist, a channel's live stream
// or a list of videos can be changed by whoever owns it after a page has been
// approved, so none of those forms is accepted: no "?list=", "?listType=" or
// "?playlist=", and neither of the two names YouTube uses in place of a video.
const YOUTUBE_VIDEO = /^https:[/][/]www[.]youtube(-nocookie)?[.]com[/]embed[/]([A-Za-z0-9_-]{11})$/;
const NOT_ONE_VIDEO = ['videoseries', 'live_stream'];
// Any page of the charity's own application and contribution sites.
const OWN_SITE = /^https:[/][/](apply|contribute)[.]zahrahasanaat[.]org([/][A-Za-z0-9._~%!$&*+,;=:@/?#-]*)?$/;
const FRAME_RULE =
  "can only be one YouTube video (https://www.youtube.com/embed/ followed by the video's 11-character code, with nothing after it) or a page on apply.zahrahasanaat.org or contribute.zahrahasanaat.org";

function frameAllowed(value, host) {
  if (!IFRAME_HOSTS.includes(host)) return false;
  const video = YOUTUBE_VIDEO.exec(value);
  if (video) return !NOT_ONE_VIDEO.includes(video[2]);
  return OWN_SITE.test(value);
}

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
const VIDEO_EXT = /\.(mp4|webm)$/i;

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/;

// A file of the site itself. Its name may not hold a quote, a round bracket, a
// semicolon or a space (a backslash is refused for every kind of address):
// those are the characters that could end the CSS url("...") or the attribute
// an address is written into. No file on either site has such a name.
const SITE_FILE = /^[/]?assets[/][A-Za-z0-9._~!$&+,=@%/-]+$/;
const HEK_FILE = /^images[/][A-Za-z0-9._~+,@%/-]+$/;
const BAD_FILE_NAME = 'is a file whose name has a space, a bracket, a quote or another character that is not allowed; rename the file';

const RULES = {
  link: { schemes: ['https', 'http', 'mailto', 'tel'] },
  image: { schemes: [], own: 'must be a picture uploaded to this site; pictures kept on other sites are not accepted' },
  video: { schemes: [], own: 'must be a video file of this site, such as assets/video/name.mp4; videos kept on other sites are not accepted' },
  iframe: { schemes: ['https'] },
  hekimage: { schemes: [], own: 'must be a picture uploaded to this site; pictures kept on other sites are not accepted' }, // a picture on a Humrahe Khair page
};

/**
 * Returns null when `value` is an acceptable URL of the given kind, otherwise a
 * short sentence saying what is wrong with it.
 */
export function urlProblem(value, kind) {
  const rule = Object.prototype.hasOwnProperty.call(RULES, kind) ? RULES[kind] : null;
  if (!rule) return 'unknown kind of link';
  if (typeof value !== 'string') return 'must be text';
  if (value === '') return 'is empty';
  if (value.length > 2000) return 'is too long';
  if (value !== value.trim()) return 'has spaces at the start or end';
  if (BAD_URL_CHARS.test(value)) return 'contains characters that are not allowed in a link';
  if (value.startsWith('//')) return kind === 'link' || kind === 'iframe' ? 'must start with https://' : rule.own;

  const scheme = SCHEME.exec(value);
  if (scheme) {
    const s = scheme[1].toLowerCase();
    if (!rule.schemes.includes(s)) {
      if (kind === 'link') return 'must be an https link, an email (mailto:), a phone number (tel:) or a page on this site';
      if (kind === 'iframe') return 'must be an https link';
      // a picture or video: nothing from another site, except the two files listed at the top
      return Object.prototype.hasOwnProperty.call(KEPT_OFF_SITE, kind) && KEPT_OFF_SITE[kind].includes(value) ? null : rule.own;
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
    if (kind === 'iframe' && !frameAllowed(value, u.hostname.toLowerCase())) return FRAME_RULE;
    return null;
  }

  // no scheme: a path on this site
  if (kind === 'iframe') return 'must be a full https link';
  // (a browser reads "%2e" as a full stop, so "%2e%2e" leads out of a folder just as ".." does)
  if (value.replace(/%2e/gi, '.').split(/[/?#]/).includes('..')) return 'must not contain ".."';
  if (kind === 'link') {
    return /^[A-Za-z0-9\-._~!$&'()*+,;=@%/?# ]+$/.test(value) ? null : 'contains characters that are not allowed in a link';
  }
  if (kind === 'hekimage') {
    if (value.includes('..')) return 'must not contain ".."'; // the page frame (cms/hek/frame.js) refuses these too
    if (!HEK_FILE.test(value)) return value.startsWith('images/') ? BAD_FILE_NAME : rule.own;
    return IMAGE_EXT.test(value) ? null : 'must be a JPG, PNG, WebP, GIF or AVIF image';
  }
  if (!SITE_FILE.test(value)) return /^[/]?assets[/]/.test(value) ? BAD_FILE_NAME : rule.own;
  if (kind === 'image' && !IMAGE_EXT.test(value)) return 'must be a JPG, PNG, WebP, GIF or AVIF image';
  if (kind === 'video' && !VIDEO_EXT.test(value)) return 'must be an MP4 or WebM video';
  return null;
}

export const isSafeUrl = (value, kind) => urlProblem(value, kind) === null;
