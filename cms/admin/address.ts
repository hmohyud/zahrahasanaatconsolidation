/**
 * Where the editor is, in the browser's own address and history: Back and Forward go from page to page in here, a page
 * that is loaded again comes back, and one can be kept as a bookmark. The address ends with the name that the page has on
 * the website ("#medical"). "#hek/" stands before the pages of Humrahe Khair, and "#menus/" before the page over which
 * the menus and footer are edited. All an address can do is open a page, wherever it comes from.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { SiteId } from '../backend/types';
import type { Place } from './Pages';
import { destination, slugOf } from './util';

const TITLE = 'Site editor';

export function addressOf({ site, id, view, menus, under }: Place): string {
  const on = id === 'settings.site' ? view || under || 'settings.home' : id;
  const name = on === 'settings.home' ? 'index' : on === 'notfound' ? '404' : slugOf(on);
  return `#${site === 'hek' ? 'hek/' : menus ? 'menus/' : ''}${name}`;
}
export function placeAt(address: string): Place | null {
  const [, part, name] = /^#(?:(hek|menus)[/])?([a-z0-9-]+)$/.exec(address) || [];
  const to = name ? destination(`${name}.html`, part === 'hek' ? 'hek' : 'zh') : null;
  if (!to) return null;
  const { site, docId: id, view = '' } = to;
  return part === 'menus' ? { site, id: 'settings.site', view, menus: true, focus: '', under: view ? '' : id } : { site, id, view, menus: false, focus: '', under: '' };
}

// (Humrahe Khair's address is the one that links to it have: see destination in util.ts)
const WEBSITE: Record<SiteId, string> = { zh: process.env.NEXT_PUBLIC_CMS_ASSET_BASE || '', hek: 'https://humrahekhair.zahrahasanaat.org' };
/** Where visitors see a page: on the website that this editor was set up for (cms/scripts/configure.mjs) */
export const liveAddress = (at: Place): string => `${WEBSITE[at.site]}/${addressOf({ ...at, menus: false }).replace(/^#(hek[/])?/, '')}.html`;

/** What this browser remembers, for the next visit or only for this tab. Nothing where that is switched off */
function memory(of: 'localStorage' | 'sessionStorage', key: string, value?: string): string {
  try {
    if (value !== undefined) window[of].setItem(key, value);
    return window[of].getItem(key) || '';
  } catch {
    return '';
  }
}
const LAST = 'zh-cms-last|'; // where each person was when they left
const BEFORE = 'zh-cms-before'; // how many pages of the editor come before this one in the tab's history

/** Where the editor opens: the page in the address, else the one that was open last. */
export const startOf = (who: string): Place | null => placeAt(window.location.hash) || placeAt(memory('localStorage', LAST + who));

// what is open over the page, the last of it on top
const over: (() => void)[] = [];
/** For a window or a menu: Back closes it, and stays on the page. */
export function useClosesWithBack(close: () => void) {
  const now = useRef(close);
  now.current = close;
  useEffect(() => {
    const one = () => now.current();
    over.push(one);
    return () => void over.splice(over.indexOf(one), 1);
  }, []);
}

/** `onTravel`: Back or Forward was pressed, or another address typed */
export function useTrail(who: string, onTravel: (to: Place) => void) {
  // (a page that is loaded again has lost what its entry in the history held: Next.js puts something of its own there)
  const before = useRef<number>();
  if (before.current === undefined) {
    const visit = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    before.current = visit?.type === 'navigate' ? 0 : Number(memory('sessionStorage', BEFORE)) || 0;
  }
  const travel = useRef(onTravel);
  travel.current = onTravel;
  useEffect(() => {
    const onPop = ({ state }: PopStateEvent) => {
      const now = before.current!;
      const to = Number.isInteger(state?.before) ? state.before : now + 1; // typed by hand: it comes after all others
      if (to === now) return;
      if (over.length) {
        over[over.length - 1]();
        return window.history.go(now - to);
      }
      before.current = to;
      const place = placeAt(window.location.hash);
      if (place) travel.current(place);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      document.title = TITLE;
    };
  }, []);
  return useMemo(
    () => ({
      /** No page of the editor comes before this one */
      get isAtStart() {
        return !before.current;
      },
      /** On the way to another page */
      leave(to: Place) {
        if (addressOf(to) === window.location.hash) return;
        before.current! += 1;
        window.history.pushState({ before: before.current }, '', addressOf(to));
      },
      /** This one is open now */
      arrive(at: Place, name: string) {
        window.history.replaceState({ before: before.current }, '', addressOf(at));
        document.title = `${name} | ${TITLE}`;
        memory('sessionStorage', BEFORE, String(before.current));
        memory('localStorage', LAST + who, addressOf(at));
      },
    }),
    [who],
  );
}
