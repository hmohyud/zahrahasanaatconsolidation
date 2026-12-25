/**
 * What is new in a page, for the email that tells everyone about a change:
 * links to other websites, other websites shown inside the page, email
 * addresses, and long numbers.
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

/** A word without what ends the sentence it is in. (As a pattern, this takes minutes on a long row of dots.) */
function bare(word) {
  let end = word.length;
  while (end && '.:!?'.includes(word[end - 1])) end--;
  return word.slice(0, end);
}

/** Every piece of text in a page, with the field it is in and the one around that. */
function* piecesOf(page) {
  const rest = [['', '', page]];
  while (rest.length) {
    const [around, field, value] = rest.pop();
    if (typeof value === 'string') yield { around, field, value };
    else if (Array.isArray(value)) for (const item of value) rest.push([around, field, item]);
    else if (value && typeof value === 'object') for (const key of Object.keys(value)) rest.push([field, key, value[key]]);
  }
}

/** Everything of these kinds in a page: links by the website they lead to, and the rest as they are. */
function addressesIn(page) {
  const found = { links: new Map(), shown: new Set(), mails: new Set(), numbers: new Set() };
  for (const { around, field, value } of piecesOf(page)) {
    const whole = elsewhere(value);
    // the "url" of a block (its fields are its props) is a frame; that of a piece of text is a link
    if (whole && SHOWN.includes(field) && (field !== 'url' || around === 'props')) {
      found.shown.add(whole.address);
      continue;
    }
    // "＠" and "%40" are an @ like any other
    const text = value.normalize('NFKC').replace(/%40/gi, '@');
    const words = text.split(/[\s<>"'`()[\]{}|,;]+/).map(bare);
    const written = words.filter((w) => /:[/][/]|^www[.]/i.test(w)).map((w) => elsewhere(/^www[.]/i.test(w) ? `https://${w}` : w));
    for (const to of [whole, ...written]) if (to) found.links.set(to.address, to.host);
    for (const word of words.filter((w) => w.includes('@'))) {
      for (const [, who, host] of word.matchAll(/([\p{L}\p{N}._%+-]{1,64})@((?:[\p{L}\p{N}-]{1,63}[.])+\p{L}{2,63})/gu)) found.mails.add(`${who}@${spelledOut(host)}`.toLowerCase());
    }
    // nine digits or more, with nothing but the usual signs between them; a link to another website is listed already, and a file's name is no number
    if (!whole && !/^[/]?assets[/]/.test(value)) for (const [row] of text.matchAll(/(?<![\p{L}\p{N}])\p{Nd}(?:[\s().+-]{0,3}\p{Nd}){8,}(?![\p{L}\p{N}])/gu)) found.numbers.add(row.replace(/\P{Nd}/gu, ''));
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
  const numbers = fresh('numbers').length;
  return [
    ['New links to other websites', some([...sites].map(([host, links]) => (links.length > 1 ? `${asText(host)} (${links.length} links)` : asText(links[0]))))],
    ['New: other websites shown inside the page', some(fresh('shown').map(asText))],
    ['New email addresses', some(fresh('mails').map(asText))],
    ['New long numbers, such as a phone or account number', numbers ? [`${numbers} (not repeated here: look at the page)`] : []],
  ].filter(([, items]) => items.length);
}
