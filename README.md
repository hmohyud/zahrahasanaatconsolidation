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
| Templates | `components/`, `pages/`, `lib/` (Next.js) |
| Design | `styles/`, listed in `styles/index.css`; every look a page can be given is in `lib/looks.mjs` |
| Gold drawings | `scripts/ornaments/`, written to `styles/art/`, `styles/ornaments.css` and `public/assets/emblems/` |
| Site editor | `cms/` (see [CMS-SETUP.md](CMS-SETUP.md)) |
| Media | `public/assets/uploads/` |
| Deploy | GitHub Actions → static export (`out/`) → GitHub Pages |

The site is a **Next.js static export** — no server anywhere. Every page keeps
its original `page-name.html` URL. Search engines are kept out until the site
goes live.

## Going live on its own domain

Whoever can change the domain's DNS records can put a page of their own at the
charity's address, also where its giving links lead, without this repository or
the editor. So the first two steps are worth doing long before the rest, with
whoever looks after the domain.

1. Find out who holds the domain and its DNS. Change that password and switch on
   two-step sign-in there. If it is the old web host, move the domain to an
   account of its own.
2. Write down every DNS record, then delete those nobody needs, above all those
   of the old website. (One deleted by mistake can take the giving page or the
   organisation's email offline.)
3. Prove the domain to GitHub before pointing it there: your account's
   Settings > Pages > Add a domain. Then enter it in the repository under
   Settings > Pages, set the DNS records GitHub asks for, and tick
   "Enforce HTTPS".
4. In the repository, under Settings > Secrets and variables > Actions >
   Variables, set:

   | Variable | Value |
   | --- | --- |
   | `SITE_BASE_PATH` | `/` |
   | `SITE_URL` | the full address, such as `https://zahrahasanaat.org` |
   | `SITE_INDEXABLE` | `1` lets search engines list the site |
5. Tell the editor the new address: `--public-site`, in
   [CMS-SETUP.md](CMS-SETUP.md) under "Moving the websites to another host".

Every page address of the old WordPress site leads to the page that replaced it.
The list is `scripts/old-addresses.json`; `scripts/finish-build.mjs` turns it into
pages after each build, along with `sitemap.xml`, `robots.txt` and the pictures
that shared links show.

## Editing content

- **Site editor (recommended):** `/admin` on the live site — visual editing with
  a live preview, for this site and Humrahe Khair. How it is built, run and
  secured: [CMS-SETUP.md](CMS-SETUP.md).
- **As files:** the pages are plain files in `content/`.

The look of a page is part of its content: a ground, a drawing or a way of setting a
list is a word in the page's file, which the editor offers as pictures. What is left out
is chosen by the site itself. [CMS-SETUP.md](CMS-SETUP.md) has a chapter on it,
"Styling a page".

## Developing

```bash
npm install
npm run dev        # the site at http://localhost:3000
npm run cms:demo   # the site editor at http://localhost:3100/cms, with sample data
npm run build      # static export to out/
```

Useful scripts:

- `node scripts/ornaments.mjs` — draws every gold ornament anew; run it after changing
  a drawing in `scripts/ornaments/` or a colour scheme. What each drawing is and where it
  belongs stands at the top of its file.
- `scripts/share-pictures.mjs` — run by the build: the picture that a shared link shows
  for a page without a header photo, from the page's own drawing. A new drawing needs its
  place in the table `PLACES` there; without it the page has the common picture.
- `scripts/sharp-drawings.mjs` — run by the build: Safari draws a mask in an SVG file coarsely on a
  fine screen, so a drawing made with one gets a second file, which only Safari there fetches.
- `node scripts/check-colours.mjs` — the contrast of every pair of words and ground in
  every colour scheme, and colours that are written out where a token belongs.
- `npm run cms:test` — all tests: the looks, the styles, a visitor's own settings, the
  languages, the content, the publishing step and the editor.
- `node scripts/parity.mjs` / `parity-assets.mjs` — verify the exported site
  still contains every word/image/link of the original static site (kept
  locally in `preview/`, not tracked in the repo).
- `node scripts/validate-mdx.mjs` — parse-check all content files.
- `node scripts/convert.mjs` — the one-time WordPress→MDX migration
  (regenerates `content/` from `preview/`; do not run after editors have
  made CMS changes or they will be overwritten).

## Notes

- The cog in the bar holds a visitor's own settings: larger letters, more contrast, a
  colour-blind mode, a plain font, no animations (`public/settings.js` draws the panel). They
  are kept in that browser only. `public/view.js`, which the build writes into every page,
  puts them on by answering the media queries of the styles in the visitor's place. So a new
  style works with them by itself, if its widths are in `px` or `em`, if what moves asks for
  `prefers-reduced-motion`, and if what lies under words goes with `prefers-contrast: more`.
- The globe beside the cog translates a page with Google's translator for websites, from whatever
  stands on it: no translation is kept here, and a text that changes needs no work. Google is
  only asked once a visitor chooses a language, and then the browser needs
  `translate.google.com`, `translate.googleapis.com`, `translate-pa.googleapis.com` and
  `www.gstatic.com`, and for the letters of that language `fonts.googleapis.com` and
  `fonts.gstatic.com`. `public/languages.js` keeps verses and letters of honour out of
  Google's hands; its first lines say how. Numbers have the figures of the language, all but telephone numbers and what is
  joined to Latin letters (80G). Whatever has to stay as it is on a page needs
  `translate="no"`, and a whole page `english: true` at its top, as the pages of the mausoleum
  and of the Syednas have. What belongs to single words stands in the settings of the site
  ("languages"), and so in the site editor: how each language writes the names, clearer English
  for what Google gets wrong, and corrections in the translation. Clearer English for a whole
  sentence counts as long as that stands there word for word (`npm run cms:test` names what
  stands nowhere any more). Google offers this translator to
  non-commercial sites only, and it may end one day: then pages stay English and a line says so.
- The optional two-password gate (`public/gate.html`) remains disabled.
- Original WordPress placeholder text (e.g. the Taqreeb FAQ/portfolio demo
  copy) is preserved verbatim by explicit decision — edit it via the CMS
  whenever real copy is ready.
