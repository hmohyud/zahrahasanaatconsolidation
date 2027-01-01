/**
 * The site's search: for the search page, the search in the bar and the page for a wrong address. It runs
 * in the visitor's browser, on public/search-index.json (made by scripts/build-search-index.mjs). First what counts
 * as found, then how a field answers whoever types in it. public/site.js fetches this when somebody turns to a search.
 * It goes to the browser as it stands, so nothing in it is newer than the phones of 2019 (such as "?.").
 *
 * A word is looked for at the beginning of words and in its other forms: donate also finds donation and
 * donating. A title counts more than a heading and a heading more than the text; a rare word counts more
 * than a common one, and a page a little more than a story.
 */

/** Words people search with that the page itself does not use. To add one: the page's address, and its words */
const ALSO = {
  'contribute.html': 'donate donation give money pay',
  'connect.html': 'contact email phone address',
  'apply.html': 'help aid support apply',
  'get-involved.html': 'volunteer',
  'financial.html': 'loan money',
  'food.html': 'rashan',
};
/** Words for things no page speaks of, at the page that comes closest. Visitors are told the word was not found */
const CLOSEST = {
  'contribute.html': 'zakat zakaat sadaqa sadaqah sadqa',
};
/** Words that say nothing about what someone is looking for */
const LITTLE = new Set(
  `a about all also am an and any are as at be been but by can could did do does each for from get had has have he her his how i if in
   into is it its just me more most my no not of on only or other our out s she should so some such t than that the their them then there
   these they this those to up us very was we were what when where which who why will with would you your`.split(/\s+/),
);

/**
 * A page of the site, or another site that the menu leads to: its address, the line over its title (the part of the
 * site it belongs to), its title, and its text by section, each [heading, words]
 * @typedef {{ u: string, e: string, t: string, b: [heading: string, text: string][] }} Doc
 *
 * A piece of text, and whether it is one of the words looked for
 * @typedef {{ text: string, found: boolean }} Piece
 *
 * `site` is the other site that a result is on
 * @typedef {{ href: string, over: string, title: Piece[], section: Piece[], excerpt: Piece[], site?: string }} Result
 *
 * `closest`: no page has all the words, these come closest. `missing`: the words that are on no page. `instead`: words
 * that were probably misspelt, each with the one looked for in its place
 * @typedef {{ count: number, results: Result[], closest: boolean, missing: string[], instead: [string, string][] }} Found
 */

/** A heading's own address on its page, as lib/url.ts makes it: "Why it matters" is at #why-it-matters */
const anchorOf = (heading) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- words ---------- */

const LETTERS = '[\\p{L}\\p{M}\\p{N}]+';
const PART = new RegExp(LETTERS, 'gu');
const WHOLE = new RegExp(`${LETTERS}(?:['’\\u2010\\u2011-]${LETTERS})*`, 'gu');
/** Without capitals, accents, vowel signs, hyphens and apostrophes */
const bare = (word) => word.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/** The words of a text and where they stand. "Well-being" is there three times: whole, and both its parts */
function wordsOf(text) {
  const word = (m, from = 0) => ({ word: bare(m[0]), at: from + m.index, to: from + m.index + m[0].length });
  return Array.from(text.matchAll(WHOLE)).flatMap((m) => {
    const parts = Array.from(m[0].matchAll(PART), (p) => word(p, m.index));
    return parts.length > 1 ? [word(m), ...parts] : parts;
  });
}

/** What the forms of a word have in common: donat for donate, donates, donation and donating */
function stem(word) {
  const spelt = word.replace(/^centre/, 'center').replace(/^programme/, 'program').replace(/is(e|ed|es|ing|ations?)$/, 'iz$1');
  if (spelt.length < 4) return spelt;
  if (/^appl[iy]/.test(spelt)) return 'apply';
  const one = spelt
    .replace(/^children$/, 'child')
    .replace(/^wom[ae]ns?$/, 'woman')
    .replace(/ies$/, 'y')
    .replace(/(ss|sh|ch|x)es$/, '$1')
    .replace(/([^siu])s$/, '$1');
  const root = one
    .replace(/(...t)ion(al)?$/, '$1')
    .replace(/^(.*[aeiouy].*..)(ing|ed)$/, '$1')
    .replace(/([bdglmnprt])\1$/, '$1')
    .replace(/(...)e$/, '$1');
  // iftaar is also written iftar, and taqreeb taqrib; but seed is not side
  return root.length > 4 ? root.replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u') : root;
}

/** How many letters to change, add, leave out or swap to make one word of the other */
function distance(a, b) {
  let [before, last] = [[], Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    [before, last] = [last, row];
  }
  return last[b.length];
}

/* ---------- searching ---------- */

/** How well the best of some words fits one that is looked for, from 0 to 1. `fits` is a map of those that do */
const best = (words, fits) => words.reduce((top, w) => Math.max(top, fits.get(w) || 0), 0);

/**
 * @param {Doc[]} docs
 * @returns {(query: string, limit?: number) => Found}
 */
function searcher(docs) {
  /** Every word of the site: its stem, how often it is there, and how it was written the first time */
  const known = new Map();
  const read = (text) =>
    wordsOf(text).map(({ word, at, to }) => {
      const entry = known.get(word) || { stem: stem(word), times: 0, written: text.slice(at, to) };
      entry.times++;
      known.set(word, entry);
      return word;
    });
  const pages = docs.map((doc) => ({
    doc,
    title: read(doc.t),
    // food.html is what "food" means here, though the page is called Nutrition & Ration
    address: read(doc.u.replace(/^https?:.*|^story-|[.]html$/g, '')),
    over: read(doc.e),
    also: read(ALSO[doc.u] || ''),
    closest: read(CLOSEST[doc.u] || ''),
    parts: doc.b.map(([heading, text]) => ({ heading: read(heading), text: read(text) })),
  }));

  function fitsOf(asked) {
    const root = stem(asked);
    const fits = new Map();
    known.forEach((entry, word) => {
      if (LITTLE.has(word) && word !== asked) return;
      const fit = word === asked ? 1 : entry.stem === root ? 0.9 : word.startsWith(asked) ? 0.7 : root.length > 3 && word.startsWith(root) ? 0.5 : 0;
      if (fit) fits.set(word, fit);
    });
    return fits;
  }

  /** "humrahekhair" is made of two words of the site: those words, or nothing if a word is not made of any. An end that
      is not made of any is tried only once, or a long word would take forever */
  function apart(word, tried = new Set()) {
    if (known.has(bare(word))) return [word];
    if (tried.has(word.length)) return;
    tried.add(word.length);
    for (let i = 3; i <= word.length - 3; i++) {
      const rest = known.has(bare(word.slice(0, i))) && apart(word.slice(i), tried);
      if (rest) return [word.slice(0, i), ...rest];
    }
  }

  /** The word of the site that a misspelt one is most like, if there is one */
  function nearest(asked) {
    const most = asked.length > 7 ? 2 : asked.length > 4 ? 1 : 0;
    let near;
    known.forEach(({ times }, word) => {
      if (Math.abs(word.length - asked.length) > most || word.length < 4) return;
      const far = distance(asked, word);
      if (far <= most && (!near || far < near.far || (far === near.far && times > near.times))) near = { word, far, times };
    });
    return near && near.word;
  }

  function scoreOf(page, fits) {
    let score = Math.max(14 * best(page.also, fits), 10 * best(page.title, fits), 10 * best(page.address, fits), 3 * best(page.over, fits));
    let times = 0;
    for (const part of page.parts) {
      score = Math.max(score, 5 * best(part.heading, fits), best(part.text, fits));
      for (const w of part.text) if (fits.has(w)) times++;
    }
    return score && score + Math.min(times, 5) / 5 + (page.doc.u.startsWith('story-') ? 0 : 1);
  }

  return (query, limit = Infinity) => {
    // "well-being" and "wellbeing" are one word if the site has it, two if not
    const or = (other) => (word) => (fitsOf(bare(word)).size ? [word] : other(word) || [word]);
    const asked = (query.slice(0, 100).match(WHOLE) || []).flatMap(or((word) => word.match(PART))).flatMap(or((word) => apart(word)));
    const telling = asked.filter((word) => !LITTLE.has(bare(word)));
    const terms = Array.from(new Set(telling.length ? telling : asked)).map((word) => {
      const own = fitsOf(bare(word));
      const like = own.size ? undefined : nearest(bare(word));
      const fits = like ? fitsOf(like) : own;
      const scores = pages.map((page) => scoreOf(page, fits));
      const on = scores.filter(Boolean).length;
      return { word, like, fits, scores, on, rare: Math.log(1 + pages.length / (on || 1)) };
    });
    const isFound = (word) => terms.some((term) => term.fits.has(word));

    const rows = pages.map((page, i) => {
      // a page whose whole name was asked for comes before one with a longer name
      const whole = Math.max(...[page.title, page.address].map((name) => {
        const words = name.filter((w) => !LITTLE.has(w));
        return words.filter(isFound).length / (words.length || 1);
      }));
      const score = terms.reduce((sum, term) => sum + term.rare * (term.scores[i] || (term.on ? 0 : 8 * best(page.closest, term.fits))), 4 * whole);
      return { page, score, words: terms.filter((term) => term.scores[i]).length };
    });
    const all = rows.filter((row) => row.words && row.words === terms.length);
    const found = (all.length ? all : rows.filter((row) => row.score > 0)).sort((a, b) => b.score - a.score).slice(0, all.length ? undefined : 8);

    /** A text in pieces, the words looked for apart */
    const marked = (text) => {
      const pieces = [];
      let at = 0;
      for (const w of wordsOf(text)) {
        if (w.at < at || !isFound(w.word)) continue;
        if (w.at > at) pieces.push({ text: text.slice(at, w.at), found: false });
        pieces.push({ text: text.slice(w.at, w.to), found: true });
        at = w.to;
      }
      return at < text.length ? [...pieces, { text: text.slice(at), found: false }] : pieces;
    };
    const drawn = ({ page: { doc, title, parts } }) => {
      // the section that has most of the words; failing that, the page's first words
      const weights = parts.map((part) => terms.reduce((sum, { fits }) => sum + 2 * best(part.heading, fits) + best(part.text, fits), 0));
      const top = Math.max(0, ...weights);
      const [heading, text] = doc.b[top ? weights.indexOf(top) : doc.b.findIndex(([, words]) => words)] || ['', ''];
      const inTitle = terms.every(({ fits }) => best(title, fits));
      const [, site] = /^https?:[/][/]([^/]+)/.exec(doc.u) || [];
      return {
        href: doc.u + (heading && top && !inTitle ? `#${anchorOf(heading)}` : ''),
        over: doc.e,
        title: marked(doc.t),
        section: top ? marked(heading) : [],
        excerpt: marked(excerpt(text, terms.map((term) => term.fits))),
        site,
      };
    };
    return {
      count: found.length,
      results: found.slice(0, limit).map(drawn),
      closest: !all.length,
      missing: terms.filter((term) => !term.on).map((term) => term.word),
      instead: terms.flatMap(({ word, like }) => (like ? [[word, known.get(like).written]] : [])),
    };
  };
}

const LENGTH = 170;
/** The part of a text where most of the words stand together, from the beginning of a sentence if one is near */
function excerpt(text, asked) {
  const hits = wordsOf(text).filter((w) => asked.some((fits) => fits.has(w.word)));
  const together = hits.map((hit) => asked.filter((fits) => hits.some((h) => h.at >= hit.at && h.to < hit.at + LENGTH - 40 && fits.has(h.word))).length);
  const hit = hits.length ? hits[together.indexOf(Math.max(...together))].at : 0;
  // a sentence ends at a word of some length: "Dr. Aziz" is not two
  const sentence = Array.from(text.slice(0, hit).matchAll(/[\p{L}\p{N})]{4}[.?!]["”’]? | — /gu), (m) => m.index + m[0].length).pop() || 0;
  const from = hit < 70 ? 0 : hit - sentence < 70 ? sentence : text.lastIndexOf(' ', hit - 40) + 1;
  if (from + LENGTH >= text.length) return (from ? '…\u00a0' : '') + text.slice(from);
  const to = Math.max(text.lastIndexOf(' ', from + LENGTH), hit);
  return `${from ? '…\u00a0' : ''}${text.slice(from, to).replace(/[\s,;:–—-]+$/, '')}\u00a0…`;
}

/* ---------- the field and its results ----------
   The form is drawn by components/SearchBox.tsx: once on the search page, and once in the sheet that opens from the bar.
   What comes from the index, the address or the field goes into the page as text, never as HTML. */

/** Where the site is */
const HOME = new URL('.', import.meta.url);
/** The index has the pages of this site by their names, and whole addresses only for other sites */
const addressOf = (href) => (/^https?:/.test(href) ? href.replace(/^http:/, 'https:') : HOME + href);

let index;
/** The pages there are. Fetched once; after a failure whoever asks next tries again */
const allPages = () => {
  index = index || fetch(`${HOME}search-index.json`).then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status)));
  index.catch(() => (index = undefined));
  return index;
};

const make = (name, className, ...inside) => {
  const el = document.createElement(name);
  if (className) el.className = className;
  el.append(...inside);
  return el;
};
const linkTo = (href, ...inside) => Object.assign(make('a', '', ...inside), { href: addressOf(href) });
/** Google translates this page (public/languages.js): what someone types is not for Google */
const isTranslated = () => /other-letters/.test(document.documentElement.className);
/** What was found, with the words that were looked for marked in it. (Each mark would be a piece of its own for Google to read) */
const marks = (pieces) => (isTranslated() ? [pieces.map(({ text }) => text).join('')] : pieces.map(({ text, found }) => (found ? make('mark', '', text) : text)));

/** @param {Result} result */
function rowOf({ href, over, title, section, excerpt, site }) {
  const link = linkTo(href, ...marks(title));
  if (site) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const arrow = document.querySelector('#mainNav .outward'); // the menu leads there, too
    if (arrow) link.append(arrow.cloneNode(true));
  }
  const row = make('li', '', make('p', 'search-over', over), make('h2', '', link));
  if (section.length) row.append(make('p', 'search-section', ...marks(section)));
  row.append(make('p', '', ...(site ? [`Another site: ${site}`] : marks(excerpt))));
  return row;
}

const quoted = (words) => words.map((w) => `“${w}”`).join(', ');

/** What a screen reader says, and everyone reads, when the results change. @param {Found} found */
function summary({ count, closest, missing, instead }) {
  const results = count === 1 ? '1 result' : `${count} results`;
  if (isTranslated()) {
    if (missing.length) return 'No page mentions that. The closest:';
    if (instead.length) return `No page mentions that. ${results} for similar words:`;
  }
  if (missing.length) return `No page mentions ${quoted(missing)}. The closest:`;
  if (closest) return 'No page has all of these words. The closest:';
  if (instead.length) return `No page mentions ${quoted(instead.map(([asked]) => asked))}. ${results} for ${quoted(instead.map(([, used]) => used))}:`;
  return results;
}

/** Whatever is typed is looked for at once. The arrow keys go from the field through the results and back */
function attend(form) {
  const quick = !!form.closest('dialog');
  const field = form.querySelector('input');
  const said = form.querySelector('.search-summary');
  const offered = form.querySelector('.search-results'); // on the search page: rows to begin from
  const list = make('ol', 'search-results');
  const more = make('button');
  more.type = quick ? 'submit' : 'button';
  // when it has nothing else, the sheet offers the site index
  const [over, title, text] = quick ? JSON.parse(form.dataset.instead) : [];
  const instead = quick ? [{ href: 'sitemap.html', over, title: [{ text: title }], section: [], excerpt: [{ text }] }] : [];
  let search, coming, failed, all, soon;

  /** What to say, the rows to show, and how many there would be */
  const answer = (asked) => {
    if (asked.length < 2) return ['', [], 0];
    if (!search) return failed ? ['The search could not be loaded.', instead, 0] : ['Searching…', [], 0];
    const found = search(asked, quick ? 6 : all ? undefined : 20);
    return found.count ? [summary(found), found.results, found.count] : [form.dataset.none, instead, 0];
  };
  const draw = () => {
    clearTimeout(soon);
    soon = 0;
    const [words, rows, count] = answer(field.value.trim());
    if (said.textContent !== words) said.textContent = words;
    if (offered) offered.hidden = count > 0;
    list.textContent = '';
    list.append(...rows.map(rowOf));
    list.hidden = !rows.length;
    more.textContent = quick ? `All ${count} results` : `Show all ${count} results`;
    more.hidden = count <= rows.length;
    // the search page's address keeps up, so that coming back to it brings the results back
    if (!quick && search) history.replaceState(history.state, '', location.pathname + (field.value && `?q=${encodeURIComponent(field.value)}`));
  };
  /** Gets the search ready. Whoever comes to the field is about to type */
  const prepare = () => {
    coming = coming || allPages()
      .then((pages) => { search = searcher(pages); })
      .catch(() => { failed = true; coming = undefined; }) // the next letter tries again
      .then(draw);
  };
  const ask = () => {
    all = failed = false;
    prepare();
    clearTimeout(soon);
    soon = setTimeout(draw, 30); // the letter first, then what it changes
  };

  form.append(list, more);
  field.addEventListener('focus', prepare);
  field.addEventListener('input', ask);
  more.addEventListener('click', () => {
    if (quick) return; // on to the search page, with all the results
    const shown = list.children.length;
    all = true;
    draw();
    list.children[shown].querySelector('a').focus(); // the button has done its work and goes: on at the first of the new results
  });
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (soon) draw(); // what the last letter found comes first
    const stops = [...form.querySelectorAll('input, a, button')].filter((el) => !el.closest('[hidden]'));
    const next = stops[stops.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
  });
  form.addEventListener('submit', (e) => {
    if (quick && field.value.trim()) return; // on to the search page, with all the results
    e.preventDefault();
    if (matchMedia('(pointer: coarse)').matches) field.blur(); // the results are there: the keyboard may go
  });

  // the search page may be opened with a search in its address; and somebody may have typed before this was there
  if (!quick && !field.value) field.value = new URLSearchParams(location.search).get('q') || '';
  draw();
  if (field.value || document.activeElement === field) prepare();
}

/* ---------- a wrong address ----------
   The pages whose names come closest to it stand first in the list (components/NotFoundView.tsx) */

/** The words of the address: "/en/education/higher_educaton.html" asks for "education higher educaton" */
function wordsOfAddress() {
  try {
    const path = decodeURIComponent(location.pathname.slice(HOME.pathname.length));
    return (path.replace(/[.][a-z]+$/i, '').match(PART) || []).filter((word) => word.length > 2).join(' ');
  } catch (e) {
    return ''; // not a proper address
  }
}

async function suggest(list) {
  const asked = wordsOfAddress();
  if (!asked) return;
  const offered = [...list.children].map((row) => {
    const { origin, pathname, href } = row.firstElementChild;
    return { u: origin === HOME.origin ? pathname.slice(HOME.pathname.length) : href, t: row.textContent, e: '', b: [], row };
  });
  const others = (await allPages()).filter(({ u }) => !/^https?:/.test(u) && !offered.some((page) => page.u === u));
  const pages = [...offered, ...others.map(({ u, t }) => ({ u, t, e: '', b: [] }))];
  const closest = searcher(pages)(asked, 3).results.map(({ href }) => {
    const { u, t, row = make('li', '', linkTo(u, t)) } = pages.find((page) => page.u === href);
    row.className = 'closest';
    return row;
  });
  list.prepend(...closest);
}

document.querySelectorAll('.search[data-none]').forEach(attend);
document.querySelectorAll('[data-closest]').forEach((list) => suggest(list).catch(() => {})); // offline the list stays as it is
