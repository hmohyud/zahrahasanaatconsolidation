/**
 * What a browser tab, a search result and a shared link show for a page: its
 * title, a sentence about it, and a picture.
 *
 * Shared links need complete addresses, so those are only written when the
 * build knows where the site lives (SITE_URL in .github/workflows/pages.yml).
 * Every page has a picture of its own, made by scripts/finish-build.mjs: from its
 * header photo, or else from the gold drawn for it (scripts/share-pictures.mjs).
 * WhatsApp shows the picture, the title and the address, so the title says whose page it is.
 */
import React from 'react';
import Head from 'next/head';
import { SiteSettings } from './Layout';

const HOME = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');

export default function PageMeta({
  site,
  title,
  description,
  file,
  article,
}: {
  site: SiteSettings;
  /** Not given on the homepage */
  title?: string;
  description?: string;
  /** "about.html"; '' for the homepage. Not given for pages that are not worth listing, such as "Page not found" */
  file?: string;
  article?: boolean;
}) {
  const name = site.siteTitle;
  const full = !title ? `${name} — Service. Education. Harmony.` : title.includes(name) ? title : `${title} — ${name}`;
  const address = HOME && file !== undefined ? `${HOME}/${file}` : '';
  // who the site belongs to, for search engines: only what the footer says too
  const { brandText, contactEmail, social } = site.footer;
  const owner = address && !file && { '@context': 'https://schema.org', '@type': 'NGO', name, url: address, logo: `${HOME}/apple-touch-icon.png`, description: brandText, email: contactEmail, sameAs: social?.map((s) => s.href) };
  const image = `${HOME}/assets/share/${(file || 'index.html').replace(/\.html$/, '')}.jpg`;

  return (
    <Head>
      <title>{full}</title>
      {description && <meta name="description" content={description} />}
      {address && <link rel="canonical" href={address} />}
      {address && <meta property="og:url" content={address} />}
      {address && <meta property="og:type" content={article ? 'article' : 'website'} />}
      {address && <meta property="og:site_name" content={name} />}
      {address && <meta property="og:title" content={full} />}
      {address && description && <meta property="og:description" content={description} />}
      {address && <meta property="og:image" content={image} />}
      {address && <meta property="og:image:width" content="1200" />}
      {address && <meta property="og:image:height" content="630" />}
      {address && <meta name="twitter:card" content="summary_large_image" />}
      {owner && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(owner).replace(/</g, '\\u003c') }} />}
    </Head>
  );
}
