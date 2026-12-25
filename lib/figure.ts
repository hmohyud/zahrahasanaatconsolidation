/**
 * The number in a sentence that is worth setting large: "More than [850] cooked meals served daily". It is
 * the first one that is not a year, a date, a time or a label ("Phase 1"). What belongs to it comes along:
 * money ("Rs 2,500"), "+" and "%", a range ("8 to 10"), "5 lakh", "3.5-hour". A number in words counts where
 * the sentence begins with it ("Five core workstreams").
 */
const ONES = '(?:one|two|three|four|five|six|seven|eight|nine)';
const SMALL = `(?:${ONES}|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty(?:-${ONES})?)`;
const LARGE = '(?:hundred|thousand|lakh|crore|million|billion)';
const IN_WORDS = new RegExp(`^((?:(?:over|more than|about|around|nearly|almost|some|up to|at least) )?)(?:${SMALL}(?: ${LARGE})?|a ${LARGE})(?:-[a-z]+)*(?= (?!of\\b))`, 'i');

const AMOUNT = `\\d+(?:,\\d+)*(?:\\.\\d+)?(?:\\s?${LARGE}s?\\b|[a-z]{1,3}\\b)?[+%]?`;
const IN_FIGURES = new RegExp(`(?:(?:Rs\\.?|INR|US\\$|[₹$£€])\\s?)?${AMOUNT}(?:\\s?(?:–|-|to|of|in)\\s${AMOUNT}|[–/-]${AMOUNT})?(?:-[a-z]+)*`, 'gi');

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_AFTER = new RegExp(`^\\s?(?:(?:of )?${MONTH}\\b|[ap]\\.?m\\b|AH\\b|CE\\b|:\\d|/\\d)`, 'i');
const DATE_BEFORE = new RegExp(`\\b${MONTH} $`, 'i');
const LABEL = /\b(?:phase|grades?|class(?:es)?|levels?|age[ds]?|parts?|steps?|days?|weeks?|years?|batch|cohort|number|no\.?|standard|ward|sector) $/i;
const MANY = /\b(?:over|than|about|around|nearly|almost|approximately|up to|least) $/i;
const isYear = (number: string) => /^(?:19|20)\d\d(?!\d|,)/.test(number);

/** Where the number begins and ends, with the punctuation that touches it */
export function figureIn(text: string): [from: number, to: number] | null {
  const said = IN_WORDS.exec(text);
  if (said) return [said[1].length, said[0].length];
  IN_FIGURES.lastIndex = 0;
  for (let found; (found = IN_FIGURES.exec(text)); ) {
    const before = text.slice(0, found.index);
    const after = text.slice(IN_FIGURES.lastIndex);
    const inside = /[\w.:/+]$|\w-$|\d $/.test(before) || /^ ?\d/.test(after); // "COVID-19", a telephone number
    const dated = DATE_AFTER.test(after) || DATE_BEFORE.test(before) || (isYear(found[0]) && !MANY.test(before));
    if (inside || dated || LABEL.test(before)) continue;
    return [found.index - (/\($/.test(before) ? 1 : 0), IN_FIGURES.lastIndex + /^[)\],;:.]*/.exec(after)![0].length];
  }
  return null;
}
