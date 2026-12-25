/**
 * What the editor offers under "+": pieces made of the site's own blocks, in the form in which a page's text
 * is stored. Each goes into the text as it is, or between two sections as one of its own.
 *
 * Their words only keep a place. As long as one of them is still there, or a block still holds nothing, the page
 * cannot be published (validate.mjs), and the editor shows them paler.
 */
const HEADING = 'Your heading';
const WORDS = 'Write here.';

const element = (type, ...children) => ({ type, children: children.map((child) => (typeof child === 'string' ? { type: 'text', text: child } : child)) });
const list = (type, ...points) => element(type, ...points.map((words) => element('li', element('lic', words))));
const block = (name, props = {}, ...children) => ({ type: 'mdxJsxFlowElement', name, children: [{ type: 'text', text: '' }], props: children.length ? { ...props, children: { type: 'root', children } } : props });
const card = (style, ...children) => block('CoverCard', { style }, ...children);
const title = element('h3', HEADING);
const row = () => element('tr', ...[1, 2].map(() => element('td', element('p', ''))));

/**
 * `section`: how it stands as a section, with that look, and with a heading and words above it if it needs them
 * @typedef {{ name: string, label: string, blocks: any[], section?: { heading?: boolean, words?: boolean, look?: Record<string, string> } }} Ready
 */
/** @type {Ready[]} */
export const READY = [
  { name: 'text', label: 'Text', blocks: [], section: { heading: true, words: true } },
  { name: 'photo', label: 'Photo and text', blocks: [block('MediaText', {}, title, element('p', WORDS))], section: {} },
  { name: 'points', label: 'Points', blocks: [card('points', title, list('ul', 'First point', 'Second point', 'Third point'))], section: {} },
  { name: 'figures', label: 'Large figures', blocks: [card('figures', title, list('ul', '100 of the first', '200 of the second', '300 of the third'))], section: { look: { background: 'green' } } },
  { name: 'steps', label: 'Steps', blocks: [card('steps', title, list('ol', 'First step', 'Second step', 'Third step'))], section: {} },
  { name: 'quote', label: 'Quotation', blocks: [card('quote', element('p', 'What someone said.'), element('p', 'Who said it'))], section: { look: { background: 'night' } } },
  { name: 'gallery', label: 'Gallery', blocks: [block('Gallery')], section: { heading: true } },
  { name: 'buttons', label: 'Buttons', blocks: [block('ButtonRow', { style: 'gold' })], section: { heading: true, words: true, look: { background: 'green', text: 'centre' } } },
  { name: 'video', label: 'Video', blocks: [block('Embed')], section: { heading: true } },
  { name: 'slides', label: 'Sliding gallery', blocks: [block('Carousel')] },
  { name: 'contact', label: 'Contact details', blocks: [block('ContactCard')] },
  { name: 'table', label: 'Table', blocks: [element('table', row(), row(), row())] },
  { name: 'line', label: 'Divider', blocks: [element('hr', '')] },
  { name: 'film', label: 'Video file', blocks: [block('VideoFile')] },
  { name: 'portal', label: 'Application form', blocks: [block('PortalEmbed')] },
];

/**
 * The blocks of a section made of one of these. `level`: how large the page's own headings are
 * @param {Ready} ready
 */
export function sectionOf({ blocks, section: { heading, words, look } = {} }, level = 2) {
  // a heading begins a section by itself
  return [...(heading ? [element(`h${level}`, HEADING)] : []), ...(look || !heading ? [block('Section', look)] : []), ...(words ? [element('p', WORDS)] : []), ...blocks];
}

const wordsIn = (node) => (typeof node.text === 'string' ? [node.text] : [...node.children, ...(node.props?.children?.children || [])].flatMap(wordsIn));
const PLACEHOLDERS = new Set([WORDS, ...READY.flatMap(({ blocks }) => blocks.flatMap(wordsIn))]);
PLACEHOLDERS.delete('');
/** Does a line still say what it was given to begin with? */
export const isPlaceholder = (words) => PLACEHOLDERS.has(words.trim());

/** What there would be nothing to see of on the website without one of these settings */
const NEEDS = {
  MediaText: ['image'],
  Gallery: ['children'],
  Carousel: ['children'],
  ButtonRow: ['children'],
  Embed: ['url'],
  PortalEmbed: ['url'],
  VideoFile: ['src'],
  ContactCard: ['email', 'phone', 'address'],
};
const isThere = (value) => (value && typeof value === 'object' ? value.children?.length > 0 : !!value);
/** Is a block still without its photo, its pictures, its link or its details? `props`: its settings, as they are stored */
export const isEmpty = (name, props) => !!NEEDS[name] && !NEEDS[name].some((setting) => isThere(props[setting]));
