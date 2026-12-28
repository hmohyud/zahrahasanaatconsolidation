import { FINGER, NO_HOVER, WIDE } from './beside';

/** Styles for editing a page's text, on top of the website's own. Nothing here changes where anything stands */
export const textCss = `
.cms-text { outline:none; }
/* (in place of what ProseMirror asks for: lines break where they do on the site, and letters join as there) */
.ProseMirror.cms-text { white-space:pre-wrap; font-variant-ligatures:inherit; font-feature-settings:inherit; }
.cms-text.ProseMirror-focused .ProseMirror-selectednode { outline:3px solid #d89b2b; outline-offset:3px; }
html.cms-frame .part[data-cms-sel] { outline-offset:-3px; }
/* (what the bin is about to take) */
/* on the page itself the keyboard's gold ring may lie on dark green: a white one round it is seen on every ground */
html.cms-frame [data-cms-ui] :is(button, input, select, textarea, a):focus-visible { box-shadow:0 0 0 4px #fff; }
html.cms-frame:has(.cms-drawer [aria-label="Delete"]:is(:hover, :focus-visible)) [data-cms-sel] { outline-color:var(--c-warn) !important; }
.cms-text .selectedCell { background:rgba(216,155,43,.18); }
.cms-text :is(.opening-art, .part.art), .cms-text img, html:has(.cms-text) .page-hero { cursor:pointer; }
/* what ProseMirror puts beside a photo that stands among words. On the site a photo is a line of its own */
.cms-text :is(img.ProseMirror-separator, img + br.ProseMirror-trailingBreak) { display:none !important; }
/* nothing is written yet */
.cms-text .prose--first > p:first-child:has(> br.ProseMirror-trailingBreak:only-child) { position:relative; }
.cms-text .prose--first > p:first-child:has(> br.ProseMirror-trailingBreak:only-child)::before { content:"Write here"; position:absolute; inset:0; opacity:.45; pointer-events:none; }
/* a line that the site draws without an element of its own */
cms-line { display:contents; }
blockquote > cms-line:not(:only-child) { display:block; }
/* a date and the first of several paragraphs after it are one line: it stands in their element, and they keep their columns */
@media (min-width: 960px) {
  .timeline li > div:has(> cms-line:first-child) { display:contents; }
  .timeline li > div > cms-line:first-child > .timeline-date { grid-area:1 / 1 / span 9; }
  .timeline li > div > cms-line:first-child > :last-child { grid-column:2; padding-top:0.35rem; }
  .timeline li > div > cms-line:first-child ~ * { grid-column:2; }
}
.cms-gap { font-size:0; }
/* a line in bold that the site sets as a small heading, no bolder than others */
.cms-label strong { font-weight:inherit; }
.cms-outside { display:flex; align-items:center; justify-content:center; width:100%; min-height:90px; padding:16px; background:#eef0ea; color:#5d6a63; font:14px/1.4 Inter,system-ui,sans-serif; text-align:center; }
/* the form of another site, as high as it is there: the names of its boxes, and the boxes */
.cms-form { max-width:50rem; height:1560px; margin-inline:auto; padding:40px 32px 48px; border-radius:12px; background:linear-gradient(#e2dac6 10px, transparent 0) content-box 0 0 / 130px 92px repeat-y, linear-gradient(transparent 20px, #f4efe4 0 62px, transparent 0) content-box 0 0 / 100% 92px, #fff; }

/* in an earlier version, what is another than in the one before it. (A border's picture takes no room and lies under the words) */
[data-cms-changed] { border-image:linear-gradient(90deg, #d89b2b 0 3px, rgba(216,155,43,.16) 3px) fill 0 / 0 / 6px 14px; }
:is(.part, .page-hero, .hero, .home)[data-cms-changed] { border-image-outset:0; }
/* still to be written, or to be chosen */
.cms-unfinished:not(.media-row), cms-line.cms-unfinished > *, .cms-unfinished > .media-row-media { opacity:.6; }

/* the bar for text lies over the site's own bar, so that it covers none of the page */
.cms-toolbar { --high:calc(var(--c-tap) + 10px); position:fixed; top:max(4px, calc((var(--cms-top, 64px) - var(--high)) / 2)); left:6px; z-index:2147482000; display:flex; gap:2px; align-items:center; height:var(--high); padding:4px; background:#fff; border:1px solid var(--c-line); border-radius:10px; box-shadow:0 4px 16px rgba(0,0,0,.18); font:14px/1 Inter,system-ui,sans-serif; color:var(--c-ink); }
/* (the site's menu stays free: from it one goes to the next page) */
@media (min-width: 640px) and (max-width: 959px) { .cms-toolbar { right:104px; left:auto; } }
.cms-toolbar.is-away { display:none; }
.cms-tool { flex:none; display:inline-flex; align-items:center; justify-content:center; width:var(--c-tap); height:var(--c-tap); padding:0; border:0; border-radius:6px; background:none; color:var(--c-ink); font-size:15px; }
@media (hover: hover) { .cms-tool:hover:not([aria-disabled="true"], .is-active) { background:var(--c-hover); } }
.cms-tool.is-active { background:var(--c-ink); color:#fff; }
.cms-toolbar > .cms-select { flex:0 1 128px; min-width:0; }
/* the list of the phone or the tablet itself, behind a sign */
.cms-tool--style { position:relative; font-weight:600; }
.cms-tool--style select { position:absolute; inset:0; width:100%; height:100%; opacity:0; }
.cms-tool--style:focus-within { outline:2px solid #d89b2b; outline-offset:-2px; }
.cms-linkbox { position:absolute; z-index:2147482000; display:flex; align-items:flex-start; gap:8px; width:min(380px, calc(100vw - 12px)); padding:10px; border:1px solid var(--c-line); border-radius:10px; background:#fff; box-shadow:0 8px 28px rgba(0,0,0,.2); color:var(--c-ink); font:14px/1.4 Inter,system-ui,sans-serif; }
.cms-linkbox .cms-link-field { flex:1; }
.cms-marked { background:rgba(216,155,43,.3); }

/* an entry without words */
[data-cms-pale] { opacity:.5; }

/* what is said for a few seconds. What was just taken out can be had back from there */
.cms-note { position:fixed; bottom:20px; left:50%; z-index:2147482400; display:flex; align-items:center; height:calc(var(--c-tap) + 6px); padding:0 18px; border-radius:999px; background:var(--c-ink); color:#fff; font:14px/1 Inter,system-ui,sans-serif; white-space:nowrap; transform:translateX(-50%); }
.cms-note button { height:100%; margin-right:-18px; padding:0 18px 0 14px; border:0; border-radius:999px; background:none; color:#f3c768; font-weight:600; }
/* (a second press on the bin would hit the page that comes in its place) */
.cms-moving .cms-page { pointer-events:none; }

/* the cogs, and the "+" between sections: over the page, or in an entry of the menu where they are smaller */
html.cms-frame .cms-gear { position:absolute; display:flex; align-items:center; justify-content:center; width:var(--c-tap); height:var(--c-tap); padding:0; border:1px solid var(--c-line); border-radius:50%; background:#fff; color:var(--c-ink); box-shadow:0 2px 8px rgba(0,0,0,.22); }
html.cms-frame .cms-gear:hover { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-gear--page { z-index:850; }
/* one thin gold line, inside its edge, around whatever a press opens */
.cms-line { position:absolute; z-index:840; border:2px solid #d89b2b; pointer-events:none; }
.cms-line[hidden] { display:none; }
@media (hover: hover) { .cms-text :is(.opening-art, img):hover { outline:2px solid #d89b2b; outline-offset:-2px; } }
.cms-moving :is(.cms-gear--page, .cms-line) { visibility:hidden; }
html.cms-frame :is(.menu li, div.site-title, .bar-button) { position:relative; }
html.cms-frame :is(.menu li, div.site-title, .bar-button) > .cms-gear { top:-6px; right:-8px; z-index:20; width:22px; height:22px; }
html.cms-frame :is(.menu li, div.site-title, .bar-button) > .cms-gear svg { width:13px; height:13px; }
html.cms-frame .menu > li > .cms-gear { top:calc(50% - 25px); }
html.cms-frame div.site-title > .cms-gear { top:calc(50% - 11px); right:-24px; }
@media (min-width: 960px) {
  html.cms-frame .submenu li { width:fit-content; max-width:100%; }
  html.cms-frame .submenu li > .cms-gear { top:0; translate:0 -6px; }   /* one that begins above its line would keep the wide panel from standing in two columns */
}
@media (hover: hover) { html.cms-frame :is(.menu li, div.site-title, .bar-button):not(:hover) > .cms-gear:not(:focus-visible) { opacity:0; pointer-events:none; } }
/* in the menu that is folded away on a small window each stands in its row, before the arrow */
@media (max-width: 959.98px) {
  html.cms-frame .menu li { --row:2.9rem; }
  html.cms-frame .menu > li { --row:4rem; }
  html.cms-frame .menu li > .cms-gear { top:calc(var(--row) / 2 - var(--c-tap) / 2); right:2.25rem; width:var(--c-tap); height:var(--c-tap); border-color:transparent; background:none; box-shadow:none; }
}
@media (max-width: 959.98px) { html.cms-frame body:has(> .cms-drawer) .site-nav { bottom:var(--drawer); } }
/* the button below the names is as wide as the menu there and stays in sight (styles/shell.css): its cog stands beside its plate */
@media (max-width: 959.98px) and (min-height: 30em) {
  html.cms-frame .site-nav > .bar-button { position:sticky; display:flex; align-items:flex-start; }
  html.cms-frame .site-nav > .bar-button > .cms-gear { position:relative; inset:auto; flex:none; margin:-6px 0 0 -14px; }
}
@media (min-width: 37.5em) and (min-height: 40em) and (max-width: 959.98px) {
  html.cms-frame .menu li { --row:3.1rem; }
  html.cms-frame .menu > li { --row:5.25rem; }
}
/* without a mouse there is one for all of a menu that is not folded away: its entries are too close for a finger */
.site-nav > .cms-gear { display:none !important; }
@media ${NO_HOVER} and (min-width: 960px) {
  html.cms-frame .menu li > .cms-gear { display:none; }
  html.cms-frame .site-nav { position:relative; }
  html.cms-frame .site-nav > .cms-gear { display:flex !important; top:calc(50% - var(--c-tap) / 2); right:calc(-6px - var(--c-tap)); }
}
@media ${NO_HOVER} {
  html.cms-frame :is(div.site-title, .bar-button) > .cms-gear { top:calc(50% - var(--c-tap) / 2); right:calc(-6px - var(--c-tap)); width:var(--c-tap); height:var(--c-tap); }
  @media (max-width: 959.98px) and (min-height: 30em) { html.cms-frame .site-nav > .bar-button > .cms-gear { inset:auto; margin:2px 0 0 6px; } }
  html.cms-frame .site-nav ~ .bar-button > .cms-gear { right:calc(100% + 6px); }   /* at its left: at its right is the search */
  @media (min-width: 60em) and (max-width: 71em) { html.cms-frame .site-nav ~ .bar-button > .cms-gear { top:calc(100% - .6rem); right:calc(50% - var(--c-tap) / 2); } }   /* where the menu's own cog is there, below it */
  html.cms-frame :is(div.site-title, .bar-button) > .cms-gear svg { width:16px; height:16px; }
}

/* the signs behind the statement's words (components/HomeView.tsx) would be a line of their own */
html.cms-frame .home-answer { margin-bottom:-1lh; }
/* the button under a story is there, though nothing is passed on from here (public/site.js) */
html.cms-frame .story-pass[hidden] { display:block; }
html.cms-frame .story-pass button { cursor:text; }

/* words that are typed where they stand on the page (cms/frame/typing.ts) */
.cms-typing { display:inline-block; min-width:.6em; outline:2px solid #d89b2b; outline-offset:4px; border-radius:1px; white-space:pre-wrap; cursor:text; }
.cms-typing.is-empty::before { content:attr(data-name); opacity:.5; }
a:has(.cms-typing) { -webkit-user-drag:none; }

/* the drawer comes from below, or stands at the right with the page beside it (beside.ts) */
.cms-page { transform-origin:0 0; }
html.cms-frame { --drawer:clamp(300px, 46vh, 460px); }
body:has(> .cms-drawer) { padding-bottom:var(--drawer); }
.cms-drawer { position:fixed; inset:auto 0 0; z-index:2147482500; height:var(--drawer); display:flex; flex-direction:column; outline:none; background:#fff; box-shadow:0 0 30px rgba(0,0,0,.18); color:var(--c-ink); font:14px/1.45 Inter,system-ui,sans-serif; text-align:left; animation:cms-rise .24s cubic-bezier(.3, .7, .2, 1); }
@keyframes cms-rise { from { transform:translateY(100%); } }
@media ${WIDE} {
  html.cms-frame { --side:clamp(320px, 26vw, 340px); }
  body:has(> .cms-drawer) { padding-bottom:0; }
  .cms-drawer { inset:0 0 0 auto; width:var(--side); height:auto; animation-name:cms-enter; }
  html.cms-beside #__next { display:flow-root; } /* (or the room that the smaller page leaves below it would stay empty) */
  html.cms-beside { scrollbar-width:none; }
  html.cms-beside::-webkit-scrollbar { display:none; }
  html.cms-beside .site-header { position:relative; }
  html.cms-beside .to-top { display:none; }
  /* for fingers the buttons need a row of their own */
  @media ${FINGER} { .cms-drawer-actions:not(:empty) { order:1; flex-basis:100%; } }
}
@keyframes cms-enter { from { transform:translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .cms-drawer { animation:none; } }

.cms-drawer-head { flex:none; display:flex; flex-wrap:wrap; align-items:center; gap:2px; padding:6px 8px; border-bottom:1px solid var(--c-line); }
.cms-drawer :is(h2, h3) { min-width:0; margin:0; overflow:hidden; color:inherit; font:600 14px/1.4 Inter,system-ui,sans-serif; letter-spacing:normal; text-overflow:ellipsis; white-space:nowrap; }
.cms-drawer h2 { flex:1 1 70px; }
.cms-drawer h2:first-child { padding-left:8px; }
.cms-drawer h3 { font-size:13px; }
.cms-drawer-actions { display:flex; gap:2px; }
.cms-sideways { display:inline-flex; transform:rotate(-90deg); }
.cms-drawer-body { position:relative; flex:1; min-height:0; padding:12px 16px 20px; overflow:hidden auto; overscroll-behavior:contain; scrollbar-width:thin; }
.cms-part + .cms-part { margin-top:18px; }
.cms-part:has(> .cms-part-head:only-child) { display:none; }
.cms-part-head { display:flex; align-items:center; gap:6px; min-height:24px; margin-bottom:6px; }
.cms-more { min-height:var(--c-tap); margin:-6px 0 -6px auto; padding:0 0 0 14px; border:0; background:none; color:var(--c-accent); font-size:13px; font-weight:600; }
.cms-more:hover { text-decoration:underline; }
.cms-tiles + .cms-field { margin-top:12px; }
/* what is said about a photo stands over it, however wide the drawer is */
.cms-photo:has(> .cms-point) { width:fit-content; max-width:100%; }
.cms-icon--word { width:auto; margin-right:4px; padding:0 8px; font-size:13px; font-weight:600; }
.cms-drawer-body > .cms-input { margin-bottom:12px; }
.cms-drawer-body > .cms-btn { margin:18px 0 0 -12px; }

/* pictures to choose from: as many in a row as there is room for, and those with much to see are larger */
.cms-tiles { --least:max(80px, 13vw); display:grid; grid-template-columns:repeat(auto-fill, minmax(var(--least), 1fr)); gap:8px; }
.cms-tiles:is(.cms-tiles--art, .cms-tiles--drawing, .cms-tiles--ending, .cms-tiles--header, .cms-tiles--photo) { --least:max(104px, 15vw); }
.cms-tiles:is(.cms-tiles--heading, .cms-tiles--headings) { --least:52px; }
.cms-tiles h3 { grid-column:1 / -1; margin-top:12px; }
.cms-tiles h3:first-child { margin-top:0; }
@media ${WIDE} {
  .cms-tiles { grid-template-columns:repeat(var(--row, 3), minmax(0, 1fr)); }
  .cms-tiles:is(.cms-tiles--art, .cms-tiles--drawing, .cms-tiles--ending, .cms-tiles--header, .cms-tiles--photo, .cms-tiles--section, .cms-tiles--words) { --row:2; }
  .cms-tiles:is(.cms-tiles--heading, .cms-tiles--headings) { --row:6; gap:6px; }
}
.cms-tile { position:relative; display:flex; flex-direction:column; gap:5px; min-width:0; padding:0; border:0; border-radius:6px; background:none; color:var(--c-ink); font-size:12px; line-height:1.3; text-align:center; }
.cms-mini { position:relative; display:block; width:100%; aspect-ratio:16 / 10; overflow:hidden; border-radius:6px; background:var(--color-background, #fff); box-shadow:0 0 0 1px var(--c-line); pointer-events:none; contain:strict; }
.cms-tile:hover .cms-mini { box-shadow:0 0 0 2px #aab3ab; }
.cms-tile[aria-checked="true"] .cms-mini { box-shadow:0 0 0 1px #fff, 0 0 0 3px var(--c-accent); }
.cms-alike { position:absolute; left:0; top:0; width:100px; height:0; overflow:hidden; visibility:hidden; }
/* the gold of a ground or a header is seen by itself (goldOf in Tiles.tsx) */
.cms-text .part.art > * { cursor:text; }
.cms-gold { position:absolute; inset:7%; }
.cms-tiles--background .part { min-height:70vw; align-content:center; }
.cms-tiles--art .part > *, .cms-tiles--header .page-hero:only-child > * { visibility:hidden; }
:is(.cms-tiles--art .part, .cms-tiles--art .part > *, .cms-tiles--header .page-hero:only-child)::before, :is(.cms-tiles--art .part, .cms-tiles--art .part > *, .cms-tiles--header .page-hero:only-child)::after { visibility:hidden !important; }
.cms-tile--photo .cms-mini { display:grid; place-items:center; background:var(--c-hover); color:var(--c-soft); }
:is(.cms-tiles--heading, .cms-tiles--headings) .cms-mini { aspect-ratio:1; }
/* the top of a page is wide and low, but not on a phone */
@media (min-width: 640px) { :is(.cms-tiles--header, .cms-tiles--photo) .cms-mini { aspect-ratio:5 / 2; } }

/* what is drawn in them is as wide as the window (or a little wider, on a phone), and made small */
.cms-mini-sheet { --sheet:max(100vw, 600px); position:absolute; inset:0 auto auto 0; display:block; width:var(--sheet); transform-origin:0 0; }
.cms-mini :is(.page-content > .part, .home) { min-height:calc(var(--sheet) * 10 / 16); }
/* a ready-made section stands in the middle */
.cms-tiles--section .page-content > .part { align-content:center; }
/* gold is drawn as on a small window, where it takes more of the room, and at its full strength */
@media (min-width: 960px) {
  :is(.cms-tiles--art, .cms-tiles--section) .cms-mini-sheet { --sheet:max(70vw, 900px); }
  :is(.cms-tiles--header, .cms-tiles--photo, .cms-tiles--topics) .cms-mini-sheet { --sheet:900px; }
  .cms-tiles--text .cms-mini-sheet { --sheet:max(75vw, 960px); }
}
/* one of the figures on the homepage, by itself */
.cms-tiles--figure .home::before, .cms-tiles--figure .home-points > div > * { display:none; }
.cms-tiles--figure .home-points > div { display:block; width:calc(var(--wide) * var(--u)); --before:0px; --after:0px; }
.cms-tiles--figure .home-points > div[class]::before { display:block; margin:0; }
/* what closes a story fills its picture, drawn as for a phone, with fewer lines */
.cms-tiles--ending .cms-mini-sheet { --sheet:28rem; }
.cms-tiles--ending .page-content > .part:last-child:not(.art, .on-dark) { --size:26rem; padding:0; color:transparent; }
.cms-tiles--ending .page-content > .part:last-child:not(.art, .on-dark)::after { aspect-ratio:308 / 200; background-image:var(--small); }
/* how topics and lists are set is seen without the heading over them */
:is(.cms-tiles--topics, .cms-tiles--lists) .part--headed > :first-child { display:none; }
/* so small, the pale gold of a card would hardly be seen */
.cms-tiles--style .cms-mini-sheet:not(:has(.on-dark)) { filter:brightness(.86) contrast(1.45); }
.cms-tiles--art .cms-mini:not(:has(.on-dark)) > .cms-gold { filter:brightness(.78) saturate(1.2); }
/* the first letter on its ground, as large as on a phone (styles/looks/initials.css draws it only there) */
.cms-tiles--initial .cms-mini-sheet { --sheet:390px; }
.cms-tiles--initial .part > * { max-width:none; margin-inline:0; }
.cms-tiles--initial .part { padding-inline:20px; }
.cms-tiles--initial .prose--first { max-width:none; margin:0; padding:0; text-align:left; }
.cms-tiles--initial .prose--first > p:first-child { max-width:none; margin:0; font-size:16.96px; line-height:29px; text-align:left; }
.cms-tiles.cms-tiles--initial .cms-mini .part .prose--first > p:first-child::first-letter { float:none; font-size:inherit; line-height:inherit; -webkit-initial-letter:2; initial-letter:2; margin-right:.38em; color:var(--color-primary-dark); font-family:var(--font-display); font-weight:600; }
.cms-tiles--initial .initial .prose--first > p:first-child::after { display:block !important; }
/* a mark by itself, without its heading and what else is in the section */
:is(.cms-tiles--heading, .cms-tiles--headings) .part::before, :is(.cms-tiles--heading, .cms-tiles--headings) .part::after { display:none; }
:is(.cms-tiles--heading, .cms-tiles--headings) .page-content > .part { min-height:var(--sheet); align-content:center; }
:is(.cms-tiles--heading, .cms-tiles--headings) .part > :not(:first-child) { display:none; }
:is(.cms-tiles--heading, .cms-tiles--headings) .part--headed > :first-child { display:grid; justify-items:center; max-width:none; padding:0; font-size:0 !important; }
:is(.cms-tiles--heading, .cms-tiles--headings) .part--headed > :first-child::before { position:static; width:2.5rem; margin:0; transform:none; }
:is(.cms-tiles--heading, .cms-tiles--headings) .part--headed > :first-child::after { margin:0; }
`;
