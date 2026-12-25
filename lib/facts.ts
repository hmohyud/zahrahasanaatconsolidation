/**
 * Reads a sentence of a card the way its drawing needs it (components/blocks/stem.tsx, medallion.tsx): how many of something
 * it speaks of, how often a thing happens, how long it takes, what share, what it costs, which names. Whatever it
 * is not certain of stays words: a year, a school grade, a person's age or a label is never taken for a count.
 *
 * This runs in the visitor's browser too. An older iPhone cannot read a pattern that looks behind itself, and would stop
 * there with the whole script of the page: what may not stand before a number is a pattern of its own (`never`).
 */
import { figureIn } from './figure';

export type Drawing =
  /** so many, one by one. `most`: "8 to 10", "9 out of 10". Of "5 to 5,000" it is only the 5 */
  | { kind: 'count'; n: number; most?: number; of: 'people' | 'things' | 'names' }
  /** a year of 12 months or a week of 7 days, and those of them that are meant */
  | { kind: 'round'; of: 12 | 7; on: number[] }
  /** round and round: three years, 1.5 hours */
  | { kind: 'turns'; n: number; clock: boolean }
  /** one after another: six weeks */
  | { kind: 'steps'; n: number }
  /** per cent, and of how many days or lessons */
  | { kind: 'share'; part: number; of?: number }
  | { kind: 'price' }
  | { kind: 'words' };

type Range = [from: number, to: number];
export type Fact = {
  /** the figure that is set large, with the punctuation that touches it. Names alone are none */
  figure: Range | null;
  drawing: Drawing;
};

/* ---- numbers */

const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const LARGE: Record<string, number> = { hundred: 100, thousand: 1e3, lakh: 1e5, million: 1e6, crore: 1e7, billion: 1e9 };
const N = `(?:\\d{1,3}(?:,\\d{2,3})+|\\d+(?:\\.\\d+)?|(?:${Object.keys(TENS).join('|')})(?:-(?:${ONES.slice(0, 9).join('|')}))?|${ONES.join('|')})(?: (?:${Object.keys(LARGE).join('|')})\\b)?`;
/** A number does not stand by itself after these: "COVID-19", "9.30", a telephone number */
const STUCK = /(?:[\w.,:/+–-]|\d )$/;

function valueOf(number: string): number {
  const [first, large] = number.toLowerCase().split(' ');
  const word = first.split('-').reduce((sum, w) => sum + (ONES.indexOf(w) + 1 || TENS[w] || 0), 0);
  return (word || parseFloat(first.replace(/,/g, ''))) * (LARGE[large] || 1);
}

/* ---- words around them */

const MONTHS = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const MONTH = `(${MONTHS.join('|')})\\b\\.?`;
const YEAR = '(?:19|20)\\d\\d';
const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const monthOf = (name: string): number => MONTHS.findIndex((m) => new RegExp(`^${m}$`, 'i').test(name));

const LABEL = /\b(?:phase|grades?|class(?:es)?|levels?|age[ds]?|ages|parts?|steps?|days?|weeks?|years?|batch|cohort|number|no\.?|standards?|std\.?|ward|sector|section|chapter|type|room|floor|plot|gate) $/i;
const AGE = /\b(?:people|persons?|women|men|children|adults|elders|girls|boys|those|anyone|everyone|patients|students|members)(?: aged)? (?:over|under|above|below|between) $/i;
/** Measured, not counted */
const MEASURE = /^(?:kgs?|kilos?|kilogrammes?|kilograms?|grams?|tonnes?|tons?|litres?|km|kms|kilometres?|metres?|miles?|acres?|feet|foot|inch(?:es)?|degrees?|points?|times|years? old|rupees)\b/i;
const SMALL_WORDS = /^(?:of|in|at|on|to|for|from|with|by|and|or|the|a|an|is|are|was|were|be|has|have|had|who|that|which|whom|whose|per|than|as|into|each|every|all|if|when|while|since|until|after|before|during|out|so|but|not|it|they|we|more|less)$/i;
const PEOPLE = /^(?:people|persons|children|women|men|girls|boys|families|households|individuals|students|pupils|learners|participants|volunteers|patients|mothers|fathers|parents|babies|infants|elders|adults|members|readers|residents|teachers|doctors|leaders|workers|beneficiaries|guests|visitors|attendees|neighbours|youths|youngsters|teenagers|artisans|orphans|widows|friends)$/i;
const isPlural = (word: string): boolean => PEOPLE.test(word) || (/[a-z]{2}s$/i.test(word) && !/(?:ss|us|is)$/i.test(word));

/** What is counted: the first plural within four words, before any small word */
function counted(after: string): string | null {
  if (MEASURE.test(after.trim())) return null;
  for (const word of after.trim().split(/ +/).slice(0, 4)) {
    const bare = word.replace(/[^\w'’-]+$/, '');
    if (!bare || SMALL_WORDS.test(bare)) return null;
    if (isPlural(bare)) return bare;
    if (bare !== word) return null; // the phrase ends here
  }
  return null;
}

/** A list of names at the end of the sentence: "…: Konkipada, Sainath Nagar, Rabodi and Bhimanagar" */
function namesIn(text: string): { from: number; n: number } | null {
  const lead = /(?::|\b(?:including|includes?|included|spanning|covering|such as|brought together)) (?=[^:]*$)/i.exec(text) || /\b(?:in|at|across|from) (?=[A-Z][^:]*$)/.exec(text);
  if (!lead) return null;
  const from = lead.index + lead[0].length;
  const list = text.slice(from).replace(/[.\s]+$/, '');
  const end = list.lastIndexOf(' and ');
  if (end < 0) return null;
  const names = [...list.slice(0, end).replace(/,$/, '').split(', '), list.slice(end + 5)];
  const proper = !/[:a-z] $/i.test(lead[0]) || /^(?:in|at|across|from) $/i.test(lead[0]);
  const sound = names.every((name) => name && name.split(' ').length < 5 && !name.split(' ').some((w) => SMALL_WORDS.test(w)) && !/[(;:]/.test(name) && (!proper || /^[A-Z]/.test(name)));
  return sound && names.length >= 3 && names.length <= 12 ? { from, n: names.length } : null;
}

/** Every so many months: which of the twelve */
const months = (each: number): Drawing => (each < 1 || 12 % each ? { kind: 'words' } : { kind: 'round', of: 12, on: Array.from({ length: 12 / each }, (_, i) => i * each) });
/** So many times a week, spread over its days; five and more follow one another */
const days = (n: number): Drawing => ({ kind: 'round', of: 7, on: Array.from({ length: Math.min(n, 7) }, (_, i) => (n < 5 ? Math.floor((i * 7) / n) : i)) });

function often(unit: string, times = 1, each = 1): Drawing {
  if (/^(?:day|dail)/.test(unit)) return each === 1 && times === 1 ? days(7) : { kind: 'words' };
  if (/^week/.test(unit)) return each === 1 ? days(times) : { kind: 'words' };
  if (/^month/.test(unit)) return times === 1 ? months(each) : { kind: 'words' };
  if (/^quarter/.test(unit)) return times === 1 ? months(3 * each) : { kind: 'words' };
  if (/^(?:year|annual)/.test(unit) && each === 1 && 12 % times === 0) return months(12 / times);
  return { kind: 'words' };
}

function lasting(n: number, unit: string): Drawing {
  if (unit === 'month' && n > 12) return lasting(n / 12, 'year');
  if (unit === 'month' && n >= 1) return { kind: 'round', of: 12, on: Array.from({ length: Math.round(n) }, (_, i) => i) };
  if (unit === 'minute') return lasting(n / 60, 'hour');
  if ((unit === 'hour' && n >= 0.25 && n <= 4) || (unit === 'year' && n <= 5)) return { kind: 'turns', n, clock: unit === 'hour' };
  if (/day|week|year/.test(unit) && n > 1 && n <= 12) return { kind: 'steps', n };
  return { kind: 'words' };
}

/* ---- the sentence */

/** Those with the lowest `rank` are what the sentence is about; the first of them is its figure */
type Found = { from: number; to: number; rank: number; drawing: Drawing | null };

export function readFact(text: string): Fact {
  const found: Found[] = [];
  const free = (from: number, to: number) => !found.some((f) => from < f.to && to > f.from);
  /** `read` answers nothing where the words only look alike, null where they are no figure but must not be read again.
   *  A pattern without a ${part} must be a regular expression: in a template without one the site's compiler spoils the
   *  backslashes, on the server only. `never`: what may not stand before it. */
  const each = (pattern: string | RegExp, rank: number, read: (m: RegExpExecArray, before: string, after: string) => Drawing | null | undefined, never?: RegExp) => {
    const all = new RegExp(pattern, 'gi');
    for (let m; (m = all.exec(text)); ) {
      const [from, to] = [m.index, m.index + m[0].length];
      if (never?.test(text.slice(0, from))) {
        all.lastIndex = from + 1; // on from the next letter, as if nothing had been found here
        continue;
      }
      if (!free(from, to)) continue;
      const drawing = read(m, text.slice(0, from), text.slice(to));
      if (drawing !== undefined) found.push({ from, to, rank, drawing });
    }
  };
  const TIMES = `(once|twice|thrice|${N} times)`;
  const timesOf = (said?: string) => (!said ? 1 : ['once', 'twice', 'thrice'].indexOf(said.toLowerCase()) + 1 || valueOf(said.replace(/ times$/i, '')));
  const SPAN = '(minute|hour|day|week|month|year)';

  // years and dates: only the day something happened is a figure
  const dated = (month: string, before: string): Drawing | null => (/\b(?:on|in|since) $/i.test(before) ? { kind: 'round', of: 12, on: [monthOf(month)] } : null);
  each(`\\b\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}(?:,? ${YEAR}\\b)?`, 4, (m, before) => dated(m[1], before));
  each(`\\b${MONTH} \\d{1,2}(?:st|nd|rd|th)?,? ${YEAR}\\b`, 4, (m, before) => dated(m[1], before));
  each(`\\b${MONTH} ${YEAR}\\b`, 4, () => null);
  each(`\\b${YEAR} ?[–/-] ?(?:${YEAR}|\\d\\d)\\b`, 5, (_, before) => (/\bin $/i.test(before) ? { kind: 'words' } : null));
  each(`${YEAR}\\b(?![,.]\\d)`, 5, (_, before) => (/\b(?:over|than|about|around|nearly|almost|approximately|up to|least) $/i.test(before) ? undefined : null), /[\d,.]$/);
  // labels, ages, the time of day
  each(/\b\d+(?:[.:]\d\d)?(?: ?[–-] ?\d+(?:[.:]\d\d)?)? ?[ap]\.?m\b\.?/, 9, () => null);
  each(`(?:\\b${N}(?: (?:to|and|or) |[–-]))?\\b${N}[- ]years?[- ](?:olds?|of age)\\b`, 9, () => null);
  each(`\\b${N}(?:(?: (?:to|and|or) |[–-])${N})?\\b`, 9, (_, before) => (LABEL.test(before) || AGE.test(before) ? null : undefined));

  each(`(?:\\bRs\\.?|\\bINR|\\bUSD?|₹|\\$|£|€|US\\$) ?${N}(?![\\w])`, 1, () => ({ kind: 'price' }));
  each(`${N} rupees\\b`, 1, () => ({ kind: 'price' }), STUCK);
  each(/\b(\d+(?:\.\d+)?) ?(?:%|per ?cent\b)/, 0, (m) => (+m[1] <= 100 ? { kind: 'share', part: +m[1] / 100 } : { kind: 'words' }));
  each(`\\b(${N}) (?:out of|in)(?: every)? (${N})\\b`, 0, (m) => {
    const [n, most] = [valueOf(m[1]), valueOf(m[2])];
    return n < most && most <= 12 ? { kind: 'count', n, most, of: 'people' } : { kind: 'words' };
  });

  // how often
  each(`\\b(${N}) days (?:a|per|each|every) week\\b`, 2, (m) => days(valueOf(m[1])));
  each(`\\b(${WEEKDAYS.join('|')}) (?:to|–|-|through|until) (${WEEKDAYS.join('|')})\\b`, 3, (m) => {
    const [a, b] = [m[1], m[2]].map((d) => WEEKDAYS.indexOf(d.toLowerCase()));
    return { kind: 'round', of: 7, on: WEEKDAYS.map((_, i) => i).filter((i) => (a <= b ? i >= a && i <= b : i >= a || i <= b)) };
  });
  each(`\\b(?:every|on) (?:${WEEKDAYS.join('|')})s?\\b`, 3, () => days(1));
  each(`(?:\\b${TIMES}[ -])?\\b(daily|weekly|monthly|quarterly|yearly|annually)\\b`, 2, (m, _, after) =>
    /^[ -](?:wages?|life|lives|living|bread|needs|essentials|routines?|income|salary|rent|budget|expenses)\b/i.test(after) ? undefined : often(m[2].toLowerCase(), timesOf(m[1])),
  );
  each(`\\b${TIMES} (?:a|per|each|every) (day|week|month|year)\\b`, 2, (m) => often(m[2].toLowerCase(), timesOf(m[1])));
  each(`\\bevery (?:(${N}) )?${SPAN}s?\\b`, 2, (m) => often(m[2].toLowerCase(), 1, m[1] ? valueOf(m[1]) : 1));
  each(`\\b(${N})[- ]${SPAN}s?[- ](?:cycles?|basis|intervals?|rotation)\\b`, 2, (m) => often(m[2].toLowerCase(), 1, valueOf(m[1])));
  // how long
  each(`(${N})[- ]${SPAN}s?\\b`, 2, (m) => lasting(valueOf(m[1]), m[2].toLowerCase()), /[\w.,–-]$/);

  // how many
  each(`(${N})\\+?(?: (?:to|or|and) |[–-])${N}(?![\\w%:/]|[.,]\\d)\\+?`, 1, (m, before, after) => {
    const noun = counted(after);
    const [n, most] = [valueOf(m[1]), valueOf(m[0].slice(m[1].length).replace(/^\+?(?: (?:to|or|and) |[–-])|\+$/gi, ''))];
    if (!noun || n < 2 || n >= most || (/ and /.test(m[0]) && !/\bbetween $/i.test(before))) return undefined;
    return { kind: 'count', n, ...(most <= Math.max(24, 2 * n) && { most }), of: PEOPLE.test(noun) ? 'people' : 'things' };
  }, STUCK);
  each(`(${N})(?:\\+|(?![\\w%:/–-]|[.,]\\d))`, 1, (m, _, after) => {
    const noun = counted(after);
    const n = valueOf(m[1]);
    return noun && n >= 2 && Number.isInteger(n) ? { kind: 'count', n, of: PEOPLE.test(noun) ? 'people' : 'things' } : undefined;
  }, STUCK);

  const figures = found.filter((f) => f.drawing).sort((a, b) => a.rank - b.rank || a.from - b.from);
  const names = namesIn(text);
  let main = figures[0];
  if (names && !(main && main.rank < 3)) main = { from: names.from, to: text.length, rank: 3, drawing: { kind: 'count', n: names.n, of: 'names' } };

  if (!main) {
    // a number that is no count of anything, but worth setting large ("20 kg of rice")
    const figure = figureIn(text);
    return { figure: figure && free(...figure) ? figure : null, drawing: { kind: 'words' } };
  }
  const drawing = { ...main.drawing! } as any;
  if (drawing.kind === 'count' && drawing.of !== 'names') {
    // (names are leaves on a twig, which has room for twelve)
    if (names && drawing.n < 13 && (names.n === drawing.n || /\binclud\w+ $/i.test(text.slice(0, names.from)))) drawing.of = 'names';
  }
  if (drawing.kind === 'share') {
    const over = figures.map((f) => f.drawing as any).find((d) => d.kind === 'count' && !d.most && d.of === 'things' && d.n <= 40);
    if (over) drawing.of = over.n;
  }
  if (main.from === names?.from) return { figure: null, drawing };
  const article = /^(?:an?|the) $/i.test(text.slice(0, main.from)) ? 0 : main.from;
  const touching = /^[,;:.)\]]*/.exec(text.slice(main.to))![0].length;
  return { figure: [article, main.to + touching], drawing };
}

/** Where the number of a figure ends that says more: "88 per cent", "six months", "2 million" */
export const numberIn = (figure: string): number => new RegExp(`^(?:${N}|once|twice|thrice)(?= (?!to |or |and ))`, 'i').exec(figure)?.[0].length ?? figure.length;

/**
 * How a list of facts is drawn (lib/looks.mjs: CARDS): as someone chose, if it is neither too short nor too long for
 * that and at least half of it can be drawn: beside bare words a drawing would stand empty. Where nobody chose, a list that opens with a large count, or a long one, is counted in beads; any other goes on
 * the stem if at least half of it, and more than one, can be drawn at all.
 */
export function drawnLook(points: string[], chosen?: string): 'medallion' | 'stem' | 'points' {
  if (points.length < 2 || points.length > 9) return 'points';
  const drawings = points.map((point) => readFact(point).drawing);
  const drawn = drawings.filter(({ kind }) => kind !== 'words').length;
  if (drawn * 2 < points.length) return 'points';
  if (chosen === 'medallion' || chosen === 'stem') return chosen;
  if (drawn < 2) return 'points';
  const [first] = drawings;
  return points.length > 7 || (first.kind === 'count' && first.of !== 'names' && first.n > 20) ? 'medallion' : 'stem';
}
