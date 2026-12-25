/**
 * Shared chrome: header with the nested dropdown nav, footer, back-to-top.
 * Markup mirrors the original static site exactly so styles/globals.css and
 * public/site.js keep working unchanged (site.js re-runs on each full page
 * load — navigation uses plain <a> tags on purpose).
 */
import React from 'react';
import { link } from '../lib/url';

type NavItem = { label: string; href: string; children?: NavItem[] };
export type SiteSettings = {
  siteTitle: string;
  nav: NavItem[];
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

const isExternal = (href?: string) => /^https?:\/\//.test(href || '');

/** Small open-in-new-tab glyph shown after external nav links. */
function ExtIcon() {
  return (
    <svg
      className="ext-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M7 17L17 7" />
      <path d="M9 7h8v8" />
    </svg>
  );
}

/** Platform glyph for a footer social link; unknown platforms get the
 *  open-in-new-tab arrow. */
function SocialIcon({ href }: { href: string }) {
  if (/instagram\.com/.test(href))
    return (
      <svg className="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    );
  return <ExtIcon />;
}

function NavList({ items, depth = 0 }: { items: NavItem[]; depth?: number }) {
  return (
    <ul className={depth === 1 ? 'submenu' : depth === 2 ? 'subsubmenu' : undefined}>
      {items.map((item, i) => {
        const kids = item.children?.filter((c) => c && c.label) || [];
        const hasKids = kids.length > 0;
        const ext = isExternal(item.href);
        const cls =
          depth === 0
            ? hasKids
              ? 'has-submenu'
              : undefined
            : hasKids
              ? 'has-submenu has-subsub'
              : undefined;
        return (
          <li key={i} className={cls}>
            <a
              href={link(item.href)}
              {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              {item.label}
              {ext && <ExtIcon />}
            </a>
            {hasKids && <NavList items={kids} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

export function Header({ site }: { site: SiteSettings }) {
  return (
    <header className="site-header">
      <div className="container">
        <div className="site-title">
          <a href={link('index.html')}>{site.siteTitle}</a>
        </div>
        <a className="header-search" href={link('search.html')} aria-label="Search the site">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.5-4.5" />
          </svg>
        </a>
        <button className="nav-toggle" id="navToggle" aria-label="Open menu" aria-expanded="false">
          <span></span>
          <span></span>
          <span></span>
        </button>
        <div className="nav-overlay" id="navOverlay"></div>
        <nav id="mainNav" aria-label="Main navigation">
          <NavList items={site.nav} />
        </nav>
      </div>
    </header>
  );
}

export function Footer({ site }: { site: SiteSettings }) {
  const f = site.footer;
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <h2>{site.siteTitle}</h2>
            <p>{f.brandText}</p>
          </div>
          {f.columns?.map((col, i) => (
            <div key={i}>
              <h2>{col.title}</h2>
              <ul>
                {col.links?.map((l, j) => (
                  <li key={j}>
                    <a href={link(l.href)}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2>{site.labels?.footerContactTitle || 'Connect'}</h2>
            <p>
              <a href={`mailto:${f.contactEmail}`}>{f.contactEmail}</a>
            </p>
            {!!f.social?.length && (
              <ul className="footer-social">
                {f.social.filter((s) => s?.href).map((s, i) => (
                  <li key={i}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer">
                      <SocialIcon href={s.href} />
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="footer-bottom">{f.copyright}</div>
      </div>
    </footer>
  );
}

export default function Layout({
  site,
  children,
}: {
  site: SiteSettings;
  children: React.ReactNode;
}) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header site={site} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <Footer site={site} />
      <button className="back-to-top" id="backToTop" aria-label="Back to top">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="18 15 12 9 6 15" />
        </svg>
      </button>
    </>
  );
}
