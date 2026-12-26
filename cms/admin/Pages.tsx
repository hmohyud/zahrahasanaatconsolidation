/** "All pages": every page of the websites, with a search, and the way to a new one */
import React, { useEffect, useRef, useState } from 'react';
import { recency } from '../../lib/stories';
import { DocMeta, SiteId, storedChange } from '../backend/types';
import { PlusIcon } from './icons';
import { FINGER, is } from './text/beside';
import { BaselineEntry, LISTINGS, LOOK, MENUS, nameOf, slugOf } from './util';

/** Where the editor is: a document of one site; for the menus and footer also which page they are shown on, whether
 *  they are being edited (a cog), the item whose cog it was, and the page they were opened from. `again`: come back to */
export type Place = { site: SiteId; id: string; view: string; menus: boolean; focus: string; under: string; again?: boolean };
export type Row = BaselineEntry & { meta?: DocMeta | null; isNew?: boolean };

/** Where each site opens: its homepage. */
export const HOME: Record<SiteId, string> = { zh: 'settings.home', hek: 'page.index' };

/** How a document stands, where that is anything but "on the website" */
function badgeOf({ meta, isNew }: Row, isChanged: boolean, me: string): string {
  if (meta?.deleted) return 'off';
  if (isChanged) return 'changed';
  if (storedChange(meta, me)) return 'draft';
  return isNew && !meta?.publishedRev ? 'new' : '';
}

type Props = {
  me: string;
  /** Of each site the person may edit, its pages, and those with changes that are kept on this computer */
  lists: { id: SiteId; label: string; rows: Row[]; changed: string[] }[];
  here: { site: SiteId; id: string | null; view: string };
  isLoading: boolean;
  onGo: (to: Partial<Place> & { id: string }) => void;
  onNew: (kind: 'page' | 'story') => void;
  /** Puts a page back on the website that was taken off it */
  onPutBack: (row: Row) => void;
};
export default function Pages({ me, lists, here, isLoading, onGo, onNew, onPutBack }: Props) {
  const [search, setSearch] = useState('');
  const [showOff, setShowOff] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // the page that is open is in sight. (By hand: scrollIntoView would move all that is around the list as well)
  useEffect(() => {
    const open = box.current!.querySelector<HTMLElement>('[aria-current]');
    const list = open?.closest('.cms-drop');
    if (open && list) list.scrollTop = open.offsetTop - list.clientHeight / 2;
  }, []);
  const words = search.trim().toLowerCase();
  const fits = (r: Row, view = '') => !words || nameOf(r, view).toLowerCase().includes(words) || (!view && slugOf(r.id).includes(words));
  const isOff = (r: Row) => !!r.meta?.deleted;
  const button = (site: SiteId, r: Row, badge = '', view = '') => {
    const isHere = site === here.site && r.id === here.id && (r.kind !== 'site' || view === here.view);
    return (
      <button type="button" key={`${r.id}:${view}`} className="cms-nav-item" aria-current={isHere || undefined} onClick={() => onGo({ site, id: r.id, ...(r.kind !== 'site' ? {} : view in LISTINGS ? { view } : { menus: true, focus: view || MENUS }) })}>
        <span className="cms-nav-name">{nameOf(r, view)}</span>
        {badge && <span className={`cms-badge${badge === 'off' ? ' cms-badge--off' : ''}`}>{badge}</span>}
        {!badge && r.date && <span className="cms-hint">{r.date.slice(0, 20)}</span>}
      </button>
    );
  };
  const sections = lists.flatMap(({ id: site, label, rows, changed }) => {
    const hits = rows.filter((r) => fits(r));
    const settings = rows.find((r) => r.kind === 'site');
    const views = site === 'zh' && settings ? [LOOK, '', ...Object.keys(LISTINGS)].filter((view) => fits(settings, view)) : [];
    const isWaiting = isLoading && site === here.site;
    if (!hits.length && !views.length && !isWaiting) return [];
    const badge = (r: Row) => badgeOf(r, changed.includes(r.id), me);
    const [off, on] = [hits.filter(isOff), hits.filter((r) => !isOff(r)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))];
    const [waiting, known] = [on.filter(badge), on.filter((r) => !badge(r))];
    const group = (name: string, all: Row[]) =>
      all.length > 0 && (
        <React.Fragment key={name}>
          <div className="cms-nav-title">{name}</div>
          {all.map((r) => button(site, r, badge(r)))}
        </React.Fragment>
      );
    return (
      <section key={site} aria-label={label}>
        {lists.length > 1 && <h2>{label}</h2>}
        {isWaiting && <p className="cms-hint">Loading…</p>}
        <div className={known.length ? 'cms-menu-part' : undefined}>{group('Not published yet', waiting)}</div>
        {site === 'zh' ? (
          <>
            {known.filter((r) => r.kind === 'home').map((r) => button(site, r))}
            {views.filter((view) => view || !badge(settings!)).map((view) => button(site, settings!, '', view))}
            {group('Pages', known.filter((r) => r.kind === 'page'))}
            {group('Stories', known.filter((r) => r.kind === 'story').sort((a, b) => (b.date ? recency(b.date) : Infinity) - (a.date ? recency(a.date) : Infinity) || 0))}
          </>
        ) : (
          known.map((r) => button(site, r))
        )}
        {off.length > 0 && !words && (
          <button type="button" className="cms-link cms-nav-off" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>
            Taken off ({off.length})
          </button>
        )}
        {(showOff || words) &&
          off.map((r) => (
            <div key={r.id} className="cms-nav-row">
              {button(site, r, 'off')}
              <button type="button" className="cms-btn" onClick={() => onPutBack(r)}>
                Put back
              </button>
            </div>
          ))}
      </section>
    );
  });
  // up and down from the field through what was found
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    const all = Array.from(box.current!.querySelectorAll<HTMLElement>('input, .cms-nav-item'));
    e.preventDefault();
    all[Math.max(0, all.indexOf(document.activeElement as HTMLElement)) + step]?.focus();
  };
  return (
    <div ref={box} onKeyDown={onKeyDown}>
      <div className="cms-pages-head">
        <input
          className="cms-input"
          type="search"
          autoFocus={!is(FINGER)} // (there the keyboard would come up over the list)
          placeholder="Find a page"
          aria-label="Find a page"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // the first that was found
          onKeyDown={(e) => e.key === 'Enter' && words && box.current!.querySelector<HTMLElement>('.cms-nav-item')?.click()}
        />
        {here.site === 'zh' && (
          <>
            <button type="button" className="cms-btn" aria-label="New page" onClick={() => onNew('page')}>
              <PlusIcon /> Page
            </button>
            <button type="button" className="cms-btn" aria-label="New story" onClick={() => onNew('story')}>
              <PlusIcon /> Story
            </button>
          </>
        )}
      </div>
      {sections}
      {!sections.length && <p className="cms-hint">Nothing found</p>}
    </div>
  );
}
