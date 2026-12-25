/**
 * Resolves a content image path to a ROOT-ABSOLUTE URL (with the GitHub
 * Pages basePath). Absolute URLs are immune to two production-only traps:
 *  - Next's client router strips the homepage's trailing slash
 *    (history.replaceState), shifting the document base URL so relative
 *    srcs on lazy-loaded images resolve to the domain root and 404;
 *  - relative url() values consumed through CSS custom properties resolve
 *    against the compiled stylesheet's /_next/static/css/ URL, not the page.
 * Handles every stored form: "assets/uploads/x.jpg", "/assets/uploads/x.jpg"
 * and full https:// URLs.
 */
export function asset(src?: string | null): string | undefined {
  if (!src) return undefined;
  if (/^(https?:)?\/\//.test(src) || src.startsWith('data:') || src.startsWith('blob:')) return src;
  // Editor builds only. NEXT_PUBLIC_CMS_BUILD is never set for the public site,
  // so this block is compiled out of it entirely. In the editor's preview it
  // shows pictures that have been uploaded but not published yet, and loads
  // the rest from the live site rather than bundling the media with the editor.
  if (process.env.NEXT_PUBLIC_CMS_BUILD === '1') {
    const key = src.replace(/^\//, '');
    const pending = typeof window !== 'undefined' ? (window as any).__cmsMedia : null;
    if (pending && pending[key]) return pending[key];
    const base = process.env.NEXT_PUBLIC_CMS_ASSET_BASE;
    if (base) return `${base}/${key}`;
  }
  const bp = process.env.NEXT_PUBLIC_BASE_PATH || '';
  return src.startsWith('/') ? `${bp}${src}` : `${bp}/${src}`;
}

/**
 * A link as the content writes it ("about.html") as an address that works from anywhere on the site:
 * also from the homepage opened without its last slash, and from the "Page not found" page, which can
 * appear at any depth. Links to other websites, mail addresses and places on the same page stay as
 * they are; an address that would run code leads nowhere. Words such as "www.example.org" in a page's
 * text are read as a link over http, the only kind of such link there is: it goes to https as well.
 */
export function link(href?: string | null): string | undefined {
  if (!href) return undefined;
  // browsers ignore spaces and control characters inside a scheme, so they are left out of the test
  const plain = Array.from(href).filter((ch) => ch.charCodeAt(0) > 32).join('');
  if (/^(javascript|vbscript|data):/i.test(plain)) return undefined;
  if (/^(#|\/\/|[a-z][a-z0-9+.-]*:)/i.test(plain)) return href.replace(/^http:/i, 'https:');
  const bp = process.env.NEXT_PUBLIC_BASE_PATH || '';
  return `${bp}/${href.replace(/^(\.?\/)+/, '')}`;
}

/** A heading's own address on its page: "Why it matters" is at #why-it-matters */
export const anchorOf = (heading: string): string => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * A picture's address as a CSS value, url("..."), for use in a style.
 *
 * Every component that puts an address into a style must use this. The address
 * goes between double quotes, and any character that could end or escape a
 * quoted piece of CSS (a quote, a backslash, a line break) is written as %XX
 * first; brackets, single quotes and spaces are too, for good measure. So
 * whatever the address holds, it stays one value and can never add CSS of its
 * own to the page. Returns undefined when there is no picture.
 */
export function cssUrl(src?: string | null): string | undefined {
  const url = asset(src);
  if (!url) return undefined;
  let safe = '';
  for (const ch of url) {
    const code = ch.charCodeAt(0);
    // 34 " and 39 '   40 ( and 41 )   92 backslash   up to 32: space, tab, line breaks and other control codes
    const risky = code <= 32 || code === 34 || code === 39 || code === 40 || code === 41 || code === 92 || code === 127;
    safe += risky ? `%${code.toString(16).toUpperCase().padStart(2, '0')}` : ch;
  }
  return `url("${safe}")`;
}
