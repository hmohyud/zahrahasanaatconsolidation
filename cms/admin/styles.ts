import { WIDE } from './text/beside';
import { textCss } from './text/styles';
import { tipCss } from './Tip';

/**
 * The editor's own look, in two windows: its own (`css`) and the one that shows the page (`frameCss`), where it lies
 * over the website's styles. Every class begins with cms-, so neither changes the other.
 */
const COLOURS = '--c-ink:#1c2420; --c-soft:#5d6a63; --c-line:#d9ddd6; --c-bg:#f4f5f1; --c-card:#fff; --c-hover:#eceee8; --c-accent:#1f5c4a; --c-warn:#a4341f; --c-warn-bg:#fbeeea; --c-ok-bg:#e9f3ee; --c-tap:30px;';

/** What both have: buttons, boxes to type in, forms, the (?) and its tip */
const shared = `
:is(.cms-app, [data-cms-ui]), :is(.cms-app, [data-cms-ui]) :is(*, *::before, *::after) { box-sizing:border-box; }
:is(.cms-app, [data-cms-ui]) button { font:inherit; cursor:pointer; }
:is(.cms-app, [data-cms-ui]) :is(button, input, select, textarea, a):focus-visible { outline:2px solid #b27c17; outline-offset:1px; }
:is(.cms-app, [data-cms-ui]) :is(button:disabled, [aria-disabled="true"]) { cursor:default; opacity:.4; }
:is(.cms-app, [data-cms-ui]) svg { flex:none; width:16px; height:16px; }

.cms-btn { flex:none; display:inline-flex; align-items:center; justify-content:center; gap:7px; height:var(--c-tap); padding:0 12px; border:1px solid var(--c-line); border-radius:7px; background:var(--c-card); color:var(--c-ink); line-height:1; white-space:nowrap; }
@media (hover: hover) { .cms-btn:hover:not(:disabled, [aria-disabled="true"]) { border-color:#aab3ab; } }
.cms-btn--primary { border-color:var(--c-accent); background:var(--c-accent); color:#fff; font-weight:600; }
.cms-btn--primary:hover:not(:disabled, [aria-disabled="true"]) { border-color:#174537; background:#174537; }
.cms-btn--ghost, .cms-btn--quiet { border-color:transparent; background:none; }
.cms-btn--quiet { color:var(--c-soft); }
:is(.cms-btn--ghost, .cms-btn--quiet):hover:not(:disabled, [aria-disabled="true"]) { border-color:transparent; background:var(--c-hover); }
.cms-btn--danger { color:var(--c-warn); }
.cms-btn--big { height:44px; padding:0 22px; font-size:16px; }
.cms-btn--icon { width:max(var(--c-tap), 34px); padding:0; }
.cms-btn[aria-pressed="true"] { z-index:1; border-color:#b9d4c7; background:var(--c-ok-bg); color:var(--c-accent); }
.cms-btn-group { flex:none; display:inline-flex; }
.cms-btn-group > .cms-btn { border-radius:0; margin-left:-1px; }
.cms-btn-group > .cms-btn:first-child { border-radius:7px 0 0 7px; margin-left:0; }
.cms-btn-group > .cms-btn:last-child { border-radius:0 7px 7px 0; }
.cms-icon { flex:none; display:inline-flex; align-items:center; justify-content:center; width:var(--c-tap); height:var(--c-tap); padding:0; border:0; border-radius:7px; background:none; color:var(--c-soft); }
.cms-icon:hover:not(:disabled) { background:var(--c-hover); color:var(--c-ink); }
.cms-icon[aria-pressed="true"] { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-link { padding:0; border:0; background:none; color:inherit; text-decoration:underline; text-underline-offset:2px; }
.cms-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.cms-hint { color:var(--c-soft); font-size:13px; }
.cms-error { display:flex; align-items:center; gap:7px; margin:0; color:var(--c-warn); font-size:13px; }

.cms-input { width:100%; height:max(var(--c-tap), 34px); margin:0; padding:0 10px; border:1px solid var(--c-line); border-radius:7px; background:#fff; color:var(--c-ink); font:inherit; }
textarea.cms-input { height:auto; min-height:calc(2 * var(--c-tap)); padding:7px 10px; line-height:1.4; resize:vertical; }
select.cms-input { padding-right:4px; }
.cms-input[aria-invalid] { border-color:var(--c-warn); }
.cms-input--short { width:120px; }
.cms-select { height:var(--c-tap); padding:0 6px; border:1px solid var(--c-line); border-radius:6px; background:#fff; color:var(--c-ink); font:inherit; font-size:13px; }
.cms-field { display:flex; flex-direction:column; gap:5px; min-width:0; margin-bottom:14px; }
.cms-label { display:flex; align-items:center; gap:6px; min-height:20px; font-size:13px; font-weight:600; }
.cms-label label { overflow:hidden; text-overflow:ellipsis; }
.cms-label-tools { display:flex; margin:-6px 0 -6px auto; }
.cms-check { display:flex; align-items:center; gap:7px; min-height:var(--c-tap); margin-bottom:10px; cursor:pointer; }
.cms-check input { width:17px; height:17px; margin:0; accent-color:var(--c-accent); }

/* (a phone would enlarge the whole page for smaller letters) */
@media (pointer: coarse) { .cms-input, .cms-select { font-size:16px; } }

/* pages by their names, below the box where one is typed */
.cms-link-field { display:flex; align-items:center; gap:4px; }
.cms-pick { position:relative; flex:1; min-width:0; }
.cms-pick ul { position:absolute; top:calc(100% + 3px); left:0; right:0; z-index:5; max-height:228px; overflow:auto; overscroll-behavior:contain; margin:0; padding:4px; list-style:none; border:1px solid var(--c-line); border-radius:8px; background:#fff; box-shadow:0 8px 24px rgba(0,0,0,.18); }
.cms-pick li { padding:7px 9px; border-radius:5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; cursor:pointer; }
.cms-pick li:is(:hover, [aria-selected="true"]) { background:var(--c-ok-bg); }
.cms-chips { display:flex; flex-wrap:wrap; gap:6px; }
.cms-chips > .cms-input, .cms-chips > .cms-pick { flex:1 1 150px; width:auto; }
.cms-chip { display:inline-flex; align-items:center; max-width:100%; height:var(--c-tap); padding-left:11px; border-radius:999px; background:var(--c-hover); font-size:13px; }
button.cms-chip { padding:0 12px; border:1px solid var(--c-line); background:#fff; color:inherit; }
button.cms-chip:hover { border-color:var(--c-accent); }
button.cms-chip[aria-pressed="true"] { border-color:var(--c-accent); background:var(--c-accent); color:#fff; }
.cms-chip button { flex:none; display:inline-flex; align-items:center; justify-content:center; width:var(--c-tap); height:100%; padding:0; border:0; background:none; color:var(--c-soft); }
.cms-chip svg { width:12px; height:12px; }
.cms-chip > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

/* a list of things, and a group of settings, that open */
.cms-list { display:flex; flex-direction:column; gap:6px; }
.cms-list > .cms-btn { align-self:flex-start; }
.cms-list-item { border:1px solid var(--c-line); border-radius:8px; background:var(--c-card); }
.cms-list-head { display:flex; align-items:center; padding-right:3px; }
.cms-list-toggle { display:flex; align-items:center; gap:7px; width:100%; min-width:0; min-height:calc(var(--c-tap) + 6px); padding:0 10px; border:0; background:none; color:var(--c-ink); text-align:left; }
.cms-list-toggle { flex:1; }
.cms-list-toggle span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-list-toggle img { flex:none; width:44px; height:30px; border-radius:4px; object-fit:cover; }
.cms-list-toggle > svg { width:13px; height:13px; color:var(--c-soft); transition:transform .15s; transform:rotate(-90deg); }
.cms-list-toggle[aria-expanded="true"] > svg { transform:none; }
.cms-list-body { padding:12px 12px 2px; border-top:1px solid var(--c-line); }

/* a photo, and the ring on it at what must be seen */
.cms-photo > img { width:min(100%, 340px); max-height:200px; border-radius:7px; object-fit:cover; }
.cms-point { position:relative; align-self:flex-start; display:block; padding:0; border:0; border-radius:7px; background:none; line-height:0; overflow:hidden; }
.cms-point img { display:block; max-width:100%; max-height:220px; -webkit-user-drag:none; }
.cms-point span { position:absolute; width:40px; height:40px; margin:-20px 0 0 -20px; border:3px solid #fff; border-radius:50%; background:rgba(28,36,32,.2); box-shadow:0 0 0 1.5px rgba(28,36,32,.7), inset 0 0 0 1.5px rgba(28,36,32,.35); cursor:grab; touch-action:none; }
.cms-point .is-usual { opacity:.6; }
${tipCss}`;

export const css = `
.cms-app { ${COLOURS} position:fixed; inset:0; z-index:1; display:flex; flex-direction:column; overflow:hidden; overflow:clip; background:var(--c-bg); color:var(--c-ink); font:14px/1.45 Inter,system-ui,sans-serif; }
${shared}
.cms-app p { margin:0; }

/* ---- the one bar: everything in it is of one height, in one row */
.cms-top { position:relative; z-index:20; flex:none; display:flex; align-items:center; gap:8px; padding:8px 12px; border-bottom:1px solid var(--c-line); background:var(--c-card); }
.cms-top--hidden { display:none; }
/* when room is short, the name of the page gives way */
.cms-here { flex:1 1 0; min-width:0; display:flex; align-items:center; gap:10px; }
.cms-loc { flex:0 1 auto; min-width:0; }
.cms-where { min-width:0; overflow:hidden; text-overflow:ellipsis; font-weight:600; line-height:1.3; }
.cms-loc svg { width:12px; height:12px; color:var(--c-soft); }
.cms-state { flex:none; }
.cms-status { display:inline-flex; align-items:center; height:24px; padding:0 10px; border-radius:999px; background:var(--c-hover); color:var(--c-soft); font-size:13px; white-space:nowrap; }
.cms-status--changed { background:#fff4dc; color:#7a4b00; }
a.cms-status { position:relative; text-decoration:none; }
a.cms-status:hover { color:var(--c-accent); text-decoration:underline; }
a.cms-status::after { content:''; position:absolute; inset:-10px 0; } /* easier to hit */
a.cms-menu-item { text-decoration:none; }
.cms-menu-item--danger { color:var(--c-warn); }
.cms-tools { flex:none; display:flex; align-items:center; gap:8px; }
.cms-avatar { flex:none; display:inline-flex; align-items:center; justify-content:center; width:var(--c-tap); height:var(--c-tap); padding:0; border:0; border-radius:50%; background:var(--c-accent); color:#fff; font-weight:700; }
.cms-avatar:hover { background:#174537; }
.cms-avatar--asked { position:relative; }
.cms-avatar--asked::after { content:""; position:absolute; top:-2px; right:-2px; width:12px; height:12px; border:2px solid var(--c-card); border-radius:50%; background:#d8761a; }
/* folded away: a thin strip above the page, so it covers none of it */
.cms-tag { flex:none; display:flex; align-items:center; justify-content:center; width:100%; height:17px; padding:0; border:0; border-bottom:1px solid var(--c-line); background:var(--c-card); color:var(--c-soft); }
.cms-tag span { display:flex; align-items:center; justify-content:center; width:44px; height:13px; border-radius:999px; background:var(--c-hover); }
.cms-tag:hover span { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-tag svg { width:14px; height:14px; }
@media (max-width: 999px) {
  /* how the page stands is below its name */
  .cms-here { position:relative; align-self:stretch; }
  .cms-loc { height:auto; align-self:stretch; padding:0 9px 15px; }
  .cms-top .cms-loc { border-color:transparent; }
  .cms-state { position:absolute; left:10px; bottom:0; pointer-events:none; line-height:1; }
  .cms-status, .cms-status--changed { height:auto; padding:0; background:none; font-size:12px; line-height:15px; }
  .cms-top { min-height:52px; }
}
@media (pointer: coarse) {
  .cms-app { --c-tap:44px; }
  /* small to look at, large to touch */
  :is(.cms-line, .cms-notice, .cms-unpublished) .cms-link, .cms-log-what { position:relative; }
  :is(.cms-line, .cms-notice, .cms-unpublished) .cms-link::after, button.cms-log-what::after { content:""; position:absolute; inset:-13px -5px; }
  :is(.cms-line, .cms-notice) .cms-link { margin:0 4px; }
  .cms-problems .cms-link { min-height:var(--c-tap); text-align:left; }
  .cms-tag { height:26px; }
  .cms-tag span { width:64px; height:20px; }
}
@media (max-width: 719px) {
  .cms-roomy { display:none; }
  .cms-top { gap:6px; padding:6px 10px; }
  .cms-top .cms-btn-group > .cms-btn { border-radius:7px; } /* (Undo is alone there) */
  .cms-avatar { border-radius:7px; background:none; color:var(--c-ink); }
  .cms-avatar:hover { background:var(--c-hover); }
}

/* ---- what opens from the bar */
.cms-backdrop { position:absolute; top:100%; left:0; right:0; height:100vh; }
.cms-drop { position:absolute; top:calc(100% + 5px); z-index:1; overflow:hidden auto; max-height:calc(100vh - 80px); border:1px solid var(--c-line); border-radius:10px; background:var(--c-card); box-shadow:0 12px 40px rgba(0,0,0,.18); }
.cms-pages { left:12px; width:400px; max-width:calc(100vw - 24px); padding:12px; }
.cms-pages-head { position:sticky; top:-12px; z-index:1; display:flex; gap:8px; margin:-12px -12px 0; padding:12px 12px 8px; background:var(--c-card); }
.cms-pages-head .cms-btn { height:max(var(--c-tap), 34px); }
.cms-pages section:first-of-type { margin-top:0; }
.cms-pages h2 { margin:0 0 4px 8px; font:700 14px/1.4 Inter,system-ui,sans-serif; }
.cms-pages section { margin-top:10px; }
.cms-pages section + section { margin-top:14px; padding-top:12px; border-top:1px solid var(--c-line); }
.cms-nav-title { display:flex; align-items:center; justify-content:space-between; min-height:30px; margin-top:8px; padding-left:8px; color:var(--c-soft); font-size:13px; font-weight:600; }
.cms-nav-item { display:flex; align-items:center; gap:8px; width:100%; min-height:var(--c-tap); padding:0 8px; border:0; border-radius:7px; background:none; color:var(--c-ink); text-align:left; }
.cms-nav-item:hover { background:var(--c-hover); }
.cms-nav-item[aria-current] { background:var(--c-ok-bg); color:var(--c-accent); font-weight:600; }
.cms-nav-name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-nav-item .cms-hint { flex:none; }
.cms-nav-off { display:block; min-height:var(--c-tap); margin:8px 8px 0; color:var(--c-soft); font-size:13px; }
.cms-nav-row { display:flex; align-items:center; gap:8px; }
.cms-nav-row .cms-nav-item { flex:1; min-width:0; }
.cms-badge { flex:none; padding:1px 8px; border-radius:999px; background:#fff0c2; color:#6b5200; font-size:12px; font-weight:600; }
.cms-badge--off { background:var(--c-warn-bg); color:var(--c-warn); }
.cms-badge--ok { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-publish { position:relative; }
.cms-unpublished { top:calc(100% + 13px); right:0; width:min(340px, calc(100vw - 72px)); padding:6px 12px 12px; }
.cms-unpublished .cms-nav-title { margin:0; padding:0; }
.cms-unpublished ul { margin:0 0 12px; padding:0; list-style:none; }
.cms-unpublished li { display:flex; align-items:center; gap:8px; min-height:max(var(--c-tap), 36px); }
.cms-unpublished .cms-check { flex:1; min-width:0; margin:0; }
.cms-unpublished .cms-check span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-unpublished .cms-error { margin-bottom:10px; }
.cms-menu { right:12px; min-width:210px; padding:6px; }
.cms-menu-item { display:flex; align-items:center; gap:10px; width:100%; min-height:36px; padding:0 10px; border:0; border-radius:7px; background:none; color:var(--c-ink); text-align:left; }
.cms-menu-item:hover:not(:disabled, [aria-disabled="true"]) { background:var(--c-hover); }
.cms-menu-part:not(:empty) { margin-bottom:6px; padding-bottom:6px; border-bottom:1px solid var(--c-line); }
.cms-menu-who { padding:6px 10px 8px; color:var(--c-soft); font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
@media (pointer: coarse) { .cms-menu-item { min-height:44px; } }
/* the words begin in one line, the signs stand before them */
@media (max-width: 719px) { .cms-menu-item, .cms-menu-who { padding-left:36px; } .cms-menu-item > svg { margin-left:-26px; } }

/* ---- the page, and what lies over it */
.cms-main { position:relative; flex:1; min-height:0; display:flex; flex-direction:column; }
.cms-pad { padding:24px; }
.cms-line { flex:none; display:flex; align-items:center; justify-content:center; gap:8px; min-height:32px; padding:5px 16px; border-bottom:1px solid #ecdca0; background:#fff6d6; font-size:13px; }
.cms-stage { position:relative; flex:1; min-height:0; display:flex; justify-content:center; background:#e6e8e2; }
.cms-stage[hidden] { display:none; }
.cms-stage iframe { flex:1; width:100%; height:100%; border:0; background:#fff; }
.cms-stage--phone { padding:12px; }
.cms-stage--phone iframe { flex:none; width:390px; max-width:100%; border:1px solid var(--c-line); border-radius:10px; }
@media (max-width: 719px) {
  .cms-stage--phone { padding:0; }
  .cms-stage--phone iframe { width:100%; border:0; border-radius:0; }
  /* as on a computer: as wide as one, made as small as this screen */
  .cms-stage:not(.cms-stage--phone) { --part:tan(atan2(100vw, 1280px)); justify-content:flex-start; overflow:clip; }
  .cms-stage:not(.cms-stage--phone) iframe { flex:none; width:1280px; height:calc(100% / var(--part)); transform:scale(var(--part)); transform-origin:0 0; }
}
/* seen only when it takes longer than a moment */
.cms-wait { position:absolute; inset:0; z-index:2; display:grid; place-items:center; animation:cms-come .25s .4s backwards; background:rgba(244,245,241,.6); }
.cms-wait::after { content:""; width:28px; height:28px; border:3px solid var(--c-line); border-top-color:var(--c-accent); border-radius:50%; animation:cms-turn .9s linear infinite; }
@keyframes cms-come { from { opacity:0; } }
@keyframes cms-turn { to { transform:rotate(1turn); } }
/* what is said stands at the foot, beside a panel at the right; where panels come from below it stands above them, under the tools for the text */
.cms-problems, .cms-notice { position:absolute; top:64px; left:12px; max-width:min(480px, calc(100% - 24px)); }
@media ${WIDE} { .cms-problems, .cms-notice { top:auto; bottom:16px; left:16px; } }
.cms-problems { z-index:6; display:flex; align-items:flex-start; gap:10px; width:max-content; max-height:36%; overflow:auto; padding:10px 8px 10px 16px; border:1px solid #ecc8bf; border-radius:10px; background:var(--c-warn-bg); color:#6d2314; box-shadow:0 8px 28px rgba(0,0,0,.18); }
.cms-problems > div { display:flex; flex-direction:column; gap:6px; padding:4px 0; }
.cms-notice { z-index:5; display:flex; align-items:center; gap:8px; padding:10px 14px; border-radius:10px; background:var(--c-ink); color:#fff; box-shadow:0 8px 28px rgba(0,0,0,.25); }
.cms-notice :is(.cms-why, .cms-link) { color:#fff; }
.cms-notice .cms-why:is(:hover, :focus-visible) { border-color:#fff; background:#fff; color:var(--c-ink); }
/* the earlier versions: beside the page, which is drawn smaller (as beside its own drawer, text/beside.ts), or below it */
.cms-versions { flex:none; z-index:4; min-height:min(200px, 42%); max-height:42%; display:flex; flex-direction:column; gap:6px; padding-bottom:12px; border-top:1px solid var(--c-line); outline:0; background:var(--c-card); box-shadow:0 0 24px rgba(0,0,0,.12); }
.cms-versions-head { flex:none; display:flex; align-items:center; gap:7px; padding:8px 8px 2px 18px; }
.cms-versions-head > .cms-icon { margin-left:auto; }
.cms-versions > :is(p, .cms-hint) { margin:0 18px; }
.cms-versions ul { min-height:0; margin:0; padding:0 8px; overflow:hidden auto; overscroll-behavior:contain; list-style:none; }
.cms-version { display:flex; align-items:center; gap:8px; padding-right:8px; border-radius:8px; }
.cms-version--shown { background:var(--c-ok-bg); }
.cms-version:not(.cms-version--shown) > button.cms-version-row:hover { background:var(--c-hover); }
.cms-version[aria-busy] { opacity:.6; }
.cms-version-row { flex:1; min-width:0; min-height:max(var(--c-tap), 34px); padding:7px 10px; border:0; border-radius:8px; background:none; color:inherit; text-align:left; }
.cms-version-row > strong { margin-right:6px; white-space:nowrap; }
.cms-version-row .cms-hint { display:block; overflow:hidden; text-overflow:ellipsis; }
.cms-version > .cms-btn { flex:none; }
@media ${WIDE} {
  .cms-versions { position:absolute; inset:0 0 0 auto; width:300px; max-height:none; border-top:0; border-left:1px solid var(--c-line); }
  .cms-main:has(> .cms-versions) > :is(.cms-stage, .cms-line, .cms-foot, .cms-recovery) { margin-right:300px; }
  @supports (scale:tan(atan2(1px, 2px))) {
    .cms-main:has(> .cms-versions) > .cms-stage:not(.cms-stage--phone) { --part:tan(atan2(100vw - 300px, 100vw)); justify-content:flex-start; overflow:clip; }
    .cms-main:has(> .cms-versions) > .cms-stage:not(.cms-stage--phone) iframe { flex:none; width:100vw; height:calc(100% / var(--part)); transform:scale(var(--part)); transform-origin:0 0; }
  }
}
/* a link or a picture of a Humrahe Khair page: at the foot, so that it covers none of it */
.cms-foot { flex:none; display:flex; align-items:flex-end; gap:12px; padding:10px 14px; border-top:1px solid var(--c-line); background:var(--c-card); }
.cms-foot > .cms-field { flex:1; margin:0; }
.cms-foot .cms-pick ul { top:auto; bottom:calc(100% + 3px); }
.cms-foot > .cms-why { margin-bottom:8px; }
.cms-foot-tools { display:flex; }

/* ---- windows over the page */
.cms-overlay { position:fixed; inset:0; z-index:50; display:flex; align-items:flex-start; justify-content:center; padding:7vh 14px 14px; overflow:auto; background:rgba(20,26,23,.45); }
.cms-dialog { width:100%; max-width:480px; border-radius:12px; background:var(--c-card); box-shadow:0 20px 60px rgba(0,0,0,.25); outline:none; }
.cms-dialog--wide { max-width:820px; }
.cms-dialog-head { display:flex; align-items:center; gap:8px; padding:10px 10px 0 18px; font-size:16px; line-height:1.3; }
.cms-dialog-close { margin-left:auto; }
.cms-dialog-body { display:flex; flex-direction:column; gap:12px; padding:12px 18px 18px; }
.cms-dialog-body form { display:flex; flex-direction:column; align-items:flex-start; gap:12px; }
.cms-ask { padding-top:2px; }
.cms-ask .cms-btn, .cms-dialog form > .cms-btn { height:max(var(--c-tap), 36px); padding:0 18px; }
.cms-item { display:flex; align-items:center; gap:8px; min-height:48px; padding:6px 0; border-bottom:1px solid var(--c-line); }
.cms-item > :first-child { flex:1; min-width:0; }
.cms-item .cms-hint { display:block; overflow:hidden; text-overflow:ellipsis; }
.cms-item .cms-badge { margin-left:6px; }
.cms-item--waits { margin:0 -10px; padding:8px 10px; border:0; border-radius:8px; background:#fff6d6; }
.cms-hidden { display:flex; flex-direction:column; gap:6px; max-height:50vh; margin:0; padding-left:18px; overflow:auto; list-style:disc; overflow-wrap:anywhere; }
.cms-log { margin:0; padding:0; list-style:none; }
.cms-log li { display:grid; grid-template-columns:68px 1fr minmax(0, 30%); align-items:baseline; gap:0 12px; padding:7px 0; border-bottom:1px solid var(--c-line); }
.cms-log li > * { min-width:0; overflow-wrap:break-word; }
.cms-log time { color:var(--c-soft); font-size:13px; white-space:nowrap; }
.cms-log-what { padding:0; border:0; background:none; color:inherit; text-align:left; }
button.cms-log-what:hover b { text-decoration:underline; text-underline-offset:2px; }
.cms-log-all { margin:-6px 0 0; color:var(--c-soft); font-size:13px; }
.cms-older { flex:none; align-self:center; }
/* who did it stands below what was done */
@media (max-width: 639px) { .cms-log li { grid-template-columns:68px 1fr; } .cms-log li > .cms-hint { grid-column:2; } }
@media (pointer: coarse) { .cms-log li { padding:12px 0; } }
.cms-log .cms-log-day { display:block; padding-top:14px; font-weight:600; }
.cms-log-day:first-child { padding-top:0; }
.cms-add-person { flex-flow:row wrap !important; gap:8px 14px !important; padding-top:6px; }
.cms-add-person > :nth-child(-n + 2) { flex:1 1 180px; width:auto; }
.cms-add-person .cms-error { margin:6px 0 0; }
.cms-rights { flex:1 0 100%; display:flex; gap:14px; }
.cms-rights .cms-check { margin:0; line-height:1.2; }
.cms-add-person > .cms-btn { margin-left:auto; }
/* (the bin stands below the cross of the window) */
.cms-item > .cms-icon:last-child { margin-right:-8px; }
.cms-input--title { height:44px; font-size:18px; font-weight:600; }
/* a box only for whoever wants another one */
.cms-new-photos { display:grid; grid-template-columns:repeat(auto-fill, minmax(76px, 1fr)); gap:6px; width:100%; }
.cms-new-photos button { position:relative; height:58px; padding:0; border:0; border-radius:7px; overflow:hidden; background:var(--c-hover); }
.cms-new-photos button:first-child { grid-column:1 / -1; height:130px; }
.cms-new-photos img { display:block; width:100%; height:100%; object-fit:cover; }
.cms-new-photos svg { position:absolute; top:5px; right:5px; padding:3px; border-radius:50%; background:rgba(255,255,255,.92); color:var(--c-ink); }

.cms-pictures { display:flex; flex-direction:column; gap:12px; }
.cms-pictures > .cms-row > .cms-input { flex:1 1 160px; width:auto; min-width:0; }
.cms-media { display:grid; grid-template-columns:repeat(auto-fill, minmax(116px, 1fr)); grid-auto-rows:92px; gap:8px; height:min(58vh, 560px, 100vh - 215px); margin:0 -4px; padding:4px; overflow-y:auto; overscroll-behavior:contain; }
.cms-media > button { position:relative; padding:0; border:0; border-radius:7px; overflow:hidden; background:var(--c-hover); }
.cms-media > button:hover { box-shadow:0 0 0 2px var(--c-accent); }
.cms-media > button[aria-pressed="true"] { box-shadow:0 0 0 3px var(--c-accent); }
.cms-media img { display:block; width:100%; height:100%; object-fit:cover; }
.cms-media b { position:absolute; top:6px; right:6px; min-width:22px; height:22px; padding:0 6px; border-radius:999px; background:var(--c-accent); color:#fff; font-size:13px; line-height:22px; }
.cms-media > .cms-hint { grid-column:1 / -1; }
.cms-dialog-foot { justify-content:flex-end; }

/* ---- signing in: the website's own face. Its open door stands on the ground at the right, and its light falls towards the words */
.cms-gate { flex:1; min-height:0; overflow:auto; }
.cms-face { --high:min(74vh, 50vw); position:relative; isolation:isolate; display:grid; align-items:center; min-height:100%; padding:32px clamp(24px, 9vw, 170px) 14vh; overflow:hidden; background:var(--color-background); }
.cms-face-door { --door:var(--large); position:absolute; z-index:-1; inset:auto 0 0; height:var(--high); }
.cms-face-door::before { content:""; position:absolute; inset:0; background:linear-gradient(100deg, #8a6a16, #d3b264 22%, #b08a34 45%, #c9a64f 63%, #8a6a16 82%, #b08a34); -webkit-mask:var(--door) right bottom / auto 100% no-repeat; mask:var(--door) right bottom / auto 100% no-repeat; }
.cms-face-words { display:flex; flex-direction:column; align-items:flex-start; gap:16px; max-width:420px; }
.cms-face-name { font:600 clamp(2.7rem, 2rem + 2.2vw, 4rem)/1 var(--font-display); letter-spacing:.005em; color:var(--color-foreground); }
.cms-face h1 { display:flex; align-items:center; gap:9px; margin:0; color:var(--c-ink); font:600 17px/1.35 Inter,system-ui,sans-serif; }
.cms-face .cms-hint, .cms-face-words > p:not([class]) { display:flex; align-items:center; gap:7px; }
.cms-face .cms-btn--quiet { margin-left:-12px; }
/* the same over the page, for signing in again */
.cms-overlay--face { padding:0; }
.cms-dialog--face { align-self:stretch; max-width:none; border-radius:0; }
.cms-dialog--face .cms-dialog-head { padding:0; font-size:17px; }
.cms-dialog--face .cms-dialog-body { padding:0; }
.cms-dialog--face form { flex-flow:row wrap; align-items:center; gap:8px; }
.cms-dialog--face .cms-dialog-close { position:absolute; top:16px; right:16px; }
/* higher than wide: the words above it, over the whole width */
@media (max-aspect-ratio: 1/1) {
  .cms-face { --high:min(40vh, 74vw); padding-bottom:calc(var(--high) + 16px); }
  .cms-face-door { --door:var(--small); }
}

/* ---- a page that cannot be shown */
.cms-recovery { flex:1; display:flex; align-items:center; justify-content:center; padding:20px; overflow:auto; }
.cms-recovery-card { display:flex; flex-direction:column; align-items:flex-start; gap:14px; width:100%; max-width:560px; margin:auto; padding:30px; border:1px solid var(--c-line); border-radius:14px; background:var(--c-card); }
.cms-recovery h1 { display:flex; align-items:center; gap:9px; margin:0; color:var(--c-ink); font:600 22px/1.25 Inter,system-ui,sans-serif; }
.cms-recovery .cms-hint, .cms-recovery-card > p { display:flex; align-items:center; gap:7px; }
.cms-code { width:190px; height:44px; text-align:center; letter-spacing:.3em; font:600 24px/1 ui-monospace,Consolas,monospace; }
.cms-steps { display:flex; flex-direction:column; gap:16px; margin:0; padding-left:20px; }
.cms-steps li { padding-left:4px; list-style:decimal; }
.cms-steps img { display:block; width:180px; height:180px; margin:10px 0; border:1px solid var(--c-line); border-radius:8px; }
.cms-scan { display:block; width:max-content; }
.cms-key { display:flex; align-items:center; gap:6px; margin:0; }
.cms-steps code { padding:5px 8px; border-radius:6px; background:var(--c-hover); font:600 13px/1.5 ui-monospace,Consolas,monospace; word-break:break-all; user-select:all; }
.cms-steps form { margin-top:10px; }
`;

/** In the window with the page, on top of the website's own styles: what can be clicked, and the tools that lie over it */
export const frameCss = `
:root.cms-frame { ${COLOURS} scroll-behavior:auto; }
@media (pointer: coarse) { :root.cms-frame { --c-tap:44px; } }
${shared}
/* everything shows at once in the editor; nothing waits to scroll into view */
html.cms-frame .reveal { opacity:1 !important; transform:none !important; }
html.cms-frame [data-cms-f] { cursor:text; }
html.cms-frame [data-cms-img] { cursor:pointer; }
html.cms-frame [data-cms-f]:hover:not(:has(.cms-typing)) { outline:2px dashed rgba(216,155,43,.95); outline-offset:3px; }
html.cms-frame [data-cms-img]:hover { outline:3px dashed rgba(216,155,43,.95); outline-offset:-3px; }
html.cms-frame [data-cms-sel] { outline:3px solid #d89b2b !important; outline-offset:3px; }
html.cms-frame :is([data-cms-img], .site-header a)[data-cms-sel] { outline-offset:-3px; }
/* a list of the menu stays open while something in it is being edited, and no other one opens */
html.cms-frame nav li[data-cms-open] > .submenu { display:block !important; }
html.cms-frame nav:has([data-cms-open]) li:not([data-cms-open]) > .submenu { display:none !important; }
@media (max-width: 959.98px) { html.cms-frame nav li[data-cms-open] > .subsubmenu { display:block !important; } }
${textCss}
`;
