/** Which drawings go with what some words are about, and with the room there is, so that the first ones offered for a place suit it */
import type { Node as PMNode } from '@tiptap/pm/model';
import { WORDS_BESIDE } from '../../../lib/looks.mjs';
import type { Option } from './Tiles';

/** The best ones first. Each list takes those that it has (lib/looks.mjs: ART, HEADERS, DRAWINGS, ENDINGS) */
const SUBJECTS: [about: RegExp, drawings: string][] = [
  [/food|meal|ration|kitchen|cook|hung(er|ry)|nutrition|grocer|feast|niyaaz/gi, 'pot table wheat bowl grapes story-bearing ears jar ewer rice dates comb'],
  [/health|medic|doctor|clinic|hospital|surg|patient|therap|heal(ing|ed)/gi, 'herbs story-flowering jar lamps pond crystal lotus lantern nigella citron miswak optics pomegranate cane'],
  [/learn|educat|school|student|teach|tuition|librar|book|scholar|stud(y|ies)|class(es)?\b|academ/gi, 'library book leaves astrolabe scroll globe arcade story-written headpiece lantern colonnade blossom pen almond'],
  [/grant|loan|financ|fund|money|livelihood|business|work|job|income/gi, 'steelyard dinar loom story-planted threads beads brass wheel cart needle key'],
  [/wellness|wellbeing|exercise|calm|women|yoga|hapkido/gi, 'pond lotus climber blossom vase bough water jasmine almond'],
  [/\bart(s|ist)?\b|paint|craft|embroid|stitch|colou?r|creat/gi, 'painting dish vase cloth lustre ivory glass filigree tiles tiraz needle'],
  [/cent(re|er)s?\b|building|room|hall|house|home|space/gi, 'house story-housed door courtyard quarter doors arches key'],
  [/outreach|neighbo|street|visit|volunteer|door/gi, 'doors knocker road quarter knots lantern roofs comb key'],
  [/dialogue|interfaith|gather|together|unity|solidarity|conference|harmony|common|community|partner/gi, 'circles rings story-entwined table streams bridge arches boats tent columns roundel rivers olive comb'],
  [/mazaar|mausoleum|syedna|shrine|dome|architect|marble|cairo|fatimid/gi, 'ribbed-dome dome paving keel palmettes vault roofs stair inlay'],
  [/pray|faith|quran|light|night|saint|guid|vision/gi, 'rays sunlight niche lamps night-sky sun star lighthouse carpet stardome'],
  [/donat|giv(e|ing)|contribut|support|zakat|sadaqah|charit|sponsor/gi, 'ears jars dinar water ewer olive palm dates rice pomegranate'],
  [/apply|application|step|how |form|contact|write|letter|email|call|deadline/gi, 'rope letter scroll door markers stair road letters pen'],
  [/child|youth|kid|girl|boy|play|young/gi, 'kites blossom tree boats meadow sun almond'],
  [/histor|root|found(er|ed|ation)|heritage|origin|story|record|years|began/gi, 'trunk canopy papyrus margin-tree scroll shards colonnade'],
  [/sea|river|water|journey|travel|path|road|ahead/gi, 'road boats lighthouse water streams bridge star globe rivers'],
  [/grow|future|hope|plant|garden|season|harvest|flower/gi, 'canopy climber vine meadow bough palm tree almond citron'],
  [/protect|safe|shelter|polic|principle|value/gi, 'canopy wall lamps screen tent keel parasol lantern'],
  [/number|figure|percent|total|[0-9],[0-9]{3}/gi, 'sprig medallion beads dinar circles star'],
];
/** They go with anything */
const ANYWHERE = 'rosette lattice vine shell arcade ring tiraz ribbon braid flecks merlons keel wheel roundel colonnade star palmettes sun vase niche pomegranate almond lantern comb key';

type Points = Map<string, number>;
const give = (points: Points, drawings: string, many: number) => drawings.split(' ').forEach((name, i) => points.set(name, (points.get(name) || 0) + many - i / 10));
const inOrder = (options: Option[], points: Points) => options.filter((o) => points.has(o.value)).sort((a, b) => points.get(b.value)! - points.get(a.value)!);

/** The drawings that are about these words, the best first. The first words count most */
function about([title, ...others]: string[]): Points {
  const points: Points = new Map();
  for (const [subject, drawings] of SUBJECTS) {
    const hits = 3 * (title.match(subject) || []).length + Math.min(3, (others.join(' ').match(subject) || []).length);
    if (hits) give(points, drawings, hits);
  }
  return points;
}

const BESIDE = Object.keys(WORDS_BESIDE);
const [LONGEST, TALL, FLAT] = [/^(streams|markers)$/, /^(road|medallion|lustre|pot|trunk|circles|ivory|crystal)$/, ['headpiece', 'brass', 'columns', 'canopy', 'ribbon']];
/** Drawings that would spoil a section as it is. Beside most of them the words have only half the width: that is for words alone, and a
 *  long text needs a tall one, or the half beside it stays empty. A few belong to a night, to numbered steps or to one large number */
export function unfit(section: PMNode[], isDark: boolean): string[] {
  const letters = section.reduce((sum, { textContent }) => sum + textContent.length, 0);
  const isOfWords = section.every(({ type }) => /^(heading|paragraph|blockquote|(bullet|ordered)List|section)$/.test(type.name));
  const isLong = letters > 1100;
  const goes = (name: string) => isOfWords && (isLong ? LONGEST.test(name) || TALL.test(name) : !LONGEST.test(name));
  const hasSteps = section.some(({ type }) => type.name === 'orderedList');
  return ['sprig', ...(hasSteps ? [] : ['rope']), ...(isDark ? [] : ['doors', 'night-sky', 'lighthouse']), ...BESIDE.filter((name) => !goes(name)), ...(isOfWords && isLong ? FLAT : [])];
}

/** Of the choices in a list the ones for these words, and after them those that go with anything; not those that are `out` */
export function suited(options: Option[], words: string[], out: string[] = []): string[] {
  const points = about(words);
  give(points, ANYWHERE, 0.5);
  return inOrder(options.filter((o) => !out.includes(o.value)), points).map(({ value }) => value);
}

/** What somebody looks for: by its label, or by what it is about */
export function found(options: Option[], words: string): Option[] {
  const named = options.filter(({ label }) => label.toLowerCase().includes(words.toLowerCase()));
  return [...named, ...inOrder(options.filter((o) => !named.includes(o)), about([words]))];
}
