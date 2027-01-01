/**
 * What the drawer holds for a page: the looks and settings of a section, of a block, or of the page as a whole
 * with the links that close it; and what can be added. A section, or a block, is always the one with the cursor in it.
 */
import React, { useContext, useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { hasRoomForDrawing } from '../../../components/RichBody';
import { GROUNDS, siteClasses } from '../../../lib/looks.mjs';
import { relatedOf, type Links } from '../../../lib/related';
import { READY } from '../../shared/ready.mjs';
import { BLOCKS, KINDS } from '../../shared/schema.mjs';
import { Forms, type FormContext } from '../FieldForm';
import { ChevronDownIcon, ChevronUpIcon, CopyIcon, ForwardIcon, JoinIcon, TrashIcon } from '../icons';
import { chosen, fromFile, type Dress } from './arrange';
import * as blocks from './blocks';
import type { PageInfo } from './drawing';
import Drawer, { Arrow, groupsOf, inRow, type Action, type Aim, type Change, type Face, type Field, type Group } from './Drawer';
import type { PageEditing } from './editing';
import { blockOf, isUnfinished, nameOf } from './nodes';
import { blockPicture, herePicture, linksPicture, pagePicture, readyBlock, readySection, sectionPicture } from './pictures';
import * as sections from './sections';
import { unfit } from './suits';

export type Subject = 'page' | 'section' | 'block' | 'add';
/** Is the page on the website, was it taken off, or was it never there? */
export type Stand = 'on' | 'off' | 'new';
type FaceOf = Omit<Face, 'up' | 'looks'>;

/** A photo in the text, the pictures of a gallery and the buttons of a row: lib/blocks.mjs has them as part of the text */
const CAPTION: Field = { type: 'text', name: 'caption', label: 'Caption' };
const PHOTO: Field[] = [
  { type: 'image', name: 'src', label: '', required: true },
  { type: 'text', name: 'alt', label: 'Description (for screen readers)' },
];
const LISTS: Record<string, Field> = {
  images: {
    type: 'list',
    name: 'images',
    label: 'Pictures',
    itemLabel: 'alt',
    fields: [
      { type: 'image', name: 'url', label: 'Picture', required: true },
      { type: 'text', name: 'alt', label: 'Description (for screen readers; the caption in a sliding gallery)' },
    ],
  },
  buttons: {
    type: 'list',
    name: 'buttons',
    label: 'Buttons',
    itemLabel: 'label',
    begun: true,
    fields: [
      { type: 'string', name: 'label', label: 'Label (e.g. Contact us)' },
      { type: 'link', name: 'url', label: 'Link' },
    ],
  },
};

const holds = (node: PMNode, test: (node: PMNode) => boolean) => {
  let found = false;
  node.descendants((child) => void (found = found || test(child)));
  return found;
};
const classOf = (node: PMNode): string => (node.attrs.dress as Dress)?.attrs?.class || '';
/** A section's settings that mean something only where there is what they are about */
const NEEDS: Record<string, (part: PMNode) => boolean> = {
  heading: (part) => part.attrs.part === 'headed',
  topics: (part) => holds(part, (node) => /\btopics\b/.test(classOf(node))),
  lists: (part) => holds(part, (node) => /^(bullet|ordered)List$/.test(node.type.name)),
};

/** What the section with the cursor in it is called */
function titleOf(text: PageEditing): string {
  const { doc, selection } = text.plain();
  const { index, headed, from } = sections.sectionAt(sections.sectionsOf(text.editor.state.doc), selection.from);
  return (headed && doc.nodeAt(from)!.textContent) || (index ? 'Section' : 'Opening');
}

/** The place where something on the page meets what is above it, or below it, and so much on either side */
function edge(thing: Element, side: 'top' | 'bottom', room = 100): DOMRect {
  const box = thing.getBoundingClientRect();
  return new DOMRect(box.left, box[side] - room, box.width, 2 * room);
}
const atEnd = (room?: number) => edge(document.querySelector('.cms-text')!, 'bottom', room);
const atCursor = ({ editor: { view, state } }: PageEditing) => new DOMRect(0, view.coordsAtPos(state.selection.head).top, 1, 40);
/** Where the gold of a section is seen. Its ::before draws it (styles/looks/grounds.css), often in a box that begins
 *  at the section's top, with the drawing along its foot */
export function goldIn(part: Element): DOMRect {
  const box = part.getBoundingClientRect();
  const { top, height } = getComputedStyle(part, '::before');
  const [from, size] = [parseFloat(top) || 0, parseFloat(height) || 0];
  return size > box.height * 0.8 ? new DOMRect(box.x, box.bottom - 320, box.width, 320) : new DOMRect(box.x, box.y + from, box.width, size);
}

/** What the words are about: those of the title first */
const aboutOf = (title: string, info: PageInfo, words = '') => [title, `${info.doc.title || ''} ${words}`];

/** `wordsBefore`: how the words of a section, by its title, were set before a drawing sent them to one side */
function sectionFace(text: PageEditing, info: PageInfo, wordsBefore: Map<string, string>): FaceOf {
  const page = text.editor.state.doc;
  const all = sections.sectionsOf(page);
  const { doc: plain, selection } = text.plain();
  const section = sections.sectionAt(all, selection.from);
  const part = page.nodeAt(section.page)!;
  const act = (action: Parameters<PageEditing['act']>[0], step?: string) => text.act(action, { stay: true, step });
  // it begins somewhere else now
  const place = (done: boolean) => (done ? edge(text.elementHere(), 'top') : undefined);
  const go = (by: 1 | -1) => () => place(act((e) => sections.move(e, all, section, by)));
  const title = titleOf(text);
  const withDrawing = (art?: string) => sections.withDrawing(section.look, art, wordsBefore.get(title));
  const about = {
    value: section.look,
    set(changes: Record<string, any>, step?: string) {
      const isDrawing = 'art' in changes;
      const all = isDrawing ? withDrawing(changes.art) : changes;
      if (isDrawing && 'text' in all && !all.text) wordsBefore.set(title, section.look.text);
      act((e) => sections.setLook(e, section, all), step);
      if (isDrawing) return goldIn(text.elementHere());
    },
    picture: ({ name }: Field, value?: string) => sectionPicture(info, plain, all, name === 'art' ? { ...section, look: { ...section.look, ...withDrawing(value) } } : section, name, value),
    of: ({ name }: Field) => `${section.index} ${JSON.stringify({ ...section.look, [name]: '' })}`,
  };
  const { fields } = BLOCKS.Section as { fields: Field[] };
  // the photo behind goes with the ground
  const photo = fields.filter((f) => f.type === 'image' || f.type === 'focus');
  const groups = groupsOf(fields.filter((f) => !photo.includes(f) && (!NEEDS[f.name] || NEEDS[f.name](part))), about).map((group): Group => {
    if (group.name === 'background') return { ...group, form: photo };
    if (group.name !== 'art') return group;
    const inside: PMNode[] = [];
    plain.slice(section.from, section.to).content.forEach((node) => void inside.push(node));
    const out = [...unfit(inside, !!text.elementHere()?.classList.contains('on-dark')), ...all.filter((s) => s !== section).map((s) => s.look.art)];
    return { ...group, words: aboutOf(title, info, plain.textBetween(section.from, section.to, ' ')), out };
  });
  return {
    id: `section ${section.index}`,
    title,
    at: () => text.elementHere().getBoundingClientRect(),
    groups,
    actions: [
      ['Move up', <ChevronUpIcon />, go(-1), !sections.canMove(all, section, -1)],
      ['Move down', <ChevronDownIcon />, go(1), !sections.canMove(all, section, 1)],
      ...(sections.canJoin(section) ? [['Join with the section above', <JoinIcon />, () => void act((e) => sections.join(e, section))] as Action] : []),
      ['Duplicate', <CopyIcon />, () => place(act((e) => sections.duplicate(e, section)))],
    ],
    onDelete() {
      act((e) => sections.remove(e, section));
      return edge(text.elementHere(), all[section.index + 1] ? 'top' : 'bottom');
    },
  };
}

/** Is a photo the one that links to its page show (photoOf in lib/photo.mjs)? */
function isOnLinks(info: PageInfo, doc: PMNode, at: number): boolean {
  let isFirst = !info.doc.heroImage;
  doc.nodesBetween(0, at, (node, pos) => void (isFirst = isFirst && (pos >= at || !(node.type.name === 'image' || node.attrs.image))));
  return isFirst;
}

/** What is to be said about a block: its pictures or its buttons first */
const fieldsOf = (node: PMNode): Field[] => {
  const def = blockOf(node);
  return def ? [...['images', 'buttons'].filter((list) => def[list]).map((list) => LISTS[list]), ...def.fields] : PHOTO;
};
/** Someone who comes to a block that is still without its photos chooses them first of all */
export function choosePhotos(text: PageEditing, pick: FormContext['pick']) {
  const block = blocks.blockIn(text.editor.state);
  const { name } = (block && isUnfinished(block.node) && fieldsOf(block.node)[0]) || {};
  if (name !== 'image' && name !== 'images') return;
  pick(name === 'images').then((paths) => {
    const now = blocks.blockIn(text.plain());
    if (paths.length && now?.node.type === block!.node.type) text.act((e) => blocks.setBlock(e, now, name === 'images' ? { images: paths.map((url) => ({ url })) } : { image: paths[0] }), { stay: true });
  });
}

function blockFace(text: PageEditing, info: PageInfo): FaceOf | null {
  const state = text.plain();
  const block = blocks.blockIn(state);
  if (!block) return null;
  const { node } = block;
  const def = blockOf(node);
  const stretch = blocks.stretchOf(state.doc, block);
  // (one bin is enough: it takes out the block with its photo)
  const own = fieldsOf(node).filter((f) => f.name !== 'cardFocus' || isOnLinks(info, state.doc, block.at)).map((f) => (f.type === 'image' && f.name === 'image' ? { ...f, required: true } : f));
  // (the photo, what is written under it, what is said of it, and then how it looks)
  const rank = ({ type, name }: Field) => (type === 'image' || type === 'focus' ? 0 : name === 'caption' ? 1 : name === 'alt' ? 2 : 3);
  const all = def || stretch?.caption === undefined ? own : [CAPTION, ...own];
  const fields = all.some(({ type }) => type === 'image') ? [...all].sort((a, b) => rank(a) - rank(b)) : all;
  const page = text.editor.state.doc;
  const parts = sections.sectionsOf(page);
  const section = sections.sectionAt(parts, block.at);
  const ground = GROUNDS.find(({ value }) => classOf(page.nodeAt(section.page)!).split(' ').includes(`part--${value}`))?.value || '';
  const act = (action: Parameters<PageEditing['act']>[0], step?: string) => void text.act(action, { stay: true, step });
  // what is alone in its section takes that along
  const isAlone = !!stretch && stretch.to === section.to && stretch.from === sections.insideOf(state.doc, section);
  const canGo = (by: 1 | -1) => (isAlone ? sections.canMove(parts, section, by) : blocks.canMove(state, block, by));
  /** Where it is now */
  const place = () => {
    const now = blocks.blockIn(text.plain());
    return now ? text.elementOf(now.at)?.getBoundingClientRect() : undefined;
  };
  const go = (by: 1 | -1) => () => (act((e) => (isAlone ? sections.move(e, parts, section, by) : blocks.move(e, block, by))), place());
  const isRow = stretch && !isAlone && inRow(text.elementOf(block.at));
  return {
    id: `block ${block.at}`,
    title: nameOf(node),
    at() {
      const thing = text.elementOf(block.at);
      return (thing?.querySelector('img') || thing)?.getBoundingClientRect();
    },
    groups: groupsOf(fields, {
      value: def ? node.attrs : { ...node.attrs, caption: stretch?.caption?.textContent },
      set: (changes, step) => act((e) => (!def && 'caption' in changes ? blocks.setCaption(e, block, changes.caption) : blocks.setBlock(e, block, changes)), step),
      picture: (field, value) => blockPicture(info, block, ground, field.name, field.look || field.name, value),
      of: ({ name }) => `${ground} ${JSON.stringify([{ ...node.attrs, [name]: '' }, node.content])}`,
    }),
    actions: [
      ...(stretch
        ? ([
            [isRow ? 'Move left' : 'Move up', <Arrow by={-1} isRow={isRow} />, go(-1), !canGo(-1)],
            [isRow ? 'Move right' : 'Move down', <Arrow by={1} isRow={isRow} />, go(1), !canGo(1)],
            ['Duplicate', <CopyIcon />, () => (act((e) => blocks.duplicate(e, block)), place())],
          ] as Action[])
        : []),
    ],
    onDelete() {
      act((e) => (isAlone && !section.headed ? sections.remove(e, section) : blocks.remove(e, block)));
      return atCursor(text);
    },
  };
}

/** Something with one of its settings changed, or none where that leaves nothing */
export function changed(thing: any, changes: Record<string, any>): any {
  const next = chosen({ ...thing, ...changes });
  return Object.keys(next).length ? next : undefined;
}

/** Which of a page's groups of links each of the drawn ones is, from the first to the last (one without a link is not drawn) */
export const linksOn = (info: PageInfo): number[] => relatedOf(info).flatMap(({ links }, i) => (links.length ? [i] : []));
/** The links that close a page: most pages have one group of them, and a page without any can have its first here */
function linksOf(info: PageInfo, onPage: Change): Group[] {
  const groups: Links[] = info.written.related?.length ? info.written.related : [{}];
  // as they are when nothing is said about how they look
  const plain = relatedOf({ ...info, doc: { ...info.doc, related: info.doc.related?.map((group: Links) => ({ ...group, look: '' })) } });
  const { fields } = (KINDS.page.fields as Field[]).find((f) => f.name === 'related')!;
  return groups.map((group, i) => ({
    name: `links${i}`,
    label: groups.length > 1 ? `Links at the end, ${i + 1}` : 'Links at the end (while none are chosen here, a page in the menu leads to its neighbours there)',
    form: fields.filter((f: Field) => !f.look),
    choice: plain[i]?.links.length ? fields.find((f: Field) => f.look) : undefined,
    value: group,
    set(changes, step) {
      const next = groups.map((g, j) => (j === i ? changed(g, changes) : g)).filter(Boolean);
      onPage(['related'], next.length ? next : undefined, step && `links${i} ${step}`);
    },
    picture: (_, value) => linksPicture(info, { ...info.doc.related?.[i], look: value }),
    of: () => JSON.stringify(plain[i]),
    at: () => document.querySelectorAll('.related')[linksOn(info).indexOf(i)]?.getBoundingClientRect() || atEnd(),
  }));
}

const TOP = '.page-hero';
/** The words that begin with a large letter (styles/page.css, styles/looks/give.css) */
const FIRST_LETTER = '.cms-text .prose--first > p:first-child:not(:has(> strong:first-child), [data-year], [data-day], .page-hero--joined + .page-main .part:first-child *)';
const PLACES: Record<string, string> = { drawing: '.cms-text .opening-art', initial: FIRST_LETTER, headings: '.cms-text .part--headed > :first-child' };
function pageFace(info: PageInfo, onPage: Change, { stand, dirty, onStand }: Pick<Props, 'stand' | 'dirty' | 'onStand'>, onPhone?: (on: boolean) => void): FaceOf {
  const { fields } = KINDS[info.kind] as { fields: Field[] };
  const looks: Field[] = fields.find((f) => f.name === 'look')!.fields;
  const has = !!info.doc.heroImage;
  const placeOf = (selector: string) => () => {
    const seen = (document.querySelector(selector) || document.querySelector(TOP))?.getBoundingClientRect();
    // (the ground of the first letter begins above it)
    return seen && selector === FIRST_LETTER ? new DOMRect(seen.x, seen.y - 48, seen.width, seen.height + 48) : seen;
  };
  const about = {
    value: { ...info.written, ...info.doc.look },
    set(changes: Record<string, any>, step?: string) {
      for (const [name, value] of Object.entries(changes)) {
        // (what is seen only as on a phone is shown so, and by undo, too: DocEditor.tsx)
        const isUnseen = name === 'initial' && window.innerWidth >= 960;
        if (isUnseen) onPhone?.(true);
        if (looks.some((f) => f.name === name)) onPage(['look'], changed(info.doc.look, { [name]: value }), isUnseen ? 'initialPhone' : step);
        else onPage([name], value, step);
      }
    },
    picture: (field: Field, value?: string) => pagePicture(info, field.name, value),
    of: ({ name }: Field) => JSON.stringify([info.doc.title, info.doc.heroImage, info.doc.heroFocus, { ...info.doc.look, [name]: '' }]),
  };
  const form = (name: string, test: (field: Field) => boolean): Group => ({ ...about, name, label: '', form: fields.filter(test), at: placeOf(TOP) });
  const words = aboutOf(info.doc.title || '', info, [info.doc.subtitle, ...(info.doc.tags || [])].join(' '));
  // a photo hides the pattern, and has looks of its own; the others are there where the page has a place for them
  const isSeen: Record<string, () => boolean> = {
    header: () => !has,
    photo: () => has,
    drawing: () => hasRoomForDrawing(info.kind, info.doc.body),
    headings: () => !!document.querySelector('.cms-text .part--headed'),
    initial: () => !!document.querySelector(FIRST_LETTER),
  };
  const choices = groupsOf(looks.filter(({ name }) => !isSeen[name] || isSeen[name]()), about).map((group): Group => ({ ...group, words, at: group.name === 'ending' ? () => atEnd(230) : placeOf(PLACES[group.name] || TOP) }));
  return {
    id: 'page',
    title: KINDS[info.kind].label,
    at: placeOf(TOP),
    groups: [
      form('image', (f) => /^hero(Image|Focus)/.test(f.name)),
      ...choices.filter(({ name }) => name === 'photo' || name === 'header').map((group) => ({ ...group, label: has ? '' : group.label })),
      form('words', (f) => ['string', 'text', 'tags'].includes(f.type)),
      ...choices.filter(({ name }) => name !== 'photo' && name !== 'header'),
      form('english', ({ type }) => type === 'boolean'),
      ...(info.kind === 'page' ? linksOf(info, onPage) : []),
    ],
    actions: [],
    last:
      stand === 'on'
        ? { name: 'Take off the website', icon: <TrashIcon />, on: () => onStand({ type: 'take-off' }), off: dirty ? 'Publish your changes first, or throw them away' : undefined }
        : stand === 'off'
          ? { name: 'Put back on the website', icon: <ForwardIcon />, on: () => onStand({ type: 'put-back' }) }
          : { name: `Throw this ${info.kind} away`, icon: <TrashIcon />, on: () => onStand({ type: 'throw-away' }) },
  };
}

const HERE = { value: 'here', label: 'New section from here' };
/** What can be put between two sections, or at the cursor (`words`) */
function addFace(text: PageEditing, info: PageInfo, isInText: boolean, onAdded: () => void): FaceOf {
  const all = sections.sectionsOf(text.editor.state.doc);
  const state = text.plain();
  const section = sections.sectionAt(all, state.selection.from);
  const offer = (list: typeof READY) => list.map(({ name, label }) => ({ value: name, label }));
  const find = (value?: string) => READY.find(({ name }) => name === value)!;
  const add = (editor: Editor, name: string, value: string) => {
    if (value === HERE.value) return sections.beginHere(editor, section);
    if (name === 'section') return sections.addAfter(editor, all, section, find(value));
    return blocks.add(editor, fromFile({ type: 'root', children: find(value).blocks }, editor.schema).firstChild!);
  };
  const things = (name: string, label: string, options: Field['options']): Group => ({
    name,
    label,
    things: true,
    form: [],
    choice: { type: 'ready', name, label, options },
    value: {},
    set(changes) {
      const [[name, value]] = Object.entries(changes);
      text.act((editor) => add(editor, name, value));
      onAdded();
      if (value !== HERE.value) text.seeAdded(name === 'section');
    },
    picture: ({ name }, value) => (value === HERE.value ? herePicture(info) : name === 'section' ? readySection(info, find(value)) : readyBlock(info, find(value))),
    of: () => '',
  });
  const wholes = offer(READY.filter((ready) => ready.section));
  return {
    id: isInText ? 'add words' : 'add section',
    title: isInText ? 'Add' : 'New section',
    // around the cursor, or the place between two sections
    at: () => (isInText ? atCursor(text) : edge(text.elementHere(), 'bottom')),
    groups: [isInText ? things('words', '', [...offer(READY.filter((ready) => ready.blocks.length)), ...(sections.canBegin(state, section) ? [HERE] : [])]) : things('section', '', wholes)],
    actions: [],
  };
}

type Props = {
  text: PageEditing;
  info: PageInfo;
  subject: Subject;
  aim: Aim;
  onOpen: (subject: Subject, first?: string, more?: Pick<Aim, 'setting'>) => void;
  onPage: Change;
  onClose: () => void;
  stand: Stand;
  dirty: boolean;
  onStand: (message: { type: 'take-off' | 'put-back' | 'throw-away' }) => void;
};
export default function PageDrawer({ text, info, subject, aim, onOpen, onPage, onClose, ...about }: Props) {
  const wordsBefore = useRef(new Map<string, string>());
  const { pick, onPhone } = useContext(Forms);
  // a block without words goes on in a drawer of its own: its photos are chosen, or the cursor is in its first box
  const onAdded = () => {
    const block = blocks.blockIn(text.editor.state);
    if (!block || !(text.editor.state.selection instanceof NodeSelection)) return onClose();
    onOpen('block', '', { setting: [fieldsOf(block.node)[0].name] });
    choosePhotos(text, pick);
  };
  const faces: Record<Subject, () => FaceOf | null> = {
    page: () => pageFace(info, onPage, about, onPhone),
    section: () => sectionFace(text, info, wordsBefore.current),
    block: () => blockFace(text, info),
    add: () => addFace(text, info, aim.first === 'words', onAdded),
  };
  const face = faces[subject]();
  // the cursor has left the block, or the block is deleted
  const isGone = !face;
  useEffect(() => {
    if (isGone) onClose();
  }, [isGone, onClose]);
  if (!face) return null;
  const up: Partial<Record<Subject, Face['up']>> = { section: [KINDS[info.kind].label, () => onOpen('page')], block: [titleOf(text), () => onOpen('section')] };
  return <Drawer face={{ ...face, up: up[subject], looks: siteClasses(info.site.look) }} aim={aim} onClose={onClose} />;
}
