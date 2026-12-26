/**
 * What the open page has in the bar at the top of the editor: how it stands with the website, in two or three words,
 * and what can be done with the whole of it. On a phone, where the bar has room for little, the rest is in the menu.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { DocMeta } from '../backend/types';
import { useCms, useOnline } from './context';
import { ClockIcon, DesktopIcon, GearIcon, PhoneIcon, RedoIcon, TabletIcon, UndoIcon } from './icons';
import { tip } from './Tip';
import Unpublished, { type Hint } from './Unpublished';
import { timeAgo } from './util';

/** `isLive`: visitors see it as it is here, or soon will */
export type State = { words: string; more?: string; isChanged?: boolean; isLive?: boolean };

const MINUTE = 60_000;
/** Until the website shows what was published: a few minutes */
const ON_ITS_WAY = 4 * MINUTE;

/** How a page stands. `saved`: its changes are kept on this computer. `later`: what is published waits for the website's next update */
export function stateOf({ meta, dirty, saved, busy, isNew, later }: { meta: DocMeta | null; dirty: boolean; saved: boolean; busy: string; isNew?: boolean; later?: boolean }): State {
  const published = meta && meta.publishedRev > 0;
  const last = published ? `Published ${timeAgo(meta.publishedAt)}${meta.publishedBy ? ` by ${meta.publishedBy}` : ''}` : '';
  if (busy === 'publish') return { words: 'Publishing…', isChanged: true };
  if (meta?.deleted) return { words: 'Off the website' };
  if (dirty) return saved ? { words: 'Saved here', more: 'On this computer only, until it is published', isChanged: true } : { words: 'Saving…', isChanged: true };
  if (isNew && !published) return { words: 'New page' };
  if (!published) return { words: 'On the website', isLive: true };
  if (later) return { words: 'Published', more: `${last}. The website shows it with its next update`, isLive: true };
  const isOnItsWay = Date.now() - (meta.publishedAt || 0) < ON_ITS_WAY;
  return { words: isOnItsWay ? 'Online soon' : 'On the website', more: isOnItsWay ? `${last}. The website shows it in a few minutes` : last, isLive: true };
}

/** Something that can be done, or is `off` just now and can still say what it is */
export type Tool = { name: string; more?: string; icon: React.ReactNode; on: () => void; off?: boolean; pressed?: boolean; isDanger?: boolean };

export const IconButton = ({ name, more, icon, on, off, pressed, className = '' }: Tool & { className?: string }) => (
  <button type="button" className={`cms-btn cms-btn--icon ${className}`} {...tip(name, more)} aria-pressed={pressed} aria-disabled={off || undefined} onClick={off ? undefined : on}>
    {icon}
  </button>
);
const MenuItem = ({ name, icon, on, off, isDanger }: Tool) => (
  <button type="button" role="menuitem" className={`cms-menu-item${isDanger ? ' cms-menu-item--danger' : ''}`} aria-disabled={off || undefined} onClick={off ? undefined : on}>
    {icon} {name}
  </button>
);

type Props = {
  /** What the page is called */
  name: string;
  state: State;
  /** What the open story does without, and the way to it */
  hint?: Hint;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  phone: boolean;
  onPhone: (phone: boolean) => void;
  onVersions: () => void;
  isLooking: boolean;
  /** Look and settings of the whole page */
  onSettings?: () => void;
  /** Takes it off the website, or puts it back */
  toStand?: Tool;
  /** Answers whether it was published. `isWithOthers`: what is to be said about that is said for all of them */
  onPublish: (isWithOthers?: boolean) => Promise<boolean>;
  canPublish: boolean;
  isBusy: boolean;
};
const OFFLINE: State = { words: 'No internet', more: 'What you write is kept here, to be published later', isChanged: true };
export default function PageBar({ name, state: stands, hint, undo, redo, canUndo, canRedo, phone, onPhone, onVersions, isLooking, onSettings, toStand, onPublish, canPublish, isBusy }: Props) {
  const { slots, closeMenus, others, live } = useCms();
  const more = others.list.length;
  const isOnline = useOnline();
  const state = isOnline ? stands : OFFLINE;
  const isOff = isBusy || !isOnline || !(canPublish || more);
  // an iPad held upright shows neither what a computer does nor what a phone does. (A phone shows the first made smaller)
  const isTablet = window.innerWidth >= 720 && window.innerWidth < 960;
  const tools: Record<string, Tool> = {
    undo: { name: 'Undo', icon: <UndoIcon />, on: undo, off: !canUndo },
    redo: { name: 'Redo', icon: <RedoIcon />, on: redo, off: !canRedo },
    versions: { name: 'Earlier versions', more: 'See the page as it was, and bring it back', icon: <ClockIcon />, on: onVersions, pressed: isLooking },
    desktop: { name: isTablet ? 'As on this screen' : 'As on a computer', icon: isTablet ? <TabletIcon /> : <DesktopIcon />, on: () => onPhone(false), pressed: !phone },
    phone: { name: 'As on a phone', icon: <PhoneIcon />, on: () => onPhone(true), pressed: phone },
    settings: { name: 'This page', more: 'Its look, photo and settings', icon: <GearIcon />, on: onSettings || (() => undefined), off: isBusy },
  };
  const status = (
    <span role="status">
      {state.isLive ? (
        <a className="cms-status" href={live} target="_blank" rel="noopener noreferrer" data-tip={[state.more, 'Press to see it there'].filter(Boolean).join('. ')}>
          {state.words}
        </a>
      ) : (
        <span className={`cms-status${state.isChanged ? ' cms-status--changed' : ''}`} data-tip={state.more}>
          {state.words}
        </span>
      )}
    </span>
  );
  const bar = (
    <>
      <div className="cms-btn-group" role="group" aria-label="Undo and redo">
        <IconButton {...tools.undo} />
        <IconButton {...tools.redo} className="cms-roomy" />
      </div>
      <IconButton {...tools.versions} className="cms-btn--ghost cms-roomy" />
      <div className="cms-btn-group cms-roomy" role="group" aria-label="View">
        <IconButton {...tools.desktop} />
        <IconButton {...tools.phone} />
      </div>
      {onSettings && <IconButton {...tools.settings} className="cms-btn--ghost cms-roomy" />}
      <span className="cms-publish">
        <button
          type="button"
          className="cms-btn cms-btn--primary"
          data-tip={!isOnline ? OFFLINE.words : more ? 'Other pages were changed, too' : canPublish ? 'Put it on the website' : 'Nothing to publish'}
          aria-disabled={isOff || undefined}
          aria-expanded={more ? others.isOpen : undefined}
          onClick={isOff ? undefined : () => (more ? others.toggle() : onPublish())}
        >
          {more ? `Publish ${more + (canPublish ? 1 : 0)}` : 'Publish'}
        </button>
        {others.isOpen && <Unpublished here={canPublish ? name : ''} hint={hint} onPublish={onPublish} />}
      </span>
    </>
  );
  const inMenu = [tools.redo, tools.versions, phone ? tools.desktop : tools.phone, ...(onSettings ? [tools.settings] : []), ...(toStand ? [toStand] : [])];
  return (
    <>
      {slots.state && createPortal(status, slots.state)}
      {slots.bar && createPortal(bar, slots.bar)}
      {slots.menu && createPortal(inMenu.map((tool) => <MenuItem key={tool.name} {...tool} on={() => (closeMenus(), tool.on())} />), slots.menu)}
    </>
  );
}
