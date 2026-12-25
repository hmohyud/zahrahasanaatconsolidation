/** A story as the cards show it */
export type StoryMeta = {
  slug: string;
  title: string;
  date: string;
  tags: string[];
  heroImage: string | null;
};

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
