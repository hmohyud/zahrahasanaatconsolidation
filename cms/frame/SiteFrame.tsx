/**
 * The website itself, drawn by its own components, with whatever is on the
 * page editable where it stands. One mechanism serves every page: standard
 * pages, stories, the homepage, the menus and footer, and the stories, search,
 * site-index and "not found" pages. Nothing here knows about any page in
 * particular (see cms/shared/tagging.mjs for how words are traced to fields).
 *
 * Words are typed where they stand (typing.ts), the text of a page in an
 * editor of its own (cms/admin/text/PageText.tsx). Everything else that can be
 * said about a thing is in the drawer, which opens with its cog or, for a
 * photo, with a click on it.
 *
 * This runs inside a frame at a different address from the editor, so the
 * browser keeps it away from the editor and its sign-in. It holds no
 * credentials and saves nothing: it tells the editor "this field should now
 * say that", and the editor decides, checks and stores. It takes instructions
 * only from the editor's own address.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StoryCard } from '../../components/StoriesView';
import type { Tile } from '../../lib/content';
import { siteClasses } from '../../lib/looks.mjs';
import { cardOf } from '../../lib/stories';
import { asset } from '../../lib/url';
import { Forms, parted, type FieldDef, type FormContext } from '../admin/FieldForm';
import { frameCss } from '../admin/styles';
import { is, isCalm, WIDE } from '../admin/text/beside';
import { photoSizes, withNotes } from '../admin/text/drawing';
import { newStep, type Change } from '../admin/text/Drawer';
import type { Stand } from '../admin/text/PageDrawer';
import { CHANGED } from '../admin/text/nodes';
import PageText from '../admin/text/PageText';
import type { Path } from '../admin/text/ways';
import Tips from '../admin/Tip';
import { destination, editorOrigin, historyKey, isSaving, LOOK, MENUS, reportActivity, slugOf, VIEWS } from '../admin/util';
import { applyChange, fieldsAt, harmless, markDocument, valueAt, withValueAt } from '../shared/tagging.mjs';
import { urlProblem } from '../shared/urls.mjs';
import Glance from './Glance';
import Page, { type PageProps } from './Page';
import SiteCogs, { type Part } from './SiteCogs';
import SiteDrawer, { titleOf, type ListChange } from './SiteDrawer';
import { around, BANDS, elementOf, holderOf, itemsOn, locate, pathOf, placeOfWords, type Field, type Places } from './things';
import { elementWith, typeIn, type Start } from './typing';

type Kind = PageProps['kind'];
type DocMessage = {
  turn: number; // which opening of a document this is; what is said about it carries the same number
  kind: Kind;
  docId: string;
  data: any;
  formKey: number;
  locked: boolean;
  stand: Stand;
  dirty: boolean;
  view: string;
  menus: boolean; // the menus and footer are what is being edited: a click on one of their links goes nowhere
  focus: string; // what is to be edited at once: with the menus its place in them (e.g. 'nav.2'), or MENUS or LOOK; for a new page 'body'
  under: string; // with the menus: the page they were opened from, drawn beneath them
  again: boolean; // someone comes back to it: it stands where it stood
  phone: boolean; // it is shown as on a phone
  changed: Path[] | null; // in an earlier version: what differs from the one before it
  stories: Record<string, any> | null; // on the page that lists them: those published since the website was built, null for one taken off
  site: any | null;
  home: any | null;
  index: { id: string; kind: any; title: string }[];
};
/** The page that was edited last: it stays beneath the menus */
type Beneath = { kind: Kind; docId: string; data: any };

const KINDS_HERE = ['page', 'story', 'home', 'site'];
const PICTURE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
const UPLOADED = /^assets\/uploads\/cms\/[a-f0-9]{40}\.(webp|jpg)$/;

/** If a page cannot be drawn, the editor is told, and it says so in its own window. Another version of it is tried again */
class Guard extends React.Component<{ children: React.ReactNode; watch: unknown; onBroken: (why: string) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: any) {
    this.props.onBroken(String((e && e.message) || e));
  }
  componentDidUpdate(prev: { watch: unknown }) {
    if (prev.watch !== this.props.watch && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Pictures the website does not have yet, from the editor: their addresses that work now */
function takeMedia(pending: any) {
  const media: Record<string, string> = {};
  for (const [path, url] of Object.entries(pending || {})) if (UPLOADED.test(path) && typeof url === 'string' && PICTURE.test(url)) media[path] = url;
  (window as any).__cmsMedia = media;
}
const object = (value: any) => (value && typeof value === 'object' ? value : null);
/** What some settings of a page are seen at, besides those whose words are on it */
const SEEN_AT: [setting: RegExp, holder: string][] = [
  [/^look[.]initial/, '.prose--first > p:first-child'],
  [/^look[.]drawing/, '.opening-art'],
  [/^look[.]headings/, '.part--headed > :first-child'],
  [/^look[.]ending/, '.page-content > .part:last-child'],
  [/^(hero|look)/, '.page-hero'],
  [/^related/, '.related'],
];
/** And some of the site's: they are behind a sign in the bar, or only for Google to read */
const BEHIND: typeof SEEN_AT = [
  [/^languages[.]/, '.header-globe'],
  [/^view[.]/, '.header-view'],
];
const holderFor = (at: string, holders: typeof SEEN_AT) => holders.find(([setting]) => setting.test(at))?.[1];

/** Says something for a few seconds, such as that something was taken out, and offers it back */
function Note({ words, onUndo, onEnd }: { words: string; onUndo?: () => void; onEnd: () => void }) {
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const later = window.setTimeout(() => end.current(), 8000);
    return () => window.clearTimeout(later);
  }, [words]);
  return (
    <div className="cms-note" data-cms-ui="" role="status">
      {words}
      {onUndo && (
        <button type="button" onClick={onUndo}>
          Undo
        </button>
      )}
    </div>
  );
}

/** An entry that was just added has no words yet. Where they will stand is seen, with a word that is not one of its own */
function named(data: any, lists: { path: Path; fields: FieldDef[] | null; length: number }[]): { data: any; wordless: string[] } {
  const wordless: string[] = [];
  for (const { path, fields, length } of lists) {
    const words = (fields || []).filter(({ type }) => type === 'string' || type === 'text');
    for (let i = 0; words.length && i < length; i++) {
      const entry = valueAt(data, [...path, i]);
      if (!entry || words.some(({ name }) => entry[name])) continue;
      const at = [...path, i, words[0].name];
      data = withValueAt(data, at, 'New');
      wordless.push(at.join('.'));
    }
  }
  return { data, wordless };
}

/** Where a field stands: of what is drawn twice, as the button beside the menu is, the copy that is seen */
const drawnAt = (places: Places, at: string) => {
  const all = places.get(at) || [];
  return all.find((el) => el.offsetWidth) || all[0];
};

/** An undo can take away what the drawer is about */
const isThere = (data: any, thing: string) => !/\d$/.test(thing) || valueAt(data, pathOf(thing)) !== undefined;

type Built = { site: any; home: any; stories: StoryCard[]; tiles: Record<string, Tile>; photos: Record<string, [w: number, h: number]> };
export default function SiteFrame({ site: builtSite, home: builtHome, stories: builtStories, tiles: builtTiles, photos }: Built) {
  const [stories, tiles] = useMemo(() => {
    for (const [src, [w, h]] of Object.entries(photos)) photoSizes.set(asset(src)!, { w, h });
    return [withNotes(builtStories), withNotes(builtTiles)] as [StoryCard[], Record<string, Tile>];
  }, [builtStories, builtTiles, photos]);
  const editor = useMemo(() => editorOrigin(), []);
  const [doc, setDoc] = useState<DocMessage | null>(null);
  const docNow = useRef<DocMessage | null>(null);
  docNow.current = doc;
  const page = useRef<HTMLDivElement>(null);
  const places = useRef<Places>(new Map());
  const picks = useRef(new Map<number, (paths: string[]) => void>());
  const pickCount = useRef(0);
  const beneath = useRef<Beneath | null>(null);
  // the thing whose drawer is open, by its place in the document, and the part of its face that is seen at first
  const [opened, setOpen] = useState<{ turn: number; at: string; first: string; setting?: Path; n?: number } | null>(null);
  const shows = useRef(0);
  const show = useCallback((at: string, first = '', setting?: Path) => setOpen({ turn: docNow.current!.turn, at, first, setting, n: ++shows.current }), []);
  const open = doc && !doc.locked && opened?.turn === doc.turn && isThere(doc.data, opened.at) ? opened : null;
  // the same for a page with a text, which has a drawer of its own: a new number asks for it
  const [asked, setAsked] = useState<React.ComponentProps<typeof PageText>['asked']>({ n: 0 });
  const ask = useCallback((what: Omit<typeof asked, 'n'> = {}) => setAsked(({ n }) => ({ n: n + 1, ...what })), []);
  /** What is said about the last change is over with the next one: that is what undo would take back */
  const [note, setNote] = useState<{ words: string; canUndo?: boolean } | null>(null);
  const isOver = useCallback(() => setNote((now) => (now?.canUndo ? null : now)), []);
  useEffect(isOver, [isOver, doc?.turn, doc?.formKey]);
  // Changes are shown here at once and sent to the editor, which applies them
  // and sends the document back. Older copies still on their way are ignored.
  const localSeq = useRef(0);

  const tell = useCallback(
    (message: any) => {
      if (editor) window.parent.postMessage({ source: 'zh-cms-frame', ...message }, editor);
    },
    [editor],
  );
  /** Something about the document that is shown */
  const post = useCallback((message: any) => tell({ ...message, turn: docNow.current?.turn }), [tell]);
  /** Sends a change to the editor, and shows it here straight away */
  const send = useCallback(
    (message: any) => {
      if (message.type !== 'patch' && message.type !== 'list') return post(message);
      isOver();
      localSeq.current += 1;
      post({ ...message, seq: localSeq.current });
      setDoc((d) => (d ? { ...d, data: applyChange(d.kind, d.data, message) } : d));
    },
    [post, isOver],
  );

  // Words that are typed where they stand. Until that ends the page stays as it is drawn, for the site must not
  // touch them (`drawing` below); after an undo the typing goes on.
  const typing = useRef<{ at: string; end: (isReplaced?: boolean) => void } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const drawing = useRef<React.ReactNode>(null);
  const again = useRef('');
  /** Whoever is in a list of the menu keeps it open */
  const holdMenu = (el: Element | null) => {
    for (let li = el?.closest('li.has-submenu'); li; li = li.parentElement!.closest('li.has-submenu')) li.setAttribute('data-cms-open', '');
  };
  const type = useCallback(
    (el: Element | undefined, at: string, start: Start): boolean => {
      const { kind, data } = docNow.current!;
      const [path, value] = [pathOf(at), valueAt(data, pathOf(at))];
      const words = typeof value === 'string' && el ? elementWith(el, value) : null;
      if (!words) return false;
      typing.current?.end();
      holdMenu(words);
      const { field } = fieldsAt(kind, path);
      const end = typeIn(words, value, {
        at: start,
        lines: field.type === 'text' && value.includes('\n'),
        name: parted(field.label).name,
        isNeeded: !!field.required,
        onType: (now) => send({ type: 'patch', path, ...(now ? { value: now } : { remove: true }) }),
        onEnd() {
          typing.current = null;
          redraw();
        },
      });
      typing.current = { at, end };
      return true;
    },
    [send],
  );

  // A place in the document that the editor sends someone to: its words are typed where they stand, anything else is in a drawer
  const came = useRef(0); // the document that arrived last
  const [goal, setGoal] = useState<{ turn: number; path: Path } | null>(null);
  useEffect(() => {
    if (!goal || !doc || (goal.turn === doc.turn && doc.locked)) return;
    setGoal(null);
    const { turn, path } = goal;
    if (turn !== doc.turn || !path.length) return;
    typing.current?.end();
    const at = path.join('.');
    const el = drawnAt(places.current, at);
    const setting = path.filter((key) => typeof key === 'string').slice(-1);
    el?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const isFolded = !!el?.closest('.site-nav') && !!document.querySelector<HTMLElement>('.nav-toggle')?.offsetWidth; // it is unfolded only while a drawer of it is open
    // (the list of languages is behind the globe: words are typed where they are seen)
    if (!isFolded && !el?.closest('.languages') && type(el, at, 'end')) setOpen(null);
    else if (doc.kind !== 'page' && doc.kind !== 'story') show(at in BANDS || at === 'button' ? at : around(at), '', setting);
    else if (path[0] === 'body') ask({ way: path.slice(2) });
    else if (path[0] === 'related') ask({ first: `links${path[1]}`, setting: path.slice(2) });
    else ask({ setting });
  }, [goal, doc, type, show, ask]);

  // instructions come only from the editor's own address
  useEffect(() => {
    if (!editor || window.parent === window) return;
    document.documentElement.classList.add('cms-frame');
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== editor || e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.source !== 'zh-cms') return;
      if (m.type === 'doc' && KINDS_HERE.includes(m.kind) && object(m.data)) {
        const before = docNow.current;
        const isSame = before?.turn === m.turn;
        if (!isSame) localSeq.current = 0;
        else if (m.ack < localSeq.current) return;
        if (typing.current && !(isSame && before!.formKey === m.formKey && !m.locked)) {
          again.current = isSame && !m.locked ? typing.current.at : '';
          typing.current.end(true);
        }
        if (before && before.kind !== 'site') beneath.current = { kind: before.kind, docId: before.docId, data: before.data };
        takeMedia(m.pending);
        came.current = Number(m.turn) || 0;
        setDoc({
          turn: came.current,
          kind: m.kind,
          docId: String(m.docId),
          data: m.data,
          formKey: Number(m.formKey) || 0,
          locked: !!m.locked,
          stand: m.stand === 'on' || m.stand === 'off' ? m.stand : 'new',
          dirty: !!m.dirty,
          view: String(m.view || ''),
          menus: !!m.menus,
          focus: typeof m.focus === 'string' ? m.focus : '',
          under: String(m.under || ''),
          again: !!m.again,
          phone: !!m.phone,
          changed: Array.isArray(m.changed) ? m.changed : null,
          stories: object(m.stories),
          site: object(m.site),
          home: object(m.home),
          index: Array.isArray(m.index) ? m.index : [],
        });
      } else if (m.type === 'opening') {
        // another page is on its way: nothing is written into this one any more
        typing.current?.end();
        setDoc((now) => now && { ...now, locked: true });
      } else if (m.type === 'settings') {
        const { kind, view, menus, focus, turn } = docNow.current || ({} as Partial<DocMessage>);
        const at = !menus ? VIEWS[view!] || '' : focus === LOOK ? LOOK : '';
        if (kind === 'page' || kind === 'story') ask();
        else setOpen((now) => (now?.at === at && now.turn === turn ? null : { turn: turn!, at, first: '' }));
      } else if (m.type === 'go' && Array.isArray(m.path)) {
        setGoal({ turn: came.current, path: m.path });
      } else if (m.type === 'picked') {
        const done = picks.current.get(m.id);
        if (!done) return;
        picks.current.delete(m.id);
        takeMedia(m.pending);
        done(Array.isArray(m.paths) ? m.paths.filter((path: any) => typeof path === 'string') : []);
      }
    };
    window.addEventListener('message', onMessage);
    tell({ type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [editor, tell, ask]);

  // The editor signs people out after a spell without any clicks or key
  // presses, and it cannot see the ones made here: input in this frame never
  // reaches the editor's window. So the editor is told, at most every few
  // seconds, that someone is working on the page. It carries nothing else.
  useEffect(() => {
    if (!editor || window.parent === window) return;
    return reportActivity(window, () => tell({ type: 'active' }));
  }, [editor, tell]);

  // Undo, redo and "save" belong to the editor, which keeps the page and its history in useful steps; a key pressed
  // here (in the text or in a box on the page) is passed on to it.
  useEffect(() => {
    if (!editor || window.parent === window) return;
    const onKey = (e: KeyboardEvent) => {
      const which = e.isTrusted ? historyKey(e) || (isSaving(e) && 'save') : null;
      if (!which) return;
      e.preventDefault();
      e.stopPropagation();
      post({ type: which });
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [editor, post]);

  /** The menus, the footer and the looks of the whole site are changed in the settings of the site, wherever they are seen */
  const openSite = useCallback((at: string) => post({ type: 'open', docId: 'settings.site', menus: true, focus: at || MENUS }), [post]);

  // While editing, nothing on the page does what it normally does. A click on words puts the cursor into them, and a
  // click on a photo or on a thing without words opens its drawer
  const siteNow = useRef<any>(null);
  const parts = useRef<Part[]>([]);
  /** The end of the address of the link that was followed: "#theme=Medical" */
  const place = useRef('');
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      const d = docNow.current;
      if (!t?.closest || !d || t.closest('[data-cms-ui]')) return;
      // nothing is passed on from here: the words of that button belong to the settings of the site
      if (t.closest('.story-pass')) {
        e.stopPropagation();
        if (!d.menus) return e.preventDefault(), openSite('labels.shareStory');
      }
      const link = t.closest('a');
      // (the line over a story leads to all of them, and to those of a theme)
      if (t.closest('.cms-text, .cms-typing') && !t.closest('.story-bar a')) return link ? e.preventDefault() : undefined;
      // (the sign on the cover of a film lies over its picture)
      const hit = t.closest('[data-cms-f], [data-cms-img]') || t.closest('.video-cover')?.querySelector('[data-cms-img]') || t.closest('.story-pass')?.querySelector('[data-cms-f]');
      const bar = t.closest('.site-header, .site-footer');
      /** What is behind a sign in the bar belongs to the settings of the site, too */
      const sign = t.closest('.header-view') ? 'view' : t.closest('.header-globe, .languages') ? 'languages' : '';
      // A link that is not itself being edited takes the editor to that page, as on the website. So do the menus and
      // the footer; their other words are changed in the settings of the site.
      if (bar ? !d.menus : link && !hit && !link.querySelector('[data-cms-f], [data-cms-img]')) {
        if (e.defaultPrevented) return; // the site's own script has opened a list of the menu with it
        if (t.closest('.header-search')) return e.preventDefault(), post({ type: 'find' });
        if (sign) return openSite(sign);
        if (t.closest('a, button')) e.preventDefault();
        const to = link && destination(link.getAttribute('href'), 'zh');
        const words = !to && bar?.matches('.site-footer') && placeOfWords(siteNow.current, t.closest('a, p, h2')?.textContent || '');
        if (to) (place.current = link!.hash), post({ type: 'open', ...to });
        else if (words) openSite(words);
        return;
      }
      const button = t.closest('button');
      if (button && !(hit && button.contains(hit))) return sign && !d.locked ? show(sign, 'offered') : undefined; // (any other one stops the film, or shows some of the stories)
      if (t.closest('a, button, summary, label, form, video, audio')) e.preventDefault();
      if (d.locked) return;
      const [at] = (hit?.getAttribute('data-cms-f') || hit?.getAttribute('data-cms-img') || '').split(' ');
      const isText = d.kind === 'page' || d.kind === 'story';
      const typed = !!at && type(hit!, at, { x: e.clientX, y: e.clientY });
      if (isText && at && !typed) ask({ first: at.startsWith('related.') ? `links${pathOf(at)[1]}` : 'words' });
      if (isText) return;
      // the drawer goes along with whoever types; from below it would cover too much
      if (typed) return setOpen((now) => now && (is(WIDE) ? { ...now, at: around(at), first: '' } : null));
      const items = itemsOn(places.current);
      let thing: Element | null = t;
      while (thing && !items.has(thing)) thing = thing.parentElement;
      const part = parts.current.find(([, holder]) => t.closest(holder));
      if (at) show(around(at), 'photo');
      else if (thing) show(items.get(thing)!);
      else if (part) setOpen((now) => now && (is(WIDE) ? { ...now, at: part[0], first: '' } : now));
    };
    const onSubmit = (e: Event) => e.preventDefault();
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [post, type, openSite, show, ask]);

  /** The page the menus were opened from: it stands beneath them, as it was last seen here */
  const below = doc?.kind === 'site' && doc.under && beneath.current?.docId === doc.under ? beneath.current : null;
  /** Which page is to be seen */
  const seen = !doc ? '' : below ? below.docId : `${doc.docId} ${doc.view}`.trim();
  // Another one is seen from its top, or as it was when someone comes back to it. Its address says which theme's stories are
  // shown; public/site.js reads it there, and closes the menu that the page was chosen in
  const stood = useRef(new Map<string, { top: number; hash: string }>());
  useLayoutEffect(() => {
    if (!seen) return;
    const was = (doc!.again && stood.current.get(seen)) || { top: 0, hash: place.current };
    place.current = '';
    const { history, location } = window;
    history.replaceState(null, '', was.hash || location.pathname + location.search);
    window.dispatchEvent(new Event('hashchange'));
    window.scrollTo(0, was.top);
    let { top } = was;
    const onScroll = () => void (top = window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      stood.current.set(seen, { top, hash: location.hash });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);

  // In another width, as on a phone or on a tablet that is turned, the same part of the page is in the middle
  useEffect(() => {
    let [width, later] = [window.innerWidth, 0];
    let middle: Element | undefined;
    const note = () => {
      let least = Infinity;
      if (window.innerWidth !== width) return;
      document.querySelectorAll('main :is(h1, h2, h3, p, li, figure, img)').forEach((el) => {
        const { top, height } = el.getBoundingClientRect();
        const far = Math.abs(top + height / 2 - window.innerHeight / 2);
        if (height && far < least) [least, middle] = [far, el];
      });
    };
    const onScroll = () => {
      window.clearTimeout(later);
      later = window.setTimeout(note, 200);
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      if (Math.abs(window.innerWidth - width) > 40 && window.scrollY > 0 && middle?.isConnected) middle.scrollIntoView({ block: 'center', behavior: 'instant' });
      width = window.innerWidth;
      onScroll();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const safe = useMemo(() => (doc ? harmless(doc.kind, doc.data, urlProblem) : null), [doc]);
  /** For the boxes of the panels: an address stays there as it was typed, also one that is wrong. (A picture is shown there, too) */
  const written = useMemo(() => (doc ? harmless(doc.kind, doc.data, (value: string, type: string) => (type === 'image' ? urlProblem(value, type) : null)) : null), [doc]);
  const [marked, pale] = useMemo(() => {
    if (!doc || !safe || (doc.locked && !doc.changed)) return [null, []];
    const { lists } = markDocument(doc.kind, safe);
    const { data, wordless } = named(safe, lists);
    return [markDocument(doc.kind, data), wordless];
  }, [doc, safe]);
  const shown = marked ? marked.data : safe;
  const belowShown = useMemo(() => below && harmless(below.kind, below.data, urlProblem), [below]);
  const photoAt = useCallback((href?: string) => tiles[href || '']?.photo || null, [tiles]);

  // find, in what was just drawn, where every field ended up
  useLayoutEffect(() => {
    const root = page.current;
    if (!root || typing.current) return;
    const header = document.querySelector<HTMLElement>('.site-header');
    document.documentElement.style.setProperty('--cms-top', `${header ? header.offsetHeight : 0}px`);
    // What moves on the homepage, and on a page beneath the menus, is public/site.js. (A text that is edited stands still)
    if (below || doc?.kind === 'home' || (doc?.kind === 'site' && !doc.view)) document.dispatchEvent(new Event('drawn'));
    const fields: Field[] = doc && marked ? marked.fields : [];
    // (a programme of the homepage shows the photo of its page, and has a focal point of its own for it)
    places.current = locate(root, fields, ({ type, path, owner }) => (type === 'image' || type === 'video' ? valueAt(doc!.data, path) : type === 'focus' ? photoAt(valueAt(doc!.data, [...owner, 'href']))?.src : null));
    // (in a text PageText.tsx does it)
    const [SIGNS, ours] = [['data-cms-open', 'data-cms-sel', 'data-cms-pale'], (el: Element) => !el.closest('.cms-text')];
    for (const sign of SIGNS) Array.from(root.querySelectorAll(`[${sign}]`)).filter(ours).forEach((el) => el.removeAttribute(sign));
    for (const at of pale) places.current.get(at)?.forEach((el) => el.setAttribute('data-cms-pale', ''));
    const thing = open && /\d$/.test(open.at) ? elementOf(places.current, open.at) : null;
    (thing?.matches('li') ? thing.firstElementChild : thing)?.setAttribute('data-cms-sel', '');
    holdMenu(thing);
    const at = again.current;
    again.current = '';
    if (at) type(drawnAt(places.current, at), at, 'end');
  });

  const turn = doc?.turn;
  useEffect(() => {
    if (turn !== undefined) post({ type: 'drawn' });
  }, [turn, post]);
  // what the settings of the site were opened for: an entry of the menu, some words of the footer, or the looks of the whole site
  const focused = useRef('');
  useEffect(() => {
    if (!doc?.focus || doc.kind !== 'site' || doc.locked || focused.current === `${doc.turn} ${doc.focus}`) return;
    focused.current = `${doc.turn} ${doc.focus}`;
    const at = doc.focus === MENUS ? '' : doc.focus;
    const isThing = !at || !!fieldsAt(doc.kind, pathOf(at)).fields;
    if (isThing || !type(drawnAt(places.current, at), at, 'all')) show(isThing ? at : around(at));
  }, [doc, type, show]);

  // where the menu is folded away it unfolds for its panel, and that of an entry
  const isMenu = !!open && !!doc?.menus && /^(nav([.]|$)|button$|$)/.test(open.at);
  useEffect(() => {
    const toggle = document.querySelector<HTMLElement>('.nav-toggle');
    if (!isMenu || !toggle?.offsetWidth) return;
    const isUnfolded = () => document.documentElement.classList.contains('nav-open');
    if (!isUnfolded()) toggle.click();
    return () => (isUnfolded() && !document.querySelector('.site-nav .cms-typing') ? toggle.click() : undefined); // (nor while a word of it is typed)
  }, [isMenu]);
  // and the entry stands over the panel that comes from below (it scrolls by itself, not with the page)
  useEffect(() => {
    if (isMenu && open!.at && document.documentElement.classList.contains('nav-open')) (open!.at === 'button' ? document.querySelector('.site-nav > .bar-button') : elementOf(places.current, open!.at))?.scrollIntoView({ block: 'nearest' });
  }, [isMenu, open]);

  // in an earlier version, what is another than before is marked, and the first of it is in sight
  const changed = doc?.changed;
  useEffect(() => {
    const isText = doc?.kind === 'page' || doc?.kind === 'story';
    const all = () => Array.from(document.querySelectorAll(`[${CHANGED}]`));
    all().forEach((el) => el.closest('.cms-text') || el.removeAttribute(CHANGED));
    if (!changed) return;
    for (const at of changed.map((path) => path.join('.'))) {
      if (isText && at.startsWith('body')) continue; // (PageText.tsx does it)
      const sign = !isText && holderFor(at, BEHIND);
      const el = sign ? document.querySelector(sign) : elementOf(places.current, at) || (isText ? document.querySelector(holderFor(at, SEEN_AT) || '.page-hero') : elementOf(places.current, around(at)));
      // (under a photo or a film nothing would be seen of it)
      (el?.matches('img, video') ? el.parentElement : el)?.setAttribute(CHANGED, '');
    }
    // (once the text is there, too)
    const later = requestAnimationFrame(() => {
      const isSeen = (el: Element) => el.getBoundingClientRect().bottom > 120 && el.getBoundingClientRect().top < window.innerHeight - 60;
      if (!all().some(isSeen)) all()[0]?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(later);
  }, [changed, doc?.kind, doc?.formKey]);

  // the page that lists the stories has those that were published since the website was built, and not the ones taken off
  const newer = doc?.stories;
  const list = useMemo(() => {
    if (!newer) return stories;
    const cards = Object.entries(newer).flatMap(([id, story]) => (story ? [cardOf(slugOf(id), harmless('story', story, urlProblem))] : []));
    return [...stories.filter(({ slug }) => !(`story.${slug}` in newer)), ...withNotes(cards)] as StoryCard[];
  }, [stories, newer]);
  const themes = useMemo(() => [...new Set(list.flatMap(({ tags }) => tags))].sort(), [list]);

  const index = doc ? doc.index : null;
  const phone = !!doc?.phone;
  const forms: FormContext = useMemo(
    () => ({
      index: index || [],
      photoAt,
      themes,
      phone,
      onPhone: (on) => post({ type: 'phone', on }),
      say: (words, canUndo) => setNote({ words, canUndo }),
      pick: (many) =>
        new Promise((done) => {
          const id = ++pickCount.current;
          picks.current.set(id, done);
          post({ type: 'pick', id, many: !!many });
        }),
      way(href) {
        const to = destination(href, 'zh');
        return to ? () => post({ type: 'open', ...to }) : undefined;
      },
    }),
    [index, photoAt, themes, phone, post],
  );
  if (!doc || !shown) return <style dangerouslySetInnerHTML={{ __html: frameCss }} />;

  const site = doc.kind === 'site' ? shown : harmless('site', doc.site || builtSite, urlProblem);
  const home = withNotes(doc.kind === 'home' ? shown : below?.kind === 'home' ? belowShown : harmless('home', doc.home || builtHome, urlProblem));
  siteNow.current = doc.kind === 'site' ? safe : site;
  const patch: Change = (path, value, step) => send({ type: 'patch', path, step, ...(value === undefined ? { remove: true } : { value }) });
  const about = { site, home, stories: list, tiles };

  if (!typing.current)
    drawing.current = (
      <Guard key={seen} watch={doc.data} onBroken={(why) => post({ type: 'broken', why })}>
        {below ? (
          <Page {...about} kind={below.kind} docId={below.docId} view="" doc={withNotes(belowShown)} />
        ) : (
          <Page
            {...about}
            kind={doc.kind}
            docId={doc.docId}
            view={doc.view}
            doc={withNotes(shown)}
            text={(doc.kind === 'page' || doc.kind === 'story') && <PageText key={doc.turn} info={{ kind: doc.kind, doc: safe, written, file: slugOf(doc.docId), site, tiles }} stamp={doc.formKey} readOnly={doc.locked} asked={asked} changed={doc.changed || undefined} isNew={doc.focus === 'body'} stand={doc.stand} dirty={doc.dirty} onStand={post} onChange={patch} />}
          />
        )}
      </Guard>
    );

  /** Is a thing in the settings of the site, and not on the page that is open? */
  const isOfSite = (at: string) => (doc.kind === 'site' ? at.split('.')[0] !== VIEWS[doc.view] : /^(look|button|footer|nav[.].*)?$/.test(at));
  const nameOf = (at: string) => (doc.kind === 'home' && !isOfSite(at) ? titleOf('home', safe, at) : titleOf('site', siteNow.current, at));
  const openThing = (at: string) => {
    typing.current?.end();
    if (isOfSite(at) && !doc.menus) openSite(at);
    else show(at);
  };
  parts.current = [
    ['footer', '.site-footer', '.footer-brand h2'],
    ...(doc.kind === 'home' ? Object.keys(BANDS).map((at): Part => [at, holderOf(at), at === 'hero' ? undefined : `${holderOf(at)} h2`]) : []),
    ...(doc.view ? [[VIEWS[doc.view], 'main', '.page-hero h1'] as Part] : []),
  ];

  return (
    <Forms.Provider value={forms}>
      <style dangerouslySetInnerHTML={{ __html: frameCss }} />
      {/* the looks of the whole site stand on the page alone, so that a picture of another one is not in them (pages/_document.tsx has them on the root) */}
      <div ref={page} className={`cms-page ${siteClasses(site.look)}`.trim()}>
        {drawing.current}
      </div>
      {!doc.locked && <SiteCogs nav={site.nav} parts={parts.current} places={places} titleOf={nameOf} onOpen={openThing} onNewStory={doc.view === 'stories' && !doc.menus ? () => post({ type: 'new-story' }) : undefined} />}
      {open &&
        createPortal(
          <SiteDrawer
            page={{ kind: doc.kind, docId: doc.docId, view: doc.view, doc: safe, written, stories: list, tiles, site: siteNow.current, home: doc.kind === 'home' ? safe : home }}
            at={open.at}
            aim={open}
            elementOf={(at) => elementOf(places.current, at)}
            onOpen={show}
            onChange={(path, value, step) => patch(path, value, step || newStep())}
            onList={({ list, ...change }) => send({ type: 'list', path: pathOf(list), step: newStep(), ...change })}
            onClose={() => setOpen(null)}
          />,
          document.body,
        )}
      {note && createPortal(<Note words={note.words} onUndo={note.canUndo ? () => post({ type: 'undo' }) : undefined} onEnd={() => setNote(null)} />, document.body)}
      {createPortal(<Tips />, document.body)}
      {!doc.locked && <Glance />}
    </Forms.Provider>
  );
}
