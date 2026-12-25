/**
 * What the drawer holds for a page: the looks and settings of a section, of a block, or of the page as a whole
 * with the links that close it; and what can be added. A section, or a block, is always the one with the cursor in it.
 */
import React, { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { GROUNDS, siteClasses } from '../../../lib/looks.mjs';
import { relatedOf, type Links } from '../../../lib/related';
import { READY } from '../../shared/ready.mjs';
import { BLOCKS, KINDS } from '../../shared/schema.mjs';
import { ChevronDownIcon, ChevronUpIcon, CopyIcon, ForwardIcon, JoinIcon, TrashIcon } from '../icons';
import { chosen, fromFile, type Dress } from './arrange';
import * as blocks from './blocks';
import type { PageInfo } from './drawing';
import Drawer, { groupsOf, type Action, type Aim, type Change, type Face, type Field, type Group } from './Drawer';
import type { PageEditing } from './editing';
import { blockOf } from './nodes';
import { blockPicture, herePicture, linksPicture, pagePicture, readyBlock, readySection, sectionPicture } from './pictures';
import * as sections from './sections';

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
    fields: [
      { type: 'string', name: 'label', label: 'Label' },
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
/** Where the gold of a section is seen. Its ::before draws it (styles/looks/grounds.css), often in a box that begins
 *  at the section's top, with the drawing along its foot */
function goldIn(part: Element): DOMRect {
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
    return { ...group, words: aboutOf(title, info, plain.textBetween(section.from, section.to, ' ')), used: all.filter((s) => s !== section).map((s) => s.look.art) };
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
      ['Delete', <TrashIcon />, () => void act((e) => sections.remove(e, section))],
    ],
  };
}

/** Is a photo the one that links to its page show (photoOf in lib/photo.mjs)? */
function isOnLinks(info: PageInfo, doc: PMNode, at: number): boolean {
  let isFirst = !info.doc.heroImage;
  doc.nodesBetween(0, at, (node, pos) => void (isFirst = isFirst && (pos >= at || !(node.type.name === 'image' || node.attrs.image))));
  return isFirst;
}

function blockFace(text: PageEditing, info: PageInfo): FaceOf | null {
  const state = text.plain();
  const block = blocks.blockIn(state);
  if (!block) return null;
  const { node } = block;
  const def = blockOf(node);
  const stretch = blocks.stretchOf(state.doc, block);
  // (one bin is enough: it takes out the block with its photo)
  const own: Field[] = def?.fields.filter((f: Field) => f.name !== 'cardFocus' || isOnLinks(info, state.doc, block.at)).map((f: Field) => (f.type === 'image' && f.name === 'image' ? { ...f, required: true } : f));
  const [picture, ...others] = PHOTO;
  const fields: Field[] = def ? [...['images', 'buttons'].filter((list) => def[list]).map((list) => LISTS[list]), ...own] : [picture, ...(stretch?.caption === undefined ? [] : [CAPTION]), ...others];
  const page = text.editor.state.doc;
  const all = sections.sectionsOf(page);
  const section = sections.sectionAt(all, block.at);
  const ground = GROUNDS.find(({ value }) => classOf(page.nodeAt(section.page)!).split(' ').includes(`part--${value}`))?.value || '';
  const act = (action: Parameters<PageEditing['act']>[0], step?: string) => void text.act(action, { stay: true, step });
  // what is alone in its section takes that along
  const isAlone = !!stretch && stretch.to === section.to && stretch.from === sections.insideOf(state.doc, section);
  const canGo = (by: 1 | -1) => (isAlone ? sections.canMove(all, section, by) : blocks.canMove(state, block, by));
  /** Where it is now */
  const place = () => {
    const now = blocks.blockIn(text.plain());
    return now ? text.elementOf(now.at)?.getBoundingClientRect() : undefined;
  };
  const go = (by: 1 | -1) => () => (act((e) => (isAlone ? sections.move(e, all, section, by) : blocks.move(e, block, by))), place());
  return {
    id: `block ${block.at}`,
    title: def?.label || 'Picture',
    at: () => text.elementOf(block.at)?.getBoundingClientRect(),
    groups: groupsOf(fields, {
      value: def ? node.attrs : { ...node.attrs, caption: stretch?.caption?.textContent },
      set: (changes, step) => act((e) => (!def && 'caption' in changes ? blocks.setCaption(e, block, changes.caption) : blocks.setBlock(e, block, changes)), step),
      picture: (field, value) => blockPicture(info, block, ground, field.name, field.look || field.name, value),
      of: ({ name }) => `${ground} ${JSON.stringify([{ ...node.attrs, [name]: '' }, node.content])}`,
    }),
    actions: [
      ...(stretch
        ? ([
            ['Move up', <ChevronUpIcon />, go(-1), !canGo(-1)],
            ['Move down', <ChevronDownIcon />, go(1), !canGo(1)],
            ['Duplicate', <CopyIcon />, () => (act((e) => blocks.duplicate(e, block)), place())],
          ] as Action[])
        : []),
      ['Delete', <TrashIcon />, () => act((e) => (isAlone && !section.headed ? sections.remove(e, section) : blocks.remove(e, block)))],
    ],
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
  const groups: Links[] = info.doc.related?.length ? info.doc.related : [{}];
  // as they are when nothing is said about how they look
  const plain = relatedOf({ ...info, doc: { ...info.doc, related: groups.map((group) => ({ ...group, look: '' })) } });
  const { fields } = (KINDS.page.fields as Field[]).find((f) => f.name === 'related')!;
  return groups.map((group, i) => ({
    name: `links${i}`,
    label: groups.length > 1 ? `Links at the end, ${i + 1}` : 'Links at the end (while none are chosen here, a page in the menu leads to its neighbours there)',
    form: fields.filter((f: Field) => !f.look),
    choice: plain[i].links.length ? fields.find((f: Field) => f.look) : undefined,
    value: group,
    set(changes, step) {
      const next = groups.map((g, j) => (j === i ? changed(g, changes) : g)).filter(Boolean);
      onPage(['related'], next.length ? next : undefined, step && `links${i} ${step}`);
    },
    picture: (_, value) => linksPicture(info, { ...group, look: value }),
    of: () => JSON.stringify(plain[i]),
    at: () => document.querySelectorAll('.related')[linksOn(info).indexOf(i)]?.getBoundingClientRect() || atEnd(),
  }));
}

const TOP = '.page-hero';
const PLACES: Record<string, string> = { drawing: '.cms-text .opening-art', headings: '.cms-text .part--headed > :first-child' };
function pageFace(info: PageInfo, onPage: Change, { stand, dirty, onStand }: Pick<Props, 'stand' | 'dirty' | 'onStand'>): FaceOf {
  const { fields } = KINDS[info.kind] as { fields: Field[] };
  const looks: Field[] = fields.find((f) => f.name === 'look')!.fields;
  const has = !!info.doc.heroImage;
  const placeOf = (selector: string) => () => (document.querySelector(selector) || document.querySelector(TOP))?.getBoundingClientRect();
  const about = {
    value: { ...info.doc, ...info.doc.look },
    set(changes: Record<string, any>, step?: string) {
      for (const [name, value] of Object.entries(changes)) {
        if (looks.some((f) => f.name === name)) onPage(['look'], changed(info.doc.look, { [name]: value }), step);
        else onPage([name], value, step);
      }
    },
    picture: (field: Field, value?: string) => pagePicture(info, field.name, value),
    of: ({ name }: Field) => JSON.stringify([info.doc.title, info.doc.heroImage, info.doc.heroFocus, { ...info.doc.look, [name]: '' }]),
  };
  const form = (name: string, test: (field: Field) => boolean): Group => ({ ...about, name, label: '', form: fields.filter(test), at: placeOf(TOP) });
  const words = aboutOf(info.doc.title || '', info, [info.doc.subtitle, ...(info.doc.tags || [])].join(' '));
  const choices = groupsOf(looks, about).map((group): Group => ({ ...group, words, at: group.name === 'ending' ? () => atEnd(230) : placeOf(PLACES[group.name] || TOP) }));
  return {
    id: 'page',
    title: KINDS[info.kind].label,
    at: placeOf(TOP),
    groups: [
      form('image', (f) => /^hero(Image|Focus)/.test(f.name)),
      // a photo hides the pattern, and has looks of its own
      ...choices.filter(({ name }) => name === (has ? 'photo' : 'header')).map((group) => ({ ...group, label: has ? '' : group.label })),
      form('words', (f) => ['string', 'text', 'tags'].includes(f.type)),
      ...choices.filter(({ name }) => name !== 'photo' && name !== 'header'),
      ...(info.kind === 'page' ? linksOf(info, onPage) : []),
    ],
    actions: [],
    last:
      stand === 'on'
        ? { name: 'Take off the website', icon: <TrashIcon />, on: () => onStand({ type: 'take-off' }), off: dirty ? 'Publish your changes first, or throw them away' : undefined }
        : stand === 'off'
          ? { name: 'Put back on the website', icon: <ForwardIcon />, on: () => onStand({ type: 'put-back' }) }
          : undefined,
  };
}

const HERE = { value: 'here', label: 'New section from here' };
/** What can be put between two sections, or at the cursor (`words`). `onAdded` is told whether it is a block that is still to be filled in */
function addFace(text: PageEditing, info: PageInfo, isInText: boolean, onAdded: (empty: boolean) => void): FaceOf {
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
      onAdded(text.editor.state.selection instanceof NodeSelection);
    },
    picture: ({ name }, value) => (value === HERE.value ? herePicture(info) : name === 'section' ? readySection(info, find(value)) : readyBlock(info, find(value))),
    of: () => '',
  });
  const wholes = offer(READY.filter((ready) => ready.section));
  return {
    id: isInText ? 'add words' : 'add section',
    title: isInText ? 'Add' : 'New section',
    // around the cursor, or the place between two sections
    at: () => (isInText ? new DOMRect(0, text.editor.view.coordsAtPos(text.editor.state.selection.head).top, 1, 40) : edge(text.elementHere(), 'bottom')),
    groups: isInText ? [things('words', '', [...offer(READY.filter((ready) => ready.blocks.length)), ...(sections.canBegin(state, section) ? [HERE] : [])]), things('section', 'New section', wholes)] : [things('section', '', wholes)],
    actions: [],
  };
}

type Props = {
  text: PageEditing;
  info: PageInfo;
  subject: Subject;
  aim: Aim;
  onOpen: (subject: Subject) => void;
  onPage: Change;
  onClose: () => void;
  stand: Stand;
  dirty: boolean;
  onStand: (message: { type: 'take-off' | 'put-back' }) => void;
};
export default function PageDrawer({ text, info, subject, aim, onOpen, onPage, onClose, ...about }: Props) {
  const wordsBefore = useRef(new Map<string, string>());
  const faces: Record<Subject, () => FaceOf | null> = {
    page: () => pageFace(info, onPage, about),
    section: () => sectionFace(text, info, wordsBefore.current),
    block: () => blockFace(text, info),
    add: () => addFace(text, info, aim.first === 'words', (empty) => (empty ? onOpen('block') : onClose())),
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
