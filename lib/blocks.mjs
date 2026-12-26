/**
 * The site's own blocks: what an editor can put in a page's text besides plain words. One description
 * serves the site, which reads its pages with `bodyField`, and the site editor (cms/shared/schema.mjs,
 * which also says what each type of field is).
 */
import { ART, BUTTONS, CARDS, FRAMES, GALLERIES, GROUNDS, HEADINGS, LISTS, TEXTS, TOPICS } from './looks.mjs';

export const f = (type, name, label, extra = {}) => ({ type, name, label, ...extra });
/** A choice of looks: blank is automatic; `look` is what the editor shows a small picture of beside each */
export const look = (name, label, options, kind = name) => f('select', name, label, { options, look: kind });

/** How close a photo comes in its frame, towards its focal point */
export const zoom = f('select', 'zoom', 'Zoom', {
  options: [['1.2', 'A little closer'], ['1.4', 'Closer'], ['1.7', 'Much closer']].map(([value, label]) => ({ value, label })),
});

export const BLOCKS = {
  // Right after a heading: the look of that section. First of all: the look of the page's opening. After some
  // words: a new band begins there. Draws nothing itself. Its settings stand in the order of these fields.
  Section: {
    label: 'Section look',
    marker: true,
    fields: [
      look('background', 'Background', GROUNDS),
      f('image', 'image', 'Photo behind the section'),
      f('focus', 'focus', 'What must be seen in the photo'),
      look('art', 'Drawing', ART),
      look('heading', 'Over the heading', HEADINGS),
      look('text', 'Text', TEXTS),
      look('topics', 'Short topics', TOPICS),
      look('lists', 'Lists', LISTS),
    ],
  },
  MediaText: {
    label: 'Photo and text',
    nest: 'leaf', // may contain the leaf blocks below, not another row or card
    fields: [
      f('image', 'image', 'Image'),
      f('text', 'alt', 'Description (for screen readers)'),
      f('select', 'layout', 'Layout', {
        options: [
          { value: 'split', label: 'Side by side (default)' },
          { value: 'wide', label: 'Wide photo, text below' },
          { value: 'inset', label: 'Small photo, text wraps around it' },
        ],
      }),
      f('boolean', 'mediaRight', 'Image on the right'),
      look('frame', 'Frame', FRAMES),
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
      f('focus', 'focus', 'What must be seen in the photo'),
      zoom,
      f('focus', 'cardFocus', 'What must be seen on links to this page (it comes closer there)'),
      f('text', 'caption', 'Caption under the photo (optional)'),
      f('boolean', 'illustration', 'Drawing or graphic (no photo frame)'),
      f('richtext', 'children', 'Text'),
    ],
  },
  CoverCard: {
    label: 'Card',
    nest: 'leaf',
    fields: [look('style', 'Style', CARDS, 'card'), f('richtext', 'children', 'Card content')],
  },
  Gallery: {
    label: 'Gallery',
    images: true,
    fields: [
      look('style', 'Style', GALLERIES, 'gallery'),
      f('richtext', 'children', 'Images'),
      f('text', 'caption', 'Caption under the gallery (optional)'),
    ],
  },
  Carousel: {
    label: 'Sliding gallery',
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
    fields: [look('style', 'Style', BUTTONS, 'button'), f('richtext', 'children', 'Buttons')],
  },
  Embed: {
    label: 'Video',
    fields: [
      f('iframe', 'url', 'Link to the video on YouTube'),
      f('string', 'title', 'Title (read aloud by screen readers)'),
      f('image', 'poster', 'Cover picture (shown until it is played)'),
      f('text', 'caption', 'Caption under the video (optional)'),
      f('number', 'aspect', 'Height as % of width (56 if empty)', { min: 10, max: 300 }),
    ],
  },
  PortalEmbed: {
    label: 'Application form',
    fields: [
      f('iframe', 'url', 'Link to the form (on apply. or contribute.zahrahasanaat.org)'),
      f('string', 'title', 'Title'),
      f('number', 'minHeight', 'Height in pixels (if empty, as the form needs it)', { min: 200, max: 6000 }),
    ],
  },
  VideoFile: {
    label: 'Video file',
    fields: [f('video', 'src', 'Video link (mp4)'), f('image', 'poster', 'Cover picture (shown until it is played)'), f('text', 'caption', 'Caption under the video (optional)')],
  },
  ContactCard: {
    label: 'Contact details',
    fields: [
      f('string', 'heading', 'Heading (optional)'),
      f('string', 'email', 'Email address', { pattern: 'email' }),
      f('string', 'phone', 'Phone number', { pattern: 'phone' }),
      f('string', 'hours', 'Phone hours (e.g. 9am – 5pm IST)'),
      f('text', 'address', 'Postal address', { emails: true }),
      f('text', 'note', 'Note below the details (optional)', { emails: true }),
    ],
  },
};

/** Every second piece of a text split by this is an email address: the page makes links of those in fields marked `emails`. */
export const EMAILS = /([\w.+-]+@[\w-]+(?:[.][\w-]+)+)/;

/** Blocks allowed beside a photo, or in a card. */
export const LEAF_BLOCKS = ['Carousel', 'PortalEmbed', 'Gallery', 'Embed', 'VideoFile', 'ButtonRow', 'ContactCard'];

/* ---- the same, as @tinacms/mdx wants it: this package reads a page's Markdown and writes it */
const PLAIN = { boolean: 'boolean', number: 'number', image: 'image' };
const template = (name) => ({
  name,
  label: BLOCKS[name].label,
  fields: BLOCKS[name].fields.map((field) =>
    field.type === 'richtext'
      ? { type: 'rich-text', name: field.name, label: field.label, ...(BLOCKS[name].nest ? { templates: LEAF_BLOCKS.map(template) } : {}) }
      : { type: PLAIN[field.type] || 'string', name: field.name, label: field.label },
  ),
});
export const bodyField = { type: 'rich-text', name: 'body', label: 'Body', isBody: true, templates: Object.keys(BLOCKS).map(template) };
