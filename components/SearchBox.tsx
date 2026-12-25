/**
 * The search field and the place for what it finds: on the search page, and (quick) in the sheet that opens from the
 * bar. public/search.js looks for what is typed and draws the results. Without it the field leads to the search page.
 */
import React from 'react';
import { Lens } from './icons';
import { link } from '../lib/url';
import type { SiteSettings } from './Layout';

/** A row like those of the results, for one of the site's own lists */
export const ListRow = ({ page, name, href }: { page?: { eyebrow?: string; title?: string; subtitle?: string }; /** if the settings give no title */ name: string; href: string }) => (
  <div>
    <p className="search-over">{page?.eyebrow}</p>
    <h2>
      <a href={link(href)}>{page?.title || name}</a>
    </h2>
    <p>{page?.subtitle}</p>
  </div>
);

/** `children` are rows to begin from, shown until something is found */
export default function SearchBox({ site, quick, children }: { site: SiteSettings; quick?: boolean; children?: React.ReactNode }) {
  const { placeholder, noResults } = site.searchPage || {};
  const { eyebrow, title, subtitle } = site.sitemapPage || {};
  return (
    <form
      className="search"
      role="search"
      action={link('search.html')}
      // what is said when nothing is found; and, in the sheet, the row that is offered then
      data-none={noResults || 'Nothing found for that search.'}
      data-instead={quick ? JSON.stringify([eyebrow || '', title || 'Site index', subtitle || '']) : undefined}
    >
      <div className="search-field">
        <Lens />
        <input
          type="search"
          name="q"
          defaultValue=""
          placeholder={(!quick && placeholder) || 'Search the site…'}
          aria-label="Search the site"
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      <p className="search-summary" role="status"></p>
      {!quick && (
        <div className="search-results">
          {children}
          <ListRow page={site.sitemapPage} name="Site index" href="sitemap.html" />
        </div>
      )}
    </form>
  );
}
