/**
 * What surrounds every page: the bar with the menu and the search, and the footer. Links are plain <a>, so
 * every page loads as a whole and works without JavaScript; public/site.js opens the menu, styles/shell.css
 * draws it. The site editor finds the menu's items by their place in #mainNav's lists.
 */
import React, { createContext, useContext } from 'react';
import { useRouter } from 'next/compat/router';
import QuickSearch from './QuickSearch';
import SiteLink, { Email } from './SiteLink';
import Languages, { LanguageNames } from './Languages';
import ViewSettings, { wordsOf } from './ViewSettings';
import { offeredBy } from '../lib/languages.mjs';
import { Instagram, Outward } from './icons';
import { link } from '../lib/url';

type NavItem = { label: string; href: string; children?: NavItem[] };
export type SiteSettings = {
  siteTitle: string;
  look?: { colours?: string; gold?: string; titles?: string; spacing?: string }; // put on the page by pages/_document.tsx
  nav: NavItem[];
  /** the one in gold beside the menu */
  button?: { label?: string; href?: string };
  /** the words of the panel under the cog */
  view?: { title?: string; letters?: string; contrast?: string; colours?: string; plain?: string; still?: string; reset?: string };
  /** the languages that Google translates the site into (lib/languages.mjs), and what it gets wrong by itself */
  languages?: { title?: string; offered?: { language?: string }[]; note?: string; missing?: string; english?: string };
  footer: {
    brandText: string;
    contactEmail: string;
    social?: { label: string; href: string }[];
    copyright: string;
    columns: { title: string; links: { label: string; href: string }[] }[];
  };
  /* Editable copy for the generated pages and shared UI labels. */
  storiesPage?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    /** one of STORY_LISTS in lib/looks.mjs */
    list?: string;
    allFilterLabel?: string;
    emptyText?: string;
  };
  sitemapPage?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    storiesHeading?: string;
  };
  labels?: {
    backToStories?: string;
    shareStory?: string;
    linkCopied?: string;
    relatedDefault?: string;
    footerContactTitle?: string;
  };
  searchPage?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    placeholder?: string;
    noResults?: string;
  };
  notFoundPage?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    linksHeading?: string;
    links?: { label: string; href: string }[];
  };
};

export const kidsOf = (item: NavItem) => item.children?.filter((c) => c && c.label) || [];

/** Only the site editor says which page it shows: its own address is always the same */
export const Here = createContext<string | undefined>(undefined);

/** Pages that are not in the menu, and the one there that leads to them */
const BELOW: Record<string, string> = { 'hek-2025': 'hek', 'taqreeb-2016-conference': 'interfaith', 'taqreeb-2017-conference': 'interfaith' };

/** Whether a menu item leads to this page ("page"), or stands over the item that does, or over the page itself ("true") */
function current(item: NavItem, here?: string): 'page' | 'true' | undefined {
  const kids = kidsOf(item);
  if (kids.some((kid) => current(kid, here))) return 'true';
  const page = /^[./]*([a-z0-9-]+)[.]html$/.exec(item.href || '')?.[1];
  if (page && page === here) return 'page';
  return page && here && (page === BELOW[here] || (page === 'stories' && here.startsWith('story-'))) ? 'true' : undefined;
}

function NavList({ items, here, depth = 0 }: { items: NavItem[]; here?: string; depth?: number }) {
  return (
    <ul className={['menu', 'submenu', 'subsubmenu'][depth]} style={depth === 2 ? ({ '--half': Math.ceil(items.length / 2) } as React.CSSProperties) : undefined}>
      {(items || []).map((item, i) => {
        const kids = kidsOf(item);
        // a list that holds other lists hangs down as a wide panel, with everything in view
        const wide = depth === 0 && kids.some((kid) => kidsOf(kid).length);
        return (
          <li key={i} className={kids.length ? `has-submenu${wide ? ' has-wide' : ''}` : undefined}>
            <SiteLink href={item.href} aria-current={current(item, here)}>
              {item.label}
            </SiteLink>
            {kids.length > 0 && <NavList items={kids} here={here} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

/** What one can do from every page: in the bar beside the menu, and on a small screen below the names of the open menu */
function BarButton({ site, here }: { site: SiteSettings; here?: string }) {
  const { label, href } = site.button || {};
  return label && href ? (
    <div className="bar-button">
      <SiteLink href={href} aria-current={current({ label, href }, here)}>
        {label}
      </SiteLink>
    </div>
  ) : null;
}

export function Header({ site }: { site: SiteSettings }) {
  const router = useRouter(); // none in the site editor's tests
  const shown = useContext(Here);
  const here = shown || (router ? String(router.query.slug || router.pathname.slice(1) || 'index') : undefined);
  // the lens, and the globe and the cog if the site has them: so many signs stand at the end of the bar (styles/shell.css)
  const signs = [true, offeredBy(site).length, wordsOf(site).title].filter(Boolean).length;
  return (
    <header className={`site-header signs--${signs}`}>
      <div className="container">
        <div className="site-title" translate="no">
          <a href={link('index.html')}>{site.siteTitle}</a>
        </div>
        {/* site.js makes this a button. Until then, or without it, its address shows the menu (see shell.css) */}
        <a className="nav-toggle" id="navToggle" href="#mainNav" aria-label="Open menu">
          <span></span>
          <span></span>
          <span></span>
        </a>
        <nav className="site-nav" id="mainNav" aria-label="Main navigation">
          <NavList items={site.nav} here={here} />
          <LanguageNames site={site} />
          <BarButton site={site} here={here} />
          <noscript>
            <a href="#main">Close the menu</a>
          </noscript>
        </nav>
        <BarButton site={site} here={here} />
        <QuickSearch site={site} />
        <Languages site={site} />
        <ViewSettings site={site} />
      </div>
      <div className="reading-line" aria-hidden="true"></div>
    </header>
  );
}

export function Footer({ site }: { site: SiteSettings }) {
  const { brandText, contactEmail, social, copyright, columns } = site.footer || ({} as Partial<SiteSettings['footer']>);
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <h2 translate="no">{site.siteTitle}</h2>
            <p>{brandText}</p>
          </div>
          {columns?.map((col, i) => (
            <div key={i}>
              <h2>{col.title}</h2>
              <ul>
                {col.links?.map((l, j) => (
                  <li key={j}>
                    <SiteLink href={l.href}>{l.label}</SiteLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="footer-contact">
            <h2>{site.labels?.footerContactTitle || 'Connect'}</h2>
            <ul>
              {contactEmail && (
                <li>
                  <Email to={contactEmail} />
                </li>
              )}
              {social?.filter((s) => s?.href).map((s, i) => (
                <li key={i}>
                  <a href={link(s.href)} target="_blank" rel="noopener noreferrer">
                    {/instagram[.]com/.test(s.href) ? <Instagram /> : <Outward />}
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <p>{copyright}</p>
          <a href={link('sitemap.html')}>{site.sitemapPage?.title || 'Site index'}</a>
        </div>
      </div>
    </footer>
  );
}

export default function Layout({
  site,
  english,
  children,
}: {
  site: SiteSettings;
  /** Its words stay in English, whatever language someone has chosen: no machine translates them (public/languages.js) */
  english?: boolean | null;
  children: React.ReactNode;
}) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header site={site} />
      <main id="main" tabIndex={-1} {...(english && { translate: 'no', 'data-english': site.languages?.english })}>
        {children}
        {/* comes into view after the first screenful and stays above the footer, by the styles alone */}
        <div className="to-top">
          <a href="#top" aria-label="Back to top">
            <svg viewBox="0 0 44 52" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M1 51V25C1 13 9 11 15 7.500C18.500 5.500 20.500 4 22 1C23.500 4 25.500 5.500 29 7.500C35 11 43 13 43 25V51Z" />
              <path d="M15 33l7-7 7 7" />
            </svg>
          </a>
        </div>
      </main>
      <Footer site={site} />
    </>
  );
}
