# Zahra Hasanaat — Consolidated Site

A single website consolidating the content of four organisations — Zahra
Hasanaat, the Qutbi Jubilee Scholarship Program (QJSP), Taqreeb, and
Mazaar-e-Qutbi — with a museum-style editorial design, fully editable through
a CMS.

## Live site

**https://hmohyud.github.io/zahrahasanaatconsolidation/**

Published with GitHub Pages by [.github/workflows/pages.yml](.github/workflows/pages.yml)
on every push to `main`.

## How it works

| Piece | Where |
| --- | --- |
| Content (what editors change) | `content/pages/*.mdx`, `content/stories/*.mdx`, `content/settings/*.json` |
| Design & templates | `styles/globals.css`, `components/`, `pages/` (Next.js) |
| Site editor | `cms/` (see [CMS-SETUP.md](CMS-SETUP.md)) |
| Media | `public/assets/uploads/` |
| Deploy | GitHub Actions → static export (`out/`) → GitHub Pages |

The site is a **Next.js static export** — no server anywhere. Every page keeps
its original `page-name.html` URL. Search engines are kept out until the site
goes live.

## Going live on its own domain

In GitHub, under Settings > Secrets and variables > Actions > Variables, set:

| Variable | Value |
| --- | --- |
| `SITE_BASE_PATH` | `/` |
| `SITE_URL` | the full address, such as `https://zahrahasanaat.org` |
| `SITE_INDEXABLE` | `1` lets search engines list the site |

Every page address of the old WordPress site leads to the page that replaced it.
The list is `scripts/old-addresses.json`; `scripts/finish-build.mjs` turns it into
pages after each build, along with `sitemap.xml`, `robots.txt` and the pictures
that shared links show.

## Editing content

- **Site editor (recommended):** `/admin` on the live site — visual editing with
  a live preview, for this site and Humrahe Khair. How it is built, run and
  secured: [CMS-SETUP.md](CMS-SETUP.md).
- **As files:** the pages are plain files in `content/`.

## Developing

```bash
npm install
npm run dev        # the site at http://localhost:3000
npm run cms:demo   # the site editor at http://localhost:3100/cms, with sample data
npm run build      # static export to out/
```

Useful scripts:

- `node scripts/ornaments.mjs` — draws the gold ornaments into
  `styles/ornaments.css`; run it after changing a drawing there. Where each one
  sits is under ORNAMENTS in `styles/globals.css`.
- `node scripts/parity.mjs` / `parity-assets.mjs` — verify the exported site
  still contains every word/image/link of the original static site (kept
  locally in `preview/`, not tracked in the repo).
- `node scripts/validate-mdx.mjs` — parse-check all content files.
- `node scripts/convert.mjs` — the one-time WordPress→MDX migration
  (regenerates `content/` from `preview/`; do not run after editors have
  made CMS changes or they will be overwritten).

## Notes

- The optional two-password gate (`public/gate.html`) remains disabled.
- Original WordPress placeholder text (e.g. the Taqreeb FAQ/portfolio demo
  copy) is preserved verbatim by explicit decision — edit it via the CMS
  whenever real copy is ready.
