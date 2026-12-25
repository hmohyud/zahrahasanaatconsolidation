/** The picture of a choice on a page that is not a text: the thing itself, drawn by the site with that choice
 *  (cms/admin/text/pictures.ts does it for texts). The page has nothing else on it, so that it is drawn fast */
import React from 'react';
import { HOME_FIGURES } from '../../lib/looks.mjs';
import { drawn } from '../admin/text/arrange';
import { drawAll, type Tree } from '../admin/text/drawing';
import type { Picture } from '../admin/text/pictures';
import Page, { type PageProps } from './Page';

/** The first element with this class */
function find(tree: Tree, name: string): Tree | null {
  for (const child of tree.children) {
    if (typeof child === 'string') continue;
    const found = child.attrs.class?.split(' ').includes(name) ? child : find(child, name);
    if (found) return found;
  }
  return null;
}
const pictureOf = (page: PageProps, name: string, show?: Picture['show']): Picture => ({
  drawn: drawn(find(drawAll(<Page {...page} site={{ ...page.site, nav: [], footer: {} }} />), name)!),
  show,
});
const homeWith = (page: PageProps, home: any): PageProps => ({ ...page, home: { hero: {}, featuredStories: [], ...home } });

/** A section with one of its looks changed: `name` is what the site calls it, "programs" */
export function bandPicture(page: PageProps, name: string, look: string, value?: string): Picture {
  const { why, film, feature, cta, sections, programs, look: looks } = page.home;
  const inRows = look === 'rows' ? programs?.slice(0, 5) : [];
  const own = { ...looks?.[name], [look]: value };
  return pictureOf(homeWith(page, { why: { ...why, differentiators: [] }, film, feature, cta: { ...cta, buttons: [] }, sections, programs: inRows, look: { [name]: own } }), `home-${name}`);
}
/** One of the thoughts under the statement, with another figure over it */
export function figurePicture(page: PageProps, i: number, value?: string): Picture {
  const figure = value || HOME_FIGURES[i % HOME_FIGURES.length].value;
  return pictureOf(homeWith(page, { why: { differentiators: [{ ...page.home.why.differentiators[i], figure }] } }), 'home-welcome', ['.home-points > div', 'width']);
}
/** The photo of a card, or what stands in its place */
export function cardPicture(page: PageProps, i: number, name: string, value?: string): Picture {
  return pictureOf(homeWith(page, { programs: [{ ...page.home.programs[i], [name]: value }] }), 'home-programs', ['.programme-photo', 'height']);
}
/** The list of stories */
export const listPicture = (page: PageProps, list?: string): Picture =>
  pictureOf({ ...page, view: 'stories', site: { ...page.site, storiesPage: { ...page.site.storiesPage, list } }, stories: page.stories.slice(0, 6) }, 'stories');
