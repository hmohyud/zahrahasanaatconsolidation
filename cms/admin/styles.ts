/** The editor's own look. Every rule is scoped under .cms-app so it cannot leak into the site's styles (or the other way round). */
export const css = `
.cms-app { --c-ink:#1c2420; --c-soft:#5d6a63; --c-line:#d9ddd6; --c-bg:#f4f5f1; --c-card:#fff; --c-accent:#1f5c4a; --c-accent-ink:#fff; --c-warn:#a4341f; --c-warn-bg:#fbeeea; --c-ok-bg:#e9f3ee;
  position:fixed; inset:0; display:flex; flex-direction:column; background:var(--c-bg); color:var(--c-ink); font:14px/1.45 Inter,system-ui,sans-serif; z-index:1; overflow:hidden; }
.cms-app *, .cms-app *::before, .cms-app *::after { box-sizing:border-box; }
/* the editor's own headings and paragraphs; never the page being edited */
.cms-gate h1, .cms-welcome h1 { font:600 22px/1.25 Inter,system-ui,sans-serif; margin:0 0 10px; color:var(--c-ink); }
.cms-gate p, .cms-welcome p, .cms-dialog p, .cms-actions p, .cms-hek-panel p, .cms-nav p, .cms-settings p { margin:0 0 10px; }
.cms-app button { font:inherit; cursor:pointer; }
.cms-app button:disabled { cursor:default; opacity:.5; }

.cms-btn { border:1px solid var(--c-line); background:var(--c-card); color:var(--c-ink); padding:7px 12px; border-radius:6px; white-space:nowrap; }
.cms-btn:hover:not(:disabled) { border-color:#aab3ab; }
.cms-btn.is-active { background:var(--c-ink); color:#fff; border-color:var(--c-ink); }
.cms-btn--primary { background:var(--c-accent); border-color:var(--c-accent); color:var(--c-accent-ink); font-weight:600; }
.cms-btn--primary:hover:not(:disabled) { background:#174537; border-color:#174537; }
.cms-btn--quiet { background:transparent; border-color:transparent; color:var(--c-soft); }
.cms-btn--quiet:hover:not(:disabled) { background:#e9ebe5; border-color:transparent; }
.cms-btn--danger { color:var(--c-warn); }
.cms-btn--small { padding:4px 9px; font-size:13px; }
.cms-btn--big { padding:12px 20px; font-size:16px; }
.cms-icon { border:0; background:transparent; color:var(--c-soft); width:28px; height:28px; border-radius:5px; font-size:15px; }
.cms-icon:hover:not(:disabled) { background:#e9ebe5; color:var(--c-ink); }
.cms-link { border:0; background:none; padding:0; color:inherit; text-decoration:underline; }
.cms-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.cms-spacer { flex:1; }
.cms-hint { color:var(--c-soft); font-size:13px; }
.cms-error { color:var(--c-warn); font-size:13px; display:block; margin-top:4px; }
.cms-pad { padding:24px; }
.cms-caret { display:inline-block; width:14px; color:var(--c-soft); }

.cms-top { position:relative; display:flex; align-items:center; gap:8px; padding:8px 12px; min-height:52px; background:var(--c-card); border-bottom:1px solid var(--c-line); flex:none; }
.cms-top--hidden { display:none; }
/* the folded bar: a thin strip above the page (so it covers none of it), with a small tab in the middle */
.cms-tag { flex:none; display:flex; align-items:center; justify-content:center; width:100%; height:17px; padding:0; border:0; border-bottom:1px solid var(--c-line); background:var(--c-card); color:var(--c-soft); line-height:0; }
.cms-tag-handle { display:inline-flex; align-items:center; justify-content:center; width:44px; height:13px; border-radius:999px; background:#eef0ea; }
.cms-tag-handle svg { width:14px; height:14px; }
.cms-tag:hover .cms-tag-handle, .cms-tag:focus-visible .cms-tag-handle { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-loc { display:inline-flex; align-items:center; gap:6px; min-width:0; max-width:min(34vw, 420px); }
.cms-caret { color:var(--c-soft); font-size:11px; flex:none; }
.cms-top-tools { display:flex; align-items:center; gap:8px; flex:1 1 auto; min-width:0; }
.cms-top-tools .cms-status { margin-left:2px; white-space:nowrap; }
.cms-fill { flex:1 1 auto; }
.cms-btn--icon { display:inline-flex; align-items:center; justify-content:center; padding:5px 8px; line-height:0; }
.cms-btn--icon svg { width:16px; height:16px; }
.cms-actions.cms-bar { display:flex; align-items:center; gap:8px; }
.cms-top-left { display:flex; align-items:center; gap:8px; min-width:0; flex:1 1 auto; }
.cms-top-right { display:flex; align-items:center; gap:10px; flex:none; }
.cms-where { color:var(--c-soft); font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }
.cms-where b { color:var(--c-ink); font-weight:600; }
.cms-backdrop { position:fixed; inset:0; z-index:40; }
.cms-drop { position:absolute; top:calc(100% + 4px); left:16px; z-index:50; width:400px; max-width:calc(100vw - 32px); max-height:75vh; overflow-y:auto; overflow-x:hidden; padding:12px; background:var(--c-card); border:1px solid var(--c-line); border-radius:10px; box-shadow:0 12px 40px rgba(0,0,0,.18); }
.cms-drop--right { left:auto; right:16px; }
.cms-drop-site + .cms-drop-site { margin-top:14px; padding-top:12px; border-top:1px solid var(--c-line); }
.cms-drop-title { font-weight:700; font-size:14px; margin:2px 0 4px; }
.cms-btn--wait { background:#fff4dc; border-color:#e2b65a; }
.cms-brand { font-size:14px; font-weight:700; white-space:nowrap; margin-right:6px; }
.cms-btn-group { display:inline-flex; flex:none; }
.cms-btn-group > .cms-btn { border-radius:0; margin-left:-1px; }
.cms-btn-group > .cms-btn:first-child { border-radius:7px 0 0 7px; margin-left:0; }
.cms-btn-group > .cms-btn:last-child { border-radius:0 7px 7px 0; }
.cms-btn-group > .cms-btn:only-child { border-radius:7px; }
/* every button in the bar is the same height, so their edges and middles line up */
.cms-top > .cms-btn, .cms-top > .cms-btn-group > .cms-btn, .cms-top-tools > .cms-btn, .cms-top-tools > .cms-btn-group > .cms-btn { height:30px; display:inline-flex; align-items:center; padding-top:0; padding-bottom:0; }
.cms-btn--ghost { background:transparent; border-color:transparent; color:var(--c-ink); }
.cms-btn--ghost:hover:not(:disabled) { background:#eef0ea; border-color:transparent; }
.cms-btn[aria-pressed="true"] { background:var(--c-ok-bg); color:var(--c-accent); border-color:#b9d4c7; position:relative; }
.cms-count { display:inline-block; min-width:18px; padding:0 6px; border-radius:999px; background:#c98a12; color:#fff; font-size:12px; font-weight:700; line-height:18px; text-align:center; }
.cms-avatar { width:30px; height:30px; border-radius:50%; border:0; padding:0; background:var(--c-accent); color:#fff; font-weight:700; font-size:14px; flex:none; }
.cms-avatar:hover { background:#174537; }
.cms-menu { width:auto; min-width:230px; padding:6px; }
.cms-menu-who { padding:8px 10px 10px; margin-bottom:4px; border-bottom:1px solid var(--c-line); color:var(--c-soft); font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-menu-item { display:block; width:100%; text-align:left; border:0; background:transparent; padding:8px 10px; border-radius:6px; color:var(--c-ink); }
.cms-menu-item:hover { background:#eef0ea; }
.cms-tabs { display:flex; gap:4px; }
.cms-tab { border:0; background:transparent; padding:8px 12px; border-radius:6px; color:var(--c-soft); font-weight:600; }
.cms-tab.is-active { background:var(--c-ok-bg); color:var(--c-accent); }
.cms-who { color:var(--c-soft); font-size:13px; max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-banner { background:#fff6d6; border-bottom:1px solid #ecdca0; padding:6px 16px; font-size:13px; flex:none; }

.cms-body { flex:1; display:flex; min-height:0; }
.cms-nav { width:270px; flex:none; overflow-y:auto; padding:12px; border-right:1px solid var(--c-line); background:var(--c-card); }
.cms-nav-group { margin-top:14px; }
.cms-nav-title { display:flex; align-items:center; justify-content:space-between; font-size:12px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--c-soft); margin-bottom:4px; min-height:28px; }
.cms-nav-item { display:flex; align-items:center; gap:6px; width:100%; text-align:left; border:0; background:transparent; padding:6px 8px; border-radius:6px; color:var(--c-ink); }
.cms-nav-item:hover { background:#eef0ea; }
.cms-nav-item.is-active { background:var(--c-ok-bg); color:var(--c-accent); font-weight:600; }
.cms-nav-name { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-badge { font-size:11px; font-weight:600; padding:1px 6px; border-radius:10px; background:#fff0c2; color:#6b5200; }
.cms-badge--wait { background:#dbeafe; color:#1e3a8a; }
.cms-badge--off { background:var(--c-warn-bg); color:var(--c-warn); }
.cms-main { flex:1; min-width:0; display:flex; flex-direction:column; }
.cms-welcome { max-width:520px; margin:8vh auto; padding:0 24px; }

.cms-editor { flex:1; min-height:0; display:grid; grid-template-columns:minmax(420px, 3fr) minmax(340px, 2fr); }
.cms-editor--wide { grid-template-columns:1fr; }
.cms-form { min-width:0; display:flex; flex-direction:column; min-height:0; }
.cms-actions { padding:10px 16px; border-bottom:1px solid var(--c-line); background:var(--c-card); flex:none; }
.cms-bar { display:flex; align-items:center; gap:8px 14px; flex-wrap:wrap; }
.cms-bar-title { display:flex; align-items:center; gap:8px; min-width:0; flex:1 1 240px; }
.cms-bar-title strong { font-size:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }
.cms-bar-title .cms-status, .cms-bar-title .cms-status-detail { white-space:nowrap; flex:none; }
.cms-bar-tools { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.cms-bar-send { display:flex; align-items:center; gap:8px; margin-left:auto; flex:none; }
.cms-bar-review { margin-top:10px; }
.cms-sep { width:1px; height:20px; background:var(--c-line); margin:0 2px; flex:none; }
.cms-help { margin:8px 0 0; font-size:13px; color:var(--c-soft); }
.cms-help .cms-link { color:var(--c-accent); }
/* a narrow window: the page's name is in the page bar already, so the top bar keeps only its buttons */
@media (max-width: 760px) {
  .cms-sep { display:none; }
  .cms-top { padding:8px 10px; }
  .cms-actions { padding:8px 10px; }
}
.cms-actions-title { display:flex; align-items:baseline; gap:12px; margin-bottom:8px; flex-wrap:wrap; }
.cms-actions-title strong { font-size:16px; }
.cms-status { color:var(--c-soft); font-size:13px; padding:2px 8px; border-radius:999px; background:#eef0ea; }
.cms-status--changed { color:#7a4b00; background:#fff4dc; }
.cms-status-detail { color:var(--c-soft); font-size:12px; }
.cms-notice { background:var(--c-ok-bg); border-radius:6px; padding:8px 10px; margin:10px 0 0; }
.cms-problems { background:var(--c-warn-bg); color:#6d2314; border-radius:6px; padding:10px 12px; margin-top:10px; max-height:30vh; overflow:auto; }
.cms-problems ul { margin:6px 0 0; padding-left:18px; }
.cms-problems li { margin:2px 0; list-style:disc; }
.cms-fields { flex:1; overflow-y:auto; padding:16px 20px 60px; }
.cms-editor--wide .cms-fields { padding-left:max(20px, calc(50% - 430px)); padding-right:max(20px, calc(50% - 430px)); }
.cms-side { border-left:1px solid var(--c-line); display:flex; flex-direction:column; min-height:0; min-width:0; background:#e6e8e2; }
.cms-preview { flex:1; display:flex; flex-direction:column; min-height:0; }
.cms-preview-bar { display:flex; align-items:center; gap:6px; padding:8px 12px; font-size:12px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--c-soft); }
.cms-preview-bar span { flex:1; }
.cms-preview-note { margin:0; padding:8px 12px; background:#fff6d6; font-size:13px; }
.cms-preview-stage { flex:1; min-height:0; padding:0 12px 12px; display:flex; justify-content:center; }
.cms-preview-stage iframe { width:100%; height:100%; border:1px solid var(--c-line); border-radius:8px; background:#fff; }
.cms-preview-stage--phone iframe { width:390px; max-width:100%; }

.cms-field { margin-bottom:14px; }
.cms-label { display:block; font-weight:600; margin-bottom:4px; }
.cms-required { font-weight:400; color:var(--c-soft); }
.cms-input { width:100%; border:1px solid var(--c-line); border-radius:6px; padding:8px 10px; font:inherit; background:#fff; color:var(--c-ink); }
.cms-input:focus { outline:2px solid #9cc5b6; outline-offset:0; border-color:var(--c-accent); }
.cms-input--bad { border-color:var(--c-warn); }
.cms-input--short { width:140px; }
.cms-input--inline { width:auto; flex:1; min-width:160px; }
textarea.cms-input { resize:vertical; }
.cms-check { display:flex; align-items:center; gap:6px; margin-bottom:10px; }
.cms-chips { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.cms-chip { display:inline-flex; align-items:center; gap:4px; background:#e9ebe5; border-radius:14px; padding:3px 4px 3px 10px; }
.cms-chip button { border:0; background:none; color:var(--c-soft); font-size:15px; line-height:1; padding:0 4px; }
.cms-group, .cms-list-item { border:1px solid var(--c-line); border-radius:8px; background:var(--c-card); margin-bottom:8px; }
.cms-group-head, .cms-list-toggle { display:flex; align-items:center; gap:4px; width:100%; text-align:left; border:0; background:transparent; padding:10px 12px; font-weight:600; color:var(--c-ink); }
.cms-list-head { display:flex; align-items:center; padding-right:6px; }
.cms-list-toggle { flex:1; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-group-body, .cms-list-body { padding:12px; border-top:1px solid var(--c-line); }
.cms-image-field { display:flex; align-items:center; gap:12px; }
.cms-image-field img, .cms-image-empty { width:132px; height:88px; object-fit:cover; border-radius:6px; border:1px solid var(--c-line); background:#eef0ea; }
.cms-image-empty { display:flex; align-items:center; justify-content:center; color:var(--c-soft); font-size:12px; }

.cms-overlay { position:fixed; inset:0; background:rgba(20,26,23,.45); display:flex; align-items:flex-start; justify-content:center; padding:6vh 16px; z-index:50; overflow:auto; }
.cms-dialog { background:var(--c-card); border-radius:10px; width:100%; max-width:520px; box-shadow:0 20px 60px rgba(0,0,0,.25); }
.cms-dialog--wide { max-width:860px; }
.cms-dialog-head { display:flex; align-items:center; justify-content:space-between; padding:10px 10px 10px 16px; border-bottom:1px solid var(--c-line); }
.cms-dialog-body { padding:16px; display:flex; flex-direction:column; gap:12px; }
.cms-history-row { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid var(--c-line); }
.cms-drop { display:flex; align-items:center; gap:12px; flex-wrap:wrap; border:2px dashed var(--c-line); border-radius:8px; padding:14px; }
.cms-media-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(120px, 1fr)); gap:8px; max-height:50vh; overflow-y:auto; }
.cms-media-item { border:1px solid var(--c-line); border-radius:6px; background:#fff; padding:4px; display:flex; flex-direction:column; gap:4px; text-align:left; }
.cms-media-item:hover { border-color:var(--c-accent); }
.cms-media-item img { width:100%; height:84px; object-fit:cover; border-radius:4px; background:#eef0ea; }
.cms-media-item span { font-size:11px; color:var(--c-soft); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

.cms-rich { border:1px solid var(--c-line); border-radius:8px; background:#fff; }
.cms-rich--loading { padding:16px; color:var(--c-soft); }
.cms-toolbar { position:sticky; top:-16px; z-index:5; display:flex; flex-wrap:wrap; gap:2px; align-items:center; padding:6px; border-bottom:1px solid var(--c-line); background:#fafaf7; border-radius:8px 8px 0 0; }
.cms-toolbar-row { display:flex; flex-wrap:wrap; gap:2px; align-items:center; width:100%; padding-top:4px; }
.cms-tool { border:1px solid transparent; background:transparent; color:var(--c-ink); padding:5px 9px; border-radius:5px; font-size:13px; min-width:30px; }
.cms-tool:hover:not(:disabled) { background:#e9ebe5; }
.cms-tool.is-active { background:var(--c-ink); color:#fff; }
.cms-tool--select { border-color:var(--c-line); background:#fff; }
.cms-tool-sep { width:1px; height:20px; background:var(--c-line); margin:0 4px; }
.cms-rich .cms-rich-content { padding:16px 20px; min-height:220px; outline:none; max-width:none; }
.cms-rich .cms-rich-content > *:first-child { margin-top:0; }
.cms-rich .cms-rich-content p.is-editor-empty:first-child::before { content:attr(data-placeholder); color:var(--c-soft); float:left; height:0; pointer-events:none; }
.cms-rich .ProseMirror-selectednode { outline:2px solid #9cc5b6; }
.cms-rich table { border-collapse:collapse; width:100%; }
.cms-rich td, .cms-rich th { border:1px solid var(--c-line); padding:6px 8px; vertical-align:top; }
.cms-rich .selectedCell { background:#e9f3ee; }
.cms-block { border:1px solid #c9d2cb; border-radius:8px; margin:14px 0; background:#fbfcfa; font:14px/1.45 Inter,system-ui,sans-serif; }
.cms-block-bar { display:flex; align-items:center; gap:6px; padding:5px 6px 5px 10px; background:#eef1ec; border-radius:8px 8px 0 0; user-select:none; }
.cms-block-name { font-size:12px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--c-accent); white-space:nowrap; }
.cms-block-summary { flex:1; color:var(--c-soft); font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-block-form { padding:12px; border-bottom:1px solid var(--c-line); background:#fff; }
.cms-block-content { display:flex; gap:14px; padding:12px; align-items:flex-start; }
.cms-block-media { width:150px; flex:none; }
.cms-block-media img { width:100%; border-radius:6px; display:block; }
.cms-block-media span { display:flex; height:90px; align-items:center; justify-content:center; background:#eef0ea; border-radius:6px; color:var(--c-soft); font-size:12px; }
.cms-block-text { flex:1; min-width:0; font-family:inherit; }
.cms-block-text > div { outline:none; }
.cms-block-thumbs { display:flex; flex-wrap:wrap; gap:6px; padding:10px; }
.cms-block-thumbs img { width:84px; height:58px; object-fit:cover; border-radius:4px; }
.cms-img { display:inline-block; position:relative; max-width:100%; }
.cms-img > img { max-width:100%; max-height:320px; cursor:pointer; border-radius:4px; }
.cms-img-panel { display:flex; flex-direction:column; gap:6px; padding:8px; border:1px solid var(--c-line); border-radius:6px; background:#fff; margin-top:4px; min-width:280px; font:14px/1.45 Inter,system-ui,sans-serif; }

.cms-review { background:#eef4ff; border:1px solid #c7d7f5; border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:8px; }
.cms-review p { margin:0; }
/* the pictures a waiting change would add to the website, so that whoever approves it has seen each one */
.cms-shots { display:flex; flex-direction:column; gap:6px; }
.cms-shots img { height:120px; max-width:260px; object-fit:contain; border:1px solid var(--c-line); border-radius:6px; background:#fff; }
.cms-actions .cms-recover-hint { margin:10px 0; }
.cms-row--tools { margin-top:8px; }
.cms-fields--locked { opacity:.75; }
.cms-fields--locked * { pointer-events:none; }
.cms-flash { animation:cms-flash 1.4s ease-out; }
@keyframes cms-flash { 0% { box-shadow:0 0 0 3px #d89b2b; background:#fff6d6; } 100% { box-shadow:0 0 0 3px transparent; background:transparent; } }
.cms-diff { margin:4px 0 12px; border:1px solid var(--c-line); border-radius:6px; background:#fbfcfa; max-height:46vh; overflow:auto; font-size:13px; }
.cms-diff-line { display:flex; gap:6px; padding:2px 10px; white-space:pre-wrap; word-break:break-word; }
.cms-diff-mark { width:12px; flex:none; font-weight:700; }
.cms-diff-line--add { background:#e3f4e9; color:#14532d; }
.cms-diff-line--del { background:#fbe9e5; color:#7c2d12; text-decoration:line-through; text-decoration-color:rgba(124,45,18,.4); }
.cms-diff-line--gap { color:var(--c-soft); background:#f1f3ee; }
.cms-table { width:100%; border-collapse:collapse; font-size:13px; }
.cms-table th, .cms-table td { text-align:left; padding:6px 8px; border-bottom:1px solid var(--c-line); vertical-align:top; }
.cms-table th { font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:var(--c-soft); position:sticky; top:0; background:var(--c-card); }
.cms-scroll { max-height:60vh; overflow:auto; }
.cms-code { font:600 26px/1 ui-monospace,Consolas,monospace; letter-spacing:.3em; text-align:center; width:210px; padding:12px; }
.cms-qr { display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
.cms-qr img { width:180px; height:180px; border:1px solid var(--c-line); border-radius:8px; background:#fff; }
.cms-key { font:600 14px/1.4 ui-monospace,Consolas,monospace; background:#eef0ea; border-radius:6px; padding:6px 8px; word-break:break-all; user-select:all; }
.cms-steps { margin:0; padding-left:20px; }
.cms-steps li { list-style:decimal; margin:6px 0; }
.cms-fields.cms-fields--page, .cms-editor--wide .cms-fields.cms-fields--page { padding:0; background:var(--color-background, #fff); }
.cms-page { min-height:100%; }
.cms-page .page-hero { margin:0; }
.cms-inline { display:block; width:100%; margin:0; padding:2px 4px; border:1px dashed transparent; border-radius:4px; background:transparent; color:inherit; font:inherit; letter-spacing:inherit; text-transform:inherit; text-align:inherit; line-height:inherit; resize:none; overflow:hidden; outline:none; }
.cms-inline::placeholder { color:inherit; opacity:.55; }
.cms-inline:hover { border-color:rgba(255,255,255,.45); }
.cms-inline:focus { border-color:rgba(255,255,255,.9); background:rgba(255,255,255,.08); }
.cms-hero-photo { margin-top:14px; border:1px solid rgba(255,255,255,.55); background:rgba(0,0,0,.25); color:#fff; padding:5px 12px; border-radius:16px; font:13px/1.3 Inter,system-ui,sans-serif; }
.cms-hero-photo:hover { background:rgba(0,0,0,.45); }
.cms-add-inline { display:inline-block; margin:14px 0; border:1px dashed #9cc5b6; background:transparent; color:var(--c-accent); padding:6px 12px; border-radius:6px; font:13px/1.3 Inter,system-ui,sans-serif; }
.cms-add-inline:hover { background:var(--c-ok-bg); }
.cms-rich--page { border:0; border-radius:0; background:transparent; }
.cms-rich--page .cms-toolbar { top:0; border:1px solid var(--c-line); border-radius:8px; margin-bottom:18px; box-shadow:0 4px 14px rgba(0,0,0,.08); }
.cms-rich--page .cms-rich-content { padding:0; min-height:260px; }
.cms-blk { position:relative; margin:1.5rem 0; outline:1px dashed transparent; outline-offset:8px; border-radius:2px; }
.cms-blk:hover, .cms-blk:focus-within, .cms-blk.is-open { outline-color:#9cc5b6; }
.cms-blk > .cms-blk-bar { position:absolute; top:-18px; right:0; z-index:4; display:none; align-items:center; gap:4px; padding:3px 4px 3px 10px; background:#fff; border:1px solid var(--c-line); border-radius:8px; box-shadow:0 3px 10px rgba(0,0,0,.12); font:13px/1.3 Inter,system-ui,sans-serif; user-select:none; }
.cms-blk:hover > .cms-blk-bar, .cms-blk:focus-within > .cms-blk-bar, .cms-blk.is-open > .cms-blk-bar { display:flex; }
.cms-blk .cms-block-form { border:1px solid var(--c-line); border-radius:8px; margin:0 0 14px; box-shadow:0 6px 20px rgba(0,0,0,.08); font:14px/1.45 Inter,system-ui,sans-serif; display:flex; flex-direction:column; gap:4px; }
.cms-blk .media-row, .cms-blk .highlight-card, .cms-blk .btn-row, .cms-blk .contact-card { margin-top:0; margin-bottom:0; }
.cms-blk .media-row-media img, .cms-blk .img-gallery, .cms-blk .btn-row, .cms-blk .contact-card, .cms-strip { cursor:pointer; }
.cms-placeholder { display:flex; align-items:center; justify-content:center; width:100%; min-height:110px; padding:16px; border:2px dashed #b9c4bb; border-radius:8px; background:#f4f6f1; color:var(--c-soft); font:14px/1.4 Inter,system-ui,sans-serif; text-align:center; }
.cms-placeholder:hover { border-color:var(--c-accent); color:var(--c-accent); }
.cms-strip { display:flex; gap:10px; overflow-x:auto; padding-bottom:6px; }
.cms-strip figure { flex:none; width:240px; margin:0; }
.cms-strip img { width:240px; height:160px; object-fit:cover; border-radius:4px; display:block; }
.cms-strip figcaption { font:13px/1.35 Inter,system-ui,sans-serif; color:var(--c-soft); margin-top:4px; }
.cms-side--settings { background:var(--c-card); }
.cms-settings { flex:1; overflow-y:auto; padding:12px 16px 40px; }
.cms-stage { position:relative; flex:1; min-height:0; display:flex; justify-content:center; background:#e6e8e2; }
.cms-stage iframe { flex:1; width:100%; height:100%; border:0; background:#fff; }
.cms-stage--phone { padding:12px; }
.cms-stage--phone iframe { flex:none; width:390px; max-width:100%; border:1px solid var(--c-line); border-radius:10px; }
.cms-stage-wait { position:absolute; top:40%; left:0; right:0; text-align:center; color:var(--c-soft); margin:0; pointer-events:none; }
.cms-select { border:1px solid var(--c-line); border-radius:6px; padding:4px 8px; font:inherit; font-size:13px; background:#fff; color:var(--c-ink); }
.cms-gate { flex:1; display:flex; align-items:center; justify-content:center; padding:24px; }
.cms-gate-card { background:var(--c-card); border:1px solid var(--c-line); border-radius:12px; padding:32px; max-width:440px; width:100%; display:flex; flex-direction:column; gap:10px; align-items:flex-start; }

.cms-hek { flex:1; min-height:0; display:flex; flex-direction:column; }
.cms-hek-stage { flex:1; min-height:0; display:flex; background:#e6e8e2; }
.cms-hek-stage iframe { flex:1; border:0; background:#fff; min-width:0; }
.cms-hek-stage--phone iframe { flex:none; width:390px; max-width:100%; margin:12px auto; border:1px solid var(--c-line); border-radius:10px; }
/* a narrow window: the page tools go to a second row under where you are */
@media (max-width: 900px) {
  .cms-top { flex-wrap:wrap; }
  .cms-loc { max-width:none; flex:1 1 0; }
  .cms-top-tools { order:5; flex-basis:100%; flex-wrap:wrap; }
}
.cms-hek-panel { width:320px; flex:none; overflow-y:auto; padding:14px; background:var(--c-card); border-left:1px solid var(--c-line); }

@media (max-width: 1100px) {
  .cms-editor { grid-template-columns:1fr; }
  .cms-side { display:none; }
  .cms-nav { width:220px; }
}
`;

/**
 * Styles inside the page frame, on top of the website's own: the outlines that
 * show what can be clicked, and the small editor that opens where you click.
 * The colour names are set on the page itself, since there is no .cms-app there.
 */
export const frameCss = `
:root.cms-frame { --c-ink:#1c2420; --c-soft:#5d6a63; --c-line:#d9ddd6; --c-bg:#f4f5f1; --c-card:#fff; --c-accent:#1f5c4a; --c-accent-ink:#fff; --c-warn:#a4341f; --c-warn-bg:#fbeeea; --c-ok-bg:#e9f3ee; scroll-behavior:auto; }
${css}
/* everything shows at once in the editor; nothing waits to scroll into view */
html.cms-frame .reveal { opacity:1 !important; transform:none !important; }
html.cms-frame [data-cms-f], html.cms-frame [data-cms-img] { cursor:pointer; }
html.cms-frame [data-cms-f]:hover { outline:2px dashed rgba(216,155,43,.95); outline-offset:3px; }
html.cms-frame [data-cms-img]:hover { outline:3px dashed rgba(216,155,43,.95); outline-offset:-3px; }
html.cms-frame [data-cms-sel] { outline:3px solid #d89b2b !important; outline-offset:3px; }
html.cms-frame [data-cms-img][data-cms-sel] { outline-offset:-3px; }
/* a menu stays open while something in it is being edited */
html.cms-frame nav li[data-cms-open] > .submenu, html.cms-frame nav li[data-cms-open] > .subsubmenu { display:block !important; }
html.cms-frame .cms-rich--page .cms-toolbar { top:var(--cms-top, 0px); z-index:900; }
html.cms-frame .cms-rich--page { margin:0; }
.cms-pop { z-index:2147483000; width:360px; max-width:calc(100vw - 16px); max-height:72vh; overflow:auto; background:#fff; color:var(--c-ink); border:1px solid var(--c-line); border-radius:10px; box-shadow:0 12px 40px rgba(0,0,0,.25); font:14px/1.45 Inter,system-ui,sans-serif; text-align:left; text-transform:none; letter-spacing:normal; }
.cms-pop *, .cms-pop *::before, .cms-pop *::after { box-sizing:border-box; }
.cms-pop-head { position:sticky; top:0; z-index:1; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px 8px 12px; background:#fff; border-bottom:1px solid var(--c-line); font-size:12px; color:var(--c-soft); }
.cms-pop-head span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cms-pop-body { padding:12px; display:flex; flex-direction:column; gap:4px; }
.cms-pop-body .cms-field { margin-bottom:10px; }
.cms-pop-foot { padding:8px 12px; border-top:1px solid var(--c-line); display:flex; flex-direction:column; gap:6px; background:#fafaf7; border-radius:0 0 10px 10px; }
/* a cog on each menu item, shown while the pointer is on it: it opens the item for editing (the item itself goes to its page) */
html.cms-frame #mainNav li { position:relative; }
html.cms-frame .cms-gear { position:absolute; top:-6px; right:-8px; z-index:20; width:22px; height:22px; padding:0; border-radius:50%; border:1px solid var(--c-line); background:#fff; color:var(--c-ink); display:none; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(0,0,0,.22); cursor:pointer; }
html.cms-frame .cms-gear svg { width:13px; height:13px; }
html.cms-frame #mainNav li:hover > .cms-gear, html.cms-frame .cms-gear:focus-visible { display:flex; }
html.cms-frame .cms-gear:hover { background:var(--c-ok-bg); color:var(--c-accent); }
`;
