/**
 * Makes the editor's working copy of the Humrahe Khair pages.
 *
 *   node cms/hek/export.mjs <humrahekhair folder> <output folder>
 *
 * The copy has each editable piece labelled and the small editing script
 * added. The real pages are only read, never changed.
 *
 * No other site's code runs in the copy. Every <script> that is not one of
 * the site's own files is taken out (the analytics tags, so editing is never
 * counted as a visit, and the contribution pop-up), so nothing from elsewhere
 * can see what an editor is working on or speak for the page. The page's own
 * code is kept, because menus, sliders and fold-out answers must still open
 * for their text to be reached, but it is moved out of the page into files
 * beside it, and each onclick="..." becomes an ordinary handler in such a
 * file. The copy itself therefore holds no script text at all, and the address
 * it is served from can be told to run its own script files and nothing else.
 *
 * For each page a list of its pieces (what each one says today) and the
 * page's fingerprint are written too (<page id>.json), so the editor can say
 * what a change is attached to, and changes are only ever applied to the copy
 * of the page they were made on. The same fingerprint is put on the editing
 * script's tag in the copy, so the page frame can say which copy it shows.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { parse } from 'parse5';
import { pictureList, saidOf } from '../shared/pictures.mjs';
import { HEK_PAGES, annotate, outputProblem, pageIndex, realFolder, splice, within } from './core.mjs';

const [hekArg, outArg] = process.argv.slice(2);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!hekArg || !outArg) stop('usage: node cms/hek/export.mjs <humrahekhair folder> <output folder>');
if (!fs.existsSync(hekArg) || !fs.statSync(hekArg).isDirectory()) stop(`The Humrahe Khair folder was not found: ${hekArg}`);
const hekDir = realFolder(hekArg);
const outDir = realFolder(outArg);
// the output folder is emptied first, so it must be a folder of its own
const unsafe = outputProblem(hekDir, outDir, 'index.json');
if (unsafe) stop(`Nothing was written or deleted. The output folder ${outDir} ${unsafe}.`);

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(outDir, 'site');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
// written first (and again at the end): it is how a later run knows this folder as its own, even if this one stops half-way
fs.writeFileSync(path.join(outDir, 'index.json'), '[]');

// the addresses the editor may be opened at; the editing script talks to no one else
const port = process.env.PORT || '3100';
const origins = process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN
  ? [process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN.replace(/[/]$/, '')]
  : [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
for (const o of origins) if (!/^https?:[/][/][a-z0-9.-]+(:[0-9]{1,5})?$/i.test(o)) stop(`The editor's address is not a plain web address: ${o}`);

const LF = String.fromCharCode(10);
const HTML = 'http://www.w3.org/1999/xhtml';
// what a browser runs as a script: no type, a JavaScript type, or a module
const RUNS = /^(|module|(text|application)[/](x-)?(java|ecma)script|text[/](jscript|livescript|javascript1[.][0-5]))$/;
// data a browser never runs (for search engines, or read by the page's own code)
const DATA = /^application[/](ld[+])?json$/;
const ANALYTICS = /googletagmanager|gtag[(]|google-analytics/i;
const FOLDER = 'cms-scripts';

/** The file in the site's own folder that a script address points at, or null when it is somewhere else. */
function ownFile(src) {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src) || src.startsWith('/')) return null;
  let name = src.split(/[?#]/)[0];
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  const parts = name.split('/').filter((p) => p !== '' && p !== '.');
  if (!/[.]m?js$/i.test(name) || parts.some((p) => p.startsWith('.') || p.includes(String.fromCharCode(92)))) return null;
  const file = path.join(hekDir, ...parts);
  return within(file, hekDir) && fs.existsSync(file) && fs.statSync(file).isFile() ? parts.join('/') : null;
}

/**
 * One pass over a page: which scripts go, which stay, and what replaces them.
 * With `move` the page's own script text is moved into files; without it
 * (a second look, for anything a first pass uncovered) it is only removed.
 */
function scriptPass(html, stem, move, found) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const edits = [];
  let left = 0; // script text still in the page: what a second look is for
  let bodyEnd = html.length;
  (function walk(node) {
    for (const el of node.childNodes || []) {
      if (typeof el.tagName !== 'string') continue;
      const loc = el.sourceCodeLocation;
      if (el.tagName === 'body' && loc && loc.endTag) bodyEnd = loc.endTag.startOffset;
      const attr = (name) => {
        const a = (el.attrs || []).find((x) => x.name === name);
        return a ? a.value : null;
      };
      if (el.tagName === 'script' && loc) {
        const type = (attr('type') || '').trim().toLowerCase();
        const src = attr('src');
        const code = (el.childNodes || []).map((c) => c.value || '').join('');
        const ours = el.namespaceURI === HTML && src !== null && (ownFile(src) || found.made.has(src));
        if (ours) {
          if (!found.made.has(src)) found.copy.add(ownFile(src)); // one of the site's own files: it stays
        } else if (el.namespaceURI === HTML && src === null && DATA.test(type)) {
          // data, not a script: it stays as it is
        } else {
          left += 1;
          let instead = '';
          if (src !== null) found.dropped.push(src.slice(0, 100));
          else if (move && el.namespaceURI === HTML && RUNS.test(type) && attr('nomodule') === null && code.trim() && !ANALYTICS.test(code)) {
            const name = `${FOLDER}/${stem}-${found.files.length + 1}.js`;
            found.files.push({ name, text: code });
            found.made.add(name);
            instead = `<script${type === 'module' ? ' type="module"' : ''} src="${name}"></script>`;
          }
          edits.push({ start: loc.startOffset, end: loc.endOffset, text: instead });
          continue;
        }
      }
      // onclick="..." and its kind: the text leaves the page, and (first time round) becomes a handler in a file
      const on = loc && loc.startTag ? (el.attrs || []).filter((a) => /^on/i.test(a.name)) : [];
      if (on.length) {
        left += 1;
        const places = loc.attrs || {};
        const id = found.marked;
        let marked = false;
        for (const a of on) {
          const where = places[a.name] || places[Object.keys(places).find((k) => k.toLowerCase() === a.name.toLowerCase())];
          if (!where) continue;
          edits.push({ start: where.startOffset, end: where.endOffset, text: move && !marked ? `data-cms-on="${id}"` : '' });
          marked = true;
          if (move) found.handlers.push({ id, type: a.name.slice(2).toLowerCase(), code: a.value });
        }
        if (move && marked) found.marked += 1;
      }
      walk(el.tagName === 'template' && el.content ? el.content : el);
    }
  })(doc);
  return { html: splice(html, edits), left, bodyEnd };
}

/** The handlers that were written as onclick="..." in the page, as a file of ordinary code. */
function handlerFile(page, handlers) {
  const lines = [];
  for (const h of handlers) {
    try {
      vm.compileFunction(h.code, ['event']); // only checks that it can be read as code; nothing is run here
    } catch {
      console.log(`${page}: an on${h.type}="..." that is not valid code was left out of the editor's copy`);
      continue;
    }
    // as in the page itself: `this` is the element, and its own fields are in reach before the document's
    lines.push(`  on(${h.id}, ${JSON.stringify(h.type)}, function (event) { with (document) { with (this.form || {}) { with (this) {${LF}${h.code}${LF}  } } } });`);
  }
  if (!lines.length) return '';
  return [
    `/* Made by cms/hek/export.mjs from the on...="" attributes of ${page}, for the editor's copy only. */`,
    '(function () {',
    '  function on(id, type, handler) {',
    `    var el = document.querySelector('[data-cms-on="' + id + '"]');`,
    `    if (el) el['on' + type] = handler;`,
    '  }',
    ...lines,
    '})();',
    '',
  ].join(LF);
}

const index = [];
const said = new Map(); // of each picture
const copyToo = new Set();
const report = [];
for (const page of HEK_PAGES) {
  const file = path.join(hekDir, page.file);
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, 'utf8');
  const stem = page.file.replace(/[.]html?$/i, '');
  const found = { files: [], made: new Set(), copy: copyToo, dropped: [], handlers: [], marked: 0 };

  let { html, left, bodyEnd } = scriptPass(annotate(source), stem, true, found);
  // look again until a pass finds nothing more to take out (a doubled attribute only shows once the first is gone)
  for (let again = 0; left > 0; again++) {
    if (again > 8) stop(`${page.file}: script text could not be taken out of the editor's copy; nothing was written for this page.`);
    ({ html, left, bodyEnd } = scriptPass(html, stem, false, found));
  }

  const handlers = handlerFile(page.file, found.handlers);
  if (handlers) found.files.push({ name: `${FOLDER}/${stem}-on.js`, text: handlers });
  for (const f of found.files) {
    fs.mkdirSync(path.dirname(path.join(site, f.name)), { recursive: true });
    fs.writeFileSync(path.join(site, f.name), f.text);
  }

  const info = pageIndex(source);
  // the editing script comes last; it is told the editor's addresses and which copy of the page this is
  const inject =
    (handlers ? `<script src="${FOLDER}/${stem}-on.js"></script>` : '') +
    `<script src="../frame.js" data-cms-editors="${origins.join(' ')}" data-cms-base="${info.base}"></script>`;
  html = html.slice(0, bodyEnd) + inject + html.slice(bodyEnd);

  fs.writeFileSync(path.join(site, page.file), html);
  // the page as it stands in the hand-written file: its fingerprint and its pieces (the editor reads this from its own address)
  fs.writeFileSync(path.join(outDir, `${page.id}.json`), JSON.stringify(info));
  saidOf(page.title, info.pieces.map(({ was, label }) => ({ was, label })), said);
  index.push({ id: page.id, kind: 'hek', title: page.title });
  report.push(`${page.file}: ${found.dropped.length} script${found.dropped.length === 1 ? '' : 's'} loaded from elsewhere taken out, the page's own code moved into ${found.files.length} file${found.files.length === 1 ? '' : 's'}`);
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index));
fs.copyFileSync(path.join(here, 'frame.js'), path.join(outDir, 'frame.js'));
for (const name of copyToo) {
  fs.mkdirSync(path.dirname(path.join(site, name)), { recursive: true });
  fs.copyFileSync(path.join(hekDir, name), path.join(site, name));
}

// the pages' pictures, and a list of them for the picture chooser
const media = [];
(function copy(from, to, rel) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const a = path.join(from, name);
    const stat = fs.statSync(a);
    if (stat.isDirectory()) copy(a, path.join(to, name), `${rel}/${name}`);
    else {
      fs.copyFileSync(a, path.join(to, name));
      if (/[.](jpe?g|png|webp|gif|avif)$/i.test(name)) media.push({ path: `${rel}/${name}`, bytes: stat.size });
    }
  }
})(path.join(hekDir, 'images'), path.join(site, 'images'), 'images');
fs.writeFileSync(path.join(outDir, 'media.json'), JSON.stringify(pictureList(media, said)));

console.log(`editor data: ${index.length} Humrahe Khair pages, ${media.length} pictures`);
for (const line of report) console.log(`  ${line}`);
