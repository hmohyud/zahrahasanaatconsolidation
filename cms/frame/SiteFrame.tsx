/**
 * The website itself, drawn by its own components, with whatever is on the
 * page editable where it stands. One mechanism serves every page: standard
 * pages, stories, the homepage, the menus and footer, and the stories, search,
 * site-index and "not found" pages. Nothing here knows about any page in
 * particular (see cms/shared/tagging.mjs for how words are traced to fields).
 *
 * This runs inside a frame at a different address from the editor, so the
 * browser keeps it away from the editor and its sign-in. It holds no
 * credentials and saves nothing: it tells the editor "this field should now
 * say that", and the editor decides, checks and stores. It takes instructions
 * only from the editor's own address.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ContentView from '../../components/ContentView';
import HomeView from '../../components/HomeView';
import NotFoundView from '../../components/NotFoundView';
import SearchView from '../../components/SearchView';
import SitemapView, { sitemapColumns } from '../../components/SitemapView';
import StoriesView, { StoryCard } from '../../components/StoriesView';
import { asset } from '../../lib/url';
import { CmsContext, CmsContextValue, FieldForm } from '../admin/FieldForm';
import RichText from '../admin/RichText';
import { frameCss } from '../admin/styles';
import { GearIcon } from '../admin/icons';
import { destination, editorOrigin, historyKey, reportActivity } from '../admin/util';
import { KINDS } from '../shared/schema.mjs';
import { applyChange, fieldsAt, harmless, hasMarker, markDocument, markersIn, pathInWords, valueAt } from '../shared/tagging.mjs';
import { urlProblem } from '../shared/urls.mjs';

type Kind = 'page' | 'story' | 'home' | 'site';
type Path = (string | number)[];
type Field = { id: number; path: Path; type: string; label: string; owner: Path; marked: boolean };
type DocMessage = {
  kind: Kind;
  docId: string;
  data: any;
  formKey: number;
  locked: boolean;
  view: string;
  menus: boolean; // opened with the cog: the menus and footer are what is being edited
  focus: string; // with the menus: the item whose cog was clicked (e.g. 'nav.2'), opened at once
  under: { kind: UnderKind; data: any } | null; // with the menus: the page they were opened from, drawn beneath them
  site: any | null;
  home: any | null;
  index: { id: string; kind: any; title: string }[];
  media: { path: string; bytes: number }[];
  uploaded: string[];
};
type Selection = { fieldId: number; nth: number } | null;
type UnderKind = 'page' | 'story' | 'home';

/**
 * Where a menu item drawn on the page is in the menus: its place among the drawn
 * items, turned into its place in the stored list (an item without a label is not drawn).
 */
function navPathOf(li: Element, nav: any[]): string | null {
  const chain: number[] = [];
  for (let cur: Element | null = li; cur && cur.tagName === 'LI'; ) {
    const list: Element | null = cur.parentElement;
    if (!list) return null;
    chain.unshift(Array.prototype.indexOf.call(list.children, cur));
    const up: Element | null = list.parentElement;
    cur = up && up.tagName === 'LI' ? up : null;
  }
  const path: (string | number)[] = ['nav'];
  let items: any[] = Array.isArray(nav) ? nav : [];
  for (let d = 0; d < chain.length; d++) {
    const index = d === 0 ? chain[d] : items.map((c, n) => (c && c.label ? n : -1)).filter((n) => n >= 0)[chain[d]];
    if (index === undefined || !items[index]) return null;
    path.push(index);
    if (d < chain.length - 1) {
      path.push('children');
      items = Array.isArray(items[index].children) ? items[index].children : [];
    }
  }
  return path.join('.');
}


const KINDS_HERE = ['page', 'story', 'home', 'site'];
const PICTURE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
const UPLOADED = /^assets\/uploads\/cms\/[a-f0-9]{40}\.(webp|jpg)$/;
const SETTINGS = ['link', 'image', 'video', 'iframe', 'select', 'boolean', 'number', 'focus', 'slugs'];
const same = (a: Path, b: Path) => a.length === b.length && a.every((k, i) => k === b[i]);
const under = (path: Path, prefix: Path) => path.length > prefix.length && prefix.every((k, i) => k === path[i]);
const absolute = (url: string) => {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
};

/** If one page fails to draw, say so instead of leaving a blank frame. */
class Guard extends React.Component<{ children: React.ReactNode; watch: unknown }, { failed: string }> {
  state = { failed: '' };
  static getDerivedStateFromError(e: any) {
    return { failed: String((e && e.message) || e) };
  }
  componentDidUpdate(prev: { watch: unknown }) {
    if (prev.watch !== this.props.watch && this.state.failed) this.setState({ failed: '' });
  }
  render() {
    if (this.state.failed) {
      return (
        <p style={{ padding: 32, font: '16px/1.5 system-ui' }}>
          This page cannot be shown with its current content. Open “All settings” in the editor to correct it. ({this.state.failed.slice(0, 160)})
        </p>
      );
    }
    return this.props.children;
  }
}

/* ---------------------------------------------------------------- the small editor that opens where you click */

function Popover({
  doc,
  fields,
  located,
  sel,
  place,
  post,
  onClose,
}: {
  doc: DocMessage;
  fields: Field[];
  located: Path[];
  sel: NonNullable<Selection>;
  place: { top: number; left: number; fixed: boolean };
  post: (message: any) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const field = fields[sel.fieldId];
  const focusKey = field ? `${doc.docId}:${JSON.stringify(field.path)}` : '';
  useEffect(() => {
    const first = box.current && (box.current.querySelector('textarea, input, select') as HTMLElement | null);
    if (first) {
      first.focus({ preventScroll: true });
      if ('select' in first && (first as HTMLInputElement).type !== 'checkbox') (first as HTMLInputElement).select();
    }
  }, [focusKey]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!field) return null;

  const name = field.path[field.path.length - 1];
  const word = typeof name === 'number'; // one word in a list of words (a story's themes)
  const owner = field.owner;
  const defs: any[] = word ? [] : (owner.length ? fieldsAt(doc.kind, owner).fields : (KINDS as any)[doc.kind].fields) || [];
  const object = word ? {} : valueAt(doc.data, owner) || {};
  const onPage = (path: Path) => located.some((p) => same(p, path));
  const anyUnder = (path: Path) => located.some((p) => under(p, path));
  // the clicked thing first; then this item's own settings; then anything of
  // its own that is not visible on the page and so cannot be clicked
  const show = defs
    .filter((f) => {
      if (f.name === name) return true;
      const here = [...owner, f.name];
      if (f.type === 'richtext' || f.type === 'object') return false;
      if (f.type === 'string' || f.type === 'text') return !onPage(here);
      if (f.type === 'list' || f.type === 'tags') return !anyUnder(here);
      return SETTINGS.includes(f.type);
    })
    .sort((a, b) => (a.name === name ? -1 : b.name === name ? 1 : 0))
    .slice(0, 12);

  // the nearest repeated item this belongs to (a card, a menu entry, a button…)
  let at = -1;
  for (let i = field.path.length - 1; i >= 0; i--) {
    if (typeof field.path[i] === 'number') {
      at = i;
      break;
    }
  }
  const listPath = at >= 0 ? field.path.slice(0, at) : null;
  const index = at >= 0 ? (field.path[at] as number) : -1;
  const count = listPath ? (valueAt(doc.data, listPath) || []).length : 0;
  const list = (op: string) => {
    post({ type: 'list', path: listPath, op, index });
    onClose();
  };
  const pageFor = (href: unknown) => {
    const m = typeof href === 'string' ? /^\/?([a-z0-9-]+)\.html(#.*)?$/.exec(href) : null;
    return m ? doc.index.find((d) => d.id === `page.${m[1]}` || d.id === `story.${m[1]}`) || null : null;
  };

  return createPortal(
    <div ref={box} data-cms-ui="" className="cms-pop" style={{ position: place.fixed ? 'fixed' : 'absolute', top: place.top, left: place.left }} role="dialog" aria-label="Edit">
      <div className="cms-pop-head">
        <span title={pathInWords(doc.kind, field.path)}>{pathInWords(doc.kind, field.path)}</span>
        <button type="button" className="cms-btn cms-btn--small" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="cms-pop-body">
        {word ? (
          <input
            className="cms-input"
            value={String(valueAt(doc.data, field.path) ?? '')}
            onChange={(e) => post({ type: 'patch', path: field.path, value: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && onClose()}
          />
        ) : (
          <FieldForm
            fields={show}
            value={object}
            onChange={(next) => {
              for (const f of show) {
                if (JSON.stringify(object[f.name]) === JSON.stringify(next[f.name])) continue;
                if (next[f.name] === undefined) post({ type: 'patch', path: [...owner, f.name], remove: true });
                else post({ type: 'patch', path: [...owner, f.name], value: next[f.name] });
              }
            }}
          />
        )}
        {!word &&
          show
            .filter((f) => f.type === 'link' && pageFor(object[f.name]))
            .map((f) => (
              <button key={f.name} type="button" className="cms-btn cms-btn--small" onClick={() => post({ type: 'open', docId: pageFor(object[f.name])!.id })}>
                Open “{pageFor(object[f.name])!.title}” to edit it
              </button>
            ))}
      </div>
      {listPath && (
        <div className="cms-pop-foot">
          <span className="cms-hint">
            {index + 1} of {count} in “{pathInWords(doc.kind, listPath).split(' › ').pop()}”
          </span>
          <div className="cms-row">
            <button type="button" className="cms-btn cms-btn--small" disabled={index === 0} onClick={() => list('up')} title="Move earlier">
              ↑
            </button>
            <button type="button" className="cms-btn cms-btn--small" disabled={index >= count - 1} onClick={() => list('down')} title="Move later">
              ↓
            </button>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => list('add')}>
              + Add another
            </button>
            <button type="button" className="cms-btn cms-btn--small cms-btn--danger" onClick={() => list('remove')}>
              Remove
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- the page */

const NO_BACKEND: any = new Proxy(
  {},
  {
    get() {
      return () => Promise.reject(new Error('Not available here.'));
    },
  },
);

export default function SiteFrame({ site: builtSite, home: builtHome, stories }: { site: any; home: any; stories: StoryCard[] }) {
  const editor = useMemo(() => editorOrigin(), []);
  const [doc, setDoc] = useState<DocMessage | null>(null);
  const [sel, setSel] = useState<Selection>(null);
  const [place, setPlace] = useState<{ top: number; left: number; fixed: boolean } | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const located = useRef<Path[]>([]);
  const picks = useRef(new Map<number, (path: string | null) => void>());
  const pickCount = useRef(0);
  const docNow = useRef<DocMessage | null>(null);
  docNow.current = doc;
  // Changes are shown here at once and sent to the editor, which applies them
  // and sends the document back. Older copies still on their way are ignored.
  const localSeq = useRef(0);

  const post = useCallback(
    (message: any) => {
      if (editor) window.parent.postMessage({ source: 'zh-cms-frame', ...message }, editor);
    },
    [editor],
  );

  // instructions come only from the editor's own address
  useEffect(() => {
    if (!editor || window.parent === window) return;
    document.documentElement.classList.add('cms-frame');
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== editor || e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.source !== 'zh-cms') return;
      if (m.type === 'doc' && KINDS_HERE.includes(m.kind) && m.data && typeof m.data === 'object') {
        if (typeof m.ack === 'number' && m.ack < localSeq.current && docNow.current && docNow.current.docId === String(m.docId)) return;
        const media: Record<string, string> = {};
        for (const [path, url] of Object.entries(m.pending || {})) {
          if (UPLOADED.test(path) && typeof url === 'string' && PICTURE.test(url)) media[path] = url;
        }
        (window as any).__cmsMedia = media;
        setDoc({
          kind: m.kind,
          docId: String(m.docId),
          data: m.data,
          formKey: Number(m.formKey) || 0,
          locked: !!m.locked,
          view: String(m.view || ''),
          menus: !!m.menus,
          focus: typeof m.focus === 'string' ? m.focus : '',
          under: m.under && typeof m.under === 'object' && ['page', 'story', 'home'].includes(m.under.kind) && m.under.data && typeof m.under.data === 'object' ? { kind: m.under.kind, data: m.under.data } : null,
          site: m.site && typeof m.site === 'object' ? m.site : null,
          home: m.home && typeof m.home === 'object' ? m.home : null,
          index: Array.isArray(m.index) ? m.index : [],
          media: Array.isArray(m.media) ? m.media : [],
          uploaded: Array.isArray(m.uploaded) ? m.uploaded : [],
        });
      } else if (m.type === 'picked') {
        const done = picks.current.get(m.id);
        if (!done) return;
        picks.current.delete(m.id);
        const path = typeof m.path === 'string' ? m.path : null;
        const key = path ? path.replace(/^\//, '') : '';
        if (path && UPLOADED.test(key) && typeof m.url === 'string' && PICTURE.test(m.url)) {
          (window as any).__cmsMedia = { ...((window as any).__cmsMedia || {}), [key]: m.url };
        }
        done(path);
      }
    };
    window.addEventListener('message', onMessage);
    post({ type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [editor, post]);

  // The editor signs people out after a spell without any clicks or key
  // presses, and it cannot see the ones made here: input in this frame never
  // reaches the editor's window. So the editor is told, at most every few
  // seconds, that someone is working on the page. It carries nothing else.
  useEffect(() => {
    if (!editor || window.parent === window) return;
    return reportActivity(window, () => post({ type: 'active' }));
  }, [editor, post]);

  // Undo and redo belong to the editor, which keeps the page's history in useful steps; a key pressed here
  // (in the text or in a box on the page) is passed on to it instead of undoing one letter at a time.
  useEffect(() => {
    if (!editor || window.parent === window) return;
    const onKey = (e: KeyboardEvent) => {
      const which = e.isTrusted ? historyKey(e) : null;
      if (!which) return;
      e.preventDefault();
      e.stopPropagation();
      post({ type: which });
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [editor, post]);

  // while editing, nothing on the page does what it normally does: a click selects
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      if (t.closest('[data-cms-ui], .cms-overlay')) return;
      if (t.closest('.cms-rich')) {
        if (t.closest('a')) e.preventDefault();
        setSel(null);
        return;
      }
      // A link that is not itself being edited takes the editor to that page, as on the website. The menus and
      // footer always do, unless they are what is being edited (opened with the cog).
      const link = t.closest('a');
      const shownDoc = docNow.current;
      if (link && shownDoc) {
        const editable = !!link.closest('[data-cms-f], [data-cms-img]') || !!link.querySelector('[data-cms-f], [data-cms-img]');
        const chrome = !!link.closest('.site-header, .site-footer, footer');
        if (!editable || (chrome && !shownDoc.menus)) {
          e.preventDefault();
          const to = destination(link.getAttribute('href'), 'zh');
          if (to) {
            setSel(null);
            post({ type: 'open', ...to });
          }
          return;
        }
      }
      if (t.closest('a, button, summary, label, form, video, audio')) e.preventDefault();
      const d = docNow.current;
      if (!d || d.locked || !page.current) return;
      const hit = t.closest('[data-cms-f], [data-cms-img]');
      if (!hit) return setSel(null);
      const words = hit.getAttribute('data-cms-f');
      const id = Number(words ? words.split(' ')[0] : hit.getAttribute('data-cms-img'));
      const all = words ? Array.from(page.current.querySelectorAll(`[data-cms-f~="${id}"]`)) : [];
      setSel({ fieldId: id, nth: Math.max(0, all.indexOf(hit)) });
    };
    const onSubmit = (e: Event) => e.preventDefault();
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [post]);

  // a different document: nothing is selected
  const docId = doc ? doc.docId : '';
  const view = doc ? doc.view : '';
  useEffect(() => {
    setSel(null);
  }, [docId, view]);

  const safe = useMemo(() => (doc ? harmless(doc.kind, doc.data, urlProblem) : null), [doc]);
  const marked = useMemo(() => (doc && safe && !doc.locked ? markDocument(doc.kind, safe) : null), [doc, safe]);
  const fields: Field[] = marked ? (marked.fields as Field[]) : [];
  const shown = marked ? marked.data : safe;
  const underShown = useMemo(() => (doc && doc.under ? harmless(doc.under.kind, doc.under.data, urlProblem) : null), [doc]);

  // the menu item whose cog was clicked is opened for editing at once
  const focused = useRef('');
  useEffect(() => {
    if (!doc || !doc.menus || !doc.focus) return;
    const key = `${doc.docId}:${doc.formKey}:${doc.focus}`;
    if (focused.current === key) return;
    const field = fields.find((x) => x.marked && x.path.join('.') === `${doc.focus}.label`);
    if (!field) return;
    focused.current = key;
    setSel({ fieldId: field.id, nth: 0 });
  }, [doc, fields]);

  // A cog on each menu item, shown when the pointer is on it: it opens that item for editing, while a click on
  // the item itself goes to its page. Not while the menus themselves are open for editing.
  const [cogs, setCogs] = useState<{ el: Element; path: string }[]>([]);
  useLayoutEffect(() => {
    const nav = doc && !doc.menus ? (doc.kind === 'site' ? shown : doc.site || builtSite) : null;
    const found = nav ? Array.from(document.querySelectorAll('#mainNav li')).map((el) => ({ el, path: navPathOf(el, (nav && nav.nav) || []) || '' })).filter((c) => c.path) : [];
    setCogs((now) => (now.length === found.length && now.every((c, i) => c.el === found[i].el && c.path === found[i].path) ? now : found));
  });

  // find, in what was just drawn, where every field ended up
  useLayoutEffect(() => {
    const root = page.current;
    if (!root) return;
    for (const name of ['data-cms-f', 'data-cms-img', 'data-cms-sel', 'data-cms-open']) {
      root.querySelectorAll(`[${name}]`).forEach((el) => el.removeAttribute(name));
    }
    located.current = [];
    const header = document.querySelector('.site-header') as HTMLElement | null;
    document.documentElement.style.setProperty('--cms-top', `${header ? header.offsetHeight : 0}px`);
    if (!doc || doc.locked || !fields.length) return;

    const found = new Set<number>();
    const note = (el: Element, ids: number[]) => {
      const known = ids.filter((id) => fields[id] && fields[id].marked);
      if (!known.length) return;
      const before = el.getAttribute('data-cms-f');
      el.setAttribute('data-cms-f', (before ? `${before} ` : '') + known.join(' '));
      known.forEach((id) => found.add(id));
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.nodeValue || '';
      if (!hasMarker(text)) continue;
      const el = n.parentElement;
      if (!el || el.closest('.cms-rich, [data-cms-ui], script, style')) continue;
      note(el, markersIn(text));
    }
    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (!el.closest('.cms-rich, [data-cms-ui]')) note(el, markersIn(el.getAttribute('placeholder') || ''));
    });

    // pictures and videos: matched by the address they were drawn from
    const byUrl = new Map<string, number>();
    for (const f of fields) {
      const v = f.type === 'image' || f.type === 'video' ? valueAt(doc.data, f.path) : null;
      if (typeof v === 'string' && v) byUrl.set(absolute(asset(v) || ''), f.id);
    }
    const noteMedia = (el: Element | null, url: string | null) => {
      const id = url ? byUrl.get(absolute(url)) : undefined;
      if (el && id !== undefined && !el.closest('.cms-rich, [data-cms-ui]')) {
        el.setAttribute('data-cms-img', String(id));
        found.add(id);
      }
    };
    root.querySelectorAll('img, video').forEach((el) => {
      noteMedia(el, el.getAttribute('src'));
      noteMedia(el, el.getAttribute('poster'));
    });
    root.querySelectorAll('source').forEach((el) => noteMedia(el.parentElement, el.getAttribute('src')));
    root.querySelectorAll('[style*="url("]').forEach((el) => {
      const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(el.getAttribute('style') || '');
      if (m && !el.hasAttribute('data-cms-f')) noteMedia(el, m[1]);
    });
    located.current = Array.from(found).map((id) => fields[id].path);

    // show what is selected, keep its menu open, and work out where its editor goes
    if (!sel) return;
    const all = root.querySelectorAll(`[data-cms-f~="${sel.fieldId}"]`);
    const el = (all[sel.nth] || all[0] || root.querySelector(`[data-cms-img="${sel.fieldId}"]`)) as HTMLElement | null;
    if (!el) return;
    el.setAttribute('data-cms-sel', '');
    for (let li = el.closest('li.has-submenu'); li; li = li.parentElement ? li.parentElement.closest('li.has-submenu') : null) li.setAttribute('data-cms-open', '');
    const r = el.getBoundingClientRect();
    const fixed = !!el.closest('.site-header');
    const tall = r.height > window.innerHeight * 0.6; // a whole banner: put the editor near its top, not below it
    const next = {
      top: Math.round((tall ? r.top + 24 : r.bottom + 8) + (fixed ? 0 : window.scrollY)),
      left: Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 372)) + (fixed ? 0 : window.scrollX)),
      fixed,
    };
    setPlace((now) => (now && now.top === next.top && now.left === next.left && now.fixed === next.fixed ? now : next));
  });

  /** Sends a change to the editor, and shows it here straight away. */
  const send = useCallback(
    (message: any) => {
      if (message.type !== 'patch' && message.type !== 'list') return post(message);
      localSeq.current += 1;
      post({ ...message, seq: localSeq.current });
      setDoc((d) => (d ? { ...d, data: applyChange(d.kind, d.data, message) } : d));
    },
    [post],
  );

  const pickImage = useCallback(
    () =>
      new Promise<string | null>((resolve) => {
        const id = ++pickCount.current;
        picks.current.set(id, resolve);
        post({ type: 'pick', id });
      }),
    [post],
  );
  const index = doc ? doc.index : null;
  const media = doc ? doc.media : null;
  const uploaded = doc ? doc.uploaded : null;
  const context: CmsContextValue = useMemo(
    () => ({ backend: NO_BACKEND, site: 'zh', me: '', role: 'editor', index: (index || []) as any, media: media || [], uploaded: uploaded || [], addUploaded: () => undefined, pickImage }),
    [index, media, uploaded, pickImage],
  );

  if (!doc || !shown) return <style dangerouslySetInnerHTML={{ __html: frameCss }} />;

  const site = doc.kind === 'site' ? shown : harmless('site', doc.site || builtSite, urlProblem);
  const home = doc.kind === 'home' ? shown : harmless('home', doc.home || builtHome, urlProblem);
  const featured = ((home && home.featuredStories) || []).map((slug: string) => stories.find((s) => s.slug === slug)).filter(Boolean).slice(0, 3);
  let drawn: React.ReactNode;
  if (doc.kind === 'page' || doc.kind === 'story') {
    drawn = (
      <ContentView
        kind={doc.kind}
        doc={shown}
        site={site}
        body={<RichText key={`${doc.docId}:${doc.formKey}`} variant="page" value={doc.data.body} readOnly={doc.locked} onChange={(body) => send({ type: 'patch', path: ['body'], value: body })} />}
      />
    );
  } else if (doc.kind === 'site' && underShown && doc.under && (doc.under.kind === 'page' || doc.under.kind === 'story')) {
    drawn = <ContentView kind={doc.under.kind} doc={underShown} site={site} />;
  } else if (doc.kind === 'site' && underShown && doc.under && doc.under.kind === 'home') {
    const under = ((underShown.featuredStories || []) as string[]).map((slug) => stories.find((x) => x.slug === slug)).filter(Boolean).slice(0, 3) as StoryCard[];
    drawn = <HomeView site={site} home={underShown} featured={under} />;
  } else if (doc.kind === 'site' && doc.view === 'stories') {
    drawn = <StoriesView site={site} stories={stories} themes={Array.from(new Set(stories.flatMap((s) => s.tags))).sort()} />;
  } else if (doc.kind === 'site' && doc.view === 'sitemap') {
    drawn = <SitemapView site={site} columns={sitemapColumns(site.nav)} stories={stories.map((s) => ({ label: s.title, href: `${s.slug}.html` }))} />;
  } else if (doc.kind === 'site' && doc.view === 'search') {
    drawn = <SearchView site={site} />;
  } else if (doc.kind === 'site' && doc.view === 'notfound') {
    drawn = <NotFoundView site={site} />;
  } else {
    drawn = <HomeView site={site} home={home} featured={featured} />;
  }

  return (
    <CmsContext.Provider value={context}>
      <style dangerouslySetInnerHTML={{ __html: frameCss }} />
      <div ref={page}>
        <Guard watch={doc.data}>{drawn}</Guard>
      </div>
      {cogs.map((c) =>
        createPortal(
          <button
            type="button"
            data-cms-ui=""
            className="cms-gear"
            title="Change this menu item"
            aria-label="Change this menu item"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              post({ type: 'open', docId: 'settings.site', menus: true, focus: c.path });
            }}
          >
            <GearIcon />
          </button>,
          c.el,
          c.path,
        ),
      )}
      {sel && place && !doc.locked && fields[sel.fieldId] && <Popover doc={doc} fields={fields} located={located.current} sel={sel} place={place} post={send} onClose={() => setSel(null)} />}
    </CmsContext.Provider>
  );
}
