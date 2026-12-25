/** Stories as their cards show them, the order they come in, and which of them belong together */
import { textOf } from './compose';
import type { Picture } from './picture';
import { summary } from './summary';

export type StoryMeta = {
  slug: string;
  title: string;
  date: string;
  tags: string[];
  heroImage: string | null;
  /** the part of the photo to keep in view, e.g. "50% 20%" */
  heroFocus?: string | null;
  heroPicture?: Picture | null;
  /** its first sentence or two */
  opening?: string;
  /** more than a minute's reading */
  long?: boolean;
};

const LONG = 1500; // characters: more than a minute's reading

/** What a card shows of a story, but for the notes about its photo (lib/content.ts) */
export const cardOf = (slug: string, { title, date, tags, heroImage, heroFocus, body }: any): StoryMeta => ({
  slug,
  title: title || slug,
  date: String(date || ''),
  tags: tags || [],
  heroImage: heroImage || null,
  heroFocus: heroFocus || null,
  opening: summary(null, body, 240),
  long: textOf(body).length > LONG,
});

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** How recent a date written by hand is, as a number: "April 2023", "22 Apr 2022", "2018". A year alone
 *  comes after the months of that year; where no year is written the answer is 0, the oldest. */
export function recency(date?: string | null): number {
  const words = String(date ?? '').toLowerCase();
  const year = +(words.match(/(?:19|20)\d\d/g)?.pop() || 0);
  const month = MONTHS.indexOf(words.match(/[a-z]+/g)?.map((w) => w.slice(0, 3)).filter((w) => MONTHS.includes(w)).pop() || '') + 1;
  const day = month ? +(/(?:^|\D)(\d{1,2})(?!\d)/.exec(words)?.[1] || 0) : 0;
  return year && year * 10000 + month * 100 + day;
}

/** Newest first. Of the stories of one month those with a photo lead, the others go by title. */
export const newestFirst = <T extends StoryMeta>(stories: T[]): T[] =>
  [...stories].sort((a, b) => recency(b.date) - recency(a.date) || +!!b.heroImage - +!!a.heroImage || a.title.localeCompare(b.title));

/** Other stories to go on to after one: those that share most of its themes, starting from the next in
 *  the list so that each story leads somewhere different. */
export function moreStories(all: StoryMeta[], slug: string, count = 3): StoryMeta[] {
  const here = all.findIndex((s) => s.slug === slug);
  const themes = here < 0 ? [] : all[here].tags;
  const shared = (s: StoryMeta) => s.tags.filter((t) => themes.includes(t)).length;
  return [...all.slice(here + 1), ...all.slice(0, Math.max(here, 0))].sort((a, b) => shared(b) - shared(a)).slice(0, count);
}

/** The stories page with one theme already chosen (public/site.js reads it) */
export const storiesOf = (theme: string) => `stories.html#theme=${encodeURIComponent(theme)}`;

/** The first words of a story in up to three pieces: a card shows as many as it has room for (styles/stories.css), so
 *  that they always end with a whole word, never where its last line happens to be full */
export function inPieces(text: string, lengths = [88, 130]): string[] {
  const out: string[] = [];
  let from = 0;
  for (const length of lengths) {
    if (text.length < length + 14) break;
    const at = [...text.slice(0, length + 1).matchAll(/[^\s,;:(–—-]{4}(?=\s)/g)].map((m) => (m.index || 0) + 4).pop() || 0;
    if (at <= from) continue;
    out.push(text.slice(from, at));
    from = at;
  }
  return [...out, text.slice(from)];
}
