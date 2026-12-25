/**
 * Proves that a drawn fact says what its sentence says (lib/facts.ts, components/blocks/medallion.tsx, stem.tsx, signs.tsx):
 *   1. the facts that stood on the site when this was written, and sentences made to mislead, are read as a
 *      person would read them;
 *   2. a drawn card has every word of its list, once and in its order: the site's cards as they are now, and cards
 *      of two to nine facts, short and long;
 *   3. a list that nobody chose a look for gets the one that suits it, and without a box it is type alone;
 *   4. there are as many grains, petals or leaves in a drawing as its sentence counts;
 *   5. no number, however large or odd, makes a page that is slow to open or cannot be drawn at all.
 * Run: npx tsx cms/tests/facts.test.ts
 */
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import * as tmdx from '@tinacms/mdx';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CoverCard } from '../../components/blocks/cards';
import { bodyField } from '../../lib/blocks.mjs';
import { textOf } from '../../lib/compose';
import { drawnLook, numberIn, readFact, type Drawing } from '../../lib/facts';

// The site's page code is written for Next, which supplies React to it; here it has to be put in reach by hand.
(globalThis as any).React = React;

let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};

/* ---- 1. reading */

const say = (d: Drawing): string => {
  if (d.kind === 'count') return `${d.n}${d.most ? ` of ${d.most}` : ''} ${d.of}`;
  if (d.kind === 'round') return `${d.of === 12 ? 'months' : 'days'} ${d.on.map((i) => i + 1).join(' ')}`;
  if (d.kind === 'turns') return `${d.n} ${d.clock ? 'hours' : 'years'}`;
  if (d.kind === 'steps') return `${d.n} steps`;
  if (d.kind === 'share') return `${d.part}${d.of ? ` of ${d.of}` : ''}`;
  return d.kind;
};

/** A sentence with its figure in brackets, and what is drawn */
const FACTS: Record<string, [sentence: string, drawn: string][]> = {
  health: [
    ['[120] people attended the inaugural paediatric surgery and neuro-rehabilitation camp in Raigad district (February 2026)', '120 people'],
    ['[46] children seen and over 60 specialist consultations completed at the inaugural camp', '46 people'],
    ['[8] children identified for surgery — all successfully treated at partner hospitals', '8 people'],
    ['[5] referral cases connected to appropriate specialist centres', '5 things'],
    ['[9] children placed on medical management plans', '9 people'],
    ['[11] children scheduled for six-month follow-up reviews', '11 people'],
    ['[50] families received consultations and medications at the mother and child health camp, each with counsellor follow-up', '50 people'],
    ['[Six] paediatric subspecialties brought together in a single camp: surgery, ophthalmology, orthopaedics, neurology, neuro-rehabilitation and speech therapy', '6 names'],
  ],
  food: [
    ['More than [850] cooked meals served daily', '850 things'],
    ['Over [698,000] meals served since 2018', '698000 things'],
    ['Household grocery support provided on a [two-month cycle]', 'months 1 3 5 7 9 11'],
    ['Seasonal and festival food baskets distributed for the past [three years]', '3 years'],
  ],
  wellness: [
    ['AMAN cohorts run for [six months,] with weekly live online education sessions and twice-weekly exercise sessions', 'months 1 2 3 4 5 6'],
    ['Every AMAN participant receives an individualised nutrition consultation in the first [six weeks]', '6 steps'],
    ['The first AMAN cohort enrolled approximately [8 to 10] participants', '8 of 10 people'],
    ['Art circles meet [weekly] for two-hour small-group sessions', 'days 1'],
    ['Hapkido classes run [twice weekly,] with belt examinations every three months', 'days 1 4'],
    ['The AMAN participant fee is [Rs 2,500] per month, kept deliberately subsidised', 'price'],
    ['Hapkido costs [Rs 2,000] per month for eight classes, with fee waivers so no one is excluded for financial reasons', 'price'],
  ],
  education: [
    ['More than [100] students have received tuition classes and scholarship support', '100 people'],
    ['The community library holds around [2,000] books in Marathi, Hindi and English, with space for up to 50 readers', '2000 things'],
    ['The first English Language Learning cohort completed 18 session days with an average attendance of [88 per cent]', '0.88 of 18'],
    ['[Nine] children in grades 5–8 completed Phase 1 of the English Language Learning Programme', '9 people'],
    ['The programme received its first institutional education grant, a seed grant from The Circle India (Teach For India)', 'words'],
  ],
  financial: [
    ['[39] individuals supported through community grants in the last 12 months', '39 people'],
    ['[5] active loan cases, spanning business capital, goods support and house purchase', '5 things'],
    ['Every family receives a comprehensive counsellor or social worker assessment before any aid decision', 'words'],
    ['Families are reviewed by their assigned case worker on a [six-month cycle]', 'months 1 7'],
    ['All loans are interest-free', 'words'],
  ],
  centre: [
    ['[Five] core workstreams: nutrition, education, medical, wellness and livelihoods', '5 names'],
    ['Around [46] students attend tuition daily, Monday to Friday, at one Thane centre', '46 people'],
    ['[Seven] centre locations active or in development, including Mumbra, Thane, Mankhurd, Bhimnagar, Sainath Nagar and Koknipada', '7 names'],
    ["Women's activities at the Mumbra centre include stitching, embroidery, mehndi and painting", '4 names'],
  ],
  outreach: [
    ['[Monthly] neighbourhood visits of approximately 1.5 hours each', 'months 1 2 3 4 5 6 7 8 9 10 11 12'],
    ['Active outreach in [four] neighbourhood areas: Konkipada, Sainath Nagar, Rabodi and Bhimanagar', '4 names'],
    ['Programme launched with an inaugural volunteer training workshop on [18 February 2026]', 'months 2'],
    ['[A 3.5-hour] training workshop for all outreach volunteers and team members before fieldwork', '3.5 hours'],
    ['Structured [monthly] welfare follow-up in place for all families in contact', 'months 1 2 3 4 5 6 7 8 9 10 11 12'],
    ['Signed agreements covering safeguarding, child protection and confidentiality for all volunteers and social workers', 'words'],
  ],
  hek: [
    ['[Four] major convenings completed between January 2025 and April 2026', '4 things'],
    ['Gatherings hosted in Utah, Boston and Mumbai', '3 names'],
    ['The December 2025 Mumbai gathering brought together community leaders, academics, journalists, NGO leaders and social-impact organisations', '5 names'],
    ['Focus groups launching in the USA and India in [2026–2027]', 'words'],
    ['A Community Atlas resource-mapping prototype is in development', 'words'],
  ],
  // a number that is no count of what stands beside it
  'no counts': [
    ['[20] kg of rice for each family', 'words'],
    ['People over 60 received free glasses', 'words'],
    ['Women over 60 years and children under 5 are seen first', 'words'],
    ['Class 10 students receive extra tuition', 'words'],
    ['Aged 5 to 12 years', 'words'],
    ['Children aged 8 to 10 took part', 'words'],
    ['COVID-19 patients were visited', 'words'],
    ['Call 022 2543 1234 for help', 'words'],
    ['Doors open at 9.30 am', 'words'],
    ['The 2018 floods', 'words'],
    ['In 2025 we served 2000 families', 'words'],
    ['2000 families served', 'words'],
    ['Phase 2 clinics began in March 2025', 'words'],
    ['A [10-bed] ward opened', 'words'],
    ['[A 24-hour] helpline', 'words'],
    ['Daily wage workers are given lunch', 'words'],
    ['Meals [twice a day]', 'words'],
    ['No one is turned away', 'words'],
    ['Boys and girls learn together', 'words'],
  ],
  others: [
    ['Over [60] people came', '60 people'],
    ['Over [2000] families served', '2000 people'],
    ['[2.5 lakh] meals served', '250000 things'],
    ['[100+] students', '100 people'],
    ['[Twenty-five] families were housed', '25 people'],
    ['[Seven] new wells dug since 2019, serving 3 villages', '7 things'],
    ['[Three] meals a day', '3 things'],
    ['Between [20 and 30] children attend', '20 of 30 people'],
    ['[20–30] volunteers on packing days', '20 of 30 people'],
    ['[One in five] children needs glasses', '1 of 5 people'],
    ['[9 out of 10] families return', '9 of 10 people'],
    ['[45%] of members are women', '0.45'],
    ['[Rs 5 lakh] in grants', 'price'],
    ['[₹1,200] a month', 'price'],
    ['Monthly income below [Rs 10,000]', 'price'],
    ['Open [5 days a week]', 'days 1 2 3 4 5'],
    ['Clinics [every Sunday]', 'days 1'],
    ['Phase 2 clinics began on [5 March 2025]', 'months 3'],
    ['[A two-year] course in tailoring', '2 years'],
    ['[18 months] of support', '1.5 years'],
    ['[30-minute] sessions', '0.5 hours'],
    ['Taught in Marathi, Hindi and English', '3 names'],
  ],
};
for (const [where, facts] of Object.entries(FACTS)) {
  for (const [marked, drawn] of facts) {
    const [sentence, figure] = [marked.replace(/[[\]]/g, ''), /\[(.*)\]/.exec(marked)?.[1] || ''];
    const fact = readFact(sentence);
    const large = fact.figure ? sentence.slice(...fact.figure) : '';
    check(large === figure, `${where}: "${sentence}" sets "${large}" large, not "${figure}"`);
    check(say(fact.drawing) === drawn, `${where}: "${sentence}" is drawn as "${say(fact.drawing)}", not "${drawn}"`);
  }
}
for (const [figure, number] of Object.entries({ '88 per cent': '88', 'six months,': 'six', '2 million': '2', '9 out of 10': '9', 'twice a year': 'twice', '8 to 10': '8 to 10', 'Rs 2,500': 'Rs 2,500', Monthly: 'Monthly', '18 February 2026': '18' })) {
  check(figure.slice(0, numberIn(figure)) === number, `"${figure.slice(0, numberIn(figure))}" is taken for the number of "${figure}"`);
}

// An older iPhone cannot read a look-behind: the script of the whole page would stop there.
for (const file of ['lib/facts.ts', 'lib/figure.ts']) check(!/\(\?<[=!]/.test(fs.readFileSync(file, 'utf8')), `${file}: a pattern looks behind itself`);

// The compiler of the built site (Next 14) turns \\b into something else in a template without a ${part}, and in the
// page only, not in the browser. This test runs the source and would not notice.
for (const file of ['lib/facts.ts', 'lib/figure.ts']) {
  for (const [template] of fs.readFileSync(file, 'utf8').matchAll(/`(?:[^`\\]|\\[^])*`/g)) {
    check(template.includes('${') || !template.includes('\\\\'), `${file}: ${template} has to be a regular expression`);
  }
}

/* ---- 2. the words of a drawn card */

type Node = any;
const text = (t: string): Node => ({ type: 'text', text: t });
const listOf = (points: string[]): Node => ({ type: 'ul', children: points.map((t) => ({ type: 'li', children: [{ type: 'lic', children: [text(t)] }] })) });
const draw = (nodes: Node[], style = 'stem'): string => renderToStaticMarkup(React.createElement(React.Fragment, null, CoverCard({ children: { type: 'root', children: nodes }, style })));
const ENTITIES: Record<string, string> = { '&#x27;': "'", '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>' };
/** What is read aloud: everything but the drawings. Words that belong together have a space that doesn't break (lib/words.tsx) */
const wordsOf = (html: string) =>
  html.replace(/<svg[^>]*aria-hidden="true"[^]*?<\/svg>/g, '').replace(/<[^>]*>/g, '').replace(/&[^;]+;/g, (e) => ENTITIES[e] || e).replace(/\u00a0/g, ' ');

function checkCard(what: string, nodes: Node[], style?: string) {
  const html = draw(nodes, style);
  const isDrawn = /highlight-card--(?:medallion|stem)/.test(html);
  check(wordsOf(html) === nodes.map(textOf).join('').replace(/\u202f/g, ' '), `${what}: the words are not the same:\n    ${wordsOf(html)}`);
  check(!/NaN|undefined|Infinity/.test(html), `${what}: a drawing has something in it that is no number`);
  return isDrawn;
}

let drawnNow = 0;
for (const file of fs.readdirSync('content/pages').filter((name) => name.endsWith('.mdx'))) {
  const find = (n: Node): Node[] => (Array.isArray(n) ? n.flatMap(find) : !n ? [] : n.name === 'CoverCard' ? [n] : [...find(n.children), ...find(n.props?.children)]);
  for (const card of find(tmdx.parseMDX(matter(fs.readFileSync(path.join('content/pages', file), 'utf8')).content, bodyField as any, (u: string) => u))) {
    const { children, style } = card.props || {};
    if (checkCard(file, (children?.children || []).filter(Boolean), style)) drawnNow++;
  }
}
const all = Object.values(FACTS).flat().map(([marked]) => marked.replace(/[[\]]/g, ''));
for (let n = 2; n < 10; n++) {
  for (let i = 0; i + n <= all.length; i += n) checkCard(`${n} facts from "${all[i]}"`, [listOf(all.slice(i, i + n))]);
}
// nothing there yet, or left empty in the editor
for (const nodes of [[listOf([])], [listOf(['', ''])], [listOf(['8 children', ''])], [{ type: 'ul', children: [{ type: 'li' }, { type: 'li', children: [] }] }], []]) checkCard('an empty card', nodes);

/* ---- 3. the look of a list */

const plain = (where: string) => FACTS[where].map(([marked]) => marked.replace(/[[\]]/g, ''));
const LOOKS_BY_ITSELF = { health: 'medallion', food: 'medallion', financial: 'medallion', education: 'medallion', wellness: 'stem', centre: 'stem', outreach: 'stem', hek: 'stem' };
for (const [where, look] of Object.entries(LOOKS_BY_ITSELF)) check(drawnLook(plain(where)) === look, `${where} gets the look "${drawnLook(plain(where))}", not "${look}"`);
check(drawnLook(plain('no counts').slice(0, 6)) === 'points', 'a list without anything to draw is drawn');
check(drawnLook(plain('education'), 'stem') === 'stem', 'the look that somebody chose is not taken');
check(drawnLook(['All loans are interest-free', 'No one is turned away'], 'stem') === 'points', 'a list without anything to draw is put on a stem');
for (const n of [0, 1, 10]) check(drawnLook(all.slice(0, n), 'stem') === 'points', `a list of ${n} is put on a stem`);

const inType = draw([listOf(['Five workstreams', 'Around 46 students attend', 'The library holds around 2,000 books', 'All loans are interest-free'])], 'open');
check(inType.includes(' in-type"'), 'facts without a box are not set in type alone');
check((inType.match(/ fact--row /g) || []).length === 2, 'in type, a fact has two columns if its number stands at its beginning, and only then');
check(/highlight-card--points highlight-card--open"/.test(draw([listOf(plain('no counts').slice(0, 6))], 'open')), 'a plain list without a box is not a plain card opened up');

/* ---- 4. counting what is drawn */

const attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] || '';
/** Grains are lines without length that have round ends, or the dots of a dotted line. Round a circle the last is the first */
function dotsOf(tag: string): number {
  const [places, dashes, d] = ['pathLength', 'stroke-dasharray', 'd'].map((name) => attribute(tag, name));
  if (!places) return (d.match(/h0/g) || []).length;
  if (dashes !== '0 1') return dashes.split(' ').length / 2;
  return tag.startsWith('<circle') || attribute(tag, 'stroke-dashoffset') ? +places : +places + 1;
}
/** How many grains of gold a drawing has, or petals and leaves if it has none, and how many that are open */
function counted(html: string, name: string): { gold: number; open: number } {
  const svg = (new RegExp(`<svg class="${name}[^]*?</svg>`).exec(html)?.[0] || '').replace(/<g class="to-trunk--two">[^]*?<[/]g>/, '');
  const sum = (tags: string[], count: (tag: string) => number) => tags.reduce((all, tag) => all + count(tag), 0);
  const grains = (part: string) => sum([...svg.matchAll(new RegExp(`<g class="${part}">(<[^>]*>)|<\\w+ class="${part}"[^>]*>`, 'g'))].map(([tag, inner]) => inner || tag), dotsOf);
  const petals = (part: string) => sum(svg.match(new RegExp(`<path class="${part}"[^>]*>`, 'g')) || [], (tag) => attribute(tag, 'd').match(/M/g)?.length || 0);
  return grains('body') ? { gold: grains('body'), open: grains('hole') } : { gold: petals('petal-band'), open: petals('petal faint') };
}
const DRAWINGS = { stem: ['crown', 'bloom'], medallion: ['medallion', 'stone stone--count'] };
const NOTHING = 'Work goes on';
for (const [look, [first, other]] of Object.entries(DRAWINGS)) {
  const says = (sentence: string, gold: number, open = 0, places = [first, other]) => {
    for (const name of places) {
      const got = counted(draw([listOf(name === first ? [sentence, NOTHING] : [NOTHING, sentence, NOTHING])], look), name);
      check(got.gold === gold && got.open === open, `${look}, "${sentence}" as ${name}: ${got.gold} and ${got.open} open, not ${gold} and ${open}`);
    }
  };
  for (const n of [2, 3, 5, 8, 9, 11, 12, 13, 14, 46, 100, 120, 150, 161, 500, 850, 1000]) {
    for (const what of ['children', 'wells']) says(`${n} ${what}`, n);
  }
  says('8 to 10 children', 8, 2);
  if (look === 'stem') {
    says('2,000 books', 2000, 0, [other]);
    says('Four areas: Pune, Surat, Mumbai and Thane', 4);
    says('An average attendance of 88 per cent', 88, 12, [other]);
  }
}

/* ---- 5. numbers without end */

const NUMBERS = ['0', '0.5', '0.00000095367431640625', '13', '700', '5,000', '20,000', '9'.repeat(400)];
const SAYING = [
  ...['# people', '# wells', '5 to # families', '# to 30,000 people', '# out of 10 children', '# in 12 women', '#% of all', 'Rs #'],
  ...['every # months', 'every # weeks', '# times a week', '# times a year', '# days a week', '# months', '# years', '# weeks', '# hours', '# minutes'],
  ...['# meals, including breakfast, lunch and dinner', '# meals: breakfast, lunch and dinner', '# areas in Pune, Surat and Thane'],
];
for (const saying of SAYING) {
  for (const number of NUMBERS) {
    const sentence = saying.replace('#', number);
    for (const look of ['stem', 'medallion']) {
      let html = '';
      try {
        html = draw([listOf([sentence, 'Open 5 days a week', sentence])], look);
      } catch (e: any) {
        check(false, `${look}, "${sentence.slice(0, 60)}" cannot be drawn: ${e.message}`);
      }
      check(html.length < 60000, `${look}, "${sentence.slice(0, 60)}" is a drawing of ${Math.round(html.length / 1000)} kB`);
      check(!/NaN|undefined|Infinity/.test(html), `${look}, "${sentence.slice(0, 60)}": a drawing has something in it that is no number`);
    }
  }
}

console.log(`${all.length} sentences read, ${drawnNow} cards of the site drawn`);
console.log(failures ? `${failures} FAILURES` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
