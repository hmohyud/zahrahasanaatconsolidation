import { unsigned } from './words';

/** The gold behind the title of a page without a header photo: one of HEADERS in lib/looks.mjs. It is drawn by
 *  scripts/ornaments/headers.mjs and placed by styles/looks/headers.css. */
export type Ornament = string;

/** A number from a page's title, or from any other name: where several drawings take turns, it says which one is next */
export const turnOf = (name?: string | null): number => Array.from(unsigned(name)).reduce((sum, letter) => sum + letter.charCodeAt(0), 0);

/** What suits which subject; the first that fits counts. A page always gets the same one, by its title. They stand in
 *  this order so that no two neighbours in the menu are alike: look at them again when a page is added or renamed. */
const SUITED: [RegExp, Ornament[]][] = [
  // the mazaar, the Du'aat and the centres: architecture
  [/mazaar|syedna|maulana|mausoleum|cent(re|er)\b/i, ['keel', 'palmettes', 'colonnade', 'tent', 'stair']],
  // learning and dialogue: geometry, and the halls they were taught in
  [/education|school|scholar|qjsp|taqreeb|interfaith|humrahe/i, ['arcade', 'lattice', 'rosette', 'palmettes', 'wheel']],
  // the programmes: what grows, and goldsmiths' work
  [/program|wellness|financ|grant|livelihood|food|nutrition|health|medical/i, ['bough', 'crystal', 'wheel', 'roundel']],
  // the others: to apply, to give, to take part, to write
  [/^/, ['crystal', 'tent', 'wheel', 'lattice', 'arcade', 'bough']],
];

/** Stories have the vine. In most it grows out of something that says what the story is about, by the words of its title and its
 *  themes; the first that fits counts. One that no words fit has the vine as it is */
const GROWN: [RegExp, Ornament][] = [
  [/livelihood|seamstress|fashion|dreams|entrepreneur|grown up|potential/i, 'story-planted'],
  [/taqreeb|conference|peace|ahimsa|community service/i, 'story-entwined'],
  [/\bfood\b(?!.*housing)|niyaaz/i, 'story-bearing'],
  [/housing|\baid\b|counsel|projects/i, 'story-housed'],
  [/webinar|cancer|health|pandemic|\bcamps?\b/i, 'story-flowering'],
  [/learned|award|kalam|promote education|childcare/i, 'story-written'],
  [/^/, 'vine'],
];

/** The pattern chosen for the page or the story, or else one that suits what it is about */
export function ornamentFor(kind: 'page' | 'story', doc: { eyebrow?: string | null; title?: string | null; tags?: string[] | null; look?: { header?: string } | null }): Ornament {
  if (doc?.look?.header) return doc.look.header;
  if (kind === 'story') return GROWN.find(([subject]) => subject.test([doc?.title, ...(doc?.tags || [])].join(' ')))![1];
  const about = `${doc?.eyebrow || ''} ${doc?.title || ''}`;
  const patterns = SUITED.find(([subject]) => subject.test(about))![1];
  return patterns[turnOf(doc?.title) % patterns.length];
}

/** What a story ends with, by the words of its title and its themes; the first that fits counts, so words that say more
 *  stand above those that say less, and the themes are the last. Neighbours in the list of stories should not end alike:
 *  where they would, or where the words mislead, one of them has its ending in its own settings (look: ending). */
const ENDS: [RegExp, string][] = [
  [/seamstress|sewing|tailor|fashion|embroider/i, 'needle'],
  [/dental|dentist|teeth|tooth/i, 'miswak'],
  [/\beyes?\b|glasses/i, 'optics'],
  [/sugar|diabet/i, 'cane'],
  [/sleep/i, 'jasmine'],
  [/covid|pandemic|vaccin/i, 'citron'],
  [/cancer|heart|blood/i, 'pomegranate'],
  [/child|well-being/i, 'almond'],
  [/iftaa?r|ramadh?an/i, 'dates'],
  [/peace|ahimsa/i, 'olive'],
  [/community service|volunteer/i, 'comb'],
  [/livelihood|entrepreneur|business/i, 'cart'],
  [/insurance|counsel/i, 'parasol'],
  [/shelter|tragedy|loss/i, 'lantern'],
  [/\bstar\b|award|travel/i, 'star'],
  [/opening|\baid\b/i, 'key'],
  [/taqreeb|conference/i, 'rivers'],
  [/news|media/i, 'letters'],
  [/scholarship|student|qjsp/i, 'pen'],
  [/food|meal/i, 'rice'],
  [/medical|health/i, 'nigella'],
  [/education|learn|knowledge/i, 'globe'],
  [/financial/i, 'cart'],
  [/housing|projects/i, 'key'],
  [/interfaith/i, 'rivers'],
];

/** The ending chosen for a story, or else one that suits what it is about: one of ENDINGS in lib/looks.mjs, drawn by
 *  scripts/ornaments/endings/ and placed by styles/stories.css */
export function endingFor(doc: { title?: string | null; tags?: string[] | null; look?: { ending?: string } | null }): string {
  const about = [doc?.title, ...(doc?.tags || [])].join(' ');
  return doc?.look?.ending || ENDS.find(([subject]) => subject.test(about))?.[1] || 'pomegranate';
}
