/**
 * What each kind of document on the Zahra Hasanaat site contains.
 *
 * One description drives three things, so they can never drift apart:
 *   - the form an editor fills in,
 *   - the check made before a draft is saved,
 *   - the check made again before anything is published to the website.
 *
 * Field types:
 *   string   one line of text            text      several lines
 *   link     where a link goes           image     a picture
 *   video    a video file                iframe    another site shown in a frame
 *   select   one of `options`            boolean   on / off
 *            (`look`: the editor shows a picture of each; `plain`: it has none)
 *   number   a number (min..max)         tags      a list of short words
 *   slugs    a list of page file names   focus     a focal point such as "50% 30%"
 *   object   a group of `fields`         list      a repeatable group of `fields`
 *            (`whole`: filled in or left empty, but not by half; `max`: a list of more than LIMITS.listItems)
 *   richtext formatted text with blocks
 */
import { BLOCKS, LEAF_BLOCKS, f, look, zoom } from '../../lib/blocks.mjs';
import { LANGUAGE_CHOICES } from '../../lib/languages.mjs';
import { DRAWINGS, ENDINGS, GROUNDS, HEADERS, HEADER_PHOTOS, HEADINGS, HOME_ART, HOME_FIGURES, HOME_PLATES, HOME_ROWS, INITIALS, RELATED, SITE_LOOKS, STORY_LISTS } from '../../lib/looks.mjs';

export { BLOCKS, LEAF_BLOCKS };

const linkItem = (extra = []) => [f('string', 'label', 'Label'), f('link', 'href', 'Link (e.g. education.html)'), ...extra];
const pageHead = [
  f('string', 'eyebrow', 'Line above the title'),
  f('string', 'title', 'Title'),
  f('text', 'subtitle', 'Line below the title'),
];

/** For words that a machine would get wrong (public/languages.js) */
const inEnglish = f('boolean', 'english', 'Stays in English when the site is translated');

/** How a page or story looks as a whole; each section, block and photo has choices of its own (lib/looks.mjs) */
const pageLook = (...more) =>
  f('object', 'look', 'Look', {
    fields: [
      look('header', 'Header pattern (where there is no photo)', HEADERS),
      look('photo', 'Header photo', HEADER_PHOTOS),
      look('drawing', 'Drawing beside the first words', DRAWINGS),
      look('headings', 'Over the headings', HEADINGS),
      ...more,
    ],
  });

/** The same for the homepage, section by section. Left empty, a section has the drawing made for it (styles/home.css) */
const homeLook = f('object', 'look', 'Look of the sections', {
  fields: [
    ['welcome', 'Why we exist'],
    ['film', 'Film section'],
    ['programs', 'Program cards', look('rows', 'Photos', HOME_ROWS)],
    ['figures', 'Impact numbers'],
    ['feature', 'Highlight'],
    ['stories', 'Latest stories'],
    ['call', 'Invitation at the end'],
  ].map(([name, label, ...own]) => f('object', name, label, { fields: [look('background', 'Background', GROUNDS), look('art', 'Drawing', HOME_ART), ...own] })),
});

export const KINDS = {
  page: {
    label: 'Page',
    plural: 'Pages',
    fields: [
      f('string', 'title', 'Title', { required: true }),
      f('string', 'eyebrow', 'Line above the title'),
      f('text', 'subtitle', 'Line below the title'),
      f('image', 'heroImage', 'Photo at the top'),
      f('focus', 'heroFocus', 'What must be seen in the photo'),
      f('focus', 'heroFocusPhone', 'What must be seen in the photo on a phone'),
      pageLook(look('initial', 'Behind the first letter, on a phone', INITIALS)),
      inEnglish,
      f('richtext', 'body', 'Page content', { blocks: 'all' }),
      f('list', 'related', 'Related links (shown at the bottom)', {
        itemLabel: 'title',
        fields: [f('string', 'title', 'Section heading'), look('look', 'Style', RELATED, 'related'), f('list', 'links', 'Links', { itemLabel: 'label', fields: linkItem() })],
      }),
    ],
  },
  story: {
    label: 'Story',
    plural: 'Stories',
    fields: [
      f('string', 'title', 'Title', { required: true }),
      f('string', 'eyebrow', 'Line above the title'),
      f('string', 'date', 'Date (e.g. July 2022)'),
      f('tags', 'tags', 'Themes'),
      f('image', 'heroImage', 'Photo (at the top, and on its card)'),
      f('focus', 'heroFocus', 'What must be seen in the photo'),
      f('focus', 'heroFocusPhone', 'What must be seen in the photo on a phone'),
      pageLook(look('ending', 'At the end', ENDINGS)),
      inEnglish,
      f('richtext', 'body', 'Story', { blocks: 'all' }),
    ],
  },
  // `required` on a group or list below means the site's own page code reads it
  // without checking that it is there (components/HomeView.tsx, Layout.tsx). A
  // settings file without it would stop the whole site from building, so the
  // check refuses one before it can be published.
  home: {
    label: 'Homepage',
    single: true,
    fields: [
      f('object', 'hero', 'Top of the homepage', {
        required: true,
        fields: [
          f('string', 'eyebrow', 'Line above the title'),
          f('text', 'title', 'Headline'),
          f('text', 'text', 'Intro text'),
          f('image', 'image', 'Background photo'),
          f('video', 'video', 'Background video (mp4), optional'),
          f('video', 'videoPhone', 'Background video for phones (mp4), optional'),
          f('image', 'videoPoster', 'Cover picture (shown until the video plays)'),
          f('list', 'buttons', 'Buttons', { itemLabel: 'label', fields: linkItem([f('boolean', 'outline', 'Outline style')]) }),
        ],
      }),
      f('object', 'film', 'Film section', {
        fields: [
          f('string', 'title', 'Heading'),
          f('text', 'text', 'Intro text'),
          f('video', 'src', 'Video file (mp4)'),
          f('image', 'poster', 'Cover picture (shown until it is played)'),
          f('string', 'caption', 'Caption under the video (optional)'),
        ],
      }),
      f('object', 'why', 'Why we exist', {
        fields: [
          f('text', 'heading', 'Heading'),
          f('text', 'intro', 'Text'),
          f('list', 'differentiators', 'What sets us apart', {
            itemLabel: 'heading',
            fields: [f('string', 'heading', 'Heading'), f('text', 'text', 'Text'), look('figure', 'Drawing', HOME_FIGURES)],
          }),
        ],
      }),
      f('object', 'sections', 'Section headings', {
        fields: [
          f('string', 'programsTitle', 'Programs: heading'),
          f('string', 'programsSubtitle', 'Programs: subtitle'),
          f('string', 'cardLinkLabel', 'Program card link text'),
          f('string', 'impactTitle', 'Impact: heading'),
          f('string', 'storiesTitle', 'Latest stories: heading'),
          f('string', 'storiesSubtitle', 'Latest stories: subtitle'),
          f('string', 'storiesButtonLabel', 'Latest stories: button text'),
        ],
      }),
      f('list', 'programs', 'Program cards', {
        itemLabel: 'title',
        fields: [
          f('string', 'title', 'Title'),
          f('text', 'text', 'Description'),
          f('link', 'href', 'Link'),
          f('focus', 'focus', 'What must be seen in the photo'),
          zoom,
          look('icon', 'Drawing', HOME_PLATES),
        ],
      }),
      f('list', 'impact', 'Impact numbers', {
        itemLabel: 'label',
        fields: [f('string', 'number', 'Number (e.g. 296+)'), f('string', 'label', 'Label')],
      }),
      f('slugs', 'featuredStories', 'Featured stories'),
      f('object', 'feature', 'Highlight', {
        required: true,
        fields: [
          f('string', 'eyebrow', 'Line above the title'),
          f('string', 'title', 'Title'),
          f('text', 'text', 'Text'),
          f('image', 'image', 'Photo'),
          f('text', 'alt', 'Description (for screen readers)'),
          f('focus', 'focus', 'What must be seen in the photo'),
          f('string', 'buttonLabel', 'Button label'),
          f('link', 'buttonHref', 'Button link'),
        ],
      }),
      f('object', 'cta', 'Invitation at the end', {
        required: true,
        fields: [
          f('string', 'title', 'Title'),
          f('text', 'text', 'Text'),
          f('list', 'buttons', 'Buttons', { itemLabel: 'label', fields: linkItem([f('boolean', 'outline', 'Outline style')]) }),
        ],
      }),
      homeLook,
    ],
  },
  site: {
    label: 'Menus & footer',
    single: true,
    fields: [
      f('string', 'siteTitle', 'Site title', { required: true }), // part of every page's title
      f('object', 'look', 'Look of the site', {
        fields: [
          look('colours', 'Colours', SITE_LOOKS.colours),
          look('gold', 'Gold', SITE_LOOKS.gold),
          look('titles', 'Headings', SITE_LOOKS.titles),
          look('spacing', 'Spacing', SITE_LOOKS.spacing),
        ],
      }),
      f('list', 'nav', 'Main menu', {
        required: true,
        itemLabel: 'label',
        fields: linkItem([
          f('list', 'children', 'Entries', {
            itemLabel: 'label',
            fields: linkItem([f('list', 'children', 'Entries', { itemLabel: 'label', fields: linkItem() })]),
          }),
        ]),
      }),
      f('object', 'button', 'Button beside the menu', { whole: true, fields: [f('string', 'label', 'Label', { max: 30 }), f('link', 'href', 'Link (e.g. education.html)')] }),
      f('object', 'view', 'Accessibility settings', {
        fields: [
          f('string', 'title', 'Title (no cog in the bar if empty)', { max: 30 }),
          f('string', 'letters', 'Larger letters (not offered if empty, like all below)', { max: 40 }),
          f('string', 'contrast', 'More contrast', { max: 40 }),
          f('string', 'colours', 'Colours that every eye can tell apart', { max: 40 }),
          f('string', 'plain', 'A plain typeface', { max: 40 }),
          f('string', 'still', 'Nothing moves', { max: 40 }),
          f('string', 'reset', 'Back to how it was', { max: 40 }),
        ],
      }),
      f('object', 'languages', 'Languages (Google Translate)', {
        fields: [
          f('string', 'title', 'Title (no globe in the bar if empty)', { max: 30 }),
          f('list', 'offered', 'Languages besides English', { itemLabel: 'language', fields: [f('select', 'language', 'Language', { options: LANGUAGE_CHOICES, plain: true, required: true })] }),
          f('text', 'note', 'Line under the list', { max: 120 }),
          f('text', 'missing', 'What is said if Google doesn’t answer', { max: 120 }),
          f('text', 'english', 'What a page says that stays in English', { max: 160 }),
          f('list', 'names', 'Names (how each language writes them)', {
            itemLabel: 'name',
            late: true,
            fields: [f('string', 'name', 'In English', { max: 100, required: true }), ...LANGUAGE_CHOICES.map(({ value, label }) => f('string', value, label, { max: 100 }))],
          }),
          f('list', 'clearer', 'Words that Google gets wrong (with clearer English for it)', {
            itemLabel: 'from',
            late: true,
            max: 1000,
            fields: [
              f('text', 'from', 'As it stands on the page', { max: 500, required: true }),
              f('text', 'to', 'Clearer English for Google to translate (readers of the English page never see it; without any, the words stay as they are)', { max: 500 }),
              f('boolean', 'inside', 'Also inside sentences'),
            ],
          }),
          f('list', 'corrections', 'Corrections in the translation (for what is still wrong in it)', {
            itemLabel: 'from',
            late: true,
            max: 1000,
            fields: [
              f('select', 'language', 'Language', { options: LANGUAGE_CHOICES, plain: true, required: true }),
              f('string', 'from', 'What Google writes (copied from the translated page; it counts on every page)', { max: 300, required: true }),
              f('string', 'to', 'What should stand there', { max: 300, required: true }),
              f('boolean', 'endings', 'Also with an ending (as Marathi and Gujarati hang them on a name)'),
            ],
          }),
        ],
      }),
      f('object', 'footer', 'Footer', {
        required: true,
        fields: [
          f('text', 'brandText', 'Text below the name'),
          f('string', 'contactEmail', 'Contact email', { pattern: 'email' }),
          f('list', 'social', 'Social media links', {
            itemLabel: 'label',
            fields: [f('string', 'label', 'Label (e.g. Instagram)'), f('link', 'href', 'Profile link')],
          }),
          f('string', 'copyright', 'Copyright line'),
          f('list', 'columns', 'Link columns', {
            itemLabel: 'title',
            fields: [f('string', 'title', 'Column title'), f('list', 'links', 'Links', { itemLabel: 'label', fields: linkItem() })],
          }),
        ],
      }),
      f('object', 'storiesPage', 'Stories page', {
        fields: [
          ...pageHead,
          f('select', 'list', 'The list of stories', { options: STORY_LISTS }),
          f('string', 'allFilterLabel', 'Label for the "all themes" filter'),
          f('string', 'emptyText', 'Message when a theme has no stories'),
        ],
      }),
      f('object', 'sitemapPage', 'Site index page', { fields: [...pageHead, f('string', 'storiesHeading', 'Heading above the story list')] }),
      f('object', 'searchPage', 'Search page', {
        fields: [...pageHead, f('string', 'placeholder', 'Search box hint'), f('string', 'noResults', 'No-results message')],
      }),
      f('object', 'notFoundPage', 'Page not found (404)', {
        fields: [...pageHead, f('string', 'linksHeading', 'Heading above the suggested links'), f('list', 'links', 'Suggested links', { itemLabel: 'label', fields: linkItem() })],
      }),
      f('object', 'labels', 'Shared labels', {
        fields: [
          f('string', 'backToStories', 'Back-link on a story page'),
          f('string', 'shareStory', 'Share button under a story (none if empty)'),
          f('string', 'linkCopied', 'What it says once the link is copied'),
          f('string', 'relatedDefault', 'Default heading for related links'),
          f('string', 'footerContactTitle', 'Footer contact column heading'),
        ],
      }),
    ],
  },
};

/** Formatting allowed inside a run of text on the Humrahe Khair pages. */
export const HEK_INLINE = ['b', 'strong', 'i', 'em', 'u', 'small', 'sup', 'sub'];
/** How a changed piece of a Humrahe Khair page is labelled: t = text, l = link, i = picture. */
export const HEK_KEY = /^[tli]-[a-f0-9]{10}(-[0-9]{1,3})?$/;
/** The fingerprint (sha256, written in hex) of the page a set of Humrahe Khair changes was made against. */
export const HEK_BASE = /^[a-f0-9]{64}$/;

/** Limits that keep a document a sensible size (and a hostile one harmless). */
export const LIMITS = {
  string: 400,
  text: 6000,
  listItems: 300,
  tags: 60,
  richNodes: 6000,
  richDepth: 14,
  richChars: 100000,
  docBytes: 400000, // (the step that reads the database refuses more than this, too: cms/pipeline/fetch.mjs)
  pictures: 100, // uploaded pictures in one document (the same)
  pictureEdge: 2400, // pixels: the editor makes every picture this size or smaller, and nothing larger is published
  // The publish step writes a page out as a file and reads it back, and the
  // code that reads it takes far longer than usual on some kinds of text:
  // twice as much of it takes four times as long, so a page stuffed with it
  // could hold up publishing for everyone. Real pages come nowhere near these
  // (the longest paragraph on the site is under 2,000 characters, the longest
  // page under 20,000; none has a bracket like these, a "<" or a line break
  // inside its text at all).
  richBlockChars: 6000, // the text of one paragraph, heading, list item, quote or table cell
  richBrackets: 1000, // "[", "]" and "<" characters in the text, picture descriptions and block settings of one page
  richLines: 2000, // line breaks inside text, picture descriptions and block settings on one page
};

/** A page or story file name: lower-case letters, digits and hyphens. */
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Names the site uses itself. The last four are hand-written files in public/
// (gate.html and so on): a page with the same name would silently replace them.
export const RESERVED_SLUGS = [
  'index',
  'stories',
  'search',
  'sitemap',
  '404',
  'cms',
  'cms-preview',
  'cms-frame',
  'cms-data',
  'admin',
  '_next',
  'assets',
  'gate',
  'taqreeb-about',
  'taqreeb-overview',
  'taqreeb-stories',
];
/** Stories are published as story-<name>.html, so no page may take a name that starts this way. */
export const STORY_PREFIX = 'story-';
