/**
 * The cogs outside of a page's text: on the homepage at its sections, cards and buttons, and on every page at the
 * site's name, the entries of the menu, the button beside it and the footer. They are seen where the pointer is. On a screen for fingers
 * the ones of whole parts are always seen, and that of a single thing once it was tapped.
 */
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GearIcon, PlusIcon } from '../admin/icons';
import { NO_HOVER, useMedia } from '../admin/text/beside';
import Layer, { type Cog } from '../admin/text/Layer';
import { tip } from '../admin/Tip';
import { LOOK } from '../admin/util';
import { itemsOn, type Places } from './things';

/** Which entry of the menus one that is drawn on the page is (one without a label is not drawn in a list) */
function entryOf(li: Element, nav: any[]): string {
  const above = li.parentElement!.parentElement!.closest('li');
  const list = above ? `${entryOf(above, nav)}.children` : 'nav';
  const entries: any[] = list.split('.').slice(1).reduce((value: any, key) => value?.[key], nav) || [];
  const drawn = entries.flatMap((entry, i) => (!above || entry?.label ? [i] : []));
  return `${list}.${drawn[Array.from(li.parentElement!.children).indexOf(li)]}`;
}

/** A part of the page: its place in the document, its element, and the words that its cog stands beside */
export type Part = [at: string, holder: string, words?: string];
type Props = {
  nav: any[];
  parts: Part[];
  places: React.RefObject<Places>;
  titleOf: (at: string) => string;
  onOpen: (at: string) => void;
  /** On the page that lists the stories */
  onNewStory?: () => void;
};
export default function SiteCogs({ nav, parts, places, titleOf, onOpen, onNewStory }: Props) {
  const isTouched = useMedia(NO_HOVER);
  /** The part under the pointer, and the things in it that are there */
  const [over, setOver] = useState<string[]>([]);
  useEffect(() => {
    const onMove = ({ target }: MouseEvent) => {
      const el = target as Element;
      if (!el.closest || el.closest('[data-cms-ui]')) return; // on a cog: it stays where it is
      const part = parts.find(([, holder]) => el.closest(holder));
      const next = part ? [part[0]] : [];
      const items = part && itemsOn(places.current!);
      for (let up: Element | null = items ? el : null; up; up = up.parentElement) if (items!.has(up)) next.push(items!.get(up)!);
      setOver((now) => (now.join() === next.join() ? now : next));
    };
    const onLeave = () => setOver([]);
    document.addEventListener('mousemove', onMove);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts.join()]);

  const elementOf = (item: string) => Array.from(itemsOn(places.current!)).find(([, at]) => at === item)?.[0];
  const cogs = [
    ...parts
      .filter(([at]) => isTouched || over.includes(at))
      .map(([at, holder, words]): Cog => ({ key: at, kind: 'part', title: titleOf(at), thing: () => document.querySelector(words || holder), whole: () => document.querySelector(holder), where: words ? 'end' : 'corner', on: () => onOpen(at) })),
    ...over.slice(1).map((at): Cog => {
      const el = elementOf(at);
      const isButton = !!el?.matches('.btn');
      const words = () => (isButton || el?.matches('[data-cms-f]') ? el : el?.querySelector('[data-cms-f]'));
      return { key: at, kind: 'item', title: titleOf(at), thing: words, whole: () => el, where: isButton ? 'badge' : 'end', on: () => onOpen(at) };
    }),
    ...(onNewStory ? [{ key: 'new', kind: 'gap', title: 'New story', icon: <PlusIcon />, thing: () => document.querySelector('.page-hero'), where: 'gap', on: onNewStory } as Cog] : []),
  ];

  // those in the menu stand in its entries, since it closes when the pointer leaves it
  const [entries, setEntries] = useState<[Element, string][]>([]);
  useLayoutEffect(() => {
    const now = Array.from(document.querySelectorAll('.site-title, .bar-button, #mainNav, #mainNav .menu li'), (el): [Element, string] => [el, el.matches('li') ? entryOf(el, nav) : el.id ? '' : el.matches('.bar-button') ? 'button' : LOOK]);
    // (asked for only when something differs: a state set after every drawing keeps React drawing while someone types fast)
    if (now.length !== entries.length || now.some(([el, at], i) => el !== entries[i][0] || at !== entries[i][1])) setEntries(now);
  });
  return (
    <>
      {createPortal(<Layer cogs={cogs} />, document.body)}
      {entries.map(([el, at]) =>
        createPortal(
          <button type="button" data-cms-ui="" data-cog="entry" className="cms-gear" {...tip(titleOf(at))} onClick={() => onOpen(at)}>
            <GearIcon />
          </button>,
          el,
          el.closest('#mainNav .bar-button') ? 'button in the menu' : at,
        ),
      )}
    </>
  );
}
