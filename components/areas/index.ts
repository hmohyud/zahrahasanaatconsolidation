/** How each part of the site lays out its pages (lib/area.ts says which page belongs where) */
import type { ReactNode } from 'react';
import type { SiteSettings } from '../Layout';
import type { Area } from '../../lib/area';
import type { Blocks } from '../RichText';
import connect from './connect';
import heritage from './heritage';
import programme from './programme';
import qjsp from './qjsp';
import story from './story';
import together from './together';

export type PageProps = { doc: any; site: SiteSettings };

export type AreaLayout = {
  /** Blocks this part draws in its own way, or has added in `arrange` */
  blocks?: Blocks;
  /** Regroups a page's text before it is drawn: every word stays, in the same order */
  arrange?: (nodes: any[], doc: any) => any[];
  /** Between the page's header and its text, and between its text and its related links */
  above?: (page: PageProps) => ReactNode;
  below?: (page: PageProps) => ReactNode;
};

export const areas: Record<Area, AreaLayout> = { about: {}, connect, heritage, programme, qjsp, story, together };
