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
 *   number   a number (min..max)         tags      a list of short words
 *   slugs    a list of page file names   focus     a focal point such as "50% 30%"
 *   object   a group of `fields`         list      a repeatable group of `fields`
 *   richtext formatted text with blocks
 */

const f = (type, name, label, extra = {}) => ({ type, name, label, ...extra });
const linkItem = (extra = []) => [f('string', 'label', 'Label'), f('link', 'href', 'Link (e.g. education.html)'), ...extra];
const pageHead = [
  f('string', 'eyebrow', 'Eyebrow'),
  f('string', 'title', 'Title'),
  f('text', 'subtitle', 'Subtitle'),
];

/** Blocks an editor can insert into formatted text. */
export const BLOCKS = {
  MediaText: {
    label: 'Image + Text Row',
    nest: 'leaf', // may contain the leaf blocks below, not another row or card
    fields: [
      f('image', 'image', 'Image'),
      f('text', 'alt', 'Image description (read aloud by screen readers)'),
      f('select', 'layout', 'Layout', {
        options: [
          { value: 'split', label: 'Side by side (default)' },
          { value: 'wide', label: 'Wide photo, text below' },
          { value: 'inset', label: 'Small photo, text wraps around it' },
        ],
      }),
      f('boolean', 'mediaRight', 'Image on the right'),
      f('select', 'ratio', 'Photo shape (blank = the photo as it is)', {
        options: [
          { value: '3/2', label: 'Landscape 3:2' },
          { value: '4/3', label: 'Landscape 4:3' },
          { value: '5/4', label: 'Landscape 5:4' },
          { value: '16/9', label: 'Wide 16:9' },
          { value: '21/9', label: 'Panorama 21:9' },
          { value: '3/1', label: 'Panorama strip 3:1' },
          { value: '1/1', label: 'Square' },
          { value: '4/5', label: 'Portrait 4:5' },
        ],
      }),
      f('focus', 'focus', 'Focal point when cropped (e.g. "50% 30%" = centre, upper third)'),
      f('text', 'caption', 'Caption under the photo (optional)'),
      f('boolean', 'illustration', 'Drawing or graphic (no photo frame)'),
      f('richtext', 'children', 'Text'),
    ],
  },
  CoverCard: {
    label: 'Highlight Card',
    nest: 'leaf',
    fields: [f('richtext', 'children', 'Card content')],
  },
  Gallery: {
    label: 'Photo Gallery',
    images: true,
    fields: [f('richtext', 'children', 'Images'), f('text', 'caption', 'Caption under the gallery (optional)')],
  },
  Carousel: {
    label: 'Sliding Gallery',
    images: true,
    fields: [
      f('select', 'variant', 'Style', {
        options: [
          { value: 'photos', label: 'Photos (wide, filled)' },
          { value: 'quotes', label: 'Square cards (shown whole)' },
        ],
      }),
      f('richtext', 'children', 'Slides'),
    ],
  },
  ButtonRow: {
    label: 'Buttons',
    buttons: true,
    fields: [f('richtext', 'children', 'Buttons')],
  },
  Embed: {
    label: 'Video / Embed',
    fields: [
      f('iframe', 'url', 'Embed link (e.g. https://www.youtube.com/embed/…)'),
      f('string', 'title', 'Title (read aloud by screen readers)'),
      f('number', 'aspect', 'Height as % of width (blank = 56.25, i.e. 16:9)', { min: 10, max: 300 }),
    ],
  },
  PortalEmbed: {
    label: 'Embedded Portal (full-width frame)',
    fields: [
      f('iframe', 'url', 'Portal link'),
      f('string', 'title', 'Title'),
      f('number', 'minHeight', 'Minimum height in pixels (blank = 900)', { min: 200, max: 6000 }),
    ],
  },
  VideoFile: {
    label: 'Video File',
    fields: [f('video', 'src', 'Video link (mp4)'), f('image', 'poster', 'Poster image')],
  },
  ContactCard: {
    label: 'Contact Details',
    fields: [
      f('string', 'heading', 'Heading (optional)'),
      f('string', 'email', 'Email address', { pattern: 'email' }),
      f('string', 'phone', 'Phone number', { pattern: 'phone' }),
      f('string', 'hours', 'Phone hours (e.g. 9am – 5pm IST)'),
      f('text', 'address', 'Postal address'),
      f('text', 'note', 'Note below the details (optional)'),
    ],
  },
};

/** Blocks allowed inside an Image + Text Row or a Highlight Card. */
export const LEAF_BLOCKS = ['Carousel', 'PortalEmbed', 'Gallery', 'Embed', 'VideoFile', 'ButtonRow', 'ContactCard'];

export const KINDS = {
  page: {
    label: 'Page',
    plural: 'Pages',
    fields: [
      f('string', 'title', 'Title', { required: true }),
      f('string', 'eyebrow', 'Eyebrow (small label above the title)'),
      f('text', 'subtitle', 'Subtitle (short line under the title)'),
      f('image', 'heroImage', 'Banner photo'),
      f('focus', 'heroFocus', 'Banner focal point (e.g. "50% 10%" keeps the top of the photo in view)'),
      f('richtext', 'body', 'Page content', { blocks: 'all' }),
      f('list', 'related', 'Related links (shown at the bottom)', {
        itemLabel: 'title',
        fields: [f('string', 'title', 'Section heading'), f('list', 'links', 'Links', { itemLabel: 'label', fields: linkItem() })],
      }),
    ],
  },
  story: {
    label: 'Story',
    plural: 'Stories',
    fields: [
      f('string', 'title', 'Title', { required: true }),
      f('string', 'eyebrow', 'Eyebrow (small label above the title)'),
      f('string', 'date', 'Display date (e.g. July 2022)'),
      f('tags', 'tags', 'Themes'),
      f('image', 'heroImage', 'Banner / card photo'),
      f('richtext', 'body', 'Story', { blocks: 'all' }),
    ],
  },
  // `required` on a group or list below means the site's own page code reads it
  // without checking that it is there (components/HomeView.tsx, Layout.tsx). A
  // settings file without it would stop the whole site from building, so the
  // check refuses one before it can be approved.
  home: {
    label: 'Homepage',
    single: true,
    fields: [
      f('object', 'hero', 'Hero', {
        required: true,
        fields: [
          f('string', 'eyebrow', 'Eyebrow'),
          f('text', 'title', 'Headline'),
          f('text', 'text', 'Intro text'),
          f('image', 'image', 'Background photo'),
          f('video', 'video', 'Background video (mp4), optional'),
          f('video', 'videoPhone', 'Background video for phones (mp4), optional'),
          f('image', 'videoPoster', 'Video poster frame'),
          f('list', 'buttons', 'Buttons', { itemLabel: 'label', fields: linkItem([f('boolean', 'outline', 'Outline style')]) }),
        ],
      }),
      f('object', 'film', 'Film section', {
        fields: [
          f('string', 'title', 'Heading'),
          f('text', 'text', 'Intro text'),
          f('video', 'src', 'Video file (mp4)'),
          f('image', 'poster', 'Poster image'),
          f('string', 'caption', 'Caption under the video (optional)'),
        ],
      }),
      f('object', 'why', 'Why we exist', {
        fields: [
          f('text', 'heading', 'Lead line'),
          f('text', 'intro', 'Supporting paragraph'),
          f('list', 'differentiators', 'What sets us apart', {
            itemLabel: 'heading',
            fields: [f('string', 'heading', 'Heading'), f('text', 'text', 'Text')],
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
          f('select', 'icon', 'Icon', {
            options: ['book', 'globe', 'heart', 'coin', 'shield', 'home', 'leaf', 'users', 'sun', 'hands'].map((v) => ({ value: v, label: v })),
          }),
          f('focus', 'focus', 'Focal point of the photo (e.g. "50% 30%")'),
          f('select', 'zoom', 'Photo', {
            options: [['1.2', 'A little closer'], ['1.4', 'Closer'], ['1.7', 'Much closer']].map(([value, label]) => ({ value, label })),
          }),
        ],
      }),
      f('list', 'impact', 'Impact numbers', {
        itemLabel: 'label',
        fields: [f('string', 'number', 'Number (e.g. 296+)'), f('string', 'label', 'Label')],
      }),
      f('slugs', 'featuredStories', 'Featured stories'),
      f('object', 'feature', 'Feature band', {
        required: true,
        fields: [
          f('string', 'eyebrow', 'Eyebrow'),
          f('string', 'title', 'Title'),
          f('text', 'text', 'Text'),
          f('image', 'image', 'Photo'),
          f('string', 'buttonLabel', 'Button label'),
          f('link', 'buttonHref', 'Button link'),
        ],
      }),
      f('object', 'cta', 'Bottom call-to-action', {
        required: true,
        fields: [
          f('string', 'title', 'Title'),
          f('text', 'text', 'Text'),
          f('list', 'buttons', 'Buttons', { itemLabel: 'label', fields: linkItem([f('boolean', 'outline', 'Outline style')]) }),
        ],
      }),
    ],
  },
  site: {
    label: 'Menus & footer',
    single: true,
    fields: [
      f('string', 'siteTitle', 'Site title', { required: true }), // part of every page's title
      f('list', 'nav', 'Main menu', {
        required: true,
        itemLabel: 'label',
        fields: linkItem([
          f('list', 'children', 'Dropdown items', {
            itemLabel: 'label',
            fields: linkItem([f('list', 'children', 'Flyout items', { itemLabel: 'label', fields: linkItem() })]),
          }),
        ]),
      }),
      f('object', 'footer', 'Footer', {
        required: true,
        fields: [
          f('text', 'brandText', 'Brand paragraph'),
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
        fields: [...pageHead, f('string', 'allFilterLabel', 'Label for the "all themes" filter'), f('string', 'emptyText', 'Message when a theme has no stories')],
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
  richChars: 400000,
  docBytes: 600000,
  // The publish step writes a page out as a file and reads it back, and the
  // code that reads it takes far longer than usual on three kinds of text:
  // twice as much of it takes four times as long, so a page stuffed with it
  // could hold up publishing for everyone. Real pages come nowhere near these
  // (the longest paragraph on the site is under 2,000 characters; no page has
  // a "]" or a line break inside its text at all).
  richBlockChars: 20000, // the text of one paragraph, heading, list item, quote or table cell
  richBrackets: 1000, // "]" characters in the text of one page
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
