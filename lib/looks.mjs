/**
 * Every look a page can be given, in one place: the site draws them, the site editor offers them, and
 * the publish step refuses anything else. A look that is left empty is automatic, which is how most of
 * the site is drawn. To add one: a line here, its style in styles/looks/, and for a gold drawing a file
 * in public/assets/emblems/.
 */
const choices = (list) => Object.entries(list).map(([value, label]) => ({ value, label }));

/** Behind the title of a page without a header photo (styles/looks/headers.css) */
export const HEADERS = choices({
  lattice: 'Star lattice',
  rosette: 'Star rosette',
  roundel: 'Linked medallions',
  keel: 'Fluted niche',
  vine: 'Vine',
  arcade: 'Arcade',
  palmettes: 'Carved palmettes',
  crystal: 'Rock crystal',
  plain: 'Plain',
  joined: 'One with the opening',
  wheel: 'Great wheel',
  bough: 'Orange bough',
  colonnade: 'Colonnade',
  tent: 'Great tent',
  stair: 'Carved stair',
  door: 'Open door',
  dome: 'Dome',
  niche: 'Lamp in a niche',
  courtyard: 'Court with a fountain',
  arches: 'Interlaced arches',
  knocker: 'Door knocker',
  tree: 'Cypress',
  dish: 'Bowl being painted',
  // the vine of the stories, grown out of what they are about
  'story-planted': 'Vine in a jar',
  'story-written': 'Vine from a reed pen',
  'story-housed': 'Vine at a lighted door',
  'story-flowering': 'Vine with chamomile',
  'story-entwined': 'Two vines, entwined',
  'story-bearing': 'Vine with grapes',
});

/** Beside a page's opening words: public/assets/emblems/<value>.svg */
export const DRAWINGS = choices({
  none: 'No drawing',
  rosette: 'Star rosette',
  roundel: 'Filigree',
  vine: 'Vine',
  keel: 'Shell',
  courtyard: 'Courtyard',
  bowl: 'Bowl and wheat',
  jar: 'Medicine jar',
  book: 'Open book',
  loom: 'Loom',
  lotus: 'Lotus',
  lantern: 'Lantern',
  table: 'Round table',
  rings: 'Joined rings',
  sun: 'Sunburst',
  star: 'Star medal',
  ewer: 'Ewer',
  scroll: 'Scroll and pen',
  vase: 'Vase in flower',
  knocker: 'Door knocker',
  door: 'Open door',
  arches: 'Joined arches',
  tree: 'Cypress',
  niche: 'Lamp in a niche',
  dome: 'Dome',
  letter: 'Sealed letter',
  dinar: 'Gold coin',
});

/** Over a section's heading: the medallions, which take turns in this order (scripts/ornaments/medallions.mjs) */
export const MEDALLIONS = ['rosette', 'almond', 'palmette', 'squares', 'drop', 'knot', 'niche', 'sun', 'pomegranate'];
export const HEADINGS = choices({
  rosette: 'Rosette',
  almond: 'Almond',
  palmette: 'Palmette',
  squares: 'Squares',
  drop: 'Drop',
  knot: 'Knot',
  niche: 'Niche',
  sun: 'Sun',
  pomegranate: 'Pomegranate',
  line: 'Line',
  none: 'Nothing',
});

/** A section's ground, and the gold that lies in it (styles/looks/grounds.css) */
export const GROUNDS = choices({ ivory: 'Ivory', sand: 'Sand', marble: 'White marble', green: 'Colour', night: 'Dark' });
export const DARK_GROUNDS = ['green', 'night'];
export const ART = choices({
  none: 'Nothing',
  vine: 'Vine',
  rosette: 'Rosette',
  lattice: 'Star lattice',
  shell: 'Shell',
  ring: 'Filigree ring',
  merlons: 'Merlons',
  braid: 'Braid',
  arcade: 'Arcade',
  canopy: 'Great tree, from the left',
  astrolabe: 'Astrolabe and a star, from the right',
  house: 'Open house, on the right',
  quarter: 'Lanes and courts from above, from the left',
  doors: 'Lane at night, its doors opening, on the right',
  // single pieces for the gatherings (styles/looks/gather.css)
  table: 'Round table, from the right',
  road: 'Caravan road, down the right side',
  columns: 'Row of columns, along the foot',
  circles: 'Circles that cross, from the right',
  boats: 'Boats, from the left',
  rays: 'Rays of light, from the upper right',
  trunk: 'Rings of a great tree, from the left',
  streams: 'Streams joining, down the left side: for a long text',
  ears: 'Seven ears from one grain, from the lower right',
  sunlight: 'Light of a row of windows, from the right',
  rope: 'A rope that opens into the lines of a numbered list, from the right',
  bridge: 'A bridge of carved stones, from the right',
  'ribbed-dome': 'Dome from below, on the right',
  paving: 'Courtyard paving, on the right',
  lighthouse: 'Lighthouse and sea, on the right',
  'night-sky': 'Turning night sky, on the right',
  'margin-tree': 'Palmette tree, at the edge of the page',
  headpiece: 'Headpiece, along the top',
  'page-corner': 'Page corner, stamped gold',
  medallion: 'Half medallion, from the side',
  ribbon: 'Ribbon, behind the heading',
  carpet: 'Carpet page, from an upper corner',
  markers: 'Verse markers, down the margin',
  leaves: 'Leaves of a manuscript, turning',
  library: 'Library cupboards, from the right',
  kites: 'Paper kites, from the left',
  steelyard: 'Goldsmith\'s scales, along the top',
  painting: 'A flower still being painted, from the right',
  tiraz: 'Tiraz border',
  flecks: 'Flecks of gold leaf',
  pot: 'Cooking pot with its steam, from the left',
  herbs: 'Healing plants with their roots, from the right',
  pond: 'Water lilies on a pond, from the right',
  lustre: 'Lustre bowl',
  crystal: 'Rock crystal leaf',
  glass: 'Cut glass',
  brass: 'Inlaid brass',
  ivory: 'Carved ivory',
  shards: 'Mended dish',
  beads: 'String of beads',
  jars: 'Water wheel with jars',
  scroll: 'Running vine, along the foot',
  meadow: 'Meadow, along the foot',
  climber: 'Climbing vine, up one side',
  palm: 'Palm tree, at one side',
  wheat: 'Wheat, from one side',
  blossom: 'Flowering branch, from one side',
  grapes: 'Grapes, from the upper corner',
  sprig: 'Sprig around a number',
  // single pieces, each for one important place (styles/looks/relics.css)
  cloth: 'Hung cloth, from the top',
  wall: 'Stepped wall, along the foot',
  roofs: 'Roofs of Cairo, along the foot',
  water: 'Fountain, along the foot',
  filigree: 'Gold wire, from the upper corner',
  threads: 'Threads on a loom, from the side',
  lamps: 'Ring of lamps, from the top',
  // single pieces of geometry (styles/looks/girih.css)
  inlay: 'Star pattern, coming apart',
  tiles: 'Wall of tiles, being laid',
  // single pieces drawn for the scholarship program (styles/looks/qjsp.css)
  papyrus: 'Papyrus, from one side',
  olive: 'Olive and roses, from one side',
  binding: 'Gilded binding of a book, from an upper corner',
  stardome: 'Dome of stars, growing towards the words',
  screen: 'Screen of turned wood, light coming through',
  vault: 'Stalactite vault, hanging from the top',
  knots: 'Knotted straps around stars, coming loose',
});
/** The drawings in which something happens once, when somebody arrives (styles/looks/moments.css, public/site.js) */
export const MOMENTS = ['doors', 'pot', 'kites'];

/** Of the drawings beside words, those that already stand there with a tablet held upright (styles/page.css: .part--tablet) */
export const BESIDE_ON_TABLETS = ['road', 'circles', 'boats', 'rays', 'trunk', 'library', 'painting', 'knots', 'herbs'];

/** Beside these drawings the words stand on one side, if nobody chose otherwise */
export const WORDS_BESIDE = {
  astrolabe: 'left',
  house: 'left',
  quarter: 'right',
  doors: 'left',
  table: 'left',
  road: 'left',
  circles: 'left',
  boats: 'right',
  rays: 'left',
  trunk: 'right',
  streams: 'right',
  pot: 'right',
  herbs: 'left',
  pond: 'left',
  ears: 'left',
  sunlight: 'left',
  rope: 'left',
  bridge: 'left',
  'margin-tree': 'left',
  medallion: 'left',
  carpet: 'left',
  markers: 'left',
  leaves: 'left',
  lustre: 'left',
  crystal: 'left',
  glass: 'right',
  ivory: 'left',
  shards: 'right',
  beads: 'right',
  jars: 'left',
  scroll: 'left',
  meadow: 'left',
  climber: 'left',
  grapes: 'left',
  palm: 'right',
  wheat: 'right',
  blossom: 'right',
  cloth: 'right',
  wall: 'left',
  roofs: 'left',
  water: 'right',
  filigree: 'left',
  threads: 'left',
  lamps: 'left',
  library: 'left',
  kites: 'right',
  steelyard: 'left',
  painting: 'left',
  inlay: 'left',
  tiles: 'left',
  stardome: 'left',
  screen: 'left',
  vault: 'left',
  knots: 'left',
  papyrus: 'left',
  olive: 'right',
  binding: 'right',
  'ribbed-dome': 'left',
  paving: 'left',
  lighthouse: 'left',
  'night-sky': 'left',
};
/** Those that rise from the foot or grow out of one side, and keep to their room: they can also stand under the words, and
 *  leave the place beside both to a list set down a line (LISTS: path) */
export const UNDER_WORDS = ['blossom', 'wheat', 'climber', 'grapes', 'olive', 'papyrus', 'margin-tree', 'ears', 'herbs', 'crystal', 'leaves', 'beads', 'jars', 'pot', 'boats', 'wall', 'tiles', 'lighthouse', 'lamps'];

/** Of the drawings beside words, those that keep one side of the section to themselves, or come out of one corner of it. Over the
 *  whole width the words would lie on them, or leave a wide empty stretch beside them: so they stand beside these whatever was
 *  chosen for them, on either side or in large letters (lib/compose.ts) */
export const ONLY_BESIDE = ['table', 'road', 'circles', 'boats', 'rays', 'trunk', 'streams', 'ears', 'sunlight', 'rope', 'bridge', 'ribbed-dome', 'paving', 'lighthouse', 'night-sky', 'binding', 'cloth', 'filigree', 'glass', 'lamps', 'beads', 'olive', 'pot', 'papyrus', 'crystal', 'wall', 'roofs', 'water', 'jars', 'shards'];

/** How a section's words, and its short topics, are set on a wide screen (styles/page.css, styles/looks/cards.css) */
export const TEXTS = choices({
  page: 'One column',
  centre: 'Centred',
  lead: 'Large',
  beside: 'Large, beside the heading',
  // where there are too few words for them these two look like one of those above, and the editor leaves out what looks like one before it
  columns: 'Two columns',
  timeline: 'Along a line, each paragraph with its date in bold, or with the year it names',
  left: 'Words on the left, photo, card or drawing on the right',
  right: 'Words on the right, photo, card or drawing on the left',
});
export const TOPICS = choices({ columns: 'Side by side', cards: 'Cards', steps: 'Steps', timeline: 'Timeline', panels: 'Panels, the points of their lists level', list: 'Below each other', beside: 'Below each other, beside the photos before or after them', fold: 'Folded, opens on a click' });
/** The lists of a section (styles/looks/lists.css) */
export const LISTS = choices({ steps: 'Steps side by side', path: 'Steps down a line', points: 'Points side by side', large: 'In large words' });

/** The homepage (styles/home.css): the gold a section can have instead of the drawing made for it, only what can lie
 *  behind its words; the photos of the programmes, and what stands there for one that has none; and the figures over
 *  the thoughts that follow the opening statement, in the order they have when none is chosen */
export const HOME_ART = ART.filter((c) => ['none', 'vine', 'rosette', 'lattice', 'shell', 'ring', 'merlons', 'braid', 'arcade', 'tiraz', 'flecks'].includes(c.value));
export const HOME_ROWS = choices({ even: 'All photos the same size' });
/** In place of a photo: signs in thin lines, in the order of scripts/ornaments/home/signs.mjs, and a large drawing */
export const HOME_PLATES = choices({ book: 'Book', globe: 'Globe', heart: 'Heart', coin: 'Coins', shield: 'Shield', home: 'House', leaf: 'Leaf', users: 'Three rings', sun: 'Sun', hands: 'Two links', stair: 'A staircase' });
export const HOME_FIGURES = choices({ hub: 'Points, each joined to all others', links: 'Linked rings', bridge: 'A bridge', growth: 'A point that grows into a star' });

/** Cards, photos and buttons (styles/looks/cards.css, medallion.css, stem.css, photos.css) */
export const CARDS = choices({ points: 'Points side by side', figures: 'Large figures', medallion: 'Counted in gold beads', stem: 'On a golden stem', steps: 'Numbered steps', plaque: 'Plaque', quote: 'Quotation', woven: 'Quotation, two woven ribbons', open: 'Without a box' });
export const FRAMES = choices({ mat: 'White border', gold: 'Gold line', arch: 'Arch', none: 'No frame', panel: 'On a field of colour' });
export const GALLERIES = choices({ rows: 'Rows', feature: 'First photo large', grid: 'Equal tiles' });
export const BUTTONS = choices({ solid: 'Filled', gold: 'Gold', outline: 'Outline', panels: 'Large panels, each with a drawing' });
/** The links that close a page (styles/looks/pieces.css; what a page has by itself: lib/related.ts) */
export const RELATED = choices({ tiles: 'The name on the picture', tall: 'Tall pictures, the name below', rising: 'Tall pictures, each higher than the one before', court: 'Tall pictures in a court', list: 'Below each other', none: 'No links' });
/** The gold ground of a page's large first letter, on phones and tablets held upright (styles/looks/initials.css). Without one it is plain */
export const INITIALS = choices({ sun: 'Sun', rings: 'Rings on water', lozenges: 'Lozenges', sprouts: 'Seed leaves', scales: 'Scales', lenses: 'Circles that share their edges', weave: 'Weave', niches: 'Arch beside arch' });
/** The photo at the top of a page (styles/looks/headers.css) */
export const HEADER_PHOTOS = choices({ clear: 'Clear', dark: 'Darkened', whole: 'Whole, the words beside it' });

/** What a story ends with, on its last corner: scripts/ornaments/endings/, styles/stories.css. Which one it is when nothing
 *  is chosen, its title and its themes say (lib/ornament.ts: endingFor) */
export const ENDINGS = choices({
  pomegranate: 'Pomegranate',
  needle: 'Needle and thread',
  pen: 'Reed pen and inkwell',
  globe: 'Globe of the stars',
  star: 'Unfolding star',
  lantern: 'Hanging lantern',
  key: 'Key',
  parasol: 'Parasol',
  optics: 'Eye and flower',
  letters: 'Letters',
  almond: 'Almond branch',
  dates: 'Dates',
  rice: 'Ears of rice',
  miswak: 'Miswak twigs',
  nigella: 'Black seed',
  cane: 'Sugar cane',
  jasmine: 'Jasmine',
  citron: 'Cut citron',
  olive: 'Olive branch',
  rivers: 'Two streams that meet',
  comb: 'Honeycomb',
  cart: 'Market cart',
  none: 'Nothing',
});

/** The list of all stories (styles/stories.css) */
export const STORY_LISTS = choices({ cards: 'Cards, large and small', rows: 'Rows, one below the other' });

/** The looks of the whole site (content/settings/site.json: look; styles/schemes.css). The first of each is the
 *  design as it was made, and what an empty or unknown choice gives. */
export const SITE_LOOKS = {
  colours: choices({ green: 'Deep green', garden: 'Garden green', tile: 'Tile blue', indigo: 'Indigo', wine: 'Wine red', ink: 'Sand and ink' }),
  gold: choices({ full: 'Full', quiet: 'Only lines and medallions', none: 'None' }),
  titles: choices({ cormorant: 'Fine (Cormorant)', amiri: 'Bookish (Amiri)', inter: 'Plain (Inter)' }),
  spacing: choices({ airy: 'Airy', compact: 'Compact' }),
};
/** With quiet gold, or none, nothing is drawn in the grounds: a page is laid out as if no drawing had been chosen for it */
export const drawsGold = (look) => !['quiet', 'none'].includes(look?.gold);
/** They are classes of the page's root, such as "colours--wine gold--quiet": pages/_document.tsx, and in the editor cms/frame/SiteFrame.tsx */
export const siteClasses = (look) =>
  Object.entries(SITE_LOOKS)
    .filter(([name, [, ...others]]) => others.some(({ value }) => value === look?.[name]))
    .map(([name]) => `${name}--${look[name]}`)
    .join(' ');
