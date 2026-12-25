/**
 * URL rules for everything an editor can type or paste.
 *
 * Content is never trusted: the editor checks it before saving, and the publish
 * step checks it again before anything is written to the website. A value that
 * fails here never reaches a page.
 *
 *   link      where a link or button goes     https, one email address (mailto:), a phone number (tel:), or a page on this site
 *   image     a picture                       a file of this site, under assets/
 *   video     a video file                    a file of this site, under assets/
 *   iframe    another site shown in a frame   one YouTube video, or the charity's own apply and contribute sites
 *   hekimage  a picture on a Humrahe Khair page   a file of that site, under images/
 *
 * Pictures and videos must come from the site itself. A file kept on another
 * site can be swapped after the page has been published, and nothing would
 * record the swap or tell anyone; an uploaded picture is named after a
 * fingerprint of its contents, so what was published is what stays.
 *
 * A link must lead where it seems to lead, since a visitor who follows one
 * may be about to give money: no name that imitates another one, no user name
 * before the site's name, nothing in an email that its writer may not see, and
 * no program to download.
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
// published, so none of those forms is accepted: no "?list=", "?listType=" or
// "?playlist=", and neither of the two names YouTube uses in place of a video.
const YOUTUBE_VIDEO = /^https:[/][/]www[.]youtube(-nocookie)?[.]com[/]embed[/]([A-Za-z0-9_-]{11})$/;
const NOT_ONE_VIDEO = ['videoseries', 'live_stream'];
// What YouTube itself hands out for one video: in the browser's bar, under "Share", for a short, a live video and an embedded one
const YOUTUBE_PAGE = /^(?:https?:[/][/])?(?:(?:www|m)[.])?(?:youtube[.]com[/](?:watch[?](?:[^#]*&)?v=|shorts[/]|live[/]|embed[/])|youtu[.]be[/])([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/;
// Any page of the charity's own application and contribution sites.
const OWN_SITE = /^https:[/][/](apply|contribute)[.]zahrahasanaat[.]org([/][A-Za-z0-9._~%!$&*+,;=:@/?#-]*)?$/;
const FRAME_RULE = 'must be one YouTube video, or our apply or contribute site';

function frameAllowed(value, host) {
  if (!IFRAME_HOSTS.includes(host)) return false;
  const video = YOUTUBE_VIDEO.exec(value);
  if (video) return !NOT_ONE_VIDEO.includes(video[2]);
  return OWN_SITE.test(value);
}

/** The address a frame needs, for a video whose address was copied from YouTube. Any other stays as it is */
export function frameAddress(value) {
  const video = YOUTUBE_PAGE.exec(value);
  return video ? `https://www.youtube.com/embed/${video[1]}` : value;
}

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
const VIDEO_EXT = /\.(mp4|webm)$/i;

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/;

/** What is wrong with the name of a website, as it stands in a link or behind the @ of an email address; null when nothing is. */
function nameProblem(name) {
  const plain = name.toLowerCase();
  // Letters of other alphabets can look exactly like a to z. (A name that starts with "xn--" is one with such letters, written out.)
  if (/[^ -~]/.test(plain) || /(^|[.])xn--/.test(plain)) return "has an unusual letter in the site's name";
  if (!/^([a-z0-9-]+[.])+[a-z]{2,}$/.test(plain)) return 'does not have a valid site name';
  if (plain.replace(/[.-]/g, '').includes('zahrahasanaat') && !/(^|[.])zahrahasanaat[.]org$/.test(plain)) return 'only looks like our own address';
  return null;
}

/** What is wrong with an email address, or null. */
export function emailProblem(address) {
  const [, name] = /^[a-z0-9._+-]+@([^@]+)$/i.exec(address) || [];
  return name ? nameProblem(name) : 'is not one plain email address';
}

// files that are a program, or can start one, on a visitor's computer or phone
const PROGRAM = /[.](apk|appinstaller|appx|bat|cmd|cpl|deb|dmg|exe|hta|iso|jar|jse?|lnk|mobileconfig|msix?|pif|pkg|ps1|reg|rpm|scr|vb[es]|wsf|xapk)[. ]*(?=$|[/?#&;,])/i;
/** The kind of program that an address on some site leads to (".exe"), or ''. */
function programIn(address) {
  const found = PROGRAM.exec(address.replace(/%([0-9a-f]{2})/gi, (_, code) => String.fromCharCode(parseInt(code, 16))));
  return found ? `.${found[1].toLowerCase()}` : '';
}
const isProgram = (ending) => `leads to a program (${ending})`;

// A file of the site itself. Its name may not hold a quote, a round bracket, a
// semicolon or a space (a backslash is refused for every kind of address):
// those are the characters that could end the CSS url("...") or the attribute
// an address is written into. No file on either site has such a name.
const SITE_FILE = /^[/]?assets[/][A-Za-z0-9._~!$&+,=@%/-]+$/;
const HEK_FILE = /^images[/][A-Za-z0-9._~+,@%/-]+$/;
const BAD_FILE_NAME = 'has a space, bracket or quote in its file name';
// What a link without a scheme can lead to: a page of the site, a place on one, or a file
const SITE_LINK = /^([/]|#[^/]+|[/]?([\w-]+[/])*[\w-]+[.]html([?][^#]*)?(#.*)?|[/]?(assets|images)[/].+)$/i;

const RULES = {
  link: { schemes: ['https', 'mailto', 'tel'] },
  image: { schemes: [], own: 'must be a picture uploaded to this site' },
  video: { schemes: [], own: 'must be a video file of this site' },
  iframe: { schemes: ['https'] },
  hekimage: { schemes: [], own: 'must be a picture uploaded to this site' }, // a picture on a Humrahe Khair page
};

/**
 * Returns null when `value` is an acceptable URL of the given kind, otherwise
 * what is wrong with it in a few words (cms/shared/why.mjs explains them).
 */
export function urlProblem(value, kind) {
  const rule = Object.prototype.hasOwnProperty.call(RULES, kind) ? RULES[kind] : null;
  if (!rule) return 'unknown kind of link';
  if (typeof value !== 'string') return 'must be text';
  if (value === '') return 'is empty';
  if (value.length > 2000) return 'is too long';
  if (value !== value.trim()) return 'has spaces at the start or end';
  if (BAD_URL_CHARS.test(value)) return 'has characters that a link cannot have';
  if (value.startsWith('//')) return kind === 'link' || kind === 'iframe' ? 'must start with https://' : rule.own;

  const scheme = SCHEME.exec(value);
  if (scheme) {
    const s = scheme[1].toLowerCase();
    if (!rule.schemes.includes(s)) {
      if (kind === 'link' && s === 'http') return 'must start with https://, not http://';
      if (kind === 'link') return 'must start with https://, mailto: or tel:';
      if (kind === 'iframe') return 'must start with https://';
      // a picture or video: nothing from another site, except the two files listed at the top
      return Object.prototype.hasOwnProperty.call(KEPT_OFF_SITE, kind) && KEPT_OFF_SITE[kind].includes(value) ? null : rule.own;
    }
    if (s === 'mailto') {
      const [, address, options] = /^mailto:([^?]*)[?]?(.*)$/i.exec(value);
      // (a line break in the subject could begin another line of the email's head, such as "Bcc:")
      const hidden = options && options.split('&').some((option) => !/^(body=|subject=(?!.*%0[ad]))/i.test(option));
      return emailProblem(address) || (hidden ? "may only fill in an email's subject and text" : null);
    }
    if (s === 'tel') {
      return /^tel:\+?[0-9][0-9 ().\-]{3,30}$/i.test(value) ? null : 'is not a valid phone link';
    }
    // the site's name is read as it was typed: a browser's own reading writes the letters of other alphabets out as plain ones
    const [, name, address] = /^https:[/][/]([^/?#]+)(.*)$/i.exec(value) || [];
    if (!name) return "must start with https:// and the site's name";
    if (name.includes('@')) return "must not have an @ before the site's name";
    if (nameProblem(name)) return nameProblem(name);
    if (kind === 'iframe') return frameAllowed(value, name.toLowerCase()) ? null : FRAME_RULE;
    return programIn(address) ? isProgram(programIn(address)) : null;
  }

  // no scheme: a path on this site
  if (kind === 'iframe') return 'must start with https://';
  // (a browser reads "%2e" as a full stop, so "%2e%2e" leads out of a folder just as ".." does)
  if (value.replace(/%2e/gi, '.').split(/[/?#]/).includes('..')) return 'must not contain ".."';
  if (kind === 'link') {
    if (!/^[A-Za-z0-9\-._~!$&'()*+,;=@%/?# ]+$/.test(value)) return 'has characters that a link cannot have';
    // to a browser, what follows "//" can be another site
    if (value.split(/[?#]/)[0].includes('//')) return 'must not contain "//"';
    if (programIn(value)) return isProgram(programIn(value));
    return SITE_LINK.test(value) ? null : 'leads to no page of this website';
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
