/** "All pages": every page of the websites, with a search, and the way to a new one */
import React, { useState } from 'react';
import { DocMeta, SiteId, storedChange } from '../backend/types';
import { PlusIcon } from './icons';
import { BaselineEntry, LISTINGS, nameOf, slugOf } from './util';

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
  /** Of each site the person may edit, its pages */
  lists: { id: SiteId; label: string; rows: Row[] }[];
  here: { site: SiteId; id: string | null; view: string };
  /** The documents with changes that are kept on this computer */
  changed: string[];
  isLoading: boolean;
  onGo: (to: Pick<Place, 'site' | 'id' | 'view' | 'menus'>) => void;
  onNew: (kind: 'page' | 'story') => void;
};
export default function Pages({ me, lists, here, changed, isLoading, onGo, onNew }: Props) {
  const [search, setSearch] = useState('');
  const [showOff, setShowOff] = useState(false);
  const words = search.trim().toLowerCase();
  const fits = (r: Row, view = '') => !words || nameOf(r, view).toLowerCase().includes(words) || (!view && slugOf(r.id).includes(words));
  const isOff = (r: Row) => !!r.meta?.deleted;
  const button = (site: SiteId, r: Row, view = '') => {
    const isHere = site === here.site && r.id === here.id && (r.kind !== 'site' || view === here.view);
    const badge = view || site !== here.site ? '' : badgeOf(r, changed.includes(r.id), me);
    return (
      <button type="button" key={`${r.id}:${view}`} className="cms-nav-item" aria-current={isHere || undefined} onClick={() => onGo({ site, id: r.id, view, menus: r.kind === 'site' && !view })}>
        <span className="cms-nav-name">{nameOf(r, view)}</span>
        {badge && <span className={`cms-badge${badge === 'off' ? ' cms-badge--off' : ''}`}>{badge}</span>}
      </button>
    );
  };
  return (
    <>
      <div className="cms-pages-head">
        <input
          className="cms-input"
          type="search"
          autoFocus
          placeholder="Find a page"
          aria-label="Find a page"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // the first that was found
          onKeyDown={(e) => e.key === 'Enter' && words && e.currentTarget.closest('.cms-pages')!.querySelector<HTMLElement>('.cms-nav-item')?.click()}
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
      {lists.map(({ id: site, label, rows }) => {
        const shown = rows.filter((r) => fits(r) && !isOff(r)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
        const settings = rows.find((r) => r.kind === 'site');
        const off = rows.filter((r) => fits(r) && isOff(r));
        const group = (name: string, kind: 'page' | 'story') => (
          <React.Fragment key={kind}>
            <div className="cms-nav-title">{name}</div>
            {shown.filter((r) => r.kind === kind).map((r) => button(site, r))}
          </React.Fragment>
        );
        return (
          <section key={site} aria-label={label}>
            {lists.length > 1 && <h2>{label}</h2>}
            {isLoading && site === here.site && <p className="cms-hint">Loading…</p>}
            {site === 'zh' ? (
              <>
                {shown.filter((r) => r.kind === 'home' || r.kind === 'site').map((r) => button(site, r))}
                {settings && Object.keys(LISTINGS).filter((view) => fits(settings, view)).map((view) => button(site, settings, view))}
                {group('Pages', 'page')}
                {group('Stories', 'story')}
              </>
            ) : (
              shown.map((r) => button(site, r))
            )}
            {off.length > 0 && (
              <>
                <button type="button" className="cms-link cms-nav-off" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>
                  Taken off ({off.length})
                </button>
                {showOff && off.map((r) => button(site, r))}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
