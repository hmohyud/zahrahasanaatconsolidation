/** What the screens of the editor's own window share */
import { createContext, useContext } from 'react';
import type { Backend, SiteId } from '../backend/types';
import type { Ask } from './Dialog';
import type { Steps } from './steps';
import type { Other } from './Unpublished';
import type { Row } from './Pages';
import type { MediaEntry } from './util';

/** The window that shows the site (Stage.tsx) */
export type Stage = {
  frame: React.RefCallback<HTMLIFrameElement>;
  /** Goes up each time that window has loaded, and knows nothing yet. 0: it is not there */
  started: number;
  isCovered: boolean;
  send: (message: any) => void;
  /** Puts the keyboard into it: by itself it may not take it */
  enter: () => void;
  /** Hears what it says, until what this returns is called */
  listen: (ear: (message: any) => void) => () => void;
  /** Hides it while something else has to be said in its place */
  cover: (is: boolean) => void;
};
export type CmsContextValue = {
  backend: Backend;
  site: SiteId;
  me: string; // the signed-in person's address
  /** Before anything is published: asks the person to sign in again if their sign-in is too old for it. False if they did not. */
  confirm: () => Promise<boolean>;
  ask: Ask;
  index: Row[]; // every page and story, each with its record
  /** What can be undone on a page of this site: it stays for as long as the editor is open */
  stepsOf: (id: string) => Steps;
  media: MediaEntry[]; // pictures already on the website
  uploaded: string[]; // pictures uploaded during this session
  addUploaded: (path: string) => void;
  stage: Stage;
  /** The page as on a phone, and not as on a computer */
  phone: boolean;
  setPhone: (phone: boolean) => void;
  /** Where the open page puts what it has in the bar: how it stands, its tools, and on a phone those in the menu */
  slots: { state: HTMLElement | null; bar: HTMLElement | null; menu: HTMLElement | null };
  closeMenus: () => void;
  /** What else this person has changed and not published. The list of it opens under "Publish" */
  others: {
    list: Other[];
    isOpen: boolean;
    toggle: () => void;
    open: (other: Other) => void;
    /** Publishes some of those on this site, and says that so `many` pages were published in all. Fails with words for the person */
    publish: (ids: string[], many: number) => Promise<void>;
  };
};
export const CmsContext = createContext<CmsContextValue | null>(null);
export const useCms = () => {
  const ctx = useContext(CmsContext);
  if (!ctx) throw new Error('Editor context is missing');
  return ctx;
};
