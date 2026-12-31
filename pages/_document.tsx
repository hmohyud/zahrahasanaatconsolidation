import { Html, Head, Main, NextScript, type DocumentProps } from 'next/document';
import { siteClasses } from '../lib/looks.mjs';

const bp = process.env.NEXT_PUBLIC_BASE_PATH || '';

const NEXT_PAGES = JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: `${bp}/*.html` }, { not: { selector_matches: '[target=_blank]' } }] }, eagerness: 'moderate' }] });

export default function Document({ __NEXT_DATA__ }: DocumentProps) {
  const isEditor = __NEXT_DATA__.page.startsWith('/cms');
  // the looks of the whole site stand on the root itself, so that what public/site.js adds to the page has them too
  const { site } = __NEXT_DATA__.props.pageProps || {};
  return (
    <Html lang="en" className={siteClasses(site?.look) || undefined}>
      <Head>
        {/* Kept out of search engines unless the build says otherwise
            (SITE_INDEXABLE=1, set when the site goes live on its own domain). */}
        {process.env.NEXT_PUBLIC_SITE_INDEXABLE !== '1' && <meta name="robots" content="noindex, nofollow" />}
        {/* ZH monogram, in the display face and primary green. Without these the
            browser asks for /favicon.ico at the domain root, which 404s. */}
        <link rel="icon" type="image/png" sizes="32x32" href={`${bp}/favicon-32.png`} />
        <link rel="apple-touch-icon" href={`${bp}/apple-touch-icon.png`} />
        {/* a phone's browser bar takes the colour of the header under it: --color-background */}
        <meta name="theme-color" content="#F7F0E2" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The build writes this list of fonts into the page itself, and
            scripts/finish-build.mjs has the two main ones fetched early.
            Amiri, for Arabic, only loads on pages that have some. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Inter:wght@400;500;600;700&family=Amiri&display=swap"
          rel="stylesheet"
        />
        {/* shared vanilla behaviors (nav, reveal, lightbox…) — reruns per page load */}
        <script defer src={`${bp}/site.js`} />
        {/* a page of this site is fetched as soon as a pointer or finger rests on its link (Chrome and its kin; others ignore it) */}
        <script type="speculationrules" dangerouslySetInnerHTML={{ __html: NEXT_PAGES }} />
      </Head>
      <body>
        {/* what the visitor chose under the cog in the bar. The build writes it into the page (scripts/finish-build.mjs) */}
        {!isEditor && <script src={`${bp}/view.js`} />}
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
