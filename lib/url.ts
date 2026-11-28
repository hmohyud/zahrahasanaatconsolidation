/**
 * Resolves a content image path to a ROOT-ABSOLUTE URL (with the GitHub
 * Pages basePath). Absolute URLs are immune to two production-only traps:
 *  - Next's client router strips the homepage's trailing slash
 *    (history.replaceState), shifting the document base URL so relative
 *    srcs on lazy-loaded images resolve to the domain root and 404;
 *  - relative url() values consumed through CSS custom properties resolve
 *    against the compiled stylesheet's /_next/static/css/ URL, not the page.
 * Handles every stored form: "assets/uploads/x.jpg" (converter),
 * "/assets/uploads/x.jpg" (Tina media manager), and full https:// URLs.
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
