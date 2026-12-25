/** The lens in the bar. It leads to the search page; where scripts run it opens a sheet to search from right here (public/site.js) */
import React from 'react';
import type { SiteSettings } from './Layout';
import SearchBox from './SearchBox';
import { Lens } from './icons';
import { link } from '../lib/url';

export default function QuickSearch({ site }: { site: SiteSettings }) {
  return (
    <>
      <a className="header-search" href={link('search.html')} aria-label="Search the site">
        <Lens />
      </a>
      <dialog className="search-sheet" aria-label="Search">
        <div className="container">
          <SearchBox site={site} quick />
          <button type="button" className="search-close" aria-label="Close the search"></button>
        </div>
      </dialog>
    </>
  );
}
