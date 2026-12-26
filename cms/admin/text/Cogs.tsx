/**
 * What lies over the page while its text is edited: a cog on the section and on the block under the pointer or
 * with the cursor in it, one beside the page's title and one at the links that close it, and a "+" where a section can
 * be put between two others. On a screen for fingers, where nothing is seen by pointing at it, every section has them.
 */
import type { Node as PMNode } from '@tiptap/pm/model';
import React, { useEffect, useState } from 'react';
import { PlusIcon } from '../icons';
import { NO_HOVER, useMedia } from './beside';
import { blockIn } from './blocks';
import type { PageEditing } from './editing';
import Layer, { type Cog } from './Layer';
import { blockOf, nameOf, placeOf } from './nodes';
import { goldIn, type Subject } from './PageDrawer';
import { sectionAt, sectionsOf, type Section } from './sections';

const groups = () => Array.from(document.querySelectorAll('.related'));
const isThing = (node: PMNode) => !!blockOf(node) || node.type.name === 'image';
/** Where the one block is that is all there is in a section without a heading */
function onlyIn(doc: PMNode, { page, headed }: Section): number | undefined {
  const found: number[] = [];
  let words = headed ? 1 : 0;
  doc.nodeAt(page)!.descendants((node, pos) => {
    const isBlock = !!blockOf(node) && node.type.name !== 'section';
    if (isBlock) found.push(page + 1 + pos);
    else if (node.isTextblock && node.content.size) words++;
    return !isBlock && !node.isTextblock;
  });
  return words || found.length > 1 ? undefined : found[0];
}

type Props = {
  text: PageEditing;
  /** Which group of the page's links each of the drawn ones is */
  links: number[];
  onOpen: (subject: Subject, first?: string) => void;
  onAdd: () => void;
};
export default function Cogs({ text, links, onOpen, onAdd }: Props) {
  const { editor } = text;
  const isTouched = useMedia(NO_HOVER);
  /** Under the pointer: a section by its number, a block by its place on the page, a group of links, or the top of the page */
  const [over, setOver] = useState<{ section?: number; block?: number; links?: number; top?: boolean }>({});

  useEffect(() => {
    const onMove = ({ target }: MouseEvent) => {
      const el = target as Element;
      if (!el.closest || el.closest('[data-cms-ui]')) return; // on a cog: it stays where it is
      const inText = editor.view.dom.contains(el);
      const part = inText ? el.closest('.part') : null;
      const at = part ? placeOf(part, () => true) : undefined;
      const next = {
        section: at === undefined ? undefined : sectionsOf(editor.state.doc).find((s) => s.page === at)?.index,
        block: inText ? placeOf(el, isThing) : undefined,
        links: links[groups().indexOf(el.closest('.related')!)],
        top: !!el.closest('.page-hero'),
      };
      setOver((now) => (now.section === next.section && now.block === next.block && now.links === next.links && now.top === next.top ? now : next));
    };
    const onLeave = () => setOver({});
    // the ground behind the page's title is the pattern, or the photo; that of a section holds its drawing, on the side where no words stand
    const onClick = ({ target, clientX, clientY }: MouseEvent) => {
      const thing = target as Element;
      if (thing.closest?.('.page-hero') && !thing.closest('[data-cms-f]')) onOpen('page');
      // (the section can have been drawn anew under the finger: the click is then on what is around it)
      const el = thing.closest?.('.cms-text') && document.elementFromPoint(clientX, clientY);
      if (!el || !el.matches('.part.art')) return;
      const { left, width, top, bottom } = goldIn(el);
      const side = el.matches('.part--left') ? 1 : el.matches('.part--right') ? -1 : 0;
      const section = sectionsOf(editor.state.doc).find((s) => s.page === placeOf(el, () => true));
      if (!section || clientY < top || clientY > bottom || (clientX - left - width / 2) * side < 0) return;
      text.goTo(section.from);
      onOpen('section', 'art');
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('click', onClick);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('click', onClick);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, onOpen, links.join()]);

  const { doc } = editor.state;
  const all = sectionsOf(doc);
  const writing = editor.isFocused;
  const current = sectionAt(all, text.plain().selection.from);
  const marked = all.filter((s) => isTouched || s.index === over.section || (writing && s === current));
  // that of a block comes under the pointer, or with the cursor where there is none; but a section that is only a block has no other
  const only = new Map(marked.map((s) => [s.index, onlyIn(doc, s)]));
  const block = isTouched ? writing && blockIn(editor.state)?.at : over.block;
  const blocks = [...new Set([block, ...only.values()].filter((at): at is number => typeof at === 'number' && !!doc.nodeAt(at)))];
  // below the section under the pointer, and above it, and always at the end
  const gaps = [...new Set([...marked.flatMap(({ index }) => [index - 1, index]), all.length - 1])].filter((i) => i >= 0);

  const elementAt = (at: number) => {
    const node = editor.view.nodeDOM(at);
    return node instanceof Element ? node : null; // (between two states of the page it can be some words)
  };
  const goTo = (section: (typeof all)[number]) => section !== current && text.goTo(section.from);
  const cogs: Cog[] = [
    ...(isTouched || over.top ? [{ key: 'page', kind: 'page', title: 'Look of the page', thing: () => document.querySelector('.page-hero h1'), whole: () => document.querySelector('.page-hero'), where: 'end', on: () => onOpen('page') } as Cog] : []),
    ...links
      .filter((i) => isTouched || i === over.links)
      .map((i): Cog => ({ key: `links${i}`, kind: 'links', title: 'These links', thing: () => groups()[links.indexOf(i)]?.firstElementChild, whole: () => groups()[links.indexOf(i)], where: 'end', on: () => onOpen('page', `links${i}`) })),
    ...marked
      .filter((s) => only.get(s.index) === undefined)
      .map((s): Cog => {
        const [whole, title] = [() => elementAt(s.page), () => elementAt(s.page)?.querySelector('h1, h2, h3, h4, h5, h6')];
        return { key: `s${s.index}`, kind: s.headed ? 'section' : 'band', title: 'Look of this section', thing: s.headed ? title : whole, whole, where: s.headed ? 'end' : 'start', on: () => (goTo(s), onOpen('section')) };
      }),
    ...blocks.map((at): Cog => ({ key: `b${at}`, kind: 'block', title: nameOf(doc.nodeAt(at)!), thing: () => elementAt(at), where: 'corner', on: () => (text.pick(at), onOpen('block')) })),
    ...gaps.map((i): Cog => ({ key: `g${i}`, kind: 'gap', title: 'Add a section here', icon: <PlusIcon />, thing: () => elementAt(all[i].page), where: 'gap', on: () => (goTo(all[i]), onAdd()) })),
  ];
  return <Layer cogs={cogs} keep={writing} />;
}
