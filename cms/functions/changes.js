/**
 * What is new in a page, for the email that tells everyone about a change:
 * links to other websites and addresses of them in the text, other websites
 * shown inside the page, email addresses, addresses for payments, long numbers
 * and pictures. These are the usual ways to mislead a visitor, not all of
 * them: so the email never says that there is nothing (mail.js).
 *
 * What it reads was written by whoever published, and may be made to hide
 * something from this email or to keep it from being written. So it looks at
 * every piece of text in the page, wherever that stands, and never calls
 * itself (a page can be nested without end). And an email people trust must
 * not hand anyone a link: nothing listed here can be clicked, and a long
 * number is counted, not repeated.
 */

const HOME = 'https://www.zahrahasanaat.org/';
const OWN = /(^|[.])zahrahasanaat[.]org$/; // the charity's own websites are not "other websites"
/** The fields that show something in the page: a frame, a picture, a film (a test holds them to the schema's). */
export const SHOWN = ['url', 'src', 'image', 'heroImage', 'poster', 'video', 'videoPhone', 'videoPoster'];
const LONGEST = 2000; // no address on the website may be longer (cms/shared/urls.mjs), and its start says where it leads
const LISTED = 20;
const FILE = /^[/]?(?:assets|images)[/]\S+$/; // one of the website's own files
const PICTURE = /[.](?:jpe?g|png|webp|gif|avif|svg)$/i;
/** Dates, times and years: "12/01/2026", "10:30", "2025-26". A row of nothing else is no phone or account number. */
const DATES = /(?<!\p{Nd})(?:[0-3]?[0-9][/.-][01]?[0-9][/.-]20[0-9]{2}|[0-2]?[0-9]:[0-5][0-9]|(?:13|14|19|20)[0-9]{2}(?:[-–][0-9]{2})?)(?!\p{Nd})/gu;

/** Where an address leads, as a browser reads it, if that is another website; else null. */
function elsewhere(text) {
  try {
    const u = new URL(text.slice(0, LONGEST), HOME);
    return /^https?:$/.test(u.protocol) && !OWN.test(u.hostname) ? { host: u.host, address: (u.host + u.pathname + u.search + u.hash).replace(/[/]$/, '') } : null;
  } catch {
    return null;
  }
}

/** The name of a mail address's website with foreign letters spelled out ("xn--…"): some look exactly like ours. */
function spelledOut(host) {
  try {
    return new URL(`https://${host}`).hostname;
  } catch {
    return host;
  }
}

/**
 * The website a word names without "https://": "evil.example/pay", or
 * "evil.example". Without a page behind it, it must not be a file's name, a
 * sentence that ended without a space ("school.The") or a degree ("B.Com").
 */
function siteIn(word) {
  const [, site, ending, rest] = /(?<![\p{L}\p{N}@._/-])((?:[\p{L}\p{N}-]{1,63}[.])+(\p{L}{2,24}))(?![\p{L}\p{N}@.-])(.*)$/su.exec(word) || [];
  if (!site || /^(?:html?|pdf|jpe?g|png|webp|gif|avif|svg|mp4|webm|docx?|xlsx?|pptx?|csv|txt)$/i.test(ending)) return null;
  const isSure = rest.startsWith('/') || /^www[.]/i.test(site);
  const mayBe = /[^.]{3,}[.]/.test(site) && (ending === ending.toLowerCase() || ending === ending.toUpperCase() || /^(?:com|org|net|info)$/i.test(ending));
  return isSure || mayBe ? elsewhere(`https://${site}${rest}`) : null;
}

/** A word without what ends the sentence it is in. (As a pattern, this takes minutes on a long row of dots.) */
function bare(word) {
  let end = word.length;
  while (end && '.:!?'.includes(word[end - 1])) end--;
  return word.slice(0, end);
}

/** Whether a field holds words, and not an address: in a Zahra Hasanaat page, in a Humrahe Khair one, and as piecesOf() calls a whole line. */
const isWords = (field) => ['text', 'v', 'line'].includes(field);

/**
 * Every piece of text in a page, with the field it is in and the one around
 * that. Then every line in one, whatever is bold or a link in it: a number may
 * be divided between such pieces.
 */
function* piecesOf(page) {
  const lines = [];
  const rest = [['', '', page, null]];
  while (rest.length) {
    const [around, field, value, line] = rest.pop();
    if (typeof value === 'string') {
      if (line && isWords(field)) line.push(value);
      yield { around, field, value };
    } else if (Array.isArray(value)) {
      const within = line || (value.some((x) => typeof (x?.text ?? x?.v) === 'string') ? [] : null);
      if (within && !line) lines.push(within);
      for (let i = value.length - 1; i >= 0; i--) rest.push([around, field, value[i], within]); // (the first is taken first)
    } else if (value && typeof value === 'object') {
      if (line && (value.t === 'br' || value.type === 'break')) line.push(' ');
      for (const key of Object.keys(value).reverse()) rest.push([field, key, value[key], line]);
    }
  }
  for (const line of lines) if (line.length > 1) yield { around: '', field: 'line', value: line.join('') };
}

/** Everything of these kinds in a page: links by the website they lead to, and the rest as they are. */
function addressesIn(page) {
  const found = { links: new Map(), shown: new Set(), mails: new Set(), payments: new Set(), numbers: new Set(), pictures: new Set() };
  for (const { around, field, value } of piecesOf(page)) {
    if (!isWords(field) && FILE.test(value)) {
      if (PICTURE.test(value)) found.pictures.add(value.replace(/^[/]/, ''));
      continue;
    }
    if (field === 'base' && /^[a-f0-9]{64}$/.test(value)) continue; // the fingerprint a Humrahe Khair page's changes carry
    const whole = elsewhere(value);
    // the "url" of a block (its fields are its props) is a frame; that of a piece of text is a link
    if (whole && SHOWN.includes(field) && (field !== 'url' || around === 'props')) {
      found.shown.add(whole.address);
      continue;
    }
    // every sign in its plain form, and none that is not seen; "＠" and "%40" are an @ like any other
    const text = value.normalize('NFKC').replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, '').replace(/%40/gi, '@');
    const words = text.split(/[\s<>"'`()[\]{}|,;]+/).map(bare);
    const written = words.map((w) => (/https?:[/]/i.test(w) ? elsewhere(w.slice(w.search(/https?:[/]/i))) : siteIn(w)));
    for (const to of [whole, ...written]) if (to) found.links.set(to.address, to.host);
    for (const word of words.filter((w) => w.includes('@'))) {
      for (const [, who, host] of word.matchAll(/([\p{L}\p{N}._%+-]{1,64})@((?:[\p{L}\p{N}-]{1,63}[.])+\p{L}{2,63})/gu)) found.mails.add(`${who}@${spelledOut(host)}`.toLowerCase());
    }
    // a name with a bank behind the @, and no website
    for (const [name] of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}._-]{1,63}@\p{L}[\p{L}\p{N}]{2,30}(?![\p{L}\p{N}.-]*[.]\p{L})/gu)) found.payments.add(name.toLowerCase());
    // nine digits or more, whatever divides them that is no letter; a link to another website is listed already
    if (!whole) for (const [row] of text.matchAll(/\p{Nd}(?:[^\p{L}\p{Nd}]{0,6}\p{Nd}){8,}/gu)) if (/\p{Nd}/u.test(row.replace(DATES, ''))) found.numbers.add(row.replace(/\P{Nd}/gu, ''));
  }
  return found;
}

/** An address as text that no mail program makes a link of: site[.]example/page, someone(at)site[.]example. */
const asText = (address) => {
  const text = address.replace(/\p{N}{6,}/gu, '(number)').replace(/:[/]+/g, ': ').replace(/[.]/g, '[.]').replace(/@/g, '(at)');
  return text.length > 90 ? `${text.slice(0, 89)}…` : text;
};
const some = (items) => [...items.slice(0, LISTED), ...(items.length > LISTED ? [`and ${items.length - LISTED} more`] : [])];

/**
 * What is new in one version of a page (`after`) since the one before it, as
 * lists for the email: [[title, [line, …]], …]. Without a version before it
 * (`before` is null), everything of these kinds that is in it.
 */
export function whatIsNew(after, before) {
  const now = addressesIn(after);
  const was = addressesIn(before);
  const fresh = (kind) => [...now[kind].keys()].filter((x) => !was[kind].has(x)).sort();
  // by website, so that one bad link among many good ones is still a line of its own
  const sites = new Map();
  for (const address of fresh('links')) {
    const host = now.links.get(address);
    if (sites.has(host)) sites.get(host).push(address);
    else sites.set(host, [address]);
  }
  const count = (kind, more) => (fresh(kind).length ? [`${fresh(kind).length} (${more})`] : []);
  return [
    ['New links to other websites', some([...sites].map(([host, links]) => (links.length > 1 ? `${asText(host)} (${links.length} links)` : asText(links[0]))))],
    ['New: other websites shown inside the page', some(fresh('shown').map(asText))],
    ['New email addresses', some(fresh('mails').map(asText))],
    ['New addresses for payments', some(fresh('payments').map(asText))],
    ['New long numbers, such as a phone or account number', count('numbers', 'not repeated here: look at the page')],
    ['New pictures', count('pictures', 'one can hold a code to pay with: look at the page')],
  ].filter(([, items]) => items.length);
}
