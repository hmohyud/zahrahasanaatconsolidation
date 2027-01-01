/* The page in another language. Google translates it where it stands, as its widget for websites always has; the list of
   languages, the letters and the rest of the look are the site's own (public/languages.css). public/site.js fetches this for
   whoever chooses a language, and on every page after that. Nobody else's browser asks Google for anything here.

   Some words are not left to Google:
     - a verse, a hadith, lines of Arabic and addresses stay as they are: translate="no" in the page
     - the letters of honour behind a name, which it would spell out, and not always as they are meant. They go through as
       signs that it doesn't touch, and are letters again in its answer; so are names that it takes for other words, and in Urdu
       a Muhammed from one of the stories, to whom it gave a title that is not his
     - God is Allah for it, so that every language has the word that is right here; and the children of God are the family of
       Allah, as in the Arabic of the hadith
     - in Urdu a man is politely spoken of as if he were several, and Google isn't polite, not even to the Syedna
     - whatever else it gets wrong: the settings of the site say how each language writes the names, have clearer English for
       words that it misunderstands, or say that these stay as they are, and put right what it writes in the end. "Get Involved" is
       "Take part", and the Iftitah of a mausoleum, which it took for the meal that ends a fast, is the inauguration
     - the pages of the mausoleum and of the Syednas stay in English altogether, and a line under the bar says so (the switch
       "Stays in English" of a page): too many of their words mean something else to a machine

   Google has two translators in its script and decides with each page which one works on it. The older one puts its answers into
   elements of its own (<font>), the newer one, seldom so far, in the place of the words. This works with both.

   When Google doesn't answer, or should it take the widget away one day, the page stays English and a line says so. (Its own
   copy of a page, at translate.google.com, would be no help: there the words above go wrong again) */

const html = document.documentElement;
let language; // the one that the page is in, or about to be
const KEY = 'zahra-hasanaat:language';
/** What is read from the left keeps its order between letters that are read from the right: a telephone number, "10:00 AM". And the
    number behind the letters of honour, "RA 52nd", belongs to the word after it. (Marks that nobody sees, with a direction) */
const IN_ORDER = [[/\u200e?(\+\d|\d[\d:.]* [AP]M\b)/g, '\u200e$1'], [/(\b(?:RA|TUS|AAB|QR|SAW|SA|AS)|\dk)(?=[،,]? \d)/g, '$1\u200f']];

/** The same codes as in lib/languages.mjs.  letters: whose rules they follow in languages.css.  titles, text: the typeface, and
    its size beside the site's own (and whose figures they have).  hasEndings: they hang on a name (झहरा हसनातच्या), which Google has to
    know for that.  stop: its full stop.  isPolite: "they" is the polite "he", and Google has to be told.  zero: the first of its
    figures.  hijra: the H behind a year.  first: what is put right in every answer, before the settings of the site have their say.
    last: and after that */
const LANGUAGES = {
  hi: { letters: 'devanagari', zero: '०', hijra: ' हिजरी', titles: ['Tiro Devanagari Hindi', 88, 'Tiro Devanagari Marathi'] },
  mr: {
    letters: 'devanagari', zero: '०', hijra: ' हिजरी', titles: ['Tiro Devanagari Marathi', 88], hasEndings: true,
    first: [[/([ुू]द्द[ीि]न)(च्या|ची|चा|चे)((?: (?:RA|TUS|AAB|QR))?)(?![\u0900-\u097f\w])/g, '$1$3 यां$2']], // the polite ending, for the Syednas
  },
  gu: { letters: 'gujarati', zero: '૦', hijra: ' હિજરી', titles: ['Noto Serif Gujarati:wght@500', 90], hasEndings: true },
  ur: {
    letters: 'arabic', zero: '۰', hijra: 'ھ', titles: ['Noto Nastaliq Urdu:wght@500', 80], text: ['Noto Naskh Arabic:wght@400..700', 118], stop: '۔', isPolite: true,
    first: [[/(\S‘‘)(?=\p{L})/gu, '$1 ']], last: IN_ORDER,
  },
  ar: { letters: 'arabic', zero: '٠', hijra: 'هـ', titles: ['Amiri', 100], text: ['Noto Naskh Arabic:wght@400..700', 118], last: IN_ORDER },
};

/* ---------- what Google is given to read ---------- */
const sealed = (letters) => [...letters].map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 9333)).join(''); // TUS -> ⓉⓊⓈ
const opened = (sign) => [...sign].map((one) => String.fromCharCode(one.codePointAt(0) - 9333)).join('');
/** Words that stay in Latin letters. In a line that is read from the right they are a piece of their own, or the quotation marks
    around them would change places */
const asOne = (words) => (words && LANGUAGES[language].letters === 'arabic' && !/[\u0600-\u06ff]/.test(words) ? `\u2066${words}\u2069` : words);
/** Words in other letters, as the title of a Marathi article, are already what they should be. Google would read them as English */
const OTHER = /[\u0600-\u06ff\u0900-\u0dff]/;
const OTHERS = /[\u0600-\u06ff\u0900-\u0dff](?:[\u0600-\u06ff\u0900-\u0dff\s,،-]*[\u0600-\u06ff\u0900-\u0dff])?/g;
const SIGN = /[Ⓐ-Ⓩ]/;
const HONOURS = ['RA', 'TUS', 'AAB', 'QR', 'SAW', 'SA', 'AS']; // the letters behind a name
const CLEARER = [
  [/\b(?:the )?children of God\b/g, 'the family of Allah'],
  [/\bGod[’']s children\b/g, 'Allah’s creation'],
  [/\bGod\b/g, 'Allah'],
  [new RegExp(`([’']s) (${HONOURS.join('|')})\\b`, 'g'), ' $2$1'], // "Qutbuddin's RA wish": the letters stay with the name
  [new RegExp(`\\b(?:${HONOURS.join('|')})\\b`, 'g'), sealed],
];
/** Whom the letters of honour stand behind, in all of these letters */
const REVERED = [
  '[ुू]द्द[ीि]न|यदना|यदी|साह[िे]?ब|मौला|[इई]माम|अली|हसन|हुस[ैे]न|ा[तत़][िे]मा|हम्मद|ल्लाह|नबी|पैग़?[ंम]्?बर|^दाई(?!ं)|शहीद|मुतलक|मुत्लाक|मि?नीन|मा?[जझ]़?ून|मनसूस|मंसूस|बावा|नुमान|शिरा[जझ]|मो[इई][जझ]|म[ंन]्?सूर|मुबारक',
  '[ુૂ]દ્દ[ીિ]ન|યદના|યદી|સાહ[િે]?બ|મૌલા|[ઇઈ]મામ|અલી|હસન|હુસ[ૈે]ન|ાત[િે]મા|હમ્મદ|લ્લાહ|નબી|પ[યૈ]ગ[ંમ]્?બર|^દાઈ|શહીદ|મુતલક|મ[િુ]?નીન|મા?[ઝજ]ૂન|મ[ંન]્?સૂસ|બાવા|નુમાન|શિરા[ઝજ]|મો[ઇઈ][ઝજ]|મ[ંન]્?સૂર|મુબારક',
  'الد[یي]ن|س[یي]د[یي]|س[یي]دنا|صاحب|مولا|امام|عل[یي]|حسن|حس[یي]ن|فاطم[ہة]|محمد|الل[ہه]|نب[یي]|پ[یي]غمبر|اسلام|داع[یي]|المطلق|الم[ؤو]من[یي]ن|ش[ہه][یي]د|ما?ذون|منصوص|باوا|النعمان|الش[یي]راز[یي]|مع[یي]?ز|منصور|الزمان|مبارک',
];
const HONOURED = new RegExp(`([Ⓐ-Ⓩ]+) (?:${HONOURS.map(sealed).join('|')})(?![Ⓐ-Ⓩ])`, 'g');
const theirLast = new Set();
let revered;
/** And behind a name from the settings of the site, if the page has them there */
function revere(own) {
  const last = own?.split(' ').pop();
  if (theirLast.has(last)) return;
  if (last) theirLast.add(last);
  revered = new RegExp(`(?:${[...REVERED, ...Array.from(theirLast, (one) => `^${exactly(one)}`)].join('|')})[-\u0900-\u097f\u0a80-\u0aff]*[)”"’]?$|[A-Za-zⒶ-Ⓩ][)”"’]?$`); // also where it has an ending
}
/** Of these, the ones to whom Google's answer gives the letters back when it has set them elsewhere: by a title, or by the name */
const TITLE = /यदना|^मौला|^[इई]माम|યદના|^મૌલા|^[ઇઈ]મામ|^س[یي]دنا|^مولا|^امام/;
const NAMED = /द्द[ीि]न|દ્દ[ીિ]ન|الد[یي]ن/;
const FAKHRUDDIN = /(?:^|\s)(?:फ|\u095e|ફ|ف)\S*(?:द्द[ीि]न|દ્દ[ીિ]ન|\s?الد[یي]ن)/;
/** RA is said of those who have passed away and TUS of the living, so that never behind Syedna Fakhruddin, and this behind nobody
    else, unless the page itself has it so. (A story from the time of Syedna Qutbuddin says TUS of him) */
let isOlder;
let isLater;
const suits = (sign, name) => !NAMED.test(name) || (sign === 'ⓇⒶ' ? isLater || !FAKHRUDDIN.test(name) : sign === 'ⓉⓊⓈ' ? isOlder || FAKHRUDDIN.test(name) : !/Ⓢ/.test(sign));
const SAHEB = /^(?:साह[िे]?ब|સાહ[િે]?બ|صاحب)/;
const HONOUR = new RegExp(`^(${HONOURS.map(sealed).join('|')})(?![Ⓐ-Ⓩ])`);
const polite = (words) => words
  .replace(/\b(?:his(?: or |\/)her|her(?: or |\/)his)\b/gi, 'their')
  .replace(/\b(?:s?he(?: or |\/)s?he)\b/gi, 'they')
  .replace(/\b(he|him|his|himself)\b/g, (one) => ({ he: 'they', him: 'them', his: 'their', himself: 'themselves' })[one])
  .replace(/(^|[.!?:;”"]\s+|[“"])(He|His)\b(?! (?:Holiness|Highness|Eminence|Excellency))/g, (all, before, one) => before + (one === 'He' ? 'They' : 'Their')); // within a sentence a capital is God's
const kept = {}; // those that have no clearer English stay as they are: they go through as signs, and only for these there has to be one
function signOf(words) {
  let letters = Object.keys(kept).find((one) => kept[one] === words);
  if (!letters) {
    const nth = Object.keys(kept).length;
    if (nth === 676) return words; // there are no more signs
    letters = `X${String.fromCharCode(65 + Math.floor(nth / 26), 65 + (nth % 26))}`;
    kept[letters] = words;
  }
  return sealed(letters);
}

/* ---------- what the settings of the site know about its words ---------- */
let names = []; // those that Google gets wrong, or takes for other words: in English, in this language, and with a sign
let phrases = []; // clearer English: some counts only where the words stand by themselves ("Home"), some in a sentence too
let wrong = []; // what Google writes, and what should stand there
/** In the settings a mark may be a straight one, and on the page a curly one */
const exactly = (words) => words.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&').replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]');
const NUMBER = /\d+(?:[.,]\d+)*\w*/g; // 2,000 is one, and so is 54th
const alike = (words) => words.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(NUMBER, '0');
/** Where a list has something twice, the later one counts: that is what somebody has added to it */
const latest = (list, keyOf) => [...new Map(list.map((one) => [keyOf(one), one])).values()];
/** An amount or a year that changes on the page needs no new entry. But a 54th is no 53rd, the words for 1 are others, and where two entries
    differ in nothing else (isOnly) their numbers matter */
function phraseOf([from, to = '', isInside], isOnly) {
  const any = [...new Set(from.match(NUMBER))].filter((one) => /\d$/.test(one) && one !== '1');
  const isAny = isOnly && (!to || any.every((one) => (to.match(NUMBER) || []).includes(one)));
  const nth = (one) => (isAny ? any.indexOf(one) : -1);
  const pieces = from.split(/(\d+(?:[.,]\d+)*\w*)/); // words, a number, words …
  const like = `(${pieces.map((one, i) => {
    if (i % 2 === 0 || nth(one) < 0) return exactly(one);
    return `${pieces.indexOf(one) < i ? `\\${nth(one) + 3}` : '(\\d+(?:[.,]\\d+)*)'}(?![.,]?\\d|\\w)`; // the same one twice is the same on the page too
  }).join('')})`;
  return {
    key: alike(from), rank: isInside ? 2 : 1,
    whole: new RegExp(`^(\\s*)${like}(?=\\s*$)`, 'i'),
    // whole words only; but it may begin or end with a mark
    inside: isInside && new RegExp(`${/^\d/.test(from) ? '(^|[^\\w.,])' : /^\w/.test(from) ? '(^|\\W)' : '()'}${like}${/\w$/.test(from) ? '(?!\\w)' : ''}`, 'gi'),
    put: (all, before, found, ...now) => before + (to ? to.replace(NUMBER, (one) => now[nth(one)] || one) : signOf(found)),
  };
}
/** In clearer English, where there is some for it. isName: only what is a part of it */
function clear(words, isName) {
  let now = alike(words);
  const { length } = now;
  const whole = !isName && phrases.find((one) => one.key === now.trim() && one.whole.test(words));
  if (whole) words = words.replace(whole.whole, whole.put);
  if (whole) now = alike(words);
  for (const one of phrases) if (one.inside && one.key !== whole?.key && !(isName && one.key.length >= length) && now.includes(one.key)) {
    words = words.replace(one.inside, one.put);
    now = alike(words);
  }
  return words;
}
/** Words without their vowels and marks: what has to stand there before it is worth looking for something in full, as the lists may be long */
const bones = (words) => words.toLowerCase().replace(/[\u0900-\u0914\u093a-\u094f\u0a80-\u0a94\u0aba-\u0acf'‘’"“”]/g, '').replace(/\u091d/g, '\u091c').replace(/\u0a9d/g, '\u0a9c');
function replaced(words, rules) {
  let now = bones(words);
  for (const [needed, these, right] of rules) if (now.includes(needed)) {
    words = words.replace(these, right);
    now = bones(words);
  }
  return words;
}
/** Words in an answer, from the beginning of a word. hasEnding: it may go on */
function found(words, hasEnding, like = exactly(words)) {
  const begins = /^[\p{L}\p{M}\p{N}]/u.test(words) ? '(^|[^\\p{L}\\p{M}\\p{N}])' : '()';
  const ends = !/[\p{L}\p{M}\p{N}]$/u.test(words) ? '' : !hasEnding ? '(?![\\p{L}\\p{M}\\p{N}])' : /\w$/.test(words) ? '(?!\\w)' : '';
  return new RegExp(`${begins}${like}${ends}(?=([\\p{L}\\p{M}])?)`, 'giu');
}
const apartFrom = (words, ending) => words + (ending && /\w$/.test(words) ? ' ' : ''); // QJSP ने
/** What Google makes of a name of several words has the right consonants, but not always the vowels, nor the right one of two
    letters for z. (One word alone, or short ones, could be others) */
function near(name) {
  const first = name.search(/[\u0900-\u0dff]/);
  const consonants = (words) => (words.match(/[\u0915-\u0939\u0a95-\u0ab9]/g) || []).length;
  if (first < 0 || !/\s/.test(name) || consonants(name) < 5 || name.split(/\s+/).some((word) => consonants(word) < 2)) return exactly(name);
  const at = (i) => String.fromCharCode((name.charCodeAt(first) & ~127) + i); // the scripts of India have the same letters in the same places
  const vowel = `[${at(0)}-${at(20)}${at(58)}-${at(79)}]`;
  const z = `[${at(28)}${at(29)}]`;
  const consonant = `[${at(21)}-${at(57)}]`;
  const like = name.replace(new RegExp(`(${consonant})${vowel}*|${vowel}+|([^])`, 'g'), (all, letter = '', other) => (other ? exactly(other) : `${letter && z.includes(letter) ? z : letter}${vowel}${letter ? '*' : '+'}`));
  return new RegExp(`${consonant}$`).test(name) ? like.slice(0, -vowel.length - 1) : like; // (an ending may begin with a vowel)
}
/** The two letters of its sign: its first two capitals, or the first and the next consonant. (Words that stay as they are have three) */
function signFor(name, taken) {
  const [first, ...rest] = name.toUpperCase().replace(/[^A-Z]/g, '');
  const all = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const next = [...name.replace(/[^A-Z]/g, '').slice(1), ...rest.filter((one) => !/[AEIOU]/.test(one)), ...all, ...all.flatMap((one) => all.map((other) => one + other))]
    .find((one) => !taken.has(first + one));
  taken.add(first + next);
  return sealed(first + next);
}
/** In these letters Google takes every Muhammed for the Prophet. Of these two it is right */
const MUHAMMED = { sign: 'ⓂⒹ', own: 'محمد', inEnglish: /\b((?:Syedna|Prophet) )?M(?:[ou]hamm?[ae]|oh)d\b/gi };
const ownOf = (sign) => names.find((one) => one.sign === sign)?.own;
/** Names are signs while an answer is put right: no correction is meant for them. (One for Hasan would meet Hasanaat as well.) A mark that
    nobody sees keeps them apart from each other */
let spellings = [];
const closeNames = (words) => replaced(words, spellings);
const openNames = (words) => words.replace(/\u2060([Ⓐ-Ⓩ]+)\u2060(?=([\p{L}\p{M}])?)/gu, (all, sign, ending) => apartFrom(ownOf(sign), ending));
/** All of it can be changed in the site editor. (languages.json, which the build writes) */
function learn({ clearer, names: known, corrections }) {
  const { letters, hasEndings } = LANGUAGES[language];
  const longest = (a, b) => b.length - a.length; // what has more words goes first
  const word = (words) => `${/^\w/.test(words) ? '\\b' : ''}${exactly(words)}${/\w$/.test(words) ? '\\b' : ''}`;
  const bare = (words = '') => words.replace(new RegExp(`(?:\\s+(?:${HONOURS.join('|')}))+$`), ''); // the letters of honour go through by themselves
  const longestKey = (a, b) => longest(a.key, b.key) || a.rank - b.rank; // a name, one for the words by themselves, one for them anywhere
  const others = new Map(); // what an entry says but for its numbers -> the entries that say so
  for (const [from] of clearer) others.set(alike(from), (others.get(alike(from)) || new Set()).add(from.toLowerCase()));
  phrases = latest(clearer, ([from, , isInside]) => `${from.toLowerCase()}|${isInside}`).map((one) => phraseOf(one, others.get(alike(one[0])).size === 1)).sort(longestKey);
  const taken = new Set([...HONOURS, 'MD']);
  names = latest(known.map(([name, own]) => [bare(name), latin(bare(own[language]))]).filter(([name, own]) => own && /[a-z]/i.test(name)), ([name]) => name.toLowerCase())
    .sort(([a], [b]) => longest(a, b)).map(([name, own]) => {
      // what is clearer for a part of it is a spelling that Google knows
      const asked = [clear(name), clear(name, true), name].find((one, i) => (i ? !SIGN.test(one) : /^[Ⓐ-Ⓩ]+$/.test(one))); // (a sign, if all of it stays as it is)
      return { name, own, asked, sign: signFor(name, taken), inEnglish: new RegExp(word(name), 'gi') };
    });
  // how they stand in an answer
  spellings = names.flatMap(({ name, own, asked, sign }) => (hasEndings ? [[name], [asked], [own, near(own)]] : [[own]])
    .map(([words, like]) => [bones(words), found(words, hasEndings, like), (_, before) => `${before}\u2060${sign}\u2060`]));
  // but nothing else is done to a name with such a word in it
  phrases = [...names.filter(({ name }) => clear(name) !== name).map(({ name, sign }) => ({ ...phraseOf([name, '', 1]), rank: 0, put: (_, before) => before + sign })), ...phrases].sort(longestKey);
  theirLast.clear();
  revere();
  wrong = latest(corrections.filter(([code]) => code === language), ([, from]) => from).flatMap(([, ...pair]) => {
    const [from, to] = pair.slice(0, 2).map((words) => closeNames(ended(latin(words))));
    if (ownOf(from.replace(/\u2060/g, ''))) return []; // somebody has changed the spelling of that name since
    // what is right already stays so, also where it has the wrong words in it
    const like = to.includes(from) ? `(?:${exactly(to)}|${exactly(from)})` : exactly(from);
    return [[bones(from), found(from, pair[2], like), (all, before, ending) => before + apartFrom(to, ending)]];
  });
  if (letters === 'arabic') names.push(MUHAMMED);
}

/** Of a sentence that goes on for half a page Google leaves parts out: there each part between semicolons becomes one of its own */
const divided = (words) => words.replace(/[^.!?]{600,}/g, (sentence) => sentence.split(/;\s+/)
  .map((part, i, all) => (i ? part.charAt(0).toUpperCase() + part.slice(1) : part) + (i === all.length - 1 ? '' : /(?:^\s*|: )(?:how|what|where|when|who|why|which)\b/i.test(part) ? '?' : '.')).join(' '));
function forGoogle(text) {
  let words = clear(text.replace(/\u00a0/g, ' ').replace(OTHERS, (found) => signOf(found)));
  if ((words.match(/\w+uddin(?: \w+)? TUS\b/g) || []).some((one) => !/^Fakhr/.test(one))) isOlder = true;
  if (/\bFakhr\w*(?: \w+)? RA\b/.test(words)) isLater = true;
  words = [...CLEARER, ...names.map(({ inEnglish, sign }) => [inEnglish, (all, title) => (/ $/.test(title) ? all : sign)])].reduce((now, [from, to]) => now.replace(from, to), divided(words));
  for (const [, sign] of words.matchAll(HONOURED)) revere(ownOf(sign));
  return LANGUAGES[language].isPolite ? polite(words) : words;
}
/** A language with endings needs the name itself */
const asItIs = (words) => (LANGUAGES[language].hasEndings ? words.replace(/[Ⓐ-Ⓩ]+/g, (sign) => names.find((one) => one.sign === sign)?.asked || sign) : words);

/* ---------- and what it answers ---------- */
/** "The wish of Syedna Qutbuddin RA" comes back as "Syedna Qutbuddin's RA wish", or with the letters at the end: they belong
    behind his name, and not behind a guest's. Better none than those of somebody else */
function honoured(words) {
  const parts = words.split(/(\s+)/); // a word, a space, a word …
  const nameAt = (i) => (parts[i - 2] && !/[,،;:.।۔!?)”"’]$/.test(parts[i - 2]) ? `${parts[i - 2]} ` : '') + parts[i]; // فخر الدین may be two words
  for (let i = 2; i < parts.length; i += 2) {
    const sign = HONOUR.exec(parts[i])?.[0];
    if (!sign || !parts[i - 2] || (revered.test(parts[i - 2]) && suits(sign, nameAt(i - 2)))) continue;
    parts[i] = parts[i].slice(sign.length);
    parts[i - 1] = '';
    let name = i - 2;
    for (let isOther; name >= 0 && !HONOUR.test(parts[name]); name -= 2) {
      const isTitle = TITLE.test(parts[name]);
      if (!isTitle && !NAMED.test(parts[name])) continue;
      const isNamed = NAMED.test(nameAt(name)); // (a title may stand behind the name)
      if (!isOther && suits(sign, nameAt(name)) && (!isNamed || [0, 2, 4, 6, 8].some((back) => TITLE.test(parts[name - back])))) break;
      isOther = isNamed; // the title before a name that they don't suit is his as well
    }
    if (name < 0 || HONOUR.test(parts[name])) continue; // nobody here: then there are none
    if (SAHEB.test(parts[name + 2])) name += 2;
    parts[name] = parts[name].replace(/[,،;:.।۔!?)”"’]*$/, (mark) => ` ${sign}${mark}`);
  }
  return parts.join('');
}
/** Numbers in the figures of the language: Google writes them so in Marathi, in Gujarati half of the time, in Hindi and Urdu never.
    What someone may have to dial or type has those of the keys: a telephone number, and whatever is joined to Latin letters (80G, 7kg) */
const NUMBERS = /\+?\d(?:[ \u00a0\u2011-]?\d){8,}|\b[A-Z] \d+ [A-Z]\b|\S*[A-Za-z]\S*|\d+/g;
function numbered(words) {
  const { zero, hijra } = LANGUAGES[language];
  return words.replace(/(\d{4})H\b/g, `$1${hijra}`).replace(NUMBERS, (found) => (/^\d{1,8}$/.test(found) ? found.replace(/\d/g, (one) => String.fromCharCode(zero.charCodeAt(0) + Number(one))) : found));
}
/** A mark without a direction opens something if none of its kind before it is still open, and then stands at the next word.
    Otherwise it closes that, and stands at the word before it */
const quoted = (words) => words
  .replace(/([\p{L}\p{M}\p{N}\p{P}]\s+\(?)(["'])\s+/gu, (all, before, mark, at, whole) => (whole.slice(0, at + before.length).split(mark).length % 2 ? before + mark : all))
  .replace(/([\p{L}\p{M}\p{N}])\s+(["'])(?=([\p{L}\p{M}\p{N}])?)/gu, (all, before, mark, next, at, whole) => (whole.slice(0, at).split(mark).length % 2 || whole.split(mark).length % 2 === 0 ? all : `${before}${mark}${next ? ' ' : ''}`));
const figuresOf = () => Array.from({ length: 10 }, (_, one) => numbered(String(one)));
/** Back to those of the keys: then everything here finds a number in the same figures */
const latin = (words) => figuresOf().reduce((now, own, one) => now.replaceAll(own, one), words).replace(new RegExp(`(\\d{4})${LANGUAGES[language].hijra}(?![\\p{L}\\p{M}])`, 'gu'), '$1H');
/** With the full stop of the language */
const ended = (words, { stop } = LANGUAGES[language]) => (stop ? words.replace(/([\u0600-\u06ff])\.(?=\s|$)/g, `$1${stop}`) : words);
function fromGoogle(text) {
  const { first = [], last = [] } = LANGUAGES[language];
  const waits = (words) => OTHER.test(words) || /\d/.test(words); // words in other letters, or with a number, come last: none of this is meant for them
  let words = honoured(openNames(closeNames(latin(text))) // the names first, as it has to find those with letters of honour
    .replace(/\s?[\u0610-\u0614]/g, '') // small letters of honour, which the page doesn't have
    // a sign that came back as stars or in part: behind these it was AS, elsewhere there is rather nothing
    .replace(/([इई]माम|अली|[ઇઈ]મામ|અલી|امام|علی) ?(?:★+|Ⓢ(?![Ⓐ-Ⓩ]))/g, '$1 ⒶⓈ')
    .replace(/\s?★+/g, '')
    .replace(/([\p{L}\p{M}])(?=[Ⓐ-Ⓩ])|([Ⓐ-Ⓩ])(?=[\p{L}\p{M}])/gu, '$& ') // a word that it set close to a sign
    .replace(/([Ⓐ-Ⓩ]+)(?:\s+\1(?![Ⓐ-Ⓩ]))+/g, '$1') // now and then it says one twice
    .replace(/[Ⓐ-Ⓩ]+/g, (sign) => (TITLE.test(ownOf(sign)) || NAMED.test(ownOf(sign)) ? ownOf(sign) : sign))) // one whom the letters of honour belong to
    .replace(/[Ⓐ-Ⓩ]+/g, (sign) => ownOf(sign) || (waits(kept[opened(sign)]) ? sign : asOne(kept[opened(sign)])) || (HONOUR.test(sign) ? opened(sign) : ''))
    // it leaves spaces where it put a sentence together again, round a link for instance
    .replace(/[ \u00a0]+(?=[,.;:!?%)”’»،؛؟۔।]+(?:\s|$))/g, '')
    .replace(/([(“‘«])[ \u00a0]+/g, '$1');
  const put = (rules, now) => rules.reduce((all, [these, right]) => all.replace(these, right), now);
  words = put(last, put(first, openNames(replaced(closeNames(ended(put(first, quoted(words)))), wrong)))); // (a correction may have to do with them, before or after)
  words = words.replace(/\b([A-Z]{2,})((?: [^\s()]+)?) \(\1\)/g, '$1$2'); // it has put the letters in the place of the words that they stand for, and says them twice
  return ended(numbered(words).replace(/[Ⓐ-Ⓩ]+/g, (sign) => asOne(kept[opened(sign)]) || ''));
}

/** Words of the page, or an answer of Google's? An answer has signs in it, or letters of the language */
const isAnswer = (words) => SIGN.test(words) || LETTERS[LANGUAGES[language].letters].test(words);
const LETTERS = { devanagari: /[\u0900-\u097f]/, gujarati: /[\u0a80-\u0aff]/, arabic: /[\u0600-\u06ff]/ };
const ATTRIBUTES = ['alt', 'aria-label', 'title', 'placeholder'];
const LEFT = '[translate="no"], title, script, style, noscript, textarea, iframe, .skiptranslate';
const BRIEF = 'a, button, h1, h2, h3, h4, dt, label, summary, figcaption, .eyebrow, .label, .figure p'; // Google ends a name with a full stop
const ENDED = /[.!?:…][”"’)]*\s*$/;
const unstopped = (words) => words.replace(/\s*[۔।]\s*$/, '').replace(/^([^.]+)\.\s*$/, '$1');
const given = new WeakMap(); // a text, or an element with its attributes -> what stands there for Google to read
const asked = new Map(); // that -> the words of the page
const stopped = new WeakSet(); // of the brief ones those that do end with one
const closed = new WeakSet(); // elements that Google has nothing more to do with, for the words that stand in them now
const figures = new Map(); // the words of a drawn fact -> what was set large in them
let answered; // it has put its first words into the page

/** isFirst: on the first round all there is are words of the page, whatever letters they have */
function text(node, isFirst) {
  const el = node.parentElement;
  if (!el || given.get(node) === node.data || (!closed.has(el) && el.closest(LEFT))) return;
  const isCopy = el.nodeName !== 'FONT' && !given.has(node) && !!el.closest('.lightbox'); // the words of a photo, where it is shown large
  if (isCopy) {
    stopped.delete(el);
    el.classList.remove('words-sealed');
    if (asked.has(node.data)) node.data = asked.get(node.data); // they still wait for their answer on the page, and get one of their own
  }
  if (el.nodeName === 'FONT' || (!isFirst && isAnswer(node.data))) {
    let words = isCopy && !SIGN.test(node.data) ? node.data : fromGoogle(node.data); // a copy is right already
    const brief = el.closest(BRIEF);
    if (brief && !stopped.has(brief)) words = unstopped(words);
    write(node, words, isCopy);
    if (isCopy) leave(el);
    const fact = el.closest('.fact-words');
    if (figures.has(fact)) figure(node, fact);
    leftovers(el);
    answered();
    return;
  }
  if (/\S/.test(node.data) && closed.delete(el)) { // other words have come into it, as into the button under what a search finds
    el.removeAttribute('translate');
    el.classList.remove('notranslate');
  }
  let words = forGoogle(node.data);
  if (/[Ⓐ-Ⓩ\d]/.test(words) && !/[a-z]{2}/i.test(words) && isAlone(node)) { // a name or a number by itself: Google has nothing to do here
    leave(el);
    unasked.set(node, node.data);
    return write(node, fromGoogle(words), !isFirst);
  }
  words = asItIs(words);
  const brief = el.closest(BRIEF); // (the stop of a sentence can come back inside a link that has the sentence's other words behind it)
  if (brief && (ENDED.test(words) || (brief.localName === 'a' && /[.!?]/.test(brief.nextSibling?.data)))) stopped.add(brief);
  const was = node.data;
  if (words !== was) asked.set(words, was);
  const put = (these) => {
    given.set(node, these);
    if (these !== node.data) node.data = these;
    if (SIGN.test(words)) el.classList.toggle('words-sealed', these === words); // nobody should see a sign: languages.css
  };
  put(words);
  const isAsItWas = words === was;
  if (isAsItWas && !/[a-z]{2}/i.test(was)) return; // there is nothing to answer
  const has = (these) => node.isConnected && node.data === these;
  unanswered.add({
    el, isAsItWas, isOpen: () => has(words),
    put: (isOurs) => { if (has(isOurs ? words : was)) put(isOurs ? was : words); },
    ask: !askedAgain.has(el) && !el.closest('[aria-label]') && (() => { // (inside something with a label Google's script finds nothing new: there the late answer is the only one)
      const again = document.createTextNode(was);
      node.replaceWith(again);
      text(again, true);
    }),
  });
}
/** What stands here now is final. (The newer translator would take it for something new, and read it as if it were English.)
    isWithOthers: it came into the page together with more, as what a search finds does. The older translator looks at none of what was
    changed together with something that has this class */
function write(node, words, isWithOthers) {
  const el = node.parentElement;
  el.closest('.words-sealed')?.classList.remove('words-sealed');
  if (words !== node.data) {
    given.set(node, words);
    if (el.nodeName !== 'FONT' && !isWithOthers) close(el);
    node.data = words;
  }
  const title = el.closest('h1');
  if (title) entitle(title);
}
function close(el) {
  el.classList.add('notranslate');
  closed.add(el);
}
/** The same for what comes into the page later, where the older translator must not find that class */
function leave(el) {
  el.setAttribute('translate', 'no');
  closed.add(el);
}
/** The tab says what the title of the page says, and the name of the site where it stood in English. (What stands in the head Google
    reads on one page and not on the next) */
const inEnglish = document.title;
function entitle(h1) {
  const words = h1.innerText.replace(/\s+/g, ' ').trim();
  if (SIGN.test(words)) return; // the rest of it is still to come
  const name = document.querySelector('.site-title').textContent.trim();
  const own = names.find((one) => one.name === name)?.own || name;
  document.title = words.includes(own) ? words : inEnglish.startsWith(`${name} — `) ? `${own} — ${words}` : `${words} — ${own}`;
}
/** Is there no other word in the heading, the line, the button that it stands in? */
function isAlone(node) {
  const isAll = (el) => el && !/\p{L}/u.test(el.textContent.replace(node.data, ''));
  let box = node.parentElement;
  if (!isAll(box)) return false;
  while (isAll(box.parentElement)) box = box.parentElement;
  return getComputedStyle(box).display !== 'inline';
}
/** A sign that comes back as it was, in a part of a sentence that has nothing else, is no news to anyone */
const waiting = new Set();
const isAddress = (node) => !!node.parentElement.closest('a[translate="no"]');
const OPENS = /(?:[([“‘]|\s["'])$/;
const CLOSES = /^\s*(?:[,.;:!?،؛؟۔।](?:\s|$)|[)\]])/;
function leftovers(el) {
  const tidy = (node, words) => { if (node.data !== words && !node.parentElement.closest(LEFT)) write(node, words); };
  if (!waiting.size) setTimeout(() => {
    for (const box of waiting) {
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let last;
      while (walk.nextNode()) {
        const node = walk.currentNode;
        // (the newer translator answers the title of a card before its words: those are a question until then, and no answer)
        if (SIGN.test(node.data) && !(given.get(node) === node.data && /[a-z]{2}/i.test(node.data))) write(node, fromGoogle(node.data));
        // a comma may begin a piece of its own, and the piece before it end with a space. Nor is there one behind an opening bracket
        if (last && CLOSES.test(node.data)) {
          tidy(last, last.data.trimEnd());
          tidy(node, node.data.trimStart());
        } else if (last && OPENS.test(last.data)) {
          const [mark] = /["']$/.exec(last.data) || ['']; // what it opens there is closed in here
          tidy(node, quoted(mark + node.data.trimStart()).slice(mark.length));
        }
        // before an address, which stays as it is, Google leaves out the space, and behind it, in Marathi, one full stop becomes three
        if (last && isAddress(node) && !isAddress(last) && /[\p{L}\p{M}.,:;!?\u0964\u06d4\u060c]$/u.test(last.data)) write(last, `${last.data} `);
        if (last && isAddress(last) && node.data === '...') write(node, '.');
        last = node;
      }
      const links = [...box.querySelectorAll('a')];
      for (const link of links) {
        apart(link);
        // where the words of a link belong elsewhere in the sentence the older translator sets a copy there, and leaves this one empty
        const isEmpty = link.querySelector('font') && !link.textContent.trim() && !link.querySelector('img, svg');
        link.classList.toggle('words-gone', !!isEmpty && links.some((other) => other.textContent.trim() && other.getAttribute('href') === link.getAttribute('href')));
      }
    }
    waiting.clear();
  }, 400);
  waiting.add(el.closest('p, li, h1, h2, h3, h4, dd, dt, td, th, blockquote, figcaption, button, a') || el);
}
/** Google may put the space before the next word into a link. It belongs behind it, or the arrow that stands there begins a line alone */
function apart(link) {
  const walk = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
  let last;
  while (walk.nextNode()) last = walk.currentNode;
  const next = link.nextSibling;
  if (!next || !last || !/\S\s+$/.test(last.data) || link.closest(LEFT)) return;
  write(last, last.data.replace(/\s+$/, ''));
  if (!/^(?:\s|[,.;:!?)”’»،؛؟۔।])/.test(next.textContent)) link.after(' ');
}
/** The number of a fact is large again in the sentence that Google made of it, which may have it elsewhere, and in figures of its own */
function figure(node, fact) {
  const large = figures.get(fact);
  const plain = node.data.replace(/[०-९૦-૯۰-۹٠-٩]/g, (one) => String((one.charCodeAt(0) - (/[०-९]/.test(one) ? 0x966 : /[૦-૯]/.test(one) ? 0xae6 : /[۰-۹]/.test(one) ? 0x6f0 : 0x660))));
  const numbers = (large.textContent.match(/\d[\d,.]*/g) || []).map((one) => (plain.includes(one) ? one : one.replace(/,/g, ''))); // 2,500 may be 2500
  if (!numbers.length) return figures.delete(fact);
  const end = numbers[numbers.length - 1];
  const place = (one, at) => { // not the 5 of 2025, nor the one of 3.5
    let i = plain.indexOf(one, at);
    while (i >= 0 && (/\d[.,]?$/.test(plain.slice(0, i)) || /^[.,]?\d/.test(plain.slice(i + one.length)))) i = plain.indexOf(one, i + 1);
    return i;
  };
  const from = place(numbers[0], 0);
  const last = place(end, from);
  if (from < 0 || last < 0 || last - from > 14) return; // it may be in another part of the sentence
  figures.delete(fact);
  if (node.parentElement === fact) fact.classList.add('notranslate');
  const number = node.splitText(from);
  given.set(node, node.data);
  const rest = number.splitText(last - from + end.length);
  for (const piece of [number, rest]) given.set(piece, piece.data);
  const it = large.cloneNode();
  if (!/\s/.test(number.data)) it.style.whiteSpace = 'nowrap'; // 2026–2027 stays on its line. With words in it, it may need a second one
  number.replaceWith(it);
  it.append(number);
}
function attribute(el, name) {
  let was = el.getAttribute(name);
  const set = (words) => {
    given.set(el, { ...given.get(el), [name]: words });
    if (words !== was || el.getAttribute(name) !== was) el.setAttribute(name, words);
  };
  const question = given.get(el)?.[name];
  if (!was || question === was || el.closest(LEFT)) return;
  const isCopy = name === 'alt' && !question && el.closest('.lightbox'); // (see above)
  if (isCopy && asked.has(was)) was = asked.get(was);
  if (isAnswer(was)) {
    if (isCopy) el.setAttribute('translate', 'no');
    const words = isCopy && !SIGN.test(was) ? was : fromGoogle(was);
    return set(question && !ENDED.test(question) ? unstopped(words) : words);
  }
  const words = asItIs(forGoogle(was));
  if (words !== was) asked.set(words, was);
  set(words);
  const has = (these) => el.getAttribute(name) === these;
  if (words !== was) unanswered.add({ el, isAtOnce: true, isOpen: () => has(words), put: (isOurs) => { if (has(isOurs ? words : was)) set(isOurs ? was : words); } });
}
/** Where no answer comes, because the connection is gone or Google has had enough, the words of the page are there again. What is
    far from the window, or beside it in a row of photos, Google only reads when that comes near; the descriptions of photos it
    reads at once */
const unanswered = new Set();
const askedAgain = new WeakSet(); // elements with words whose answer got lost on its way: see below
const unasked = new Map(); // the names that stand by themselves -> as they were
let isOnPaper;
function undo(one) {
  one.put(true);
  if (!one.isAtOnce || !one.el.textContent.trim()) close(one.el); // without its signs it is nothing for Google any more; but what stands inside something with a label is
}
/** Where an answer gets lost on its way, Google's script never asks for its texts again: for them it has to be a new one. Once, and not
    while there is no connection. After that the words of the page are good enough */
function giveUp() {
  if (isOnPaper) return;
  const lost = [];
  for (const one of unanswered) {
    const { top, bottom, left, right } = one.el.getBoundingClientRect();
    const middle = (left + right) / 2;
    if (!one.isOpen()) unanswered.delete(one);
    else if (!one.isAtOnce && (top === bottom || bottom < 0 || top > innerHeight || middle < 0 || middle > innerWidth || getComputedStyle(one.el).visibility === 'hidden')) one.isLate = false;
    else if (!one.isLate) one.isLate = true;
    else if (one.ask && navigator.onLine !== false) lost.push(one);
    else if (!one.isAsItWas) undo(one); // (its signs should not stay there. Other words may wait)
  }
  for (const one of lost) {
    askedAgain.add(one.el);
    unanswered.delete(one);
  }
  // all at once, as pieces of one sentence belong together; but not with the above: Google's script overlooks everything that happens
  // together with a class that has "translate" in it
  if (lost.length) setTimeout(() => { for (const one of lost) if (one.isOpen()) one.ask(); });
}
function giveUpAll() {
  for (const one of unanswered) if (one.isOpen()) undo(one);
  for (const [name, words] of unasked) if (name.isConnected) write(name, words);
}
/** On paper nothing is answered any more: there the words of the page stand, until it is printed */
function forPaper({ type }) {
  isOnPaper = type === 'beforeprint';
  for (const one of unanswered) one.put(isOnPaper);
}
function each(root, isFirst) {
  if (root.nodeType === 3) return text(root);
  if (root.nodeType !== 1) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walk.nextNode()) texts.push(walk.currentNode);
  for (const node of texts) text(node, isFirst);
  for (const el of [root, ...root.querySelectorAll('[alt], [aria-label], [title], [placeholder]')]) for (const name of ATTRIBUTES) if (el.hasAttribute(name)) attribute(el, name);
}
/** A word that is kept in one line, the number of a fact that is set large, the opening of a story in three lengths: all these have
    elements of their own (lib/words.tsx, facts.tsx, StoryCard.tsx). For Google those are pieces of a sentence, whose order it gets wrong, and it
    eats the spaces between them */
function sentences() {
  for (const fact of document.querySelectorAll('.fact-words')) {
    if (fact.closest(LEFT) || fact.querySelector('a, em, [translate="no"]')) continue;
    const large = fact.querySelector('.fact-figure');
    if (large) figures.set(fact, large.cloneNode(true));
    fact.textContent = fact.textContent;
  }
  for (const opening of document.querySelectorAll('.story-opening')) {
    if (opening.closest(LEFT)) continue;
    const whole = document.createElement('span');
    whole.textContent = opening.textContent;
    opening.replaceChildren(whole);
  }
  // A line in a box that begins with its link ("Click here for the form") can be pressed everywhere (looks/lists.css): so all of it is
  // the link. Google would set the two words elsewhere in the sentence, as a second link, and leave the first one empty
  for (const line of document.querySelectorAll('.action')) {
    const links = line.querySelectorAll('a');
    if (links.length === 1 && !line.closest(LEFT)) while (links[0].nextSibling) links[0].appendChild(links[0].nextSibling);
  }
  // a link that is kept in one piece ("contact us") would be a sentence by itself, and the words before and after it others
  for (const link of document.querySelectorAll('main a')) {
    const hasWords = [...link.parentNode.childNodes].some(({ nodeType, data }) => nodeType === 3 && /\p{L}/u.test(data));
    if (hasWords && !link.closest(LEFT) && getComputedStyle(link).display === 'inline-block') link.style.display = 'inline';
  }
  const share = document.querySelector('.story-pass button'); // "Share this story", of which a phone shows the first word
  if (share && !share.closest(LEFT)) {
    const words = share.querySelector('span');
    const rest = words.querySelector('i');
    if (rest && getComputedStyle(rest).position === 'absolute') rest.remove();
    words.textContent = words.textContent.trim();
    // Once it has translated the label of something, the older translator never looks at what comes into it later: "Link copied"
    share.removeAttribute('aria-label');
  }
  const caption = document.querySelector('.lightbox figcaption'); // nor at the words of a photo that is shown large: they are its label now
  if (caption && !caption.closest(LEFT)) {
    caption.id = 'photo-words';
    caption.closest('.lightbox').removeAttribute('aria-label');
    caption.closest('.lightbox').setAttribute('aria-labelledby', caption.id);
  }
  document.querySelector('.lightbox-count')?.setAttribute('translate', 'no'); // "3 / 16"
  for (const piece of document.querySelectorAll('.one-word, .dash, .unbroken, main strong')) {
    if (piece.localName === 'strong' && piece.textContent.length > 1) continue; // (the large E of "Educate")
    if (!piece.closest(LEFT)) piece.replaceWith(...piece.childNodes);
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
  const comments = [];
  while (walk.nextNode()) comments.push(walk.currentNode);
  comments.forEach((comment) => comment.remove());
  document.body.normalize();
}
/** Small capitals over a title or on a button: letters that have none would be too small to read in that size. (The names of the menu
    are small capitals only as long as they stand in a row: languages.css) */
function enlarge() {
  const rem = parseFloat(getComputedStyle(html).fontSize);
  // (what is in a language of its own has its own letters: by now all that stays in English says so)
  const small = [...document.body.querySelectorAll('*')].filter((el) => getComputedStyle(el).textTransform === 'uppercase' && getComputedStyle(el.parentElement).textTransform !== 'uppercase' && !el.closest('body [lang], .menu'));
  const sizes = small.map((el) => (1.25 * parseFloat(getComputedStyle(el).fontSize)) / rem);
  small.forEach((el, i) => { el.style.fontSize = `${sizes[i].toFixed(3)}rem`; });
}
/** A page that stays in English says so, under the bar. (The words of its photos stay so, too, where one is shown large) */
const stays = document.querySelector('main[translate="no"]');
function explain() {
  if (stays) document.querySelector('.lightbox figure')?.setAttribute('translate', 'no');
  const words = stays?.dataset.english;
  if (!words) return;
  const line = document.createElement('p');
  line.className = 'words-english';
  line.textContent = words;
  document.querySelector('.site-header').after(line);
}
/** What the page counts by itself: the numbers that grow, "3 / 16" under the photos (public/site.js writes them, and asks for this),
    and those of its lists. (They have a style of their own: Chrome goes on with one that it has used, whatever that becomes) */
function count() {
  window.zhNumbered = numbered;
  for (const el of document.querySelectorAll('[data-count], .carousel-count, .lightbox-count')) {
    el.lang = language;
    el.dir = 'ltr'; // 25+
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) walk.currentNode.data = numbered(walk.currentNode.data);
  }
  const style = document.createElement('style');
  const symbols = figuresOf().map((one) => `'${one}'`).join(' ');
  style.textContent = `@counter-style theirs { system: numeric; symbols: ${symbols}; } :root { --numbers: theirs; } :where(main ol) { list-style-type: theirs; }`;
  document.head.append(style);
}
/** All of the page, and whatever comes to it later: Google sees it after this, and its answers come by here */
let watched;
function watch() {
  watched = true;
  explain();
  for (const el of document.querySelectorAll('[translate="no"]')) {
    if (!el.lang) el.lang = 'en'; // for whoever has the page read aloud, and for languages.css
    el.classList.add('notranslate'); // the newer translator overlooks the attribute where the parent has words of its own
  }
  const title = document.querySelector('title');
  title.setAttribute('translate', 'no');
  title.className = 'notranslate';
  // what someone looked for is not for Google: the search says what it found once more, now without those words (public/search.js)
  for (const said of document.querySelectorAll('.search-summary')) if (said.textContent) {
    said.textContent = '';
    said.closest('form').querySelector('input').dispatchEvent(new Event('input'));
  }
  sentences();
  enlarge();
  each(html, true);
  new MutationObserver((changes) => {
    for (const { type, target, attributeName, addedNodes } of changes) {
      if (type === 'attributes') attribute(target, attributeName);
      else for (const node of type === 'characterData' ? [target] : addedNodes) each(node);
    }
  }).observe(html, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });

  addEventListener('beforeprint', forPaper);
  addEventListener('afterprint', forPaper);
}

/* ---------- the letters ---------- */
const ours = (file) => new URL(file + new URL(import.meta.url).search, import.meta.url); // with the same stamp as this one
const settled = (work, most) => Promise.race([work.catch(() => {}), new Promise((done) => setTimeout(done, most))]);

/** Where the file of the site's own typeface for these words is: its name is the first in the list, and its rules stand in the page */
function ownFile(variable) {
  const plain = (words) => words.split(',')[0].replace(/["']/g, '').trim();
  const was = html.className;
  html.classList.remove('letters--plain'); // chosen under the cog, and perhaps not for long
  const own = plain(getComputedStyle(html).getPropertyValue(variable));
  html.className = was;
  for (const { sheet: itsSheet } of document.querySelectorAll('head style')) for (const { style } of itsSheet?.cssRules || []) {
    if (!style?.getPropertyValue('unicode-range') || plain(style.getPropertyValue('font-family')) !== own) continue;
    if (style.getPropertyValue('font-style') !== 'italic' && /U\+0{1,4}-(?:00)?FF\b|U\+(?:00)?\?\?/i.test(style.getPropertyValue('unicode-range'))) return style.getPropertyValue('src');
  }
}
/** The typefaces of these letters, before the site's own, which have none of them. Google's list also has Latin ones: not those.
    Their space is the site's own: Safari measures a line by the first typeface that has one, or else by the first of all, and
    what is in Latin letters, like the name in the bar, would stand higher or lower than in English */
async function faces({ titles, text: words }) {
  const wanted = [['Their titles', titles, '--font-display'], ['Their text', words, '--font-primary']].filter(([, face]) => face);
  const list = async (face) => (await fetch(`https://fonts.googleapis.com/css2?family=${face.replaceAll(' ', '+')}&display=swap`)).text();
  const lists = await Promise.all(wanted.map(async ([name, [face, size, figures], variable]) => {
    const [all, ten] = await Promise.all([list(face), figures ? list(`${figures}&text=${figuresOf().join('')}`) : '']);
    const theirs = all.split('/* ').filter((part) => /^(devanagari|gujarati|arabic) /.test(part)).concat(ten || []) // (the last one counts)
      .map((part) => part.slice(part.indexOf('@font-face')).replace(/font-family:[^;]*;/, `font-family: '${name}';`));
    const file = ownFile(variable);
    const space = file && theirs[0]?.replace(/src:[^;]*;/, () => `src: ${file};`).replace(/unicode-range:[^;]*;/, 'unicode-range: U+20;');
    return theirs.map((part) => part.replace('{', `{ size-adjust: ${size}%;`)).join('') + (space || '');
  }));
  const style = document.createElement('style');
  style.textContent = lists.join('');
  document.head.append(style);
  if (!language) return; // it has come to nothing meanwhile
  const use = () => {
    const isPlain = !language || window.zhView.has('plain'); // chosen under the cog: the plain letters of the device
    for (const [name, , variable] of wanted) {
      html.style.removeProperty(variable);
      if (!isPlain) html.style.setProperty(variable, `'${name}', ${getComputedStyle(html).getPropertyValue(variable)}`);
    }
  };
  use();
  document.addEventListener('view', use);
  await document.fonts.load("1em 'Their titles'", document.querySelector(`[data-language="${language}"]`).textContent + figuresOf().join(''));
}
let sheet;
let worn; // where the words of the page stay in English the rules for them are off, and only those for the frame around them count
function dress(own) {
  const place = stays ? 'frame' : 'in';
  worn = [`${place}-other-letters`, `${place}-${own.letters}`];
  html.classList.add(...worn);
  sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = ours('languages.css');
  document.head.append(sheet);
  return Promise.all([new Promise((done) => {
    sheet.onload = sheet.onerror = () => {
      window.zhView.apply(); // larger letters, chosen under the cog, count for the widths in this sheet too
      done();
    };
  }), faces(own).catch(() => {})]); // without those typefaces the device has letters of its own
}
function undress() {
  html.classList.remove(...worn);
  sheet.remove();
  told?.remove();
  told = undefined;
  language = '';
  document.dispatchEvent(new Event('view'));
}

/* ---------- the choice ---------- */
/** Google's script knows the language by a cookie. It sets some of that name itself, for the whole address and for the one above it */
function cookie(code) {
  const names = location.hostname.split('.');
  const above = names.map((_, i) => names.slice(i).join('.')).filter((name) => /[a-z]/i.test(name) && name.includes('.'));
  const home = new URL('.', import.meta.url).pathname;
  for (const path of new Set(['/', home])) for (const domain of ['', ...above.map((name) => `; domain=${name}`)]) document.cookie = `googtrans=; path=${path}${domain}; max-age=0`;
  if (code) document.cookie = `googtrans=/en/${code}; path=${home}; samesite=lax`;
}
function remember(code) {
  try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY); } catch { /* then it is for this page only */ }
}
/** What this tab remembers of it. failed: Google gave no answer on the page before this one. rest: nor on this one, before it was
    fetched anew. Tells whether that stood there before */
function mark(word, isSo) {
  try {
    const before = sessionStorage.getItem(`${KEY}:${word}`);
    if (isSo) sessionStorage.setItem(`${KEY}:${word}`, '1'); else sessionStorage.removeItem(`${KEY}:${word}`);
    return Boolean(before);
  } catch { return word === 'failed'; }
}
/** After so much time, and only what passes while the page is seen: a tab that was opened behind another one is slow */
function limit(time, act) {
  let clock;
  const start = () => {
    clearTimeout(clock);
    if (!document.hidden) clock = setTimeout(act, time);
  };
  start();
  document.addEventListener('visibilitychange', start);
  return () => {
    clearTimeout(clock);
    document.removeEventListener('visibilitychange', start);
  };
}

/** Google's script puts its answers into the page; true when the first of them are there */
function translated(code) {
  cookie(code);
  const settings = fetch(ours('languages.json')).then((answer) => answer.json()).then(learn).then(() => true, () => false);
  return new Promise((done, fail) => {
    let isOver;
    const end = (isThere) => { isOver = true; done(isThere); };
    const fails = () => end(false);
    let inTime = limit(15000, fails); // for all of its scripts: the first one only fetches the others, which may be blocked
    answered = () => {
      answered = () => {};
      inTime();
      setTimeout(end, 120, true); // the words in view come all at once, or nearly
      setInterval(giveUp, 3000);
    };
    const place = document.createElement('div');
    place.id = 'google-translate';
    place.hidden = true;
    document.body.append(place);
    window.zhTranslate = async () => {
      const hasLearned = await settings;
      if (isOver || watched) return; // too late: the page has stayed as it is. Or an earlier try has come after all, and does it
      if (!hasLearned) return fails(); // it would get the names wrong
      inTime();
      inTime = limit(8000, fails);
      try {
        watch(); // not before now: whoever waits long for Google reads the English page as it was
        new window.google.translate.TranslateElement({ pageLanguage: 'en', autoDisplay: false }, place.id);
      } catch (error) { fail(error); }
    };
    const script = document.createElement('script');
    script.src = 'https://translate.google.com/translate_a/element.js?cb=zhTranslate';
    script.onerror = fails;
    document.head.append(script);
  });
}

/** Google doesn't answer: under the bar a line says so for a while */
function excuse() {
  const words = document.querySelector('.header-globe').dataset.missing;
  if (!words) return;
  const line = document.createElement('p');
  line.className = 'words-missing';
  line.setAttribute('role', 'alert');
  line.textContent = words;
  document.getElementById('languages').after(line);
  setTimeout(() => line.remove(), 9000);
}

/** Whoever hears the page is told that it is being translated, and then that it is: by the name of the language */
let told;
function tell(code, after) {
  const words = document.querySelector(`[data-language="${code}"]`).textContent + after;
  if (!told) {
    told = document.createElement('p');
    told.className = 'sr-only notranslate';
    told.setAttribute('role', 'status');
    told.setAttribute('translate', 'no');
    told.lang = code;
    document.body.append(told);
  }
  const line = told;
  setTimeout(() => { line.textContent = words; }, 100); // it has to be there before it says something
}

/** now: it has just been chosen, on this page. It tells which one the page is in after that */
export default function speak(code, now) {
  return turn(code, now).catch((error) => {
    // a browser that can't do something in here has the English page
    console.error(error);
    remember('');
    cookie('');
    if (watched) location.reload();
    else if (language) undress();
    html.classList.remove('words-turn', 'words-wait');
    return '';
  });
}
async function turn(code, now) {
  const isResting = mark('rest', false); // this page has just failed: it is English, and the next one tries again
  if (!LANGUAGES[code] || !document.querySelector(`[data-language="${code}"]`)) {
    remember('');
    cookie('');
    if (language) location.reload();
    html.classList.remove('words-turn');
    return '';
  }
  if (code === language) return code;
  if (!now && isResting) {
    html.classList.remove('words-turn');
    return '';
  }
  remember(code);
  if (language) { location.reload(); return code; } // out of one into another: by way of the English page
  language = code;
  if (now) {
    html.classList.add('words-wait');
    tell(code, ' …');
  }
  const letters = dress(LANGUAGES[code]);
  if (await translated(code)) {
    mark('failed', false);
    if (!stays) count();
    await settled(letters, 1500);
    for (const name of document.querySelectorAll('[data-language]')) {
      name.removeAttribute('aria-current');
      if (name.dataset.language === code) name.setAttribute('aria-current', 'true');
    }
    if (now) tell(code, '');
  } else {
    // it is blocked here, or there is no widget any more. Once may be chance: then this page stays English, and the next one tries again
    const isLast = mark('failed', true) || now;
    if (isLast) remember('');
    cookie('');
    excuse();
    if (watched) { // its words were changed, for Google to read: it has to be fetched anew
      if (!isLast) mark('rest', true);
      told?.remove();
      giveUpAll();
      html.classList.remove('words-turn', 'words-wait');
      setTimeout(() => location.reload(), 5000);
      return code;
    }
    undress();
  }
  html.classList.remove('words-turn', 'words-wait');
  return language;
}
