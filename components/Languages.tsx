/**
 * The language of the page. Where the menu is a row in the bar, a globe beside it opens the list; a folded menu ends with it.
 * Google translates the page, and its script is only fetched when a visitor chooses a language (public/languages.js).
 */
import React from 'react';
import type { SiteSettings } from './Layout';
import { Globe } from './icons';
import { offeredBy } from '../lib/languages.mjs';

/** Every language by its own name. Google leaves the list as it is */
export function LanguageNames({ site }: { site: SiteSettings }) {
  const offered = offeredBy(site);
  if (!offered.length) return null;
  const { title, note } = site.languages || {};
  return (
    <div className="languages">
      <ul aria-label={title} translate="no">
        <li>
          <button type="button" lang="en" data-language="" aria-current="true">English</button>
        </li>
        {offered.map(([code, { name, face }]) => (
          <li key={code}>
            <button type="button" lang={code} data-language={code} style={{ fontFamily: `'${face}'` }}>{name}</button>
          </li>
        ))}
      </ul>
      {note && <p>{note}</p>}
    </div>
  );
}

export default function Languages({ site }: { site: SiteSettings }) {
  return offeredBy(site).length ? (
    <>
      <button type="button" className="header-globe" aria-label={site.languages?.title} aria-expanded="false" aria-controls="languages" data-missing={site.languages?.missing}>
        <Globe />
      </button>
      <div className="language-panel" id="languages" hidden>
        <LanguageNames site={site} />
      </div>
    </>
  ) : null;
}
