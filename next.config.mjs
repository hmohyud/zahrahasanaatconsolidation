/**
 * Static export for GitHub Pages.
 * - `output: 'export'` + `trailingSlash: false` emits `<route>.html` files,
 *   preserving the site's existing `page-name.html` URLs exactly.
 * - `basePath` is set in CI (GitHub Pages project subpath); empty locally.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  // the editor (npm run cms:build) is exported to its own folder, so it can
  // never be mixed up with, or uploaded as, the public website in out/
  ...(process.env.NEXT_PUBLIC_CMS_BUILD === '1' && process.env.NODE_ENV === 'production' ? { distDir: 'out-cms' } : {}),
  // Editor only (never the public build, which has no `webpack` setting at all):
  // the editor shares the code that turns a page into its file with the publish
  // step (cms/shared/format.ts, which uses gray-matter). That code mentions
  // Node's file module, though nothing in the browser ever calls it. In the
  // browser bundle the module resolves to nothing; code that runs at build
  // time keeps the real one.
  ...(process.env.NEXT_PUBLIC_CMS_BUILD === '1'
    ? {
        webpack(config, { isServer }) {
          if (!isServer) config.resolve.fallback = { ...config.resolve.fallback, fs: false };
          return config;
        },
      }
    : {}),
  trailingSlash: false,
  // Seconds. After a minute, as it is by default, Next gives up on a page and with it on the whole site; and a
  // page that shows the stories reads them all, which can take longer if someone publishes very large ones.
  staticPageGenerationTimeout: 900,
  basePath,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    // the site's full address, for shared links and search engines; empty locally
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || '',
    NEXT_PUBLIC_SITE_INDEXABLE: process.env.NEXT_PUBLIC_SITE_INDEXABLE === '1' ? '1' : '',
    // Always given a value, so the build can see that the editor-only code
    // paths are unreachable in the public site and leaves them out of it.
    NEXT_PUBLIC_CMS_BUILD: process.env.NEXT_PUBLIC_CMS_BUILD === '1' ? '1' : '',
    NEXT_PUBLIC_CMS_ASSET_BASE: process.env.NEXT_PUBLIC_CMS_BUILD === '1' ? process.env.NEXT_PUBLIC_CMS_ASSET_BASE || '' : '',
  },
  // Dev only: let the exported-style `page.html` links resolve in `next dev`.
  // In a build they must be left out altogether: the export ignores them, but
  // their presence makes the page's script take the last slash off the
  // homepage's address.
  ...(process.env.NODE_ENV === 'development'
    ? { rewrites: async () => [{ source: '/:slug*.html', destination: '/:slug*' }] }
    : {}),
};

export default nextConfig;
