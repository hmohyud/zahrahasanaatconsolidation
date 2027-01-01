/**
 * Proves the editor's own screens by drawing the real ones (the whole editor:
 * list, page editor, sign-in, people) on a stand-in for the browser and using
 * them the way people do: clicking buttons, typing on the page, and having a
 * second person change things from "another computer".
 *
 *   - one person publishes, and is asked to sign in again first when their
 *     sign-in is old, with nothing lost on the way;
 *   - a draft left in the database from before never takes the place of the
 *     page: the editor says that it is there, and whether it is what is shown;
 *   - the document list keeps itself fresh, so a change someone else made can
 *     be worked with, and unpublished work is never thrown away to do it;
 *   - a page that somebody changed in the repository after it was published
 *     here opens as it is there, so that publishing it again does not undo that;
 *   - nothing that cannot be opened or drawn locks a document, whether it is a
 *     draft, what this computer keeps or what was published;
 *   - work inside the page frame counts as activity, and the editor remembers
 *     the person (no idle sign-out; a sign-in is asked for again after 30 days);
 *   - unpublished changes are kept on this computer on every way out, without asking;
 *   - what can be undone on a page stays with it while other pages are looked at, and never undoes somebody else's change;
 *   - Back and Forward go from page to page, the address says which one is open, and the editor opens where one left off;
 *   - a page that is on the website can always be taken off it, and is never
 *     opened as an empty page;
 *   - pages that were changed one after the other are published together, but never one on which
 *     something has to be decided first;
 *   - a new page finds a web address that is free, whatever its title;
 *   - a change cannot be published while one of its pictures cannot be shown;
 *   - what the publish step would refuse is refused here first;
 *   - the list of people still takes two owners, each with a recent sign-in.
 *
 * Nothing leaves this computer: the store is the editor's own demo store, and
 * the "website" is a handful of made-up pages.   Run: npx tsx cms/tests/editor.test.ts
 * No section needs another one, so they run in four processes at the same time ("2/4" after the name: only the second quarter).
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

// a small stand-in for the browser's page and events (it comes with the project's packages, and describes itself under another name)
const domino: any = require('@mixmark-io/domino');

const EDITOR = 'https://editor.test';
const PREVIEW = 'https://preview.test';
process.env.NEXT_PUBLIC_CMS_PREVIEW_ORIGIN = PREVIEW;
process.env.NEXT_PUBLIC_CMS_EDITOR_ORIGIN = EDITOR;
process.env.NEXT_PUBLIC_CMS_BUILD = '1';
delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID; // the demo store, never a real project
delete process.env.NEXT_PUBLIC_BASE_PATH;

const g: any = globalThis;
const LF = String.fromCharCode(10);
const [part, parts] = (process.argv[2] || '0/0').split('/').map(Number);
let failures = 0;
const check = (ok: any, what: string) => {
  if (!ok) {
    failures++;
    console.log('  FAIL', what);
  }
};

/* ---------------------------------------------------------------- a stand-in browser */

function storage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    // as a browser's: what is stored can be gone through by number
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    get length() {
      return m.size;
    },
  };
}
/** What a tab was shown one after the other. As in a browser, a page hears a moment later that Back or Forward was pressed */
function historyOf(w: any) {
  let all = [{ state: null as any, href: w.location.href }];
  let at = 0;
  const history = {
    get state() {
      return all[at].state;
    },
    get length() {
      return all.length;
    },
    pushState(state: any, _: string, url: string) {
      w.location.href = url;
      all = [...all.slice(0, ++at), { state, href: w.location.href }];
    },
    replaceState(state: any, _: string, url: string) {
      w.location.href = url;
      all[at] = { state, href: w.location.href };
    },
    go(by: number) {
      setTimeout(() => {
        if (!all[at + by]) return void (history.hasLeft = true);
        at += by;
        w.location.href = all[at].href;
        w.dispatchEvent(Object.assign(new w.Event('popstate'), { state: all[at].state }));
      }, 0);
    },
    back: () => history.go(-1),
    forward: () => history.go(1),
    /** Back was pressed where nothing of the editor comes before */
    hasLeft: false,
  };
  return history;
}
function makeWindow(address: string): any {
  const w: any = domino.createWindow('<!doctype html><html><head></head><body><div id="root"></div></body></html>', address);
  w.localStorage = storage();
  w.sessionStorage = storage();
  Object.defineProperty(w, 'history', { value: historyOf(w), configurable: true });
  // what it lacks, and the pages of the website use
  w.scrollTo = () => undefined;
  w.HTMLElement.prototype.scrollIntoView = () => undefined;
  w.HTMLElement.prototype.getBoundingClientRect ||= () => ({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.getSelection = () => ({ removeAllRanges() {}, addRange() {} });
  w.document.createRange = () => ({ selectNodeContents() {}, collapse() {} });
  Object.getPrototypeOf(w.document.querySelectorAll('p')).forEach = Array.prototype.forEach;
  Object.defineProperty(w.HTMLFormElement.prototype, 'q', {
    configurable: true,
    get() {
      return this.querySelector('[name="q"]');
    },
  });
  return w;
}
const win = makeWindow(`${EDITOR}/cms.html`);
g.window = win;
g.document = win.document;
g.ResizeObserver = g.IntersectionObserver = class {
  observe() {}
  disconnect() {}
};
g.requestAnimationFrame = (fn: () => void) => setTimeout(fn, 0);
g.cancelAnimationFrame = clearTimeout;
Object.defineProperty(g, 'navigator', { value: win.navigator, configurable: true, writable: true });
for (const name of ['HTMLElement', 'HTMLIFrameElement', 'Node', 'NodeFilter', 'Element', 'Event', 'CustomEvent', 'MouseEvent']) g[name] = win[name];

// each page frame gets a pretend window that just keeps what the editor sends it
const frameWindows = new WeakMap<any, any>();
Object.defineProperty(win.HTMLIFrameElement.prototype, 'contentWindow', {
  configurable: true,
  get() {
    if (!frameWindows.has(this)) {
      const got: any[] = [];
      frameWindows.set(this, { got, postMessage: (m: any) => void got.push(m) });
    }
    return frameWindows.get(this);
  },
});

// "Are you sure?" questions: what was asked, and what the person answers
let asked: string[] = [];
let answer = true;

// the clock can be moved forward, and repeating timers are run by hand
let ahead = 0;
const realNow = Date.now.bind(Date);
Date.now = () => realNow() + ahead;
let timers: { id: number; fn: () => void; ms: number }[] = [];
let timerIds = 0;
g.setInterval = (fn: () => void, ms: number) => {
  timers.push({ id: ++timerIds, fn, ms });
  return timerIds;
};
g.clearInterval = (id: number) => {
  timers = timers.filter((x) => x.id !== id);
};

// the made-up website the editor was "built" with
const p = (...children: any[]) => ({ type: 'p', children });
const t = (text: string, extra: any = {}) => ({ type: 'text', text, ...extra });
const body = (...paragraphs: string[]) => ({ type: 'root', children: paragraphs.map((x) => p(t(x))) });
const page = (title: string, ...paragraphs: string[]) => ({ title, body: body(...paragraphs) });
const SITE: Record<string, { kind: string; title: string; data: any }> = {
  'page.about': { kind: 'page', title: 'About us', data: page('About us', 'Original about text.') },
  'page.contact': { kind: 'page', title: 'Contact us', data: page('Contact us', 'Original contact text.') },
  'story.story-camp': { kind: 'story', title: 'Medical camp', data: page('Medical camp', 'Original story text.') },
  // the real homepage and menus, so these two always are what the editor's checks expect of them
  'settings.home': { kind: 'home', title: 'Homepage', data: JSON.parse(fs.readFileSync(path.join('content', 'settings', 'home.json'), 'utf8')) },
  'settings.site': { kind: 'site', title: 'Menus & footer', data: JSON.parse(fs.readFileSync(path.join('content', 'settings', 'site.json'), 'utf8')) },
};
let files: Record<string, any> = {};
const NOT_ANSWERING = { status: 503 };
const LONG_AGO = Date.UTC(2026, 5, 1); // when somebody last changed any of these pages in the repository
function siteFiles() {
  const out: Record<string, any> = {
    '/cms-data/zh/index.json': Object.entries(SITE).map(([id, d]) => ({ id, kind: d.kind, title: d.title, changed: LONG_AGO })),
    '/cms-data/zh/media.json': [],
  };
  for (const [id, d] of Object.entries(SITE)) out[`/cms-data/zh/${id}.json`] = d.data;
  return out;
}
g.fetch = async (url: any) => {
  const file = files[String(url)];
  if (file === undefined) return { ok: false, status: 404, json: async () => null };
  if (file === NOT_ANSWERING) return { ok: false, status: 503, json: async () => null };
  return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(file)) };
};

/* ---------------------------------------------------------------- the tests */

async function main() {
  const React: any = (await import('react')).default;
  g.React = React; // the website's own components are written for a build that supplies this
  const { createRoot } = await import('react-dom/client');
  const act: (fn: () => Promise<void>) => Promise<void> = React.act;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  // React also prints what it catches; the sections that break a document on purpose switch that off for a moment
  const realError = console.error;
  let quiet = false;
  console.error = (...args: any[]) => {
    // (the pictures in a drawer are made as a server would, and React then says this about the head of a page)
    if (!quiet && !String(args[0]).includes('useLayoutEffect does nothing on the server')) realError(...args);
  };

  const { getBackend } = await import('../backend');
  const { createDemoBackend } = await import('../backend/demo');
  const admin: any = await import('../admin/AdminApp');
  const editor: any = await import('../admin/DocEditor');
  const { whatIsWrong } = await import('../admin/NoEmail');
  const util: any = await import('../admin/util');
  const { css } = await import('../admin/styles');
  const { validateDoc } = await import('../shared/validate.mjs');
  const { LIMITS } = await import('../shared/schema.mjs');
  const AdminApp = admin.default;
  const backend: any = getBackend();
  const elsewhere: any = createDemoBackend(); // the same store, reached from "another computer": this window is never told
  const KEY = 'zh-cms-demo';
  const ME = 'second.owner@example.org'; // the person at the editor here
  const OTHER = 'first.owner@example.org'; // another owner, at another computer

  const readDb = () => JSON.parse(win.localStorage.getItem(KEY) || '{}');
  const editDb = (change: (db: any) => void) => {
    const db = readDb();
    change(db);
    win.localStorage.setItem(KEY, JSON.stringify(db));
  };
  const stored = (id: string) => (readDb().docs || {})[`zh/${id}`] || null;
  /** Something done by the other owner, on another computer. */
  async function other<T>(what: () => Promise<T>): Promise<T> {
    editDb((db) => (db.who = 0));
    try {
      return await what();
    } finally {
      editDb((db) => (db.who = 1));
    }
  }
  const ref = (id: string) => ({ id, kind: SITE[id] ? SITE[id].kind : id.startsWith('story.') ? 'story' : 'page', title: SITE[id] ? SITE[id].title : id });
  /** Puts a document straight into the store, as an earlier or a modified copy of the editor could. */
  const plant = (id: string, parts: { draft?: any; pending?: any; published?: any; meta?: any }) =>
    editDb((db) => {
      db.docs = db.docs || {};
      const r = ref(id);
      db.docs[`zh/${id}`] = {
        meta: { id, kind: r.kind, title: r.title, rev: 1, publishedRev: 0, pendingRev: 0, hasDraft: parts.draft !== undefined, deleted: false, by: OTHER, at: realNow(), ...(parts.meta || {}) },
        draft: parts.draft === undefined ? null : parts.draft,
        pending: parts.pending === undefined ? null : parts.pending,
        published: parts.published === undefined ? null : parts.published,
        history: [],
      };
    });
  /** The record of a change that was still waiting for approval when that ended (the other owner's, unless said otherwise). */
  const waiting = (extra: any = {}) => ({ rev: 1, pendingRev: 1, pendingBy: OTHER, pendingAt: realNow(), pendingAction: 'publish', hasDraft: false, ...extra });

  const settle = async (rounds = 8) => {
    for (let i = 0; i < rounds; i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
  };
  const $ = (sel: string): any => win.document.querySelector(sel);
  const $$ = (sel: string): any[] => Array.from(win.document.querySelectorAll(sel));
  // a space that doesn't break reads as any other (lib/words.tsx)
  const text = (el: any) => (el ? String(el.textContent).split(/[ \u00a0]+/).join(' ').trim() : '');
  /** What something says, with what is behind each (?) in it */
  const said = (el: any) => (el ? [text(el), ...Array.from(el.querySelectorAll('.cms-why')).map((why: any) => why.getAttribute('data-tip'))].join(' ') : '');
  const pane = () => said($('.cms-main'));
  /** A button, by what is written on it, or by its name where it only has a picture. `where`: only in there */
  const button = (label: string, where = '') => $$(`${where} button`.trim()).find((b) => text(b) === label || b.getAttribute('aria-label') === label) || null;
  const isOff = (b: any) => b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';
  const off = (label: string, where = '') => !!button(label, where) && isOff(button(label, where));
  async function tap(el: any) {
    if (!el) throw new Error(`nothing to click (the screen says: ${pane().slice(0, 200)})`);
    // (a browser sends the form when its button is clicked)
    const form = el.getAttribute('type') === 'submit' && el.closest('form');
    await act(async () => {
      el.dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
      if (form) form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  }
  /** Clicks something, and answers whatever the editor asks about it. */
  async function click(el: any) {
    await tap(el);
    await answerAll();
  }
  async function answerAll() {
    for (let box = $('.cms-ask'); box; box = $('.cms-ask')) {
      ahead += 1000; // it takes a moment to read
      asked.push(said(box.closest('.cms-dialog').querySelector('.cms-dialog-head')));
      const buttons = box.querySelectorAll('button');
      await tap(buttons[answer ? 0 : buttons.length - 1]);
    }
  }
  async function press(label: string, where = '') {
    const b = button(label, where);
    if (!b) throw new Error(`there is no "${label}" button (the screen says: ${pane().slice(0, 200)})`);
    if (isOff(b)) throw new Error(`the "${label}" button is switched off`);
    await click(b);
  }
  /** The rows of "Earlier versions" (without that of the changes that are not published), and what each is called */
  const rows = () => $$('.cms-version').filter((row) => !row.querySelector('.cms-btn--danger')).map((row) => ({ says: text(row.querySelector('strong')), row }));
  /** Shows the version whose row says this, or is so far down */
  async function lookAt(which: string | number) {
    if (!$('.cms-versions')) await press('Earlier versions');
    const found = typeof which === 'number' ? rows()[which] : rows().find((one) => one.says === which);
    if (!found) throw new Error(`there is no version "${which}" (${rows().map((one) => one.says).join(' | ')})`);
    await click(found.row.querySelector('button.cms-version-row'));
  }
  async function bringBack(which: string | number) {
    await lookAt(which);
    await press('Bring back');
  }
  /** Changes one of the editor's own boxes. (React only notices a value set the way a browser sets it.) */
  async function setBox(input: any, name: 'value' | 'checked', value: any, event: string) {
    let proto = Object.getPrototypeOf(input);
    while (proto && !Object.getOwnPropertyDescriptor(proto, name)) proto = Object.getPrototypeOf(proto);
    await act(async () => {
      (Object.getOwnPropertyDescriptor(proto, name) as any).set.call(input, value);
      input.dispatchEvent(new win.Event(event, { bubbles: true }));
    });
    await settle(2);
  }
  const typeInto = (input: any, value: string) => setBox(input, 'value', value, 'input');
  const tickBox = (input: any) => setBox(input, 'checked', true, 'click');
  /** Opens "All pages" (unless it is open already) and finds a page in it. Clicking anything in it closes it again. */
  async function listed(title: string) {
    if (!$('.cms-drop[aria-label="All pages"]') && button('All pages')) await press('All pages');
    return $$('.cms-drop .cms-nav-item').find((b) => text(b.querySelector('.cms-nav-name')) === title) || null;
  }
  async function badge(title: string) {
    const item = await listed(title);
    return item ? text(item.querySelector('.cms-badge')) : '(not listed)';
  }
  /** The button for a new page (0) or story (1), in "All pages". */
  async function newButton(which: 0 | 1) {
    await listed('Homepage');
    return $$('.cms-pages-head button')[which];
  }
  /** Shows the pages taken off the website too, in "All pages". */
  async function showRemoved() {
    await listed('Homepage');
    await click($('.cms-drop .cms-nav-off'));
  }
  /** What this computer keeps of a page's unpublished changes (written a moment after typing, and at once when the tab is hidden). */
  const kept = (id: string): any => {
    for (let i = 0; i < win.localStorage.length; i++) {
      const k = win.localStorage.key(i);
      if (k && k.endsWith(`|zh|${id}`)) return JSON.parse(win.localStorage.getItem(k)).data;
    }
    return null;
  };
  const status = () => text($('.cms-status'));
  /** What the status says to whoever rests the pointer on it. */
  const detail = () => ($('.cms-status') && $('.cms-status').getAttribute('data-tip')) || '';
  /** The page has changes of its own: just made (being kept), or kept on this computer. */
  const changed = () => ['Saving…', 'Saved here'].includes(status());
  /** The page is as the website has it, or will have it in a few minutes. */
  const asPublished = () => ['On the website', 'Online soon', 'Published'].includes(status());
  /** What is on the website of a document, written out */
  const published = (id: string) => JSON.stringify(stored(id)?.published || '');
  /** One of the lines above the page: 'draft' a draft was left in the database; 'newer' the page was changed elsewhere since these changes were begun; 'email' nobody was emailed. */
  const line = (name: string) => said($(`.cms-line[data-line="${name}"]`));
  const problems = () => said($('.cms-problems'));
  const notice = () => $$('.cms-notice').map(said).join(' ');
  const frame = () => $('iframe');
  const sentToFrame = (): any[] => (frame() ? frame().contentWindow.got : []);
  const shown = (): any => [...sentToFrame()].reverse().find((m) => m.type === 'doc') || null;
  const shownText = () => (shown() ? JSON.stringify(shown().data) : '');
  /** Which opening of a page the page's window is at: one that is opened again has another. */
  const turn = () => (shown() ? shown().turn : 0);
  let seq = 0;
  async function fromFrame(message: any, origin = PREVIEW, source?: any) {
    const ev: any = new win.Event('message');
    ev.data = { source: 'zh-cms-frame', turn: turn(), ...message };
    ev.origin = origin;
    ev.source = source || frame().contentWindow;
    await act(async () => {
      win.dispatchEvent(ev);
    });
    await settle(3);
    await answerAll();
  }
  /** Lets the page's window say that it has loaded. It says so once: the window stays, whatever page is opened. */
  const loaded = new WeakSet<any>();
  async function frameReady() {
    if (!frame() || loaded.has(frame())) return;
    loaded.add(frame());
    await fromFrame({ type: 'ready' });
  }
  /** Opens a document from the list. */
  async function openDoc(title: string) {
    await click(await listed(title));
    await frameReady();
  }
  /** Throws away the changes that are not published. */
  async function discard() {
    await press('Earlier versions');
    await press('Throw away', '.cms-versions');
    if ($('.cms-dialog')) await press('Close');
  }
  /** Types on the page, the way the page frame reports it. */
  async function typeOnPage(...paragraphs: string[]) {
    seq += 1;
    await fromFrame({ type: 'patch', seq, path: ['body'], value: body(...paragraphs) });
  }
  /** "Take off the website" and "Put back on the website" among the settings of the page, which are in its window. */
  const takeOff = () => fromFrame({ type: 'take-off' });
  const putBack = () => fromFrame({ type: 'put-back' });
  /** Types a code into the box that asks for one: its sixth digit sends it. */
  async function enterCode(code: string) {
    await typeInto($('.cms-dialog .cms-code'), code.slice(0, 5));
    await typeInto($('.cms-dialog .cms-code'), code);
  }
  /** The other owner sits down at this computer (the demo's own button). */
  async function switchPerson() {
    await press('Switch person');
    await settle();
  }
  async function tick(ms: number) {
    for (const timer of timers.filter((x) => x.ms === ms)) {
      await act(async () => {
        timer.fn();
      });
    }
    await settle();
  }
  async function happen(name: string, target: any = win) {
    await act(async () => {
      target.dispatchEvent(new win.Event(name));
    });
    await settle();
  }
  /** The person returns to the editor's window after a while away. */
  async function comeBack() {
    ahead += 40_000;
    await happen('focus');
  }

  let root: any = null;
  async function stop() {
    if (root) {
      await act(async () => {
        root.unmount();
      });
    }
    root = null;
  }
  /**
   * A fresh browser tab: the second owner signs in. `before` sets up what is
   * already in the store (or on the "website") when the editor opens.
   */
  async function start(before: () => void = () => undefined) {
    await stop();
    win.localStorage.clear();
    newTab();
    delete win.__cmsMedia;
    delete win.document.visibilityState;
    files = siteFiles();
    asked = [];
    answer = true;
    ahead = 0;
    timers = [];
    quiet = false;
    backend.mode = 'demo';
    editDb((db) => (db.who = 1));
    before();
    root = createRoot(win.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(AdminApp));
    });
    await settle();
    await press(backend.mode === 'demo' ? 'Open the demo' : 'Sign in with Google');
    await frameReady();
  }
  function newTab(address = '') {
    win.sessionStorage.clear();
    win.location.href = `${EDITOR}/cms.html${address}`;
    Object.defineProperty(win, 'history', { value: historyOf(win), configurable: true });
  }
  /** Closes the tab and opens the editor again, keeping what this computer stores. Or loads the same tab again */
  async function reopenTab({ address = '', isReload = false } = {}) {
    await stop();
    if (!isReload) newTab(address);
    else win.history.replaceState({ url: '/cms', __N: true }, '', win.location.hash || 'cms.html'); // (Next.js does this on every load)
    root = createRoot(win.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(AdminApp));
    });
    await settle();
    // the demo may still be signed in, as a real tab would be
    const signIn = button(backend.mode === 'demo' ? 'Open the demo' : 'Sign in with Google');
    if (signIn) await click(signIn);
    await frameReady();
  }
  /** Replaces one of the store's operations for a while (to count calls, hold an answer back, or make it fail). */
  function swap(name: string, replacement: (real: (...args: any[]) => any) => (...args: any[]) => any) {
    const real = backend[name];
    backend[name] = replacement(real.bind(backend));
    return () => {
      backend[name] = real;
    };
  }
  /** Holds back the answer of one of the store's operations (the store itself has the change at once). */
  function holdBack(name: string) {
    let let_go: () => void = () => undefined;
    const undo = swap(name, (real) => async (...args: any[]) => {
      const result = await real(...args);
      await new Promise<void>((r) => (let_go = r));
      return result;
    });
    return {
      undo,
      async answer() {
        await act(async () => {
          let_go();
        });
        await settle();
      },
    };
  }

  let sections = 0;
  async function section(name: string, run: () => Promise<void>) {
    if (sections++ % parts !== part - 1) return;
    const before = failures;
    try {
      await run();
    } catch (e: any) {
      failures++;
      console.log('  FAIL', `stopped with "${String((e && e.message) || e).slice(0, 300)}"`);
    }
    quiet = false;
    console.log(`${failures === before ? 'ok  ' : 'FAIL'} ${name}`);
  }

  /* ---- the list keeps itself fresh (#7, #46) */

  await section('the list shows what someone else did, without reloading', async () => {
    await start();
    check(text($('.cms-where')).includes('Homepage') && !!frame(), `the editor opens on the homepage ("${text($('.cms-where'))}")`);
    check((await listed('About us')) && (await badge('About us')) === '', 'the list starts with the pages of the website');
    await other(() => elsewhere.publish('zh', { ...ref('page.about'), title: 'About the charity' }, 'publish', page('About the charity', 'Text by the other owner.'), 0));
    check(!!(await listed('About us')), 'nothing has told this window yet (so the next check is a real one)');
    await comeBack();
    check(!!(await listed('About the charity')) && !(await listed('About us')), 'coming back to the window shows it');

    await other(() => elsewhere.publish('zh', { ...ref('page.contact'), title: 'Contact and opening hours' }, 'publish', page('Contact and opening hours', 'New text.'), 0));
    await tick(60_000);
    check(!!(await listed('Contact and opening hours')) && !(await listed('Contact us')), 'the list is read again every minute, so a page published under a new title is listed under it');

    let reads = 0;
    const undo = swap('listDocs', (real) => (...args) => {
      reads++;
      return real(...args);
    });
    try {
      await happen('focus'); // a click from the page back onto the editor's own buttons, moments after the last read
      check(reads === 0, `a list read moments ago is not read again just because the window was clicked into (${reads} reads)`);
      win.document.visibilityState = 'hidden';
      ahead += 61_000;
      await tick(60_000);
      await happen('visibilitychange', win.document);
      check(reads === 0, `a hidden window does not keep reading the list (${reads} reads)`);
      delete win.document.visibilityState;
      await happen('visibilitychange', win.document);
      check(reads === 1, `becoming visible again reads it at once (${reads} reads)`);
    } finally {
      undo();
    }
  });

  await section('a document opens from its newest record', async () => {
    await start();
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'Text the other owner published.'), 0));
    // no coming back, no minute passing: the list on screen still knows nothing of it
    await openDoc('About us');
    check(shownText().includes('Text the other owner published.') && asPublished() && detail().startsWith(`Published just now by ${OTHER}`), `what was published meanwhile is what opens ("${status()}", "${detail()}")`);
    await typeOnPage('Text the other owner published.', 'And a line of mine.');
    await press('Publish');
    check(stored('page.about').meta.publishedRev === 2 && stored('page.about').meta.publishedBy === ME && !asked.length && !problems(), `and a change to it can be published straight away (${problems() || asked.join() || 'no error'})`);
  });

  await section('reading the list again never throws away unpublished work', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My own unpublished words.');
    check(changed(), `typing on the page marks it changed ("${status()}")`);
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'The other owner got there first.'), 0));
    const before = turn();
    await comeBack();
    await tick(60_000);
    check(turn() === before && shownText().includes('My own unpublished words.') && changed(), 'the open page and its unpublished words are left exactly as they were');
    check(line('newer').startsWith(`${OTHER} changed this page`) && !!button('Show theirs') && !!button('Keep mine'), `a line above it says who changed it, with the two ways on ("${line('newer')}")`);

    // theirs is looked at, and mine comes back
    await press('Show theirs');
    check(asked.length === 0 && turn() === before && shownText().includes('The other owner got there first.') && asPublished() && !line('newer') && kept('page.about') === null, `theirs takes its place, without a question ("${status()}")`);
    await press('Undo', '.cms-notice');
    check(shownText().includes('My own unpublished words.') && changed() && !!line('newer'), 'Undo brings mine back, as what it was: begun before theirs');
    await press('Keep mine');
    await happen('pagehide');
    check(asked.length === 0 && turn() === before && shownText().includes('My own unpublished words.') && changed() && !line('newer') && !!kept('page.about'), `and mine can stay ("${line('newer')}")`);
    await openDoc('Contact us');
    await openDoc('About us');
    check(!line('newer') && shownText().includes('My own unpublished words.'), 'which is asked once, not each time the page is opened');
    await press('Publish');
    check(asked.length === 0 && published('page.about').includes('My own unpublished words.') && stored('page.about').meta.publishedRev === 2, `and publishing it replaces theirs, as was said (${problems() || asked.join()})`);
  });

  await section('nothing is published over what someone else published meanwhile, unless the person says so', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My own unpublished words.');
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'The other owner got there first.'), 0));
    await press('Publish');
    check(problems().includes('this page was changed meanwhile'), `publishing over the other change is refused (${problems().slice(0, 80)})`);
    check(JSON.stringify(stored('page.about').published).includes('The other owner got there first.') && stored('page.about').meta.publishedRev === 1, 'nothing was overwritten');
    check(shownText().includes('My own unpublished words.') && changed(), 'and my words are still there');
    check(line('newer').includes('changed this page'), `the list was read again at once (the line above the page: "${line('newer').slice(0, 60)}")`);
    answer = false;
    await press('Publish');
    check(asked.length === 1 && asked[0].includes('changed after you started') && stored('page.about').meta.publishedRev === 1 && changed(), `publishing now asks first, and "no" changes nothing ("${asked.join()}")`);
    answer = true;
    await press('Publish');
    check(asked.length === 2 && !problems() && JSON.stringify(stored('page.about').published).includes('My own unpublished words.') && asPublished(), `"yes" publishes mine, knowingly replacing the other change (${problems() || status()})`);
    check(kept('page.about') === null, 'and this computer forgets what it kept, now that it is published');
    await typeOnPage('My own unpublished words.', 'One more line.');
    await press('Publish');
    check(asked.length === 2 && stored('page.about').meta.publishedRev === 3, `a next change of mine starts from my own version, so nothing is asked (${asked.length} questions)`);
  });

  await section('with nothing unsaved, a document someone else changed is simply opened again', async () => {
    await start();
    await openDoc('Contact us');
    check(asPublished() && detail() === 'Press to see it there' && shownText().includes('Original contact text.'), 'the page is open, as the website has always had it');
    await other(() => elsewhere.publish('zh', ref('page.contact'), 'publish', page('Contact us', 'New opening hours.'), 0));
    await comeBack();
    check(shownText().includes('New opening hours.') && detail().includes(`by ${OTHER}`), `the page shows what has just been published, and by whom ("${detail()}")`);
    check(notice().includes(`${OTHER} has just changed this page`), `it is said why the page was opened again ("${notice()}")`);

    // the other owner publishes once more at the very moment this one takes the page off the website
    await other(() => elsewhere.publish('zh', ref('page.contact'), 'publish', page('Contact us', 'Even newer opening hours.'), 1));
    await takeOff();
    check(!stored('page.contact').meta.deleted && stored('page.contact').meta.rev === 2, 'what came too late was refused');
    check(notice().includes(`Not done. ${OTHER} has just changed this page`) && shownText().includes('Even newer opening hours.'), `and the page is shown as it now stands, with the reason ("${notice()}")`);
  });

  await section('publishing reads the list again; an older reading never undoes a newer record', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('A sentence of mine.');
    await other(() => elsewhere.publish('zh', { ...ref('page.contact'), title: 'Contact and visits' }, 'publish', page('Contact and visits', 'Something else.'), 0));

    // the list happens to be read while the answer to my publishing is still on its way
    const before = turn();
    const held = holdBack('publish');
    try {
      await press('Publish');
      await comeBack();
      check(turn() === before && !line('newer') && !notice(), `my own version, read back early, raises no alarm ("${line('newer')}${notice()}")`);
      await held.answer();
    } finally {
      held.undo();
    }
    check(!line('newer') && !problems() && asPublished() && detail().includes(`by ${ME}`), `and publishing finishes as usual ("${status()}", "${detail()}")`);
    check((await badge('About us')) === '' && !!(await listed('Contact and visits')), `afterwards the list shows what others did meanwhile ("${await badge('About us')}")`);

    // a change of my own made in another window is a different matter: it is said after a moment
    const seconds = (n: number) =>
      act(async () => {
        await new Promise((r) => setTimeout(r, n * 1000));
      });
    await openDoc('Medical camp');
    const story = turn();
    await elsewhere.publish('zh', ref('story.story-camp'), 'publish', page('Medical camp', 'Published from my other window.'), 0);
    await comeBack();
    check(turn() === story && !notice(), 'at first nothing is said (it could still be this window finishing something)');
    await seconds(4.3);
    check(turn() > story && shownText().includes('Published from my other window.') && notice().startsWith('You changed this page in another window'), `a few seconds on, it is opened again ("${notice()}")`);
    await typeOnPage('And a line in this one.');
    await elsewhere.publish('zh', ref('story.story-camp'), 'publish', page('Medical camp', 'Once more from there.'), 1);
    await comeBack();
    await seconds(4.3);
    check(shownText().includes('And a line in this one.') && line('newer').startsWith('You changed this page in another window') && !!button('Show it') && !!button('Keep this'), `unless something was typed here: then one chooses ("${line('newer')}")`);
    await press('Show it');
    check(shownText().includes('Once more from there.') && !line('newer') && asPublished(), 'and sees the other one');

    const mine = { id: 'page.a', kind: 'page', title: 'A', rev: 5, publishedRev: 0, pendingRev: 0, hasDraft: true, deleted: false };
    const merged = util.mergeMetas({ 'page.a': mine }, [
      { ...mine, rev: 4, hasDraft: false },
      { ...mine, id: 'page.b', rev: 1 },
    ]);
    check(merged['page.a'] === mine && merged['page.b'].rev === 1, 'a slower, older reading does not replace a newer record, and new documents are added');
    check(util.mergeMetas(merged, [{ ...mine, rev: 5 }]) === merged, 'nothing changes when nothing is newer');
    check(util.mergeMetas(merged, [{ ...mine, rev: 6 }])['page.a'].rev === 6, 'a newer record replaces an older one');
  });

  /* ---- one person publishes, with a recent sign-in */

  /** The last sign-in was 13 hours ago: longer than publishing allows. */
  const signInTooOld = () => editDb((db) => (db.signedInAt = Date.now() - 13 * 60 * 60_000));
  await section('pages changed one after the other are published together, but none that has to be looked at first', async () => {
    const lines = () => $$('.cms-unpublished li').map((li) => text(li.querySelector('.cms-check')) + text(li.querySelector('span.cms-hint')));
    const box = (name: string) => $$('.cms-unpublished li').find((li) => text(li).startsWith(name)).querySelector('input');
    const send = () => click($('.cms-unpublished .cms-btn--primary'));
    await start();
    await openDoc('About us');
    await typeOnPage('About, changed.');
    check(!!button('Publish') && !button('Publish 1'), 'with only the open page changed, the button says no more than that');
    await openDoc('Contact us');
    await typeOnPage('Contact, changed.');
    await openDoc('Medical camp');
    check(!!button('Publish 2') && asPublished(), 'on a page without changes it tells of the two others');
    await press('Publish 2');
    check(lines().join() === 'About us,Contact us' && stored('page.about') === null, `they are listed first (${lines().join()})`);
    await setBox(box('Contact us'), 'checked', false, 'click');
    await send();
    check(published('page.about').includes('About, changed.') && stored('page.contact') === null, 'one that is taken out stays unpublished');
    check(kept('page.about') === null && !!kept('page.contact') && !$('.cms-unpublished') && notice().startsWith('Published.'), `and is still kept, the other is not ("${notice()}")`);
    check(stored('page.about').meta.publishedBy === ME && stored('page.about').meta.title === 'About us', 'it is published in my name, under its title');

    // with changes on the open page it is one of them, and one line tells of all
    await typeOnPage('A camp, changed.');
    await press('Publish 2');
    check(lines().join() === 'Medical camp,Contact us', `the open page comes first (${lines().join()})`);
    const hints = () => $$('.cms-unpublished .cms-link').map(text).join();
    const led = () => [...sentToFrame()].reverse().find((m) => m.type === 'go');
    check(hints() === 'No photo, no date, no theme', `what a story does without is said beside it (${hints()})`);
    await press(hints());
    check(led()?.path.join() === 'heroImage' && !$('.cms-unpublished'), `and leads to the first of it (${JSON.stringify(led())})`);
    await openDoc('About us');
    await press('Publish 2');
    await press(hints());
    await settle();
    check(text($('.cms-where')) === 'Medical camp' && shown().focus === 'heroImage' && led()?.path.join() === 'heroImage', `also from another page (${text($('.cms-where'))}, ${shown().focus})`);
    await press('Publish 2');
    await send();
    check(published('story.story-camp').includes('A camp, changed.') && published('page.contact').includes('Contact, changed.'), 'both are published');
    check(notice().startsWith('2 pages published') && $$('.cms-notice').length === 1 && status() === 'Online soon' && off('Publish'), `which is said once ("${notice()}", "${status()}")`);

    // what has to be decided about a page is decided on that page
    await typeOnPage('A camp, unfinished.', 'Write here.');
    await openDoc('About us');
    await typeOnPage('About, changed again.');
    await openDoc('Contact us');
    await typeOnPage('Contact, changed again.');
    await openDoc('Homepage');
    await fromFrame({ type: 'patch', seq: 1, path: ['hero', 'eyebrow'], value: 'A new line' });
    await other(() => elsewhere.publish('zh', ref('page.contact'), 'publish', page('Contact us', 'The other owner was quicker.'), 1));
    await comeBack();
    await press('Publish 4');
    check(lines().join() === 'Homepage,Medical campNot finished,About us,Contact usChanged meanwhile', `the list says which ones have to be looked at (${lines().join()})`);
    check([box('Medical camp'), box('Contact us')].every((b) => b.hasAttribute('disabled') && !b.checked), 'and they cannot be ticked');
    signInTooOld();
    await send();
    check(text($('.cms-dialog-head')).startsWith('Sign in again to publish') && stored('settings.home') === null, 'an old sign-in has to be renewed first');
    await press('Close');
    check(stored('settings.home') === null && stored('page.about').meta.publishedRev === 1 && !!kept('page.about'), 'and without that nothing is published');
    await press('Publish 4');
    await send();
    await press('Continue');
    await enterCode('123456');
    check(published('settings.home').includes('A new line') && published('page.about').includes('About, changed again.'), 'with it the two sound ones are published');
    check(published('page.contact').includes('The other owner was quicker.') && !published('story.story-camp').includes('unfinished') && !!kept('page.contact') && !!kept('story.story-camp'), 'the other two are as they were, on the website and here');

    // if the open page cannot be published, none of the others is
    await openDoc('Medical camp');
    await openDoc('About us');
    await typeOnPage('About, once more.');
    await openDoc('Medical camp');
    await press('Publish 3');
    await send();
    check(problems().includes('Write here') && published('page.about').includes('About, changed again.'), `what stands in the way of the open page is said, and nothing else goes out (${problems().slice(0, 90)})`);

    // the same list leads to each of them
    await press('Publish 3');
    await click($$('.cms-unpublished li').find((li) => text(li).startsWith('Contact us')).querySelector('.cms-icon'));
    check(text($('.cms-where')) === 'Contact us' && !!line('newer'), 'and leads to the page where it is decided');
  });

  await section('publishing with an old sign-in asks who is there, and carries on with nothing lost', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('Words to publish.');
    signInTooOld();
    await press('Publish');
    check(text($('.cms-dialog-head')).startsWith('Sign in again to publish') && text($('.cms-dialog')).includes(ME), `the person is asked to sign in again, by name (${text($('.cms-dialog')).slice(0, 100)})`);
    check(stored('page.about') === null && shown().locked === true, 'nothing is published yet, and the page takes no changes meanwhile');
    await press('Close');
    check(!$('.cms-dialog') && stored('page.about') === null && !problems(), 'closing it publishes nothing');
    check(shownText().includes('Words to publish.') && changed() && !off('Publish') && shown().locked === false, `and loses nothing ("${status()}")`);

    await press('Publish');
    await press('Continue');
    check(said($('.cms-dialog')).includes('six digits in the authenticator app') && off('Continue'), 'after signing in, the code is asked for');
    await typeInto($('.cms-dialog .cms-code'), '12a');
    check($('.cms-dialog .cms-code').value === '12' && off('Continue'), 'half a code is not taken');
    await enterCode('123456');
    check(!$('.cms-dialog') && JSON.stringify(stored('page.about').published).includes('Words to publish.'), 'with the code, publishing carries on by itself');
    check(asPublished() && kept('page.about') === null && !asked.length && !problems(), `exactly as if nothing had been asked ("${status()}" ${problems()})`);
    await typeOnPage('Words to publish.', 'A second change.');
    await press('Publish');
    check(!$('.cms-dialog') && stored('page.about').meta.publishedRev === 2, 'the next change is published without asking again');

    // taking a page off the website, and putting it back, change the website too
    signInTooOld();
    await takeOff();
    check(text($('.cms-dialog-head')).startsWith('Sign in again to publish') && !stored('page.about').meta.deleted, 'taking a page off the website asks as well');
    await press('Close');
    check(!stored('page.about').meta.deleted && asPublished(), 'and closing that leaves the page where it is');

    // someone else publishes the page while the question is on the screen
    await typeOnPage('Words to publish.', 'A third change.');
    await press('Publish');
    await other(() => {
      editDb((db) => (db.signedInAt = Date.now()));
      return elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'The other owner was quicker.'), 2);
    });
    await press('Continue');
    await enterCode('123456');
    check(problems().includes('this page was changed meanwhile') && JSON.stringify(stored('page.about').published).includes('The other owner was quicker.') && changed(), `a version published meanwhile is not replaced, and my words are kept (${problems().slice(0, 80)})`);

    // the question on the screen is only a help: it is the store that refuses an old sign-in
    await press('Keep mine');
    signInTooOld();
    const undo = swap('mustConfirm', () => async () => null);
    try {
      await press('Publish');
      check(problems().includes('Not published. Your changes are kept.') && stored('page.about').meta.publishedRev === 3 && changed(), `without the question, publishing is still refused (${problems().slice(0, 90)})`);
    } finally {
      undo();
    }
    // keeping changes, and undoing them, never needed a recent sign-in
    await happen('pagehide');
    check(JSON.stringify(kept('page.about')).includes('A third change.') && !$('.cms-dialog'), 'keeping changes on this computer asks nothing');
  });

  await section('what can go wrong while confirming is said in plain words, and can be tried again', async () => {
    const fails = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
    const problem = () => said($('.cms-dialog .cms-error'));
    await start(() => (backend.mode = 'firebase')); // the words of the real thing, with the demo store behind them
    await openDoc('About us');
    await typeOnPage('Words to publish.');
    signInTooOld();
    let next: any[] = [];
    const undo = [
      swap('confirmSignIn', (real) => async () => {
        const e = next.shift();
        if (e) throw e;
        return real();
      }),
      swap('finishSignIn', (real) => async (code: string) => {
        const e = next.shift();
        if (e) throw e;
        return real(code);
      }),
    ];
    try {
      await press('Publish');
      next = [fails('auth/popup-closed-by-user'), fails('auth/user-mismatch'), fails('auth/popup-blocked'), fails('auth/something-new')];
      await press('Sign in with Google');
      check(!!$('.cms-dialog') && !problem() && !off('Sign in with Google'), `closing the sign-in window says nothing, and it can be tried again ("${problem()}")`);
      await press('Sign in with Google');
      check(problem().includes('That was a different account'), `another account is turned away ("${problem()}")`);
      await press('Sign in with Google');
      check(problem().includes('Your browser blocked the sign-in window'), `a blocked window is explained ("${problem()}")`);
      await press('Sign in with Google');
      check(problem().startsWith('Signing in did not work. Try again.') && problem().endsWith('The reason given: something-new.'), `anything else gives its reason ("${problem()}")`);
      check(stored('page.about') === null && !$('.cms-code'), 'and nothing has been published');
      await press('Sign in with Google');
      check(!!$('.cms-dialog .cms-code') && !problem(), 'then it works, and the code is asked for');
      next = [new Error('That code was not accepted. Try the newest code.')];
      await enterCode('111111');
      check(problem().includes('was not accepted') && !!$('.cms-dialog .cms-code') && stored('page.about') === null, `a wrong code publishes nothing ("${problem()}")`);
      await press('Start again');
      check(!!button('Sign in with Google') && !problem(), 'signing in can be started again');
      await press('Sign in with Google');
      await enterCode('222222');
      check(!$('.cms-dialog') && JSON.stringify(stored('page.about').published).includes('Words to publish.'), 'and with the right code it is published');
    } finally {
      undo.forEach((back) => back());
    }

    // someone who signs in with their organisation's own accounts is sent there again, not to Google
    backend.domainLabel = 'Example Trust';
    const domain = swap('mustConfirm', () => async () => 'domain');
    try {
      await typeOnPage('Words to publish.', 'And more.');
      await press('Publish');
      check(!!button('Sign in with Example Trust') && !button('Sign in with Google'), 'an organisation account is asked for again as one');
      await press('Close');
    } finally {
      domain();
      delete backend.domainLabel;
    }

    // not even knowing how old the sign-in is, is a problem with words of its own
    const offline = swap('mustConfirm', () => async () => {
      throw fails('auth/network-request-failed');
    });
    try {
      await press('Publish');
      check(problems().includes('No connection') && stored('page.about').meta.publishedRev === 1 && changed(), `being offline is said on the page, with the changes kept (${problems().slice(0, 90)})`);
    } finally {
      offline();
    }
  });

  /* ---- a draft left in the database, from before the editor kept unpublished work on the computer it was done on */

  await section('a draft that was left in the database never takes the place of the page without saying so', async () => {
    const DRAFT = page('About us', 'What the draft says.');
    const at = realNow() - 40 * 24 * 60 * 60_000;
    const left = () => plant('page.about', { draft: DRAFT, meta: { at } });
    const LINE = `An old draft by ${OTHER} is here ${util.timeAgo(at)}`;
    const OPEN = 'This is the draft, not the website';
    await start(left);
    check((await badge('About us')) === 'draft', `the list says that there is one ("${await badge('About us')}")`);
    await openDoc('About us');
    check(shownText().includes('Original about text.') && !shownText().includes('What the draft says.'), 'the page opens as the website has it');
    check(line('draft').startsWith(LINE) && line('draft').includes('Never published, and not what you see.'), `a line above it says that a draft is there, whose and from when ("${line('draft')}")`);
    check(asPublished() && off('Publish'), `and there is nothing to publish ("${status()}")`);
    await typeOnPage('My own words.');
    check(line('draft').startsWith(LINE) && changed(), 'the line stays while the page is worked on');

    answer = false;
    await press('Open', '.cms-line');
    check(asked.length === 1 && asked[0].includes('Replace your changes') && shownText().includes('My own words.'), `the draft does not replace changes without asking ("${asked.join()}")`);
    answer = true;
    await press('Open', '.cms-line');
    check(shownText().includes('What the draft says.') && line('draft').startsWith(OPEN) && line('draft').includes('Check all of it before you publish'), `once it is what is shown, the line says that instead ("${line('draft')}")`);
    await typeOnPage('What the draft says.', 'And a line of mine.');
    check(line('draft').startsWith(OPEN) && !button('Open', '.cms-line'), 'also after something is changed in it');
    await press('Undo');
    await press('Undo');
    check(shownText().includes('My own words.') && line('draft').startsWith(LINE), `Undo brings back what was there before, and the line with it ("${line('draft').slice(0, 60)}")`);
    await press('Redo');
    check(shownText().includes('What the draft says.') && line('draft').startsWith(OPEN), `and so does Redo ("${line('draft').slice(0, 60)}")`);
    await openDoc('Contact us');
    await openDoc('About us');
    check(shownText().includes('What the draft says.') && line('draft').startsWith(OPEN) && changed(), `it is still said after going away and coming back ("${line('draft').slice(0, 60)}")`);
    await reopenTab();
    await openDoc('About us');
    check(shownText().includes('What the draft says.') && line('draft').startsWith(OPEN), 'and in a new tab');
    const questions = asked.length;
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('What the draft says.') && stored('page.about').meta.publishedBy === ME && asked.length === questions, `then it can be published, by whoever has read it (${problems() || 'no error'})`);
    check(stored('page.about').draft === null && !stored('page.about').meta.hasDraft && !line('draft') && asPublished(), 'which leaves no draft behind');

    // publishing something else clears the draft too, so that is asked first
    await start(left);
    await openDoc('About us');
    await typeOnPage('My own words.');
    answer = false;
    await press('Publish');
    check(asked.length === 1 && asked[0].includes('throws away the old draft') && stored('page.about').published === null, `publishing something else asks first ("${asked.join()}")`);
    answer = true;
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('My own words.') && stored('page.about').draft === null && !line('draft'), 'and then takes its place');

    // thrown away without having been opened: work of one's own on the page stays
    await start(left);
    await openDoc('About us');
    await typeOnPage('My own words.');
    answer = false;
    await press('Throw away', '.cms-line');
    check(asked.length === 1 && stored('page.about').draft !== null, `throwing it away asks first ("${asked.join()}")`);
    answer = true;
    await press('Throw away', '.cms-line');
    check(stored('page.about').draft === null && stored('page.about').meta.hasDraft === false && !line('draft'), 'then it is gone');
    check(shownText().includes('My own words.') && changed(), `and what I was writing is still there ("${status()}")`);
    await happen('pagehide');
    await openDoc('Contact us');
    await openDoc('About us');
    check(!line('newer') && !notice() && shownText().includes('My own words.'), `with no word of a change by someone else ("${line('newer')}${notice()}")`);
    await press('Publish');
    check(asked.length === 2 && JSON.stringify(stored('page.about').published).includes('My own words.'), 'and is published without another question');

    // thrown away while it is what is on the screen
    await start(left);
    await openDoc('About us');
    await press('Open', '.cms-line');
    await typeOnPage('What the draft says.', 'And a line of mine.');
    await press('Throw away', '.cms-line');
    check(asked.length === 1 && asked[0].includes('with what you changed in it'), `the question says what goes with it ("${asked.join()}")`);
    check(shownText().includes('Original about text.') && asPublished() && kept('page.about') === null && stored('page.about').draft === null, `the page is shown as the website has it again ("${status()}")`);

    // a page that has been published from the editor before opens as it was published
    await start(() => plant('page.about', { draft: DRAFT, published: page('About us', 'On the website.'), meta: { at, rev: 2, publishedRev: 1 } }));
    await openDoc('About us');
    check(shownText().includes('On the website.') && !shownText().includes('What the draft says.') && line('draft').startsWith(LINE) && off('Publish'), `so it is with a page that was published from the editor before ("${line('draft').slice(0, 60)}")`);

    // left in one's own name: the person may not know of it
    await start(() => plant('page.about', { draft: DRAFT, meta: { by: ME } }));
    await openDoc('About us');
    check(line('draft').startsWith('An old draft of yours is here just now') && line('draft').includes('If you do not remember it, throw it away'), `a draft in one's own name says so ("${line('draft')}")`);

    // a new page that is nothing but a draft
    await start(() => plant('page.camp-2027', { draft: page('Camp 2027', 'What the draft says.'), meta: { title: 'Camp 2027' } }));
    await openDoc('Camp 2027');
    check(!shownText().includes('What the draft says.') && line('draft').includes('Never published') && off('Publish'), 'a page that is nothing but a draft opens empty, with the line above it');
  });

  await section("so it is with one's own change that was waiting for approval when that ended", async () => {
    const mine = () => plant('page.about', { pending: page('About us', 'What I had asked for.'), meta: waiting({ pendingBy: ME, by: ME }) });
    await start(mine);
    check((await badge('About us')) === 'draft', `it is listed as a draft ("${await badge('About us')}")`);
    await openDoc('About us');
    check(shownText().includes('Original about text.') && line('draft').startsWith('An old draft of yours is here just now'), `the page opens as the website has it ("${line('draft')}")`);
    await press('Open', '.cms-line');
    check(shownText().includes('What I had asked for.') && changed(), `the change can be opened ("${status()}")`);
    await typeOnPage('What I had asked for.', 'And something since.');
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('And something since.') && stored('page.about').meta.publishedBy === ME && !problems(), `worked on, and published by the person who wrote it (${problems() || 'no error'})`);
    check(stored('page.about').pending === null && stored('page.about').meta.pendingRev === 0 && asPublished() && !line('draft'), `and nothing is left waiting ("${status()}")`);

    await start(mine);
    await openDoc('About us');
    await press('Throw away', '.cms-line');
    check(stored('page.about').meta.pendingRev === 0 && stored('page.about').pending === null && stored('page.about').draft === null && !line('draft'), 'or thrown away, which leaves nothing behind in the store');

    // what someone else was waiting for is theirs: it is neither shown nor touched
    await start(() => plant('page.about', { pending: page('About us', 'What the other had asked for.'), meta: waiting() }));
    check((await badge('About us')) === '', `someone else's is not listed here ("${await badge('About us')}")`);
    await openDoc('About us');
    check(shownText().includes('Original about text.') && !line('draft') && off('Publish'), 'the page opens as the website has it, with nothing to publish');
    await typeOnPage('My own words.');
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('My own words.') && !problems() && !asked.length, `my own change is published (${problems() || 'no error'})`);
    check(stored('page.about').meta.pendingRev === 1 && JSON.stringify(stored('page.about').pending).includes('What the other had asked for.'), 'and theirs is left as it was');
    await switchPerson();
    await openDoc('About us');
    check(!!button('Open', '.cms-line') && line('draft').startsWith('An old draft of yours'), 'they are told of it when they open the page');

    // the page is taken off by someone else in the meantime: putting it back does not cost me my change
    await start(mine);
    await switchPerson();
    await openDoc('About us');
    await takeOff();
    await switchPerson();
    await showRemoved();
    await openDoc('About us');
    check(stored('page.about').meta.deleted === true && status() === 'Off the website' && off('Publish'), `the page is off the website ("${status()}")`);
    await putBack();
    check(stored('page.about').meta.deleted === false && !!button('Open', '.cms-line'), `it is put back, and my change is still there ("${line('draft')}")`);

    // a page that was to be taken off the website: nothing to show, so the button is simply pressed again
    await start(() => plant('page.about', { published: page('About us', 'On the website.'), meta: { ...waiting({ pendingBy: ME, by: ME, pendingAction: 'remove', rev: 2, pendingRev: 2 }), publishedRev: 1 } }));
    await openDoc('About us');
    check(shownText().includes('On the website.') && asPublished() && !line('draft'), `a page that was to be removed opens as it is ("${status()}")`);
    await takeOff();
    check(stored('page.about').meta.deleted === true && stored('page.about').meta.pendingRev === 0, `and is removed by its button (${problems() || 'no error'})`);
  });

  await section("the page's window cannot change the website by itself", async () => {
    // where the keyboard is: the stand-in browser does not say
    let keyboard: any = null;
    const parts = [win.HTMLButtonElement, win.HTMLDivElement].map((part) => part.prototype);
    const focus = function (this: any) {
      keyboard = this;
    };
    for (const part of parts) Object.defineProperty(part, 'focus', { value: focus, configurable: true });
    Object.defineProperty(win.document, 'activeElement', { get: () => keyboard, configurable: true });
    /** That window says something, and nobody has answered anything yet. */
    const says = async (message: any) => {
      await act(async () => {
        win.dispatchEvent(Object.assign(new win.Event('message'), { data: { source: 'zh-cms-frame', turn: turn(), ...message }, origin: PREVIEW, source: frame().contentWindow }));
      });
      await settle();
    };
    const question = () => text($('.cms-dialog-head strong'));
    const isDeleted = () => stored('page.about').meta.deleted;
    for (const [type, deleted] of [['take-off', false], ['put-back', true]] as const) {
      await start(() => plant('page.about', { published: page('About us', 'On the website.'), meta: { publishedRev: 1, publishedAt: realNow(), deleted } }));
      if (deleted) await showRemoved();
      await openDoc('About us');
      await says({ type });
      check(isDeleted() === deleted && question().includes('About us'), `"${type}" changes nothing before someone has said yes to it ("${question()}")`);
      check(!!$('.cms-ask') && $('.cms-dialog').contains(keyboard) && !$('.cms-ask').contains(keyboard), 'a key that was meant for the page does not say yes');
      if ($('.cms-ask')) await tap($('.cms-ask button'));
      check(isDeleted() === deleted && !!$('.cms-ask'), 'nor does the second click of two');
      answer = false;
      await answerAll();
      check(isDeleted() === deleted && !$('.cms-ask'), 'no leaves it as it is');
      answer = true;
      await says({ type });
      await answerAll();
      check(isDeleted() === !deleted, `yes does it (${problems() || 'no error'})`);
    }

    // what someone is about to say yes to is never exchanged for something else
    await start(() => plant('page.about', { draft: page('About us', 'An old draft.') }));
    await openDoc('About us');
    await tap(button('Throw away', '.cms-line'));
    const first = question();
    await says({ type: 'take-off' });
    check(first.startsWith('Throw this draft away') && question() === first && $$('.cms-ask').length === 1, `a question stays until it is answered ("${question()}")`);
    await answerAll();
    check(stored('page.about').draft === null && !stored('page.about').meta.deleted && !$('.cms-ask'), 'and the answer is the answer to that one');
    for (const part of parts) delete part.focus;
    delete win.document.activeElement;

    // a view that there is none of
    await says({ type: 'open', docId: 'settings.site', view: '__proto__' });
    await frameReady();
    check(text($('.cms-where')) === 'Menus and footer', `it cannot bring the editor down either ("${text($('.cms-where'))}")`);
  });

  await section('and with a draft left on a Humrahe Khair page', async () => {
    const TEXT = 't-0123456789';
    const BASE = 'ab'.repeat(32);
    const says = (words: string) => ({ text: { [TEXT]: [{ t: 'text', v: words }] }, base: BASE });
    const hekStored = () => readDb().docs['hek/page.atlas'];
    const setUp = (parts: { draft?: any; published?: any }) => () => {
      files['/cms-data/hek/index.json'] = [{ id: 'page.index', kind: 'hek', title: 'Humrahe Khair homepage' }, { id: 'page.atlas', kind: 'hek', title: 'Atlas Project page' }];
      files['/cms-data/hek/media.json'] = [];
      for (const id of ['page.index', 'page.atlas']) files[`/cms-data/hek/${id}.json`] = { base: BASE, pieces: [{ key: TEXT, kind: 'text', label: 'As written.' }] };
      editDb((db) => {
        db.docs = { 'hek/page.atlas': { meta: { id: 'page.atlas', kind: 'hek', title: 'Atlas Project page', rev: 2, publishedRev: parts.published ? 1 : 0, publishedBy: OTHER, publishedAt: realNow(), pendingRev: 0, hasDraft: !!parts.draft, deleted: false, by: OTHER, at: realNow() }, draft: parts.draft || null, pending: null, published: parts.published || null, history: [] } };
      });
    };
    /** Lets the copy of the page say that it is ready, and that it shows what it was sent. */
    const pageReady = async () => {
      for (const message of [{ type: 'ready' }, { type: 'applied', base: BASE, missing: [], refused: [] }]) await fromFrame({ source: 'hek-frame', ...message });
    };
    const onPage = () => JSON.stringify([...sentToFrame()].reverse().find((m) => m.type === 'init')?.changes || null);
    const type = async (words: string) => fromFrame({ source: 'hek-frame', type: 'text', key: TEXT, changed: true, nodes: [{ t: 'text', v: words }] });
    const open = async () => {
      await click(await listed('Atlas Project page'));
      await pageReady();
    };

    const LINE = `An old draft by ${OTHER} is here just now`;
    const OPEN = 'This is the draft, not the website';
    await start(setUp({ draft: says('What the draft says.'), published: says('On the website.') }));
    await open();
    check(onPage().includes('On the website.') && asPublished() && off('Publish'), `the page opens as the website has it ("${status()}" ${onPage()})`);
    check(line('draft').startsWith(LINE), `with the line above it ("${line('draft')}")`);
    await type('My own words.');
    answer = false;
    await press('Open', '.cms-line');
    check(asked.length === 1 && asked[0].includes('Replace your changes'), `which does not replace changes without asking ("${asked.join()}")`);
    answer = true;
    await press('Open', '.cms-line');
    await pageReady();
    check(onPage().includes('What the draft says.') && line('draft').startsWith(OPEN), `once open, the line says that it is what is shown ("${line('draft')}")`);
    await press('Undo');
    await pageReady();
    check(onPage().includes('My own words.') && line('draft').startsWith(LINE), 'Undo brings back what was there before, and the line with it');
    await press('Redo');
    await pageReady();
    await type('What the draft says, changed.');
    check(line('draft').startsWith(OPEN), 'and so does Redo, and a change made in it');
    await click(await listed('Homepage'));
    await frameReady();
    await open();
    check(onPage().includes('What the draft says, changed.') && line('draft').startsWith(OPEN), `it is still said after going away and coming back (${onPage()})`);
    await press('Publish');
    await pageReady();
    check(JSON.stringify(hekStored().published).includes('What the draft says, changed.') && hekStored().draft === null && !line('draft') && asPublished(), `published, it leaves no draft behind (${problems() || status()})`);

    await start(setUp({ draft: says('What the draft says.'), published: says('On the website.') }));
    await open();
    await type('My own words.');
    answer = false;
    await press('Publish');
    check(asked.length === 1 && asked[0].includes('throws away the old draft') && hekStored().draft !== null, `publishing something else asks first ("${asked.join()}")`);
    answer = true;
    await press('Throw away', '.cms-line');
    check(hekStored().draft === null && !line('draft') && changed(), `thrown away, what I was writing stays ("${status()}")`);
    await press('Publish');
    check(JSON.stringify(hekStored().published).includes('My own words.') && asked.length === 2 && !problems(), `and is published without another question (${problems() || 'no error'})`);

    await start(setUp({ draft: says('What the draft says.'), published: says('On the website.') }));
    await open();
    await press('Open', '.cms-line');
    await pageReady();
    await press('Throw away', '.cms-line');
    await pageReady();
    check(hekStored().draft === null && onPage().includes('On the website.') && asPublished() && !line('draft'), `thrown away while it is shown, the page is as the website has it again (${onPage()})`);

    // someone else publishes the page while it is being changed here
    await start(setUp({ published: says('On the website.') }));
    await open();
    await type('My own words.');
    await other(() => elsewhere.publish('hek', { id: 'page.atlas', kind: 'hek', title: 'Atlas Project page' }, 'publish', says('What they wrote.'), 2));
    await press('Publish');
    check(problems().includes('changed meanwhile') && line('newer').startsWith(`${OTHER} changed this page`) && !!hekStored().published && JSON.stringify(hekStored().published).includes('What they wrote.'), `theirs is not replaced, and it is said (${problems()} ${line('newer')})`);
    asked = [];
    await press('Show theirs');
    await pageReady();
    check(onPage().includes('What they wrote.') && asPublished() && !line('newer') && !problems(), `theirs can be looked at (${onPage()} ${status()})`);
    await press('Undo', '.cms-notice');
    await fromFrame({ source: 'hek-frame', type: 'applied', base: BASE, missing: [], refused: [] });
    check(changed() && !!line('newer') && [...sentToFrame()].reverse().find((m) => m.type === 'set')?.value?.[0]?.v === 'My own words.', `and mine comes back (${status()})`);
    await press('Keep mine');
    check(!line('newer') && changed(), 'and stays');
    await press('Publish');
    check(!asked.length && JSON.stringify(hekStored().published).includes('My own words.'), `publishing it replaces theirs, as was said (${problems() || asked.join()})`);

    // the way back to the page as it was before anything was published from here
    await start(setUp({}));
    await open();
    await type('Never to be published.');
    await press('Publish');
    await pageReady();
    check(JSON.stringify(hekStored().published).includes('Never to be published.'), `(it was published all the same: ${problems() || status()})`);
    await bringBack('As it was before');
    await pageReady();
    check(!onPage().includes('Never to be published.') && !off('Publish'), `it comes back as it was before anyone changed it (${onPage()}, ${problems() || status()})`);
    await press('Publish');
    await pageReady();
    check(!JSON.stringify(hekStored().published).includes('Never to be published.') && hekStored().meta.publishedBy === ME && !problems(), `and can be published like that (${JSON.stringify(hekStored().published)} ${problems()})`);
  });

  /* ---- a document that cannot be opened is never a trap (#28) */

  const HOSTILE = { title: { toString: 0 } }; // drawing this as text throws
  const BROKEN = { title: 'Broken list', related: 'not a list', body: body('Text.') }; // the page cannot draw "related"
  /** What the page's window says when it cannot draw what it was sent. */
  const cannotDraw = () => fromFrame({ type: 'broken', why: 'related.map is not a function' });
  const DEEP: any = [];
  for (let i = 0, at = DEEP; i < 20000; i++) at.push((at = []));
  /** Lets one stored part of one document come back as something else. */
  const swapStored = (id: string, which: string, instead: () => any) =>
    swap('loadContent', (real) => async (site: string, d: string, w: string) => (d === id && w === which ? instead() : real(site, d, w)));

  await section('a hostile draft does not take the editor down, and can be thrown away', async () => {
    await start(() => plant('page.about', { draft: HOSTILE }));
    await openDoc('About us');
    check(shownText().includes('Original about text.') && !!line('draft'), 'the page itself opens as ever');
    await press('Throw away', '.cms-line');
    check(stored('page.about').draft === null && !line('draft'), 'the draft can be thrown away without being opened');

    await start(() => plant('page.about', { draft: HOSTILE }));
    await openDoc('About us');
    quiet = true;
    await press('Open', '.cms-line');
    check(!!(await listed('Contact us')) && !!$('.cms-main'), 'the editor is still standing after opening it');
    await click($('.cms-backdrop'));
    await press('Throw away', '.cms-line');
    check(stored('page.about').draft === null && kept('page.about') === null && shownText().includes('Original about text.'), 'and it can be thrown away then, which brings the page back');

    await start(() => plant('page.about', { draft: BROKEN }));
    await openDoc('About us');
    await press('Open', '.cms-line');
    check(shownText().includes('Broken list'), 'another is sent to the page');
    await cannotDraw();
    check(problems().startsWith('That could not be drawn, and was undone') && shownText().includes('Original about text.') && asPublished() && !!line('draft'), `and when it cannot be drawn there, everything is as it was before (${problems()})`);
    // the same draft, once it is what this computer keeps of the page
    await press('Open', '.cms-line');
    await openDoc('Contact us');
    await openDoc('About us');
    await cannotDraw();
    check(!!(await listed('Contact us')), 'the list is still there');
    await click($('.cms-backdrop'));
    check(pane().includes('This page cannot be shown') && pane().includes('related.map is not a function') && !!button('Throw the draft away') && !button('Throw away my changes'), `the failure is fenced off, with the way out beside it (${pane().slice(0, 120)})`);
    await press('Throw the draft away');
    check(stored('page.about').draft === null && stored('page.about').meta.hasDraft === false && kept('page.about') === null, 'the draft is gone, from the store and from this computer');
    check(shownText().includes('Original about text.'), 'and the page opens again as the website has it');
    // a record that the editor's own screen cannot draw
    await start(() => plant('page.about', { published: page('About us', 'On the website.'), meta: { publishedRev: 1, publishedBy: { toString: 0 } } }));
    quiet = true;
    await openDoc('About us');
    check(pane().includes('This page cannot be shown') && !!button('Try again') && !!(await listed('Contact us')), `it does not take the rest of the editor with it either (${pane().slice(0, 120)})`);
    check(editor.titleOf('page', HOSTILE, 'About us') === 'About us' && editor.titleOf('page', { title: 'Real' }, 'x') === 'Real', 'a title that is not text falls back to the name in the list');
  });

  await section('a draft that cannot be read, or is nested without end, leaves the page as it is', async () => {
    await start(() => {
      plant('settings.home', { draft: { hero: {} } });
      plant('page.contact', { draft: page('Deep') });
    });
    const undo = [swapStored('settings.home', 'draft', () => JSON.parse('{')), swapStored('page.contact', 'draft', () => ({ title: 'Deep', body: DEEP }))]; // "{" is what a broken draft holds in the real store
    try {
      await openDoc('Homepage');
      const before = shownText();
      await press('Open', '.cms-line');
      check(problems().includes('The draft could not be read') && shownText() === before && !changed(), `the person is told, and the homepage stays (${problems().slice(0, 140)})`);
      await press('Throw away', '.cms-line');
      check(stored('settings.home').meta.hasDraft === false && !!frame(), 'it can be thrown away');
      check(util.tooMuch({ title: 'x', body: DEEP }) === 'it is nested too deeply' && util.tooMuch(SITE['page.about'].data) === '', 'depth is measured without running out of stack');
      check(util.uploadsIn({ body: DEEP }, 'zh').length === 0, 'and so are the pictures in a document');
      await openDoc('Contact us');
      await press('Open', '.cms-line');
      check(problems().includes('nested too deeply') && shownText().includes('Original contact text.') && !!button('Throw away', '.cms-line'), `a bottomless draft is refused, with the way out beside it (${problems().slice(0, 140)})`);
    } finally {
      undo.reverse().forEach((back) => back());
    }
  });

  await section('a published version that cannot be read or drawn is replaced by an earlier one', async () => {
    const breaks: [string, () => any, string][] = [
      ['cannot be read', () => JSON.parse('{'), 'The published version could not be read'],
      ['is nested without end', () => ({ title: 'Deep', body: DEEP }), 'nested too deeply'],
      ['has thousands of parts', () => page('Endless', ...Array(LIMITS.richNodes).fill('')), 'it is too large'],
      ['cannot be drawn', () => BROKEN, 'related.map is not a function'],
    ];
    for (const [what, broken, why] of breaks) {
      await start();
      await openDoc('About us');
      await typeOnPage('The good version.');
      await press('Publish');
      await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'x'), 1));
      const undo = swapStored('page.about', 'published', broken);
      try {
        quiet = true;
        await openDoc('About us');
        if (shownText().includes('Broken list')) await cannotDraw();
        check(pane().includes('This page cannot be shown') && pane().includes(why) && !!button('Earlier versions') && !!button('Try again') && !button('Throw the draft away'), `one that ${what}: said in plain words (${pane().slice(0, 140)})`);
        await bringBack(1);
        quiet = false;
        check(shownText().includes('The good version.') && changed(), `an older version opens in its place ("${status()}" ${pane().slice(0, 100)})`);
      } finally {
        undo();
        quiet = false;
      }
      await press('Publish');
      check(JSON.stringify(stored('page.about').published).includes('The good version.') && stored('page.about').meta.publishedRev === 3 && !problems(), `and is published over it (${problems() || 'no error'})`);
    }

    // the menus are drawn around every page: a version of them the website would refuse is not used for that
    await start(() => plant('settings.site', { published: { nav: 5 }, meta: { publishedRev: 1 } }));
    await openDoc('About us');
    check(Array.isArray(shown().site.nav), 'menus that cannot be drawn do not come with every page');
  });

  await section('changes on this computer that cannot be drawn can be thrown away too', async () => {
    await start(() => plant('page.about', { draft: BROKEN }));
    await openDoc('About us');
    await press('Open', '.cms-line');
    await happen('pagehide');
    await other(() => elsewhere.discardDraft('zh', ref('page.about'), 1)); // what is left of it is only here
    await openDoc('About us');
    await cannotDraw();
    check(pane().includes('This page cannot be shown') && !button('Throw the draft away'), `the failure is fenced off (${pane().slice(0, 140)})`);
    answer = false;
    await press('Throw away my changes');
    check(asked.length === 1 && kept('page.about') !== null, `throwing the changes away asks first ("${asked.join()}")`);
    answer = true;
    await press('Throw away my changes');
    check(kept('page.about') === null && shownText().includes('Original about text.') && asPublished(), 'then the page opens again as the website has it');
  });

  /* ---- work on the page counts as activity; the editor remembers the person (#32, #41) */

  /** The real page frame, in a window that has a parent: what it says goes to `toEditor`, and `tell` tells it something as the editor does. */
  async function inFrame(use: (frameWin: any, toEditor: any[], tell: (message: any, origin?: string) => Promise<void>) => Promise<void>) {
    await stop();
    const frameWin = makeWindow(`${PREVIEW}/cms-frame.html`);
    const toEditor: any[] = [];
    Object.defineProperty(frameWin, 'parent', { value: { postMessage: (m: any, origin: string) => toEditor.push({ ...m, to: origin }) } });
    g.window = frameWin;
    g.document = frameWin.document;
    const SiteFrame: any = (await import('../frame/SiteFrame')).default;
    const { cardOf } = await import('../../lib/stories');
    const frameRoot = createRoot(frameWin.document.getElementById('root'));
    try {
      await act(async () => {
        frameRoot.render(React.createElement(SiteFrame, { site: SITE['settings.site'].data, home: SITE['settings.home'].data, stories: [cardOf('story-old', { title: 'An old story', date: '2020' }), cardOf('story-off', { title: 'A story taken off' })], tiles: {}, photos: {} }));
      });
      await settle(3);
      await use(frameWin, toEditor, async (message, origin = EDITOR) => {
        const ev: any = new win.Event('message');
        Object.assign(ev, { data: { source: 'zh-cms', ...message }, origin, source: frameWin.parent });
        await act(async () => void frameWin.dispatchEvent(ev));
        await settle(3);
      });
    } finally {
      await act(async () => {
        frameRoot.unmount();
      });
      g.window = win;
      g.document = win.document;
    }
  }

  await section('the page frame shows what the editor sends it, and says what it cannot show', async () => {
    const [site, home] = ['settings.site', 'settings.home'].map((id) => SITE[id].data);
    const NEW = 'Words that are not published';
    await inFrame(async (frameWin, toEditor, tell) => {
      const seen = () => text(frameWin.document.body);
      const homepage = { type: 'doc', turn: 1, kind: 'home', docId: 'settings.home', data: { ...home, hero: { ...home.hero, eyebrow: NEW } }, site };
      const menus = { type: 'doc', turn: 2, kind: 'site', docId: 'settings.site', data: site, home, menus: true, under: 'settings.home' };
      await tell(homepage, 'https://elsewhere.test');
      check(!seen().includes(NEW), 'from any other address it takes nothing');
      await tell(homepage);
      check(seen().includes(NEW) && toEditor.some((m) => m.type === 'drawn' && m.turn === 1), 'the page is drawn, and the editor is told which one it was');
      await tell(menus);
      check(seen().includes(NEW), 'it stays beneath the menus that were opened from it, with what is not published');
      await tell({ ...menus, turn: 3, under: '' });
      check(!seen().includes(NEW) && seen().includes(home.hero.text), 'the menus opened by themselves are on the homepage as it is');
      quiet = true;
      await tell({ ...homepage, turn: 4, data: { ...home, hero: { ...home.hero, buttons: [null] } } });
      quiet = false;
      const broken = toEditor.filter((m) => m.type === 'broken');
      check(broken.length === 1 && broken[0].turn === 4 && typeof broken[0].why === 'string', `a page that cannot be drawn is reported, with the reason (${JSON.stringify(broken)})`);
      await tell({ ...homepage, turn: 4, formKey: 1 });
      check(seen().includes(NEW), 'and the next version of it is drawn again');

      const marked = () => Array.from(frameWin.document.querySelectorAll('[data-cms-changed]') as any[]).map((el) => util.letters(el.textContent));
      await tell({ ...homepage, turn: 5, locked: true, changed: [['hero', 'title'], ['programs', 1, 'title']] });
      check(marked().join() === [home.hero.title, home.programs[1].title].map(util.letters).join(), `in an earlier version, what differs from the one before is marked (${marked().join()})`);
      await tell({ ...homepage, turn: 5, formKey: 1 });
      check(!marked().length, 'and nothing on the page itself');

      // (some of the settings stand nowhere as words: what is for Google to read, the address of a link, what is behind the cog)
      await tell({ ...menus, turn: 5, formKey: 2, locked: true, changed: [['languages', 'clearer', 3, 'to'], ['view', 'letters'], ['footer', 'columns', 0, 'links', 0, 'href']] });
      const at = (selector: string) => frameWin.document.querySelector(selector)?.hasAttribute('data-cms-changed');
      check(at('.header-globe') && at('.header-view') && marked().filter(Boolean).join() === util.letters(site.footer.columns[0].links[0].label) && toEditor.filter((m) => m.type === 'broken').length === 1, `in the settings of the site, too, each where it belongs (${marked().join()}; ${JSON.stringify(toEditor.filter((m) => m.type === 'broken').slice(1))})`);

      const stories = { type: 'doc', kind: 'site', docId: 'settings.site', data: site, home, view: 'stories' };
      const cards = () => Array.from(frameWin.document.querySelectorAll('.story-card :is(h2, h3)') as any[]).map(text).join();
      await tell({ ...stories, turn: 6 });
      check(cards() === 'An old story,A story taken off', `the page of the stories has those that the website was built with (${cards()})`);
      await tell({ ...stories, turn: 6, stories: { 'story.story-new': { title: 'A new story', date: '1 May 2026' }, 'story.story-off': null } });
      check(cards() === 'A new story,An old story', `and what was published since, without the ones taken off (${cards()})`);
    });
  });

  await section('the editor sends people to a place on the page', async () => {
    const [site, home] = ['settings.site', 'settings.home'].map((id) => SITE[id].data);
    await inFrame(async (frameWin, toEditor, tell) => {
      const $ = (selector: string) => frameWin.document.querySelector(selector);
      const homepage = { type: 'doc', turn: 1, kind: 'home', docId: 'settings.home', data: home, site };
      await tell({ ...homepage, locked: true });
      await tell({ type: 'go', path: ['hero', 'title'] });
      check(!$('.cms-typing'), 'as long as the page is locked nobody writes in it');
      await tell(homepage);
      check($('.hero .cms-typing')?.textContent === home.hero.title, 'then the cursor is in the words');
      await tell({ type: 'go', path: ['programs', 2, 'href'] });
      check(!$('.cms-typing') && $('.cms-drawer h2') && text($('.cms-drawer h2')) === home.programs[2].title, `what has no words on the page is in the drawer of the thing it belongs to ("${text($('.cms-drawer h2'))}")`);
      check($('.cms-drawer [data-field~="href"] input')?.value === home.programs[2].href, 'with its own field');
      await tell({ type: 'go', path: ['hero', 'title'] });
      await tell({ ...homepage, turn: 2, docId: 'settings.home', formKey: 5 });
      check(!$('.cms-drawer'), 'and another page begins without it');
      const before = toEditor.length;
      await act(async () => void $('.header-search').dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true })));
      check(JSON.stringify(toEditor.slice(before).map((m) => [m.type, m.turn])) === '[["find",2]]', "the site's magnifier asks the editor for its list of pages");
    });
  });

  await section('the menus and the look of the site open with their panels, and a story has the themes to press', async () => {
    const [site, home] = ['settings.site', 'settings.home'].map((id) => SITE[id].data);
    const click = (el: any) => act(async () => void el.dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true })));
    await inFrame(async (frameWin, toEditor, tell) => {
      const $ = (selector: string) => frameWin.document.querySelector(selector);
      const panel = () => `${text($('.cms-drawer h2'))}: ${text($('.cms-drawer'))}`;
      const settings = { type: 'doc', formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true };
      await tell({ ...settings, turn: 1, focus: 'menus' });
      check(panel().startsWith('Menus and footer') && panel().includes(site.nav[0].label) && panel().includes('Footer') && !panel().includes('Colours'), `the menus open with their entries (${panel()})`);
      await tell({ ...settings, turn: 2, focus: 'look' });
      check(panel().startsWith('Look of the site') && panel().includes('Colours') && !panel().includes(site.nav[0].label), `the look of the site has a panel of its own (${panel().slice(0, 80)})`);
      check(!$('.cms-drawer [aria-label^="Back"], .cms-drawer-up'), 'which belongs to no other');
      await tell({ type: 'doc', turn: 3, kind: 'home', docId: 'settings.home', data: home, site });
      await click($('.site-title .cms-gear'));
      const [asked] = toEditor.slice(-1);
      check(asked.type === 'open' && asked.docId === 'settings.site' && asked.menus === true && asked.focus === 'look', `the cog on the site's name asks for that one (${JSON.stringify(asked)})`);

      // the words that Google gets wrong are many
      const entries = () => (Array.from($('.cms-drawer').querySelectorAll('.cms-list-toggle')) as any[]).map(text);
      const press = (name: string, within = '') => click((Array.from($(`.cms-drawer ${within}`).querySelectorAll('button')) as any[]).find((one) => text(one) === name || one.getAttribute('aria-label') === name));
      const clearer = Array.from({ length: 30 }, (_, i) => ({ from: i === 29 ? 'A family’s “home”' : `Word ${i}`, to: i === 17 ? 'Plainer' : 'Same' }));
      await tell({ ...settings, data: { ...site, languages: { ...site.languages, offered: [{ language: 'gu' }], clearer, names: [{ name: 'Taqreeb', ur: 'تقریب' }], corrections: [{ language: 'ur', from: 'سلح کل', to: 'صلح کل' }] } }, turn: 4, focus: 'languages' });
      check(entries().join() === 'Gujarati,Taqreeb,Word 0,Word 1,Word 2,Word 3,Word 4,Word 5,سلح کل', `a language has its name, and of a long list there are the first ones (${entries()})`);
      const parts = (Array.from($('.cms-drawer').querySelectorAll('.cms-part')) as any[]).map((el) => el.getAttribute('data-group')).join();
      check(parts === 'offered,words,names,clearer,corrections', `what puts a translation right comes after what there is to fill in (${parts})`);
      await press('Taqreeb');
      const written = (Array.from($('.cms-drawer').querySelectorAll('.cms-field')) as any[]).map((el) => `${text(el.querySelector('label'))}: ${el.querySelector('input').value}`);
      check(written.join() === 'In English: Taqreeb,Hindi: ,Marathi: ,Gujarati: ,Urdu: تقریب,Arabic: ' && !$('.cms-drawer .cms-field input:not([dir="auto"])'), `a name has a box for each language, which is read from where its letters begin (${written})`);
      await press('Languages');
      await press('Gujarati');
      const choice = (Array.from($('.cms-drawer [data-field~="language"] select').querySelectorAll('option')) as any[]).find((one) => one.selected);
      check(choice && text(choice) === 'Gujarati', `it is chosen from a plain list (${panel()})`);
      await press('Add another');
      const { type: does, op, path: list } = toEditor.filter((m) => m.type !== 'active').pop();
      check(does === 'list' && op === 'add' && list.join('.') === 'languages.offered', `and another one can be added (${does} ${op} ${list})`);
      await tell({ type: 'go', path: ['languages', 'title'] });
      await press('All');
      const seek: any = $('.cms-drawer input[type="search"]');
      check(entries().length === 30 && !!seek, 'the others are behind "All", with a box to look for one');
      const search = (words: string) => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(seek), 'value')!.set!.call(seek, words); // (React does not hear of what a script writes into it)
        return act(async () => void seek.dispatchEvent(new win.Event('input', { bubbles: true })));
      };
      await search(`family's "home"`);
      check(entries().join() === 'A family’s “home”', `the marks on a keyboard find the ones of the page (${entries()})`);
      await search('plainer');
      check(entries().join() === 'Word 17', `which finds it by any of its words (${entries()})`);
      await press('Word 17');
      check($('.cms-drawer [data-field~="to"] :is(input, textarea)')?.value === 'Plainer', `and leads to that one (${panel()})`);
      await press('Languages');
      check(entries().join() === 'Word 17' && $('.cms-drawer input[type="search"]').value === 'plainer', 'on the way back the words are still in the box');
      await tell({ type: 'go', path: ['languages', 'note'] });
      check(!$('.cms-typing') && !$('.cms-drawer input[type="search"]') && $('.cms-drawer [data-field~="note"] textarea')?.value === site.languages.note, `whoever is led to the line under the names finds it in the drawer, not in the closed list nor behind "All" (${panel()})`);

      // a section of the homepage has its cards without a heading: "All" is there as well
      const programs = Array.from({ length: 13 }, (_, i) => ({ ...home.programs[0], title: `Program ${i}` }));
      await tell({ type: 'doc', turn: 5, formKey: 0, ack: 0, kind: 'home', docId: 'settings.home', data: { ...home, programs }, site });
      await tell({ type: 'go', path: ['look', 'programs'] });
      const title = text($('.cms-drawer h2'));
      check(!!title && entries().join() === [0, 1, 2, 3, 4, 5].map((i) => `Program ${i}`).join(), `of thirteen cards there are the first ones (${panel()})`);
      await press('All', '[data-group="programs"]');
      check(entries().length === 13 && text($('.cms-drawer h2')) === title, `and all of them behind "All" (${panel()})`);

      // the names of the languages stand at the end of the menu, and are no entries of it, however short that is
      await tell({ ...settings, data: { ...site, nav: site.nav.slice(0, 1) }, turn: 6, focus: 'menus' });
      check(frameWin.document.querySelectorAll('#mainNav .languages li').length > 2 && !$('#mainNav .languages .cms-gear') && !!$('#mainNav .menu > li > .cms-gear') && !toEditor.some((m) => m.type === 'broken'), `no cog of the menu stands at a language (${JSON.stringify(toEditor.filter((m) => m.type === 'broken'))})`);
    });
    // (the text of a story cannot be drawn in here, so its panel is drawn without it)
    const { FieldForm, Forms } = await import('../admin/FieldForm');
    const { KINDS } = await import('../shared/schema.mjs');
    const field = (KINDS as any).story.fields.find((f: any) => f.type === 'tags');
    const place = win.document.body.appendChild(win.document.createElement('div'));
    const root = createRoot(place);
    let tags: string[] | undefined = ['Medical'];
    const draw = () => act(async () => root.render(React.createElement(Forms.Provider, { value: { themes: ['Education', 'Food', 'Medical'] } as any }, React.createElement(FieldForm, { fields: [field], value: { tags }, onChange: (next: any) => (tags = next.tags) }))));
    await draw();
    const chips = () => Array.from(place.querySelectorAll('.cms-chip') as any[]);
    const on = () => chips().filter((el) => el.getAttribute('aria-pressed') === 'true').map(text).join();
    check(chips().map(text).join() === 'Education,Food,Medical,' && on() === 'Medical', `all themes that stories have are there, and those of this one are filled (${chips().map(text).join()}; ${on()})`);
    const press = async (nth: number) => {
      await click(chips()[nth]);
      await draw();
      return String(tags);
    };
    check((await press(1)) === 'Medical,Food' && on() === 'Food,Medical', `a press adds one (${tags})`);
    check((await press(2)) === 'Food', 'and takes one out');
    check((await press(1)) === 'undefined', 'without any the story has no list of them');
    const write = async (words: string) => {
      await click(chips().pop());
      const box: any = place.querySelector('input');
      box.value = words;
      await act(async () => void box.dispatchEvent(Object.assign(new win.Event('keydown', { bubbles: true, cancelable: true }), { key: 'Enter' })));
      await draw();
      return String(tags);
    };
    check((await write(' education ')) === 'Education', `one that is there already is written as it is there (${tags})`);
    check((await write('Water')) === 'Education,Water' && on() === 'Education,Water' && !place.querySelector('input'), `a new one is typed behind the plus (${tags}; ${on()})`);

    await act(async () => root.unmount());
    place.remove();
  });

  await section('the page frame can send no form, so nothing in it is one', async () => {
    const read = (file: string) => fs.readFileSync(file, 'utf8');
    check(read('cms/admin/Stage.tsx').includes('sandbox="allow-scripts allow-same-origin"'), 'the frame may run its scripts, and nothing more');
    const drawn = ['cms/frame', 'cms/admin/text'].flatMap((dir) => fs.readdirSync(dir).map((name) => `${dir}/${name}`)).concat('cms/admin/FieldForm.tsx');
    const forms = drawn.filter((file) => /<form|type="submit"/.test(read(file)));
    check(!forms.length, `a button in it does its work itself (${forms.join(', ')})`);
    // (prosemirror-view leaves a click out that a finger made)
    check(/handleDOMEvents: [{] click/.test(read('cms/admin/text/editing.ts')) && !/handleClick/.test(read('cms/admin/text/editing.ts')), 'and a tap on a photo is heard as a click is');
  });

  await section('words are typed where they stand on the page', async () => {
    const [site, home] = ['settings.site', 'settings.home'].map((id) => SITE[id].data);
    const { around, BANDS } = await import('../frame/things');
    const { markDocument } = await import('../shared/tagging.mjs');
    const astray = markDocument('home', home).fields.flatMap(({ path, marked }: any) => (marked ? path.join('.') : [])).filter((at: string) => {
      let [band, up] = [at, around(at)];
      while (up && up !== band) [band, up] = [up, around(up)];
      return !(band in BANDS);
    });
    check(!astray.length, `every word of the homepage belongs to one of its sections (${astray.join(', ')})`);
    check(around('footer.columns.1.links.0.label') === 'footer.columns.1.links.0' && around('nav.2.children.1') === 'nav.2' && around('nav.2') === '', 'and an entry of the menu to the one that opens it');
    await inFrame(async (frameWin, toEditor, tell) => {
      const $ = (selector: string) => frameWin.document.querySelector(selector);
      const box = () => $('.cms-typing');
      const patches = () => toEditor.filter((m) => m.type === 'patch');
      const send = (el: any, type: string, more: any = {}) => act(async () => void el.dispatchEvent(Object.assign(new win.Event(type, { bubbles: true, cancelable: true }), more)));
      const type = async (words: string) => {
        box().textContent = words;
        await send(box(), 'input');
      };
      const homepage = { type: 'doc', turn: 1, formKey: 0, ack: 0, kind: 'home', docId: 'settings.home', data: home, site };
      await tell(homepage);
      await send($('.hero h1'), 'click');
      check(box()?.textContent === home.hero.title && $('.hero h1').contains(box()), `a click puts the words as they were written into a box of their own ("${box()?.textContent}")`);
      await type('Dignity\u00a0first');
      const [patch] = patches();
      check(patches().length === 1 && patch.path.join('.') === 'hero.title' && patch.value === 'Dignity first' && patch.seq === 1, `every change is told to the editor, with plain spaces (${JSON.stringify(patch)})`);
      const written = box();
      const data = { ...home, hero: { ...home.hero, title: 'Dignity first' } };
      await tell({ ...homepage, data, ack: 1 });
      check(box() === written, 'whoever types keeps the box when the editor answers');
      await send(box(), 'keydown', { key: 'Escape' });
      check(!box() && text($('.hero h1')).includes('Dignity first'), 'at the end the site draws the new words');

      await send($('.hero h1'), 'click');
      await tell({ ...homepage, ack: 1, formKey: 1 });
      check(box()?.textContent === home.hero.title, 'an undo is seen at once, and the typing goes on');
      await tell({ type: 'opening' });
      check(!box(), 'when another page is on its way, nothing is written into this one any more');

      await tell({ ...homepage, turn: 1, ack: 1, formKey: 1 });
      await send($('.header-view'), 'click');
      const { type: asks, docId, focus } = toEditor[toEditor.length - 1];
      check(asks === 'open' && docId === 'settings.site' && focus === 'view' && !$('.view-panel'), 'the cog in the bar leads to its words');
      await tell({ ...homepage, turn: 1, ack: 1, formKey: 1 });
      await send($('.header-globe'), 'click');
      const globe = toEditor[toEditor.length - 1];
      check(globe.type === 'open' && globe.docId === 'settings.site' && globe.focus === 'languages' && $('#languages').hidden, 'and so does the globe beside it');

      const email = site.footer.contactEmail;
      await tell({ type: 'doc', turn: 2, formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true, focus: 'footer.contactEmail' });
      check(box()?.textContent === email && !!box().closest('.site-footer'), 'the settings of the site open at the words that were clicked on another page');
      await type('');
      check(patches().pop().remove === true, 'words that are taken out leave nothing behind');

      // the button beside the menu is drawn twice: in the bar, and in the menu that folds away on a small screen
      const copies: any[] = Array.from(frameWin.document.querySelectorAll('.bar-button'));
      for (const [turn, seen] of [[5, 0], [6, 1]]) {
        copies.forEach((copy, i) => [copy, ...Array.from(copy.querySelectorAll('*'))].forEach((el: any) => Object.defineProperty(el, 'offsetWidth', { value: i === seen ? 90 : 0, configurable: true })));
        await tell({ type: 'doc', turn, formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true, focus: 'button.label' });
        check(copies.length === 2 && !!box() && copies[seen].contains(box()), `its words are typed where it is seen (${seen ? 'bar' : 'menu'})`);
      }

      // in there the signs in the bar open their drawers, too, each time
      await tell({ type: 'doc', turn: 7, formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true, focus: 'languages' });
      const heading = () => $('.cms-drawer h2') && text($('.cms-drawer h2'));
      const title = heading();
      await send($('.cms-drawer'), 'keydown', { key: 'Escape' });
      check(!!title && !heading(), `the drawer of the languages is closed (${title})`);
      await send($('.header-globe'), 'click');
      check(heading() === title, `the globe opens it again (${heading()})`);
      await send($('.header-view'), 'click');
      const cog = heading();
      await send($('#languages button'), 'click');
      check(!!cog && cog !== title && heading() === title, `and the cog its own, and so does a language (${cog}, ${heading()})`);
      await send((Array.from($('.cms-drawer').querySelectorAll('button')) as any[]).find((one) => text(one) === 'All'), 'click');
      const whole = heading();
      await send($('.header-globe'), 'click');
      check(!!whole && whole !== title && heading() === title, `also from the whole list of the words that Google gets wrong (${whole}, ${heading()})`);

      // on a phone the menu unfolds for its drawer, and stays so for whoever types in it
      const [toggle, folded] = [$('.nav-toggle'), () => !frameWin.document.documentElement.classList.contains('nav-open')];
      Object.defineProperty(toggle, 'offsetWidth', { value: 44, configurable: true });
      toggle.addEventListener('click', () => frameWin.document.documentElement.classList.toggle('nav-open')); // (public/site.js)
      const menus = { type: 'doc', formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true, focus: 'menus' };
      await tell({ ...menus, turn: 8 });
      check(!!heading() && !folded(), `it is unfolded (${heading()})`);
      await send($('.cms-drawer'), 'keydown', { key: 'Escape' });
      check(!heading() && folded(), 'and folded again after that');
      await tell({ ...menus, turn: 9 });
      await send($('#mainNav .menu > li > a'), 'click');
      check(box()?.textContent === site.nav[0].label && !folded(), `but not while a name in it is typed (${box()?.textContent}, ${folded()})`);
      frameWin.document.documentElement.classList.remove('nav-open');
      Object.defineProperty(toggle, 'offsetWidth', { value: 0, configurable: true });

      await tell({ type: 'doc', turn: 3, formKey: 0, ack: 0, kind: 'site', docId: 'settings.site', data: site, home, menus: true, focus: 'siteTitle' });
      const sent = patches().length;
      await type('');
      check(patches().length === sent && box().className.includes('is-empty') && box().getAttribute('data-name') === 'Site title', 'a name that is needed is never missing: its place says what belongs there');
      await send(box(), 'keydown', { key: 'Enter' });
      check(patches().pop().value === site.siteTitle, 'and left empty it is as it was');
    });
  });

  await section('the page frame reports activity, and only for real input', async () => {
    await inFrame(async (frameWin, toEditor) => {
      check(toEditor.length === 1 && toEditor[0].type === 'ready', 'the frame says it is ready');
      ahead += 6000;
      frameWin._dispatchEvent(new win.Event('keydown'), true); // a key the person really pressed
      frameWin._dispatchEvent(new win.Event('keydown'), true);
      const active = toEditor.filter((m) => m.type === 'active');
      check(active.length === 1 && active[0].source === 'zh-cms-frame' && active[0].to === EDITOR, `a key press on the page tells the editor, once (${active.length} messages)`);
      check(Object.keys(active[0] || {}).sort().join() === 'source,to,type', 'and the message carries nothing else');
      ahead += 6000;
      frameWin.dispatchEvent(new win.Event('keydown')); // one a script made up
      check(toEditor.filter((m) => m.type === 'active').length === 1, 'a made-up key press does not');
    });

    const heard: string[] = [];
    const listeners: Record<string, (e: any) => void> = {};
    const target: any = { addEventListener: (name: string, fn: any) => (listeners[name] = fn), removeEventListener: (name: string) => delete listeners[name] };
    const stopListening = util.reportActivity(target, () => heard.push('active'), 5000);
    check(['pointerdown', 'keydown', 'wheel'].every((name) => typeof listeners[name] === 'function'), 'clicks, key presses and wheel turns are listened for');
    ahead += 6000;
    listeners.keydown({ isTrusted: false });
    check(heard.length === 0, 'input made up by a script does not count');
    listeners.keydown({ isTrusted: true });
    listeners.pointerdown({ isTrusted: true });
    check(heard.length === 1, 'real input is reported, at most once every few seconds');
    ahead += 6000;
    listeners.wheel({ isTrusted: true });
    check(heard.length === 2, 'and again once a few seconds have passed');
    stopListening();
    check(Object.keys(listeners).length === 0, 'it stops listening when asked');
  });

  await section('the editor counts work on the page as activity', async () => {
    await start();
    await openDoc('About us');
    let activity = 0;
    const count = () => activity++;
    win.addEventListener('cms-activity', count);
    try {
      await fromFrame({ type: 'active' });
      check(activity === 1, `an "active" message from the page frame counts (${activity})`);
      await fromFrame({ type: 'active' }, 'https://elsewhere.test');
      await fromFrame({ type: 'active' }, PREVIEW, { postMessage() {} });
      check(activity === 1, 'one from any other address or window does not');
      await typeOnPage('Typing counts too.');
      check(activity === 2, 'typing on the page counts');
      await fromFrame({ type: 'ready' });
      check(activity === 2, 'a page that has merely loaded does not');
    } finally {
      win.removeEventListener('cms-activity', count);
    }
  });

  await section('the editor remembers the person: being away signs nobody out, and after 30 days it asks again', async () => {
    await start(() => (backend.mode = 'firebase')); // remembering only matters against the real store
    check(!timers.some((x) => x.ms === 30_000), 'there is no idle check any more');
    await openDoc('About us');
    await typeOnPage('Written before a long break.');
    ahead += 5 * 60 * 60_000; // five hours away from the computer
    await tick(30_000);
    await happen('focus');
    check(!!$('.cms-top') && shownText().includes('Written before a long break.'), 'after hours away the person is still signed in, with their changes');

    // a sign-in more than 30 days old is asked for again, with Google and the authenticator code
    const realSignedInAt = backend.signedInAt;
    try {
      await start(() => {
        backend.mode = 'firebase';
        backend.signedInAt = async () => realNow() - 31 * 24 * 60 * 60_000;
      });
      check(!$('.cms-top') && !!button('Sign in with Google'), 'a sign-in from 31 days ago is not kept');
      check(said($('.cms-gate')).includes('Please sign in again') && said($('.cms-gate')).includes('every 30 days'), `and the sign-in screen says why ("${said($('.cms-gate'))}")`);
      await start(() => {
        backend.mode = 'firebase';
        backend.signedInAt = async () => realNow() - 29 * 24 * 60 * 60_000;
      });
      check(!!$('.cms-top'), 'one from 29 days ago is');
    } finally {
      backend.signedInAt = realSignedInAt;
    }
  });

  /* ---- unpublished changes are kept on this computer, so nothing needs asking (#42) */

  await section('every way out of a page keeps its changes, without asking', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My words.');
    const stillHere = () => !!frame() && shownText().includes('My words.') && changed();
    asked = [];
    await click(await listed('Contact us'));
    check(asked.length === 0 && shownText().includes('Original contact text.'), 'another page opens without a question');
    check(JSON.stringify(kept('page.about')).includes('My words.'), 'and the words typed on the first are kept on this computer');
    check((await badge('About us')) === 'changed', `which "All pages" shows (badge: "${await badge('About us')}")`);
    await click($('.cms-backdrop'));
    await press('Back');
    check(stillHere(), `Back returns to it, with the words ("${status()}")`);

    await fromFrame({ type: 'open', docId: 'page.contact' });
    check(asked.length === 0 && shownText().includes('Original contact text.'), 'a link on the page goes to that page, without a question');
    await press('Back');
    await fromFrame({ type: 'open', docId: 'settings.site', menus: true, focus: 'nav.1' });
    await settle();
    check(text($('.cms-where')).includes('Menus and footer') && shown().menus === true, `the cog opens the menus and footer for editing ("${text($('.cms-where'))}")`);
    check(shown().focus === 'nav.1', 'the menu item whose cog was clicked is passed on, to be opened at once');
    check(shown().under === 'page.about', 'and so is the page it was clicked on, which stays beneath the menus');
    await fromFrame({ type: 'open', docId: 'settings.site', view: 'stories' });
    check(text($('.cms-where')).includes('Stories') && shown().menus === false && shown().view === 'stories', `the Stories tab opens the stories page ("${text($('.cms-where'))}")`);
    await fromFrame({ type: 'open', docId: 'page.nowhere' });
    check(notice().includes('That page cannot be changed here'), `a link to a page the editor does not have says so ("${notice()}")`);
    await press('Back');
    await press('Back');
    check(stillHere() && asked.length === 0, 'and Back finds the way to the first page again');

    const closing: any = new win.Event('beforeunload', { cancelable: true });
    win.dispatchEvent(closing);
    check(closing.defaultPrevented === false, 'closing the tab does not warn: nothing would be lost');

    // bringing an earlier version back would replace the words, so that still asks first
    answer = false;
    editDb((db) => {
      db.docs = db.docs || {};
      db.docs['zh/page.about'] = {
        meta: { id: 'page.about', kind: 'page', title: 'About us', rev: 0, publishedRev: 0, pendingRev: 0, hasDraft: false, deleted: false },
        draft: null,
        pending: null,
        published: null,
        history: [{ rev: 1, action: 'publish', title: 'About us', by: OTHER, author: OTHER, at: realNow(), data: page('About us', 'An older version.') }],
      };
    });
    asked = [];
    await bringBack(0);
    check(asked.length === 1, `bringing back an older version asks (${asked.length})`);
    await press('Close');
    check(stillHere(), 'and leaves the words that are here where they are');
    editDb((db) => delete db.docs['zh/page.about']);

    // throwing them away forgets them
    answer = true;
    await discard();
    check(kept('page.about') === null && shownText().includes('Original about text.') && asPublished(), `they can be thrown away ("${status()}")`);

    // a new page opens straight away; nothing is stored until it is published
    asked = [];
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Summer camp');
    await press('Create');
    check(asked.length === 0 && status() === 'Saved here', `the new page opens ("${status()}")`);
    check(stored('page.summer-camp') === null && stored('page.about') === null, 'and nothing reached the store');
    check(kept('page.summer-camp')?.title === 'Summer camp' && shown().focus === 'body', 'it is kept on this computer from the first moment, and the cursor goes into its text');
    check(shown().stand === 'new', 'the page is told that it has never been on the website, so it does not offer to take it off');
  });

  await section('undo and redo go back and forth in useful steps', async () => {
    await start();
    await openDoc('About us');
    check(off('Undo') && off('Redo'), 'there is nothing to undo or redo at first');
    // a sentence typed a few letters at a time is one step; the next sentence is another
    await typeOnPage('Hello');
    await typeOnPage('Hello wor');
    await typeOnPage('Hello world.');
    await typeOnPage('Hello world. Second');
    await typeOnPage('Hello world. Second one.');
    // and a pause in the middle of one ends a step as well
    await typeOnPage('Hello world. Second one. Third');
    ahead += 2000;
    await typeOnPage('Hello world. Second one. Third part');

    await press('Undo');
    check(shownText().includes('Third') && !shownText().includes('Third part'), 'Undo takes back what was typed after the pause');
    await press('Undo');
    check(shownText().includes('Second one.') && !shownText().includes('Third'), 'then the words before it');
    await press('Undo');
    check(shownText().includes('Hello world.') && !shownText().includes('Second'), 'then the second sentence, as a whole');
    await press('Undo');
    check(shownText().includes('Original about text.') && asPublished() && kept('page.about') === null && off('Undo'), `and all the way back: no changes, nothing kept ("${status()}")`);

    await press('Redo');
    check(shownText().includes('Hello world.') && changed(), `Redo brings the first sentence back ("${status()}")`);
    await fromFrame({ type: 'undo' });
    check(shownText().includes('Original about text.'), 'Ctrl+Z on the page asks the editor to undo a step, the same way');
    await fromFrame({ type: 'redo' });
    check(shownText().includes('Hello world.'), 'and Ctrl+Y to redo one');
    await typeOnPage('Hello world.', 'Something new.');
    check(off('Redo') && !off('Undo'), 'a new change ends what could be redone');
  });

  await section('what can be undone on a page stays with it, whatever else is looked at in between', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('One.');
    ahead += 2000;
    await typeOnPage('One. Two.');
    await openDoc('Contact us');
    check(off('Undo') && off('Redo'), 'another page has nothing to undo');
    await typeOnPage('Call us.');
    await openDoc('About us');
    check(shownText().includes('One. Two.') && !off('Undo') && off('Redo'), 'back on the first, its steps are still there');
    await press('Undo');
    check(shownText().includes('One.') && !shownText().includes('Two.'), 'and Undo takes back the last of them');
    await openDoc('Contact us');
    check(shownText().includes('Call us.') && !off('Undo'), 'the other page has its own');
    await openDoc('About us');
    await press('Redo');
    check(shownText().includes('One. Two.') && off('Redo'), 'Redo stays, too');

    await press('Undo');
    await press('Undo');
    check(asPublished() && kept('page.about') === null, 'all of it can be undone');
    await openDoc('Contact us');
    await openDoc('About us');
    check(asPublished() && !off('Redo'), 'and done again after a visit elsewhere');
    await press('Redo');
    await press('Redo');

    // in a new tab the way back is still there, for changes that are not published
    await happen('pagehide');
    await reopenTab();
    await openDoc('About us');
    check(shownText().includes('One. Two.') && !off('Undo') && off('Redo'), 'the steps are kept on this computer with the changes');
    await press('Undo');
    await press('Undo');
    check(shownText().includes('Original about text.') && asPublished() && off('Undo'), `and lead back to what is on the website ("${status()}")`);
    await press('Redo');
    await press('Redo');

    // published, it can still be undone, and published again: without a word about "someone else", who was this very person
    await press('Publish 2');
    await press('Publish 2', '.cms-unpublished');
    check(JSON.stringify(stored('page.about').published).includes('Two.') && JSON.stringify(stored('page.contact').published).includes('Call us.'), 'both pages are published together');
    asked = [];
    await press('Undo');
    check(changed() && !line('newer') && !shownText().includes('Two.'), `the open page can be undone after that ("${status()}")`);
    await openDoc('Contact us');
    await typeOnPage('Call us.', 'Or write.');
    await press('Undo');
    check(asPublished() && !line('newer'), 'and so can the one that was published from the list');
    await openDoc('About us');
    await press('Publish');
    check(asked.length === 0 && !JSON.stringify(stored('page.about').published).includes('Two.'), 'publishing that asks nothing');
  });

  await section("undo never takes back what someone else did, and what was begun on an older version stays marked as that", async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('Mine.');
    await press('Publish');
    await openDoc('Contact us');
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'Theirs.'), 1));
    await openDoc('About us');
    check(shownText().includes('Theirs.') && off('Undo') && off('Redo'), "a page that someone else published meanwhile opens as theirs, with nothing to undo");

    await typeOnPage('Mine again.');
    await openDoc('Contact us');
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'Theirs, newer.'), 2));
    await openDoc('About us');
    check(shownText().includes('Mine again.') && !!line('newer'), "one's own changes stay, and the page says that they began on an older version");
    asked = [];
    await discard();
    check(asked.length === 0 && shownText().includes('Theirs, newer.') && asPublished() && !line('newer') && kept('page.about') === null, `they can be thrown away, without a question ("${status()}")`);
    check(notice().startsWith('Yours is put aside.') && !off('Undo'), `because Undo brings them back ("${notice()}")`);
    await press('Undo');
    await happen('pagehide');
    check(shownText().includes('Mine again.') && !!line('newer') && JSON.stringify(kept('page.about')).includes('Mine again.'), 'as what they were: begun on an older version, and kept on this computer');
    asked = [];
    answer = false;
    await press('Publish');
    check(asked.length === 1 && asked[0].includes(OTHER) && JSON.stringify(stored('page.about').published).includes('Theirs, newer.'), `so publishing them asks first ("${asked.join()}")`);
    answer = true;
  });

  await section('undoing something that only shows on a phone shows the page as on a phone', async () => {
    await start();
    await openDoc('About us');
    await fromFrame({ type: 'patch', seq: ++seq, path: ['heroFocusPhone'], value: '20% 30%' });
    check(shown().data.heroFocusPhone === '20% 30%' && shown().phone === false, 'the part of the photo that phones show was set');
    await press('Undo');
    check(shown().data.heroFocusPhone === undefined && shown().phone === true, 'undone, it is there to be seen');
    await press('As on a computer');
    await typeOnPage('Words.');
    await press('Undo');
    check(shown().phone === false, 'other steps leave the view as it is');
  });

  await section('a phone can show the page as on a computer, too', async () => {
    const wide = win.matchMedia;
    try {
      win.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
      await start();
      await openDoc('About us');
      const isAsOnPhone = () => shown().phone === true && String($('.cms-stage').className).includes('cms-stage--phone');
      check(isAsOnPhone(), 'on a phone the page is as on a phone');
      const inMenu = async (words: string) => {
        await press('More');
        const item = $$('.cms-menu [role="menuitem"]').find((one) => text(one) === words);
        check(!!item, `"${words}" is in the menu (${$$('.cms-menu [role="menuitem"]').map(text).join(', ')})`);
        await click(item);
      };
      await inMenu('As on a computer');
      check(!isAsOnPhone() && shown().phone === false && !$('.cms-menu'), 'it can be shown as on a computer');
      await inMenu('As on a phone');
      check(isAsOnPhone(), 'and back again');

      // the same menu takes the page off the website: only once that is said, while putting it back is no question
      asked = [];
      await inMenu('Take off the website');
      check(asked.length === 1 && stored('page.about').meta.deleted, `it can be taken off (${asked.join()})`);
      await inMenu('Put back on the website');
      check(asked.length === 1 && !stored('page.about').meta.deleted, 'and put back');
      await typeOnPage('A change.');
      await press('More');
      check($$('.cms-menu-item').find((one) => text(one) === 'Take off the website')?.getAttribute('aria-disabled') === 'true', 'but not off with changes that are not published');
    } finally {
      win.matchMedia = wide;
    }
  });

  await section('Back and Forward go from page to page, and the address says which one is open', async () => {
    const { addressOf, placeAt } = await import('../admin/address');
    for (const at of ['#index', '#medical', '#story-camp', '#stories', '#sitemap', '#search', '#404', '#hek/index', '#hek/atlas', '#menus/index', '#menus/medical', '#menus/stories']) {
      const place = placeAt(at);
      check(place && addressOf(place) === at, `${at} leads to a page, and is its address (${JSON.stringify(place)})`);
    }
    for (const at of ['', '#', '#a page', '#Medical', '#about/../x', '#hek/medical', '#menus/', '#javascript:alert(1)', '#about?publish', '#https://example.org/']) check(placeAt(at) === null, `"${at}" leads nowhere`);

    const at = () => `${win.location.hash} ${text($('.cms-where'))}`;
    const travel = async (way: 'back' | 'forward') => {
      win.history[way]();
      await settle();
    };
    await start();
    check(at() === '#index Homepage' && off('Back') && win.document.title.startsWith('Homepage'), `it opens on the homepage, with nothing to go back to (${at()})`);
    await openDoc('About us');
    await typeOnPage('My words.');
    await openDoc('Contact us');
    await fromFrame({ type: 'open', docId: 'settings.site', view: 'stories' });
    check(at() === '#stories Stories page', `every page has its address (${at()})`);
    await travel('back');
    check(at() === '#contact Contact us' && shown().again === true && win.document.title.startsWith('Contact us'), `the browser's Back goes to the page before (${at()})`);
    await travel('back');
    check(at() === '#about About us' && shownText().includes('My words.') && changed(), 'and the one before that, with its changes');
    await travel('forward');
    await travel('forward');
    check(at() === '#stories Stories page' && !win.history.hasLeft, `Forward leads there again (${at()})`);
    await press('Back');
    check(at() === '#contact Contact us', "the bar's own arrow does the same");
    await openDoc('Contact us');
    await travel('back');
    check(at() === '#about About us', 'opening the page that is open does not count');

    // what is open over the page goes first
    await press('All pages');
    await travel('back');
    check(!$('.cms-drop') && at() === '#about About us', 'Back closes an open menu, and stays on the page');
    await click(await newButton(0));
    check(!!$('.cms-dialog'), '(a window is open)');
    await travel('back');
    check(!$('.cms-dialog') && at() === '#about About us', 'and an open window');
    await travel('forward');
    check(at() === '#contact Contact us', 'the way on is still there');

    // the same tab, loaded again
    await travel('back');
    await happen('pagehide');
    await reopenTab({ isReload: true });
    check(at() === '#about About us' && shownText().includes('My words.') && !off('Back'), `loaded again, the same page is open, and Back is not forgotten (${at()})`);
    await press('Back');
    check(at() === '#index Homepage' && off('Back') && !win.history.hasLeft, `it leads to the first page and no further (${at()})`);

    // another day, in a new tab
    await openDoc('Medical camp');
    await reopenTab();
    check(at() === '#story-camp Medical camp' && off('Back'), `a new tab opens where the last one was left (${at()})`);
    await reopenTab({ address: '#menus/about' });
    check(at() === '#menus/about Menus and footer' && shown().menus === true && shown().under === 'page.about', `or where its address leads (${at()})`);
    await reopenTab({ address: '#no-such-page' });
    check(at() === '#index Homepage', `one that leads nowhere opens the homepage (${at()})`);
    await openDoc('About us');
    win.location.href = '#no-such-page';
    await happen('popstate');
    check(at() === '#about About us', `and typed in the open editor, it changes nothing (${at()})`);
    await switchPerson();
    check(at() === '#about About us', 'the page stays open for whoever signs in there');
    await reopenTab();
    editDb((db) => (db.who = 1));
  });

  await section('changes are kept on this computer, and are still there when the editor is opened again', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('First words.');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 450));
    });
    check(JSON.stringify(kept('page.about')).includes('First words.'), 'a moment after typing, the words are kept on this computer');
    await typeOnPage('First words.', 'And more.');
    await happen('pagehide');
    check(JSON.stringify(kept('page.about')).includes('And more.'), 'hiding or closing the tab keeps the latest at once');
    check(stored('page.about') === null, 'none of it reaches the database');
    await reopenTab();
    check(text($('.cms-where')) === 'About us' && shownText().includes('And more.') && changed(), `the changes are still there ("${status()}")`);
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('And more.') && kept('page.about') === null, 'publishing puts them on the website, and this computer forgets them');
  });

  await section('the bar folds away and a small tab brings it back; the page keeps its tools and changes meanwhile', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('Folded words.');
    await press('Hide the bar');
    const folded = () => String($('.cms-top').className).includes('cms-top--hidden');
    check(folded() && !!button('Show the bar'), 'hiding it leaves only the small tab');
    check(!!button('Publish') && changed(), "the page's tools are only out of sight, and its changes are untouched");
    check(win.localStorage.getItem('zh-cms-bar-hidden') === '1', 'this computer remembers that it is folded');
    await happen('pagehide');
    await reopenTab();
    check(folded() && !!button('Show the bar'), 'a new tab opens with it folded');
    await press('Show the bar');
    check(!folded() && !button('Show the bar'), 'the tab brings the bar back');
    check(win.localStorage.getItem('zh-cms-bar-hidden') === null, 'and this computer forgets that it was folded');
    await openDoc('About us');
    check(shownText().includes('Folded words.') && changed(), `the changes are still there ("${status()}")`);
  });

  await section('while a change is being published the page takes no more, and what still slips in is kept', async () => {
    await start();
    await openDoc('Contact us');
    await typeOnPage('Edit A.');
    const live = () => JSON.stringify(stored('page.contact').published);
    const held = holdBack('publish');
    try {
      await press('Publish');
      check(shown().locked === true && off('Publish') && status() === 'Publishing…', 'the page is told to take no changes, and the bar says what is happening');
      await typeOnPage('Edit A.', 'Edit B, slipped in meanwhile.');
      await held.answer();
    } finally {
      held.undo();
    }
    check(live().includes('Edit A.') && !live().includes('Edit B'), 'what is published is what was there when Publish was pressed');
    check(shownText().includes('Edit B') && shown().locked === false && changed(), `the rest is still on the page, as a change not published yet ("${status()}")`);
    check(JSON.stringify(kept('page.contact')).includes('Edit B'), 'and kept on this computer');
    await press('Publish');
    check(live().includes('Edit B') && !asked.length && asPublished(), `so it can be published next ("${status()}" ${problems()})`);
  });

  /* ---- taking pages off the website, and never opening one empty (#45, #9) */

  await section('a page created in the editor and published can be taken off the website', async () => {
    await start(() => plant('page.summer-camp', { published: page('Summer camp', 'Camp text.'), meta: { title: 'Summer camp', rev: 3, publishedRev: 3, publishedBy: OTHER, publishedAt: realNow(), hasDraft: false } }));
    await openDoc('Summer camp');
    check(detail().startsWith('Published') && shownText().includes('Camp text.'), 'the published page opens with its content');
    check(shown().stand === 'on' && !shown().dirty, 'and the page is told that it can be taken off');
    await typeOnPage('Camp text.', 'A change.');
    check(shown().dirty, 'but not while there are changes that are not published');
    await takeOff();
    check(!asked.length && !stored('page.summer-camp').meta.deleted, 'and if it asks for it all the same, nothing happens');
    await press('Undo');
    answer = false;
    await takeOff();
    check(asked.length === 1 && asked[0].includes('“Summer camp”') && !stored('page.summer-camp').meta.deleted, `it asks first (${asked.join()})`);
    answer = true;
    await takeOff();
    check(stored('page.summer-camp').meta.deleted === true && stored('page.summer-camp').meta.publishedBy === ME && status() === 'Off the website', `then the page is taken off ("${status()}" ${problems()})`);
    check(off('Publish') && shown().stand === 'off', 'and the page is told that it can be put back');
  });

  await section('a page of the website is never opened as an empty one', async () => {
    // taken off the website without ever having been edited, and no longer in the editor's copy of the site
    await start(() => {
      delete files['/cms-data/zh/page.about.json'];
      files['/cms-data/zh/index.json'] = files['/cms-data/zh/index.json'].filter((e: any) => e.id !== 'page.about');
      plant('page.about', { meta: { rev: 2, publishedRev: 2, deleted: true, publishedBy: OTHER, publishedAt: realNow(), hasDraft: false } });
    });
    await showRemoved();
    await openDoc('About us');
    check($('.cms-stage').hasAttribute('hidden') && shown().docId !== 'page.about', 'no page is drawn, least of all an empty one');
    check(pane().includes('an empty page here could replace the real one'), `the reason is given (${pane().slice(0, 160)})`);

    // a record with nothing published, whose page the list wrongly did not have: the page itself is still found
    await start(() => {
      files['/cms-data/zh/index.json'] = files['/cms-data/zh/index.json'].filter((e: any) => e.id !== 'page.contact');
      plant('page.contact', { meta: { rev: 2, hasDraft: false } });
    });
    await openDoc('Contact us');
    check(shownText().includes('Original contact text.'), 'a page the website has opens with its content even when the list did not know of it');

    // the list of the website's pages not answering is an error, not an empty website
    quiet = true;
    let stopped = '';
    await start(() => (files['/cms-data/zh/index.json'] = NOT_ANSWERING)).catch((e) => (stopped = String(e)));
    check(!stopped && pane().includes('could not be loaded'), `a list that cannot be fetched is reported (${pane().slice(0, 100)})`);
    check(!(await listed('About us')) && !frame(), 'instead of being taken for a website with no pages');
  });

  await section('a page can be brought back as it was before anything was published from the editor', async () => {
    // somebody was the first to publish each of these, and it should not have been published
    const menus = JSON.parse(JSON.stringify(SITE['settings.site'].data).split('humrahekhair.zahrahasanaat.org').join('giving.example.com'));
    const home = { ...SITE['settings.home'].data, hero: { ...SITE['settings.home'].data.hero, title: 'We have closed' } };
    check(JSON.stringify(menus).includes('giving.example.com') && validateDoc('site', menus).length === 0 && validateDoc('home', home).length === 0, '(the examples can be published)');
    for (const [id, bad] of [
      ['page.about', page('About us', 'We have closed.')],
      ['settings.site', menus],
      ['settings.home', home],
    ] as const) {
      await start();
      await other(() => elsewhere.publish('zh', ref(id), 'publish', bad, 0));
      await openDoc(id === 'settings.site' ? 'Menus and footer' : id === 'settings.home' ? 'Homepage' : 'About us');
      check(JSON.stringify(shown().data) === JSON.stringify(bad), `${id} opens as it was published`);
      await bringBack('As it was before');
      check(JSON.stringify(shown().data) === JSON.stringify(SITE[id].data) && !off('Publish'), `${id} comes back as it was, and can be published (${problems() || status()})`);
      await press('Publish');
      check(JSON.stringify(stored(id).published) === JSON.stringify(SITE[id].data) && stored(id).meta.publishedBy === ME, `which puts it on the website again (${problems()})`);
    }
    await press('Earlier versions');
    check(rows().length === 3 && rows()[2].says === 'As it was before', `it is the last in the list (${rows().map((one) => one.says).join(' | ')})`);
    await press('Close');

    // the editor was built again since: what it calls the page is then what was published
    await start(() => {
      files['/cms-data/zh/page.about.json'] = page('About us', 'We have closed.');
      files['/cms-data/zh/page.about.before.json'] = SITE['page.about'].data;
    });
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'We have closed.'), 0));
    await openDoc('About us');
    await bringBack('As it was before');
    check(shownText().includes('Original about text.'), 'the way back is still there after the editor was built again');

    // somebody changed the page in the repository later
    await start(() => (files['/cms-data/zh/index.json'] = siteFiles()['/cms-data/zh/index.json'].map((e: any) => ({ ...e, changed: realNow() + 60_000 }))));
    await other(() => elsewhere.publish('zh', ref('page.about'), 'publish', page('About us', 'Published here.'), 0));
    await openDoc('About us');
    await press('Earlier versions');
    check(rows().length === 2 && rows()[0].says === 'Changed outside the editor', `what was changed there after that stands above it (${rows().map((one) => one.says).join(' | ')})`);
    await press('Close');

    // a page made here was nothing before
    await start(() => plant('page.new-page', { published: page('New page', 'Made here.'), meta: { publishedRev: 1 } }));
    editDb((db) => (db.docs['zh/page.new-page'].history = [{ rev: 1, action: 'publish', title: 'New page', by: OTHER, author: OTHER, at: realNow(), data: page('New page', 'Made here.') }]));
    await openDoc('page.new-page');
    await press('Earlier versions');
    check(rows().length === 1, `a page made here has no such row (${rows().map((one) => one.says).join(' | ')})`);
    await press('Close');
  });

  await section('the state of a page is one word, and leads to the page as visitors see it', async () => {
    const live = () => ($('.cms-status').tagName === 'A' ? $('.cms-status').getAttribute('href') : '');
    await start();
    check(status() === 'On the website' && live() === '/index.html', `a page never changed from here is on the website (${live()})`);
    await openDoc('About us');
    check(status() === 'On the website' && live() === '/about.html' && $('.cms-status').getAttribute('target') === '_blank' && $('.cms-status').getAttribute('rel') === 'noopener noreferrer', `every page leads to its own address (${live()})`);
    await typeOnPage('Published, but publishing is stopped on GitHub.');
    check(!live(), 'with changes that are not published it is another page than the one here');
    await press('Publish');
    check(status() === 'Online soon' && live() === '/about.html', `one just published is on its way ("${status()}")`);
    ahead += 24 * 60 * 60_000;
    await press('Earlier versions'); // (drawn again)
    check(status() === 'On the website' && detail().includes(`by ${ME}`), `and later it is there ("${status()}", "${detail()}")`);
    check(rows()[0].row.className.includes('--shown') && text(rows()[0].row).includes('On the website') && !button('Bring back'), 'what was published last is the page as it is: there is nothing to bring back');
  });

  await section('an earlier version is shown in place of the page, with what was new in it marked, and is only looked at', async () => {
    await start();
    await openDoc('About us');
    for (const words of ['The first words.', 'The second words.']) {
      await typeOnPage(words);
      await press('Publish');
      ahead += 60_000;
    }
    await typeOnPage('Not published.');
    await act(async () => new Promise((r) => setTimeout(r, 450))); // until it is kept on this computer
    const mine = shownText();
    const marked = () => (shown().changed || []).map((path: any[]) => path.join('.')).join();
    await press('Earlier versions');
    check(!!$('.cms-versions') && !$('.cms-dialog') && shownText() === mine && !shown().locked, 'the list stands beside the page, which stays as it is');
    await lookAt(1);
    check(shownText().includes('The first words.') && !shownText().includes('second') && shown().locked === true && marked() === 'body.children.0', `the version that was chosen is on the page, and what was new in it is marked (${marked()})`);
    check(status() === 'Earlier version' && ['Undo', 'Redo', 'Publish'].every((name) => off(name)) && text(rows()[1].row).includes('Changed: Page content'), `the bar says so, and offers nothing that is about the page as it is ("${status()}")`);
    const data = JSON.stringify(shown().data);
    await fromFrame({ type: 'patch', seq: 900, path: ['title'], value: 'Changed in an old version' });
    await fromFrame({ type: 'undo' });
    await fromFrame({ type: 'take-off' });
    check(JSON.stringify(shown().data) === data && !asked.some((one) => one.startsWith('Take')) && JSON.stringify(kept('page.about')) !== data, 'nothing that comes from the page changes anything meanwhile');
    await lookAt('As it was before');
    check(shownText().includes('Original about text.') && !marked() && !text(rows()[2].row).includes('Changed:'), 'the first one is marked nowhere: nothing is known of what was before it');
    await press('Close');
    check(shownText() === mine && !shown().locked && !shown().changed && status() === 'Saved here' && !off('Undo'), `closing the list leads back to the page as it is, with what was not published ("${status()}")`);

    await lookAt(1);
    await fromFrame({ type: 'broken', why: 'a test' });
    check(shownText() === mine && !$('.cms-versions') && problems().includes('That version cannot be drawn'), `one that cannot be drawn says so, and the page is back ("${problems()}")`);

    const undo = swap('loadVersion', (real) => async (...args: any[]) => (args[2] === 1 ? null : real(...args)));
    try {
      await lookAt(1);
      check(shownText() === mine && text($('.cms-versions')).includes('This version cannot be shown') && !button('Bring back'), 'one that cannot be read says so, and the page stays');
      await lookAt(0);
      check(shownText().includes('The second words.') && !marked() && !text(rows()[0].row).includes('Changed:'), 'where the one before it cannot be read, nothing is called new');
    } finally {
      undo();
    }
    await press('Bring back');
    check(shownText().includes('The second words.') && status() === 'Online soon' && notice().startsWith('Thrown away'), `bringing back what is published throws away what is not ("${notice()}")`);
    await press('Undo');
    check(shownText() === mine, 'which Undo brings back');

    // the pages that list others are kept in one document with the menus
    await start();
    await openDoc('Stories page');
    const words = (title: string, menu: string) => ({ ...SITE['settings.site'].data, nav: [{ label: menu, href: 'index.html' }], storiesPage: { title } });
    await other(() => elsewhere.publish('zh', ref('settings.site'), 'publish', words('Old stories', 'Old menu'), 0));
    await other(() => elsewhere.publish('zh', ref('settings.site'), 'publish', words('New stories', 'New menu'), 1));
    await openDoc('Homepage');
    await openDoc('Stories page');
    await bringBack(1);
    check(shown().data.storiesPage.title === 'Old stories' && shown().data.nav[0].label === 'New menu', `on the Stories page only its own words come back (${shown().data.storiesPage.title}, ${shown().data.nav[0].label})`);
    await openDoc('Menus and footer');
    await bringBack(1);
    check(shown().data.storiesPage.title === 'Old stories' && shown().data.nav[0].label === 'Old menu', `and with the menus, only theirs (${shown().data.storiesPage.title}, ${shown().data.nav[0].label})`);
  });

  await section('the first sign-in: the account is added on a phone or a tablet itself, and the sixth digit sends the code', async () => {
    const { Enrol } = await import('../admin/SignIn');
    const wide = win.matchMedia;
    const uri = 'otpauth://totp/Site%20editor:x%40example.org?secret=ABCDEFGH&issuer=Site%20editor';
    const logged: string[] = [];
    const [sent, copied] = [[] as string[], [] as string[]];
    let isRight = false;
    const fake: any = {
      mode: 'live',
      startEnrolment: async () => ({ key: 'ABCD EFGH', uri }),
      finishEnrolment: async (code: string) => {
        sent.push(code);
        if (!isRight) throw Object.assign(new Error('That code was not right'), { more: 'Wait for the next one.' });
      },
      signOut: async () => undefined,
    };
    const { log: say } = console;
    Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: async (words: string) => void copied.push(words) } });
    for (const isTouch of [false, true]) {
      win.matchMedia = (query: string) => ({ matches: isTouch && query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} });
      const box = win.document.createElement('div');
      win.document.body.appendChild(box);
      const root = createRoot(box);
      let done = 0;
      console.log = (...said: any[]) => void logged.push(said.join(' '));
      try {
        await act(async () => root.render(React.createElement(Enrol, { backend: fake, onDone: () => done++ })));
        await settle(20);
        const add = Array.from(box.querySelectorAll('a') as any[]).find((a) => text(a) === 'Add it on this device');
        check(!!add === isTouch && (!add || add.getAttribute('href') === uri), `${isTouch ? 'with a finger, a button opens the app with the account filled in' : 'with a mouse, it is scanned'} (${text(box).slice(0, 120)})`);
        check(box.querySelector('.cms-scan')!.getAttribute('href') === uri && !!box.querySelector('.cms-scan img'), 'the picture is there either way, and leads to the app too');
        await click(box.querySelector('[aria-label="Copy"]'));
        check(copied.pop() === 'ABCD EFGH' && !!box.querySelector('[aria-label="Copied"]'), 'the letters can be copied');
        isRight = false;
        const field = box.querySelector('.cms-code');
        await typeInto(field, '12345');
        check(!sent.length, 'five digits are not sent');
        await typeInto(field, '123456');
        check(sent.join() === '123456' && text(box).includes('That code was not right'), `the sixth sends them (${sent.join()})`);
        isRight = true;
        await typeInto(field, '654321');
        check(sent.join() === '123456,654321' && done === 1, `and so does the sixth of the next one, once (${sent.join()})`);
        sent.length = 0;
      } finally {
        console.log = say;
        await act(async () => root.unmount());
        box.remove();
      }
    }
    win.matchMedia = wide;
    check(!logged.join().includes('ABCD') && !win.location.href.includes('ABCD') && !JSON.stringify({ ...win.localStorage }).includes('ABCD'), 'nothing of the key is written down anywhere');
  });

  await section('what the page asks for is done: the list of pages, the view of a phone, the stories as they are now', async () => {
    await start();
    await openDoc('About us');
    await fromFrame({ type: 'find' });
    check(!!$('.cms-pages input[type="search"]'), "the website's magnifier opens the editor's own list of pages");
    await click($('.cms-backdrop'));
    await fromFrame({ type: 'phone', on: true });
    const isPhone = () => shown().phone && button('As on a phone').getAttribute('aria-pressed') === 'true';
    check(isPhone(), "a photo's sign for the phone shows the page as on one");
    await fromFrame({ type: 'phone', on: false });
    check(!isPhone() && button('As on a computer').getAttribute('aria-pressed') === 'true', "and the other sign as on a computer");
    check(!shown().stories, 'a page that shows no stories is not sent any');

    const story = (title: string) => ({ ...page(title, 'It rained.'), date: 'December 2026', tags: ['Medical'] });
    await other(() => elsewhere.publish('zh', ref('story.story-rain'), 'publish', story('Rain'), 0));
    await other(() => elsewhere.publish('zh', ref('story.story-camp'), 'remove', null, 0));
    for (const name of ['Stories page', 'Homepage', 'Medical camp']) {
      if (name === 'Medical camp') {
        await other(() => elsewhere.publish('zh', ref('story.story-camp'), 'restore', null, 1));
        await openDoc('Homepage');
      }
      await openDoc(name);
      const { stories } = shown();
      const isCampThere = name === 'Medical camp' ? !('story.story-camp' in stories) || !!stories['story.story-camp'] : stories['story.story-camp'] === null;
      check(stories['story.story-rain']?.title === 'Rain' && isCampThere, `${name}: a story published since the editor was built is among the others, and one taken off is not (${JSON.stringify(stories).slice(0, 120)})`);
    }
    await start(() => {
      plant('story.story-camp', { published: story('Old camp'), meta: { publishedRev: 1, publishedBy: OTHER, publishedAt: realNow() - 60_000 } });
      files['/cms-data/zh/index.json'].forEach((e: any) => (e.changed = realNow()));
    });
    await openDoc('Stories page');
    check(!!shown().stories && !('story.story-camp' in shown().stories), 'one whose file was changed after it was published is there already');

    // whatever the page's window can say is heard by somebody
    const read = (...file: string[]) => fs.readFileSync(path.join('cms', ...file), 'utf8');
    const says = new Set(['take-off', 'put-back', 'throw-away', 'undo', 'redo', 'save', ...Array.from(read('frame', 'SiteFrame.tsx').matchAll(/(?:post|tell|send)[(][{] type: '([a-z-]+)'/g), ([, type]) => type)]);
    const ears = read('admin', 'DocEditor.tsx') + read('admin', 'Workspace.tsx') + read('admin', 'Stage.tsx');
    const unheard = Array.from(says).filter((type) => !ears.includes(`m.type === '${type}'`) && !/^const DOINGS.*/m.exec(ears)![0].includes(`'${type}'`));
    check(says.size > 12 && !unheard.length, `everything the page's window says has an answer (${unheard.join(', ')})`);
  });

  await section('a page changed in the repository after it was published here opens as it is there', async () => {
    const HOUR = 3600_000;
    const was = page('About us', 'Published from the editor.');
    /** The page as published two hours ago; its file was changed in the repository so many hours ago. */
    const setUp = (hoursAgo: number, meta: any = {}) => () => {
      plant('page.about', { published: was, meta: { publishedRev: 1, publishedBy: OTHER, publishedAt: realNow() - 2 * HOUR, ...meta } });
      editDb((db) => (db.docs['zh/page.about'].history = [{ rev: 1, action: 'publish', title: 'About us', by: OTHER, author: OTHER, at: realNow() - 2 * HOUR, data: was }]));
      files['/cms-data/zh/index.json'].forEach((e: any) => (e.changed = realNow() - hoursAgo * HOUR));
    };
    await start(setUp(3));
    await openDoc('About us');
    check(shownText().includes('Published from the editor.'), `a file changed before that says nothing new (${shownText().slice(0, 120)})`);

    await start(setUp(1));
    await openDoc('About us');
    check(shownText().includes('Original about text.') && asPublished(), `a file changed since is what opens (${status()}: ${shownText().slice(0, 120)})`);
    await typeOnPage('Original about text.', 'And a line more.');
    await press('Publish');
    check(JSON.stringify(stored('page.about').published).includes('And a line more.') && stored('page.about').meta.publishedRev === 2, 'and what is published from it, over the older version');
    await reopenTab();
    await openDoc('About us');
    check(shownText().includes('And a line more.'), 'which then is the newer one again');

    // taking the page off and putting it back is later still, but it changes no words
    await start(setUp(1, { rev: 3, publishedRev: 3, publishedAt: realNow() }));
    await openDoc('About us');
    check(shownText().includes('Original about text.'), 'putting a page back does not make its older words the newer ones');

    // the menus that every page is drawn with
    const menus = { ...SITE['settings.site'].data, siteTitle: 'An older name' };
    await start(() => {
      plant('settings.site', { published: menus, meta: { publishedRev: 1, publishedAt: realNow() - 2 * HOUR } });
      editDb((db) => (db.docs['zh/settings.site'].history = [{ rev: 1, action: 'publish', title: 'Menus', by: OTHER, author: OTHER, at: realNow() - 2 * HOUR, data: menus }]));
      files['/cms-data/zh/index.json'].forEach((e: any) => (e.changed = realNow() - HOUR));
    });
    await openDoc('About us');
    check(shown().site && shown().site.siteTitle === SITE['settings.site'].data.siteTitle, `nor are pages drawn with the older menus (${shown().site && shown().site.siteTitle})`);
  });

  await section('changes kept on this computer do not undo a later change in the repository without a question', async () => {
    const HOUR = 3600_000;
    /** The page's file as somebody changed it in the repository so many hours ago; the editor was then built again. */
    const fileChanged = (hoursAgo: number) => files['/cms-data/zh/index.json'].filter((e: any) => e.id === 'page.about').forEach((e: any) => (e.changed = realNow() - hoursAgo * HOUR));
    /** Opens the page again, and publishes what this computer kept of it, answering no to whatever is asked first. */
    const publishKept = async () => {
      await reopenTab();
      await openDoc('About us');
      check(shownText().includes('Words of mine.'), `what was typed is there again (${shownText().slice(0, 120)})`);
      asked = [];
      answer = false;
      await press('Publish');
      answer = true;
      return asked.length;
    };
    for (const before of ['never published here', 'published here before']) {
      await start(() => {
        if (before === 'published here before') plant('page.about', { published: page('About us', 'Published from the editor.'), meta: { publishedRev: 1, publishedBy: OTHER, publishedAt: realNow() - 2 * HOUR } });
        fileChanged(3);
      });
      await openDoc('About us');
      await typeOnPage('Words of mine.');
      await happen('pagehide');
      const was = JSON.stringify(stored('page.about'));
      fileChanged(1);
      check((await publishKept()) === 1 && JSON.stringify(stored('page.about')) === was, `a page ${before}, whose file is newer than the changes: publishing them asks first (${asked.join() || 'nothing was asked'})`);
      check((await publishKept()) === 1, 'also when the page is opened once more');
      await press('Publish');
      check(JSON.stringify(stored('page.about').published).includes('Words of mine.') && kept('page.about') === null, 'and yes publishes them');

      // the same with changes made from the file as it is
      await typeOnPage('Words of mine.', 'And more.');
      await happen('pagehide');
      check((await publishKept()) === 0 && JSON.stringify(stored('page.about').published).includes('And more.'), `nothing is asked about changes that were made from it (${asked.join()})`);
    }

    // an earlier editor did not write down what its changes were made from
    await typeOnPage('Words of mine.', 'Once again.');
    await stop();
    const key = `zh-cms-unsent|${ME}|zh|page.about`;
    const { file, ...earlier } = JSON.parse(win.localStorage.getItem(key));
    win.localStorage.setItem(key, JSON.stringify(earlier));
    check(Number.isInteger(file) && (await publishKept()) === 1, 'when it is not known what they were made from, it asks too');
  });

  await section('the editor is given the pages that were taken off the website', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-export-'));
    try {
      const mdx = (title: string, line: string) => ['---', `title: ${title}`, '---', '', line, ''].join(LF);
      for (const dir of ['content/pages', 'content/stories', 'content/settings', 'content/.removed/pages', 'content/.removed/stories']) fs.mkdirSync(path.join(work, dir), { recursive: true });
      fs.writeFileSync(path.join(work, 'content/pages/here.mdx'), mdx('Here', 'A page that is on the website.').replace('title: Here', `title: Here${LF}heroImage: /assets/a-photo.jpg`));
      fs.writeFileSync(path.join(work, 'content/.removed/pages/gone.mdx'), mdx('Gone', 'A page that was taken off the website.'));
      fs.writeFileSync(path.join(work, 'content/.removed/pages/here.mdx'), mdx('Here (old)', 'An older copy of a page that is back.'));
      fs.writeFileSync(path.join(work, 'content/.removed/stories/story-gone.mdx'), mdx('Gone story', 'A story that was taken off the website.'));
      fs.writeFileSync(path.join(work, 'content/settings/home.json'), '{}');
      fs.writeFileSync(path.join(work, 'content/settings/site.json'), '{}');
      const repo = process.cwd();
      const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
      const script = path.join(repo, 'cms', 'scripts', 'export-content.ts');
      // the website's history: somebody made it, the workflow published into it, and somebody changed a page
      const commit = (message: string, day: string) => {
        const git = (...args: string[]) => spawnSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.org', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=no-hooks', '-c', 'core.autocrlf=false', ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, GIT_COMMITTER_DATE: `${day}T12:00:00Z` } });
        const done = [git('init', '-q'), git('add', '-A'), git('commit', '-q', '-m', message)];
        check(done.every(({ status }) => status === 0), `the made-up website has a history (${done.map((d) => d.stderr).join('')})`);
      };
      const gone = path.join(work, 'content/pages/gone.mdx');
      fs.renameSync(path.join(work, 'content/.removed/pages/gone.mdx'), gone);
      commit('The website', '2026-11-01');
      fs.appendFileSync(path.join(work, 'content/pages/here.mdx'), `${LF}Published.${LF}`);
      fs.writeFileSync(path.join(work, 'content/pages/new.mdx'), mdx('New', 'A page made in the editor.'));
      commit('Publish edits from the site editor', '2026-11-02');
      fs.appendFileSync(gone, `${LF}Changed by hand.${LF}`);
      commit('New looks', '2026-11-03');
      fs.renameSync(gone, path.join(work, 'content/.removed/pages/gone.mdx'));
      commit('Publish edits from the site editor', '2026-11-04');
      const run = spawnSync(`"${tsx}"`, [`"${script}"`], { cwd: work, encoding: 'utf8', shell: true });
      check(run.status === 0, `the export runs (${String(run.stderr).slice(0, 200)})`);
      const out = path.join(work, 'public', 'cms-data', 'zh');
      const index: any[] = fs.existsSync(path.join(out, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')) : [];
      const read = (name: string) => (fs.existsSync(path.join(out, name)) ? fs.readFileSync(path.join(out, name), 'utf8') : '');
      check(index.some((e) => e.id === 'page.gone' && e.kind === 'page' && e.title === 'Gone'), 'a removed page is in the list the editor is built with');
      check(index.some((e) => e.id === 'story.story-gone' && e.kind === 'story'), 'and so is a removed story');
      check(read('page.gone.json').includes('A page that was taken off the website.'), 'with its content, so it never opens blank');
      check(validateDoc('page', JSON.parse(read('page.gone.json') || '{}')).length === 0, 'in the form the editor works with');
      const days = Object.fromEntries(index.map((e) => [e.id, e.changed && new Date(e.changed).toISOString().slice(0, 10)]));
      check(days['page.here'] === '2026-11-01' && days['page.gone'] === '2026-11-03' && 'page.new' in days && !days['page.new'], `and with when somebody last changed its file, which publishing does not count as (${JSON.stringify(days)})`);
      check(index.filter((e) => e.id === 'page.here').length === 1 && read('page.here.json').includes('A page that is on the website.'), 'a page that is on the website keeps its live copy');
      const before = read('page.here.before.json');
      check(read('page.here.json').includes('Published.') && before.includes('A page that is on the website.') && !before.includes('Published.'), 'and beside it, as it was before anything was published from the editor');
      check(validateDoc('page', JSON.parse(before || '{}')).length === 0 && !read('page.new.before.json') && !read('page.gone.before.json'), 'which only a page has that was changed from there since');
      // what the website adds to a page to show it must not come along: such a page could not be published again
      const here = JSON.parse(read('page.here.json') || '{}');
      check(Object.keys(here).join() === 'title,heroImage,body' && validateDoc('page', here).length === 0, `with what its file says and nothing more (${Object.keys(here).join()})`);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });

  /* ---- a new page takes no address that is in use (#44), and is never held up for one */

  await section('the list of pages: what is not published stands on top, and the search finds what was taken off', async () => {
    await start(() => {
      const index = files['/cms-data/zh/index.json'];
      index.push({ id: 'story.story-old', kind: 'story', title: 'An old story', date: '2018' }, { id: 'story.story-new', kind: 'story', title: 'Snow', date: 'December 2025' });
      plant('page.contact', { published: page('Contact us', 'Ways.'), meta: { publishedRev: 1, publishedBy: OTHER, publishedAt: realNow() - 60_000, deleted: true } });
    });
    await openDoc('About us');
    await typeOnPage('Half done.');
    await happen('pagehide');
    // (scrolling into view moves whatever is around, and with it the bar)
    const real = win.HTMLElement.prototype.scrollIntoView;
    let moved = 0;
    win.HTMLElement.prototype.scrollIntoView = () => void moved++;
    await listed('Homepage');
    win.HTMLElement.prototype.scrollIntoView = real;
    check(moved === 0 && /[.]cms-app [{][^}]*position:fixed[^}]*overflow:clip/.test(css), 'opening it moves nothing but the list, and the window of the editor cannot be scrolled');
    const names = () => $$('.cms-pages section[aria-label="Zahra Hasanaat"] *').filter((el) => /cms-nav-(title|name)/.test(el.className)).map(text);
    check(names().slice(0, 2).join() === 'Not published yet,About us', `what is not published is on top (${names().slice(0, 3).join()})`);
    check(names().filter((name) => name === 'About us').length === 1, 'and only there');
    const stories = names().slice(names().indexOf('Stories')).join();
    check(stories === 'Stories,Medical camp,Snow,An old story', `stories go by their date, the newest first (${stories})`);
    check(!names().includes('Contact us') && !!button('Taken off (1)'), 'what was taken off is folded away');
    const field = () => $('.cms-pages input');
    let keyboard = field();
    Object.defineProperty(win.document, 'activeElement', { get: () => keyboard, configurable: true });
    const parts = [win.HTMLButtonElement, win.HTMLInputElement].map((part) => part.prototype);
    const focus = function (this: any) {
      keyboard = this;
    };
    for (const part of parts) Object.defineProperty(part, 'focus', { value: focus, configurable: true });
    const key = async (name: string) => {
      const pressed: any = new win.Event('keydown', { bubbles: true, cancelable: true });
      pressed.key = name;
      await act(async () => void keyboard.dispatchEvent(pressed));
      return text(keyboard.querySelector('.cms-nav-name'));
    };
    check((await key('ArrowDown')) === 'About us' && (await key('ArrowDown')) === names()[2], `the arrows go through it (${text(keyboard)})`);
    await key('ArrowUp');
    await key('ArrowUp');
    check(keyboard === field(), 'and back to the search');
    for (const part of parts) delete part.focus;
    delete win.document.activeElement;
    await typeInto(field(), 'zebra');
    check(text($('.cms-pages')).endsWith('Nothing found') && !$('.cms-pages section'), `where nothing is found, that is said, and no more (${text($('.cms-pages'))})`);
    await typeInto(field(), 'contact');
    check(text($('.cms-nav-row .cms-badge')) === 'off' && !$$('.cms-pages .cms-nav-title').length, 'a page that was taken off is found');
    asked = [];
    await press('Put back');
    await settle(20);
    check(!stored('page.contact').meta.deleted && shown().docId === 'page.contact' && shownText().includes('Ways.') && !asked.length, `and put back at once, without a question ("${notice()}")`);
    check(notice().startsWith('Back on the website in a few minutes'), 'which is said');
  });

  await section('without internet one writes on, and what could not be loaded is tried again by itself', async () => {
    const internet = async (is: boolean) => {
      Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: is });
      await happen(is ? 'online' : 'offline');
    };
    await start();
    await openDoc('About us');
    await internet(false);
    check(status() === 'No internet' && off('Publish'), `it is said where the state of the page stands ("${status()}")`);
    await typeOnPage('Written on the train.');
    await happen('pagehide');
    check(status() === 'No internet' && off('Publish') && JSON.stringify(kept('page.about')).includes('on the train'), 'what is written is kept, and publishing waits');
    const real = swap('loadContent', () => async () => {
      throw new Error('offline');
    });
    editDb((db) => (db.docs['zh/page.contact'] = { ...db.docs['zh/page.contact'], meta: { id: 'page.contact', kind: 'page', title: 'Contact us', rev: 1, publishedRev: 1, pendingRev: 0, hasDraft: false, deleted: false }, published: page('Contact us', 'Loaded in the end.'), history: [] }));
    await openDoc('Contact us');
    check(pane().includes('This page cannot be shown'), 'a page that cannot be loaded says so');
    real();
    await internet(true);
    check(!pane().includes('This page cannot be shown') && shownText().includes('Loaded in the end.'), 'and is there as soon as there is internet again');
    await openDoc('About us');
    check(status() === 'Saved here' && !off('Publish'), `and publishing goes on ("${status()}")`);
  });

  await section('signing out in one window is signing out in all, and one comes back to where one was', async () => {
    const elsewhereToo = async () => {
      const e = new win.Event('storage');
      Object.defineProperty(e, 'key', { value: KEY });
      await act(async () => {
        win.dispatchEvent(e);
      });
      await settle();
    };
    await start();
    await openDoc('About us');
    await typeOnPage('Half done.');
    const before = turn();
    await elsewhereToo();
    check(turn() === before && !!$('.cms-top'), 'what else the other window does changes nothing here');
    await elsewhere.signOut();
    await elsewhereToo();
    check(!$('.cms-top') && !!button('Open the demo'), `the way in is shown here at once (${pane().slice(0, 60)})`);
    await press('Open the demo');
    await frameReady();
    check(text($('.cms-where')) === 'About us' && shownText().includes('Half done.') && changed(), `with the page and its words behind it (${text($('.cms-where'))})`);
  });

  await section('whoever signs out sees first what is not published', async () => {
    const isIn = () => !!$('.cms-top');
    const leave = async () => {
      await press('Your account');
      await press('Sign out');
    };
    await start();
    await leave();
    check(!isIn(), 'with nothing to publish it is over at once');

    await start();
    await openDoc('About us');
    await typeOnPage('Half done.');
    await openDoc('Medical camp');
    await leave();
    check(isIn() && text($('.cms-unpublished')).includes('About us'), `what is not published is listed first (${text($('.cms-unpublished'))})`);
    await press('Publish', '.cms-unpublished');
    check(isIn() && JSON.stringify(stored('page.about')?.published).includes('Half done.') && !$('.cms-unpublished'), 'it can be published from there');
    await typeOnPage('A camp, half done.');
    await leave();
    check(isIn() && text($('.cms-unpublished')).includes('Medical camp'), 'the open page counts, too');
    await press('Sign out', '.cms-unpublished');
    check(!isIn() && !!kept('story.story-camp') && !stored('story.story-camp'), 'or left as it is: it stays on this computer');
  });

  await section('a page that was made by mistake can be got rid of', async () => {
    const inList = async (name: string) => {
      await click($('.cms-loc'));
      const is = $$('.cms-pages .cms-nav-name').some((el) => text(el) === name);
      await click($('.cms-backdrop'));
      return is;
    };
    for (const how of ['the list of versions', 'its panel']) {
      await start();
      await openDoc('About us');
      await click(await newButton(0));
      await typeInto($('.cms-dialog input'), 'Blanket drive');
      await press('Create');
      await typeOnPage('By mistake.');
      check(shown().docId === 'page.blanket-drive' && (await inList('Blanket drive')), 'a page is made and written on');
      if (how === 'its panel') await fromFrame({ type: 'throw-away' });
      else {
        await press('Earlier versions');
        await press('Throw away', '.cms-versions');
      }
      await settle(20);
      check(shown().docId === 'page.about' && !kept('page.blanket-drive') && !(await inList('Blanket drive')) && !stored('page.blanket-drive'), `thrown away in ${how} it is gone, and the page before it is back (${shown().docId})`);
      check(notice().startsWith('Thrown away') && !!button('Undo', '.cms-notice'), `and it can be had again ("${notice()}")`);
      await press('Undo', '.cms-notice');
      check(shown().docId === 'page.blanket-drive' && shownText().includes('By mistake.') && (await inList('Blanket drive')), 'as it was');
    }
    // the very first page of the visit
    await fromFrame({ type: 'throw-away' });
    await settle(20);
    check(!kept('page.blanket-drive'), 'also a second time');
    // one that the website has is only as it was again
    await openDoc('About us');
    await typeOnPage('Not mine to throw away.');
    await fromFrame({ type: 'throw-away' });
    check(shownText().includes('Not mine to throw away.'), 'a page of the website cannot be thrown away like that');
  });

  await section('a new page finds a free web address by itself, whatever its title', async () => {
    const { freeName } = await import('../admin/NewDoc');
    const { slugProblem } = await import('../shared/validate.mjs');
    const taken = ['page.about', 'page.story-old', 'story.story-camp', 'story.fair', 'settings.home', 'page.page-1'];
    const named = (kind: 'page' | 'story', title: string, name: string) => {
      const found = freeName(kind, title, taken);
      check(found === name && slugProblem(found, kind) === null, `the ${kind} "${title.slice(0, 40)}" is called ${name} ("${found}")`);
    };
    named('page', 'Summer camp', 'summer-camp');
    named('story', 'Summer camp', 'story-summer-camp');
    named('page', 'About', 'about-2');
    named('story', 'Camp', 'story-camp-2');
    named('page', 'Fair', 'fair-2'); // a story has it
    named('story', 'Old', 'story-old-2'); // a page has it
    named('page', 'Index', 'index-2'); // the site itself has it
    named('page', 'Story of a well', 'page-story-of-a-well'); // the names of stories begin like that
    named('page', 'शिविर', 'page-2');
    named('story', 'مخيم طبي', 'story-1');
    named('story', 'शिविर 2026', 'story-2026');
    named('page', "Qur’an for Zaïnab's class", 'quran-for-zainabs-class');
    named('page', `${'a'.repeat(79)} b`, 'a'.repeat(79));
    named('page', '!?', 'page-2');

    await start(() => plant('story.fair', { draft: page('Village fair', 'Fair.'), meta: { title: 'Village fair' } }));
    await click(await newButton(0));
    check(off('Create') && !text($('.cms-dialog .cms-error')), 'without a title nothing can be created, and nobody is scolded for it');
    await typeInto($('.cms-dialog input'), '   ');
    check(off('Create'), 'spaces are no title');
    await typeInto($('.cms-dialog input'), 'Fair');
    await press('Create');
    check(kept('page.fair-2')?.title === 'Fair' && shown().docId === 'page.fair-2' && shown().data.title === 'Fair', 'a title that another page has is no trouble');
    await click(await newButton(1));
    await typeInto($('.cms-dialog input'), 'चिकित्सा शिविर');
    await press('Create');
    check(kept('story.story-1')?.title === 'चिकित्सा शिविर' && text($('.cms-where')) === 'चिकित्सा शिविर', `nor is one in Hindi ("${text($('.cms-where'))}")`);

    // somebody else makes one of the same name while this one is being written
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Sports day');
    await other(() => elsewhere.publish('zh', { id: 'page.sports-day', kind: 'page', title: 'Sports day' }, 'publish', page('Sports day', 'Theirs.'), 0));
    await press('Create');
    check(shown().docId === 'page.sports-day-2' && !shownText().includes('Theirs.'), `theirs is left alone (${shown().docId})`);
  });

  await section('a new story begins with its photos, its month, and the cursor in its text', async () => {
    await start(() => (files['/cms-data/zh/media.json'] = ['one', 'two', 'three'].map((name) => ({ path: `/assets/uploads/${name}.jpg`, bytes: 10 }))));
    await fromFrame({ type: 'new-story' }); // the "+" on the page that lists the stories
    await typeInto($('.cms-dialog input'), 'Trip to the sea');
    await press('Photos of the website');
    for (const i of [2, 0, 1]) await click($$('.cms-media button')[i]);
    await press('Add 3');
    check($$('.cms-new-photos img').length === 3, 'the photos stand in its window');
    await press('Create');
    const story = kept('story.story-trip-to-the-sea');
    check(story?.heroImage === '/assets/uploads/three.jpg' && JSON.stringify(story.body).split('/assets/uploads/').length === 3, `the first photo stands over the story, the others are in it (${JSON.stringify(story).slice(0, 200)})`);
    check(/^[A-Z][a-z]+ 20[0-9]{2}$/.test(story.date) && story.eyebrow === 'Story', `it has the month like every other story (${story.date})`);
    check(validateDoc('story', story).length === 0 && !off('Publish'), 'and it could be published as it is');
    check(shown().docId === 'story.story-trip-to-the-sea' && shown().focus === 'body', 'the cursor goes into its text');
    await press('Publish');
    check(notice().startsWith('Published.') && notice().includes('No theme'), `and what it does without is said once it is published ("${notice()}")`);
    await press('No theme');
    check([...sentToFrame()].reverse().find((m) => m.type === 'go')?.path.join() === 'tags' && !notice(), 'which leads there');
  });

  await section('a photo is found by what is said of it, and one that was uploaded another day is still there', async () => {
    const upload = (letter: string) => `/assets/uploads/cms/${letter.repeat(40)}.webp`;
    const withPhoto = (title: string, src: string, alt: string) => ({ ...page(title, 'Words.'), heroImage: src, heroImageAlt: alt });
    await start(() => {
      files['/cms-data/zh/media.json'] = [
        { path: '/assets/uploads/zh/2026/11/IMG_7.jpg', bytes: 10, said: 'Children painting a wall · Art Wellness Workshop' },
        ...Array.from({ length: 100 }, (_, i) => ({ path: `/assets/uploads/zh/2023/04/IMG_${100 + i}.jpg`, bytes: 10 })),
      ];
      plant('page.contact', { published: withPhoto('Contact us', upload('b'), 'The front door'), meta: { publishedRev: 1, publishedBy: OTHER, publishedAt: realNow() } });
    });
    await openDoc('About us');
    await fromFrame({ type: 'patch', seq: 77, path: ['heroImage'], value: upload('a') });
    await happen('pagehide');
    await openDoc('Medical camp');
    await fromFrame({ type: 'new-story' });
    await press('Photos of the website');
    const names = () => $$('.cms-media button').map((one) => one.getAttribute('aria-label'));
    check(names().slice(0, 3).join() === ['a'.repeat(40) + '.webp', 'b'.repeat(40) + '.webp', 'IMG_7.jpg'].join(), `what is not published yet stands first, then what was published lately (${names().slice(0, 3)})`);
    const find = (words: string) => typeInto($('.cms-dialog input[type="search"]'), words);
    await find('door');
    check(names().join() === 'b'.repeat(40) + '.webp', `it is found by what is said of it (${names()})`);
    await find('wall children');
    check(names().join() === 'IMG_7.jpg', `in any order (${names()})`);
    await find('zebra');
    check(!names().length && text($('.cms-media')) === 'Nothing found', 'or it is said that there is none');
    await find('');
    const [box, many] = [$('.cms-media'), names().length];
    for (const [name, value] of [['scrollTop', 900], ['clientHeight', 500], ['scrollHeight', 1500]]) Object.defineProperty(box, name, { value, configurable: true });
    await happen('scroll', box);
    check(many === 60 && names().length === 103, `the others come as one scrolls (${many}, ${names().length})`);
  });

  /* ---- nothing is published with a picture that cannot be shown (#1) */

  const HASH = 'ab12'.repeat(10);
  const PICTURE = `/assets/uploads/cms/${HASH}.webp`;
  const withPicture = { title: 'About us', heroImage: PICTURE, body: body('With a new banner.') };
  await section('a change cannot be published while one of its pictures cannot be shown', async () => {
    check(validateDoc('page', withPicture).length === 0, 'the example is a page the checks accept');
    await start(() => plant('page.about', { draft: withPicture }));
    await openDoc('About us');
    await press('Open', '.cms-line');
    await press('Publish');
    check(problems().includes('A picture used here cannot be shown') && stored('page.about').published === null, `a picture that is in neither the store nor the website stops it (${problems().slice(0, 120)})`);
    check(!off('Publish') && stored('page.about').meta.hasDraft === true && changed(), 'and nothing is lost');
    editDb((db) => (db.media[`zh/assets/uploads/cms/${HASH}.webp`] = 'data:image/webp;base64,AAAA'));
    await press('Publish');
    check(!problems() && JSON.stringify(stored('page.about').published).includes(PICTURE), `once the picture is there, it can be published (${problems() || 'no error'})`);

    // a picture the website already has needs nothing from the store
    await start(() => {
      files['/cms-data/zh/media.json'] = [{ path: PICTURE, bytes: 10 }];
      plant('page.about', { draft: withPicture });
    });
    await openDoc('About us');
    await press('Open', '.cms-line');
    await press('Publish');
    check(!problems() && stored('page.about').meta.publishedRev === 2, `a picture that is already on the website does not hold publishing up (${problems() || 'no error'})`);

    const asks: string[] = [];
    const fake: any = { imageUrl: async (site: string, where: string) => (asks.push(`${site}:${where}`), where.includes('c'.repeat(40)) ? 'data:image/webp;base64,BBBB' : null) };
    const hek = { images: { 'i-0123456789': { src: `images/cms/${'c'.repeat(40)}.webp` }, 'i-0123456780': { src: `images/cms/${'d'.repeat(40)}.jpg` }, 'i-0123456781': { src: 'images/team.jpg' } } };
    const why = (from: any, site: string, data: any, onWebsite: any[]): Promise<string> => util.checkUploads(from, site, data, onWebsite).then(() => '', (e: any) => `${e.message} ${e.more}`);
    check((await why(fake, 'hek', hek, [])).startsWith('A picture used here cannot be shown'), 'a Humrahe Khair picture in the store is found under the name the store uses, and one that is nowhere is missed');
    check(asks.every((a) => a.startsWith('hek:assets/uploads/cms/')) && asks.length === 2, "only uploaded pictures are looked up, in that site's own store");
    check((await why(fake, 'hek', hek, [{ path: `images/cms/${'d'.repeat(40)}.jpg`, bytes: 1 }])) === '', 'a Humrahe Khair picture that is already on its website is not missing');
    const failing: any = {
      imageUrl: async () => {
        throw new Error('offline');
      },
    };
    check((await why(failing, 'zh', withPicture, [])).includes('Check your connection'), 'a picture that cannot be looked up counts as one that is not there');
    check((await why(failing, 'hek', hek, [])).startsWith('2 pictures used here'), 'and they are counted');
  });

  /* ---- what the publish step would refuse is refused here first (#11, #17) */

  // bold that runs straight into the next word: the allow-list accepts it, but the file written for it reads back as stars
  const unpublishable = { title: 'About us', body: { type: 'root', children: [p(t('Note:', { bold: true }), t('Bring water.'))] } };
  await section('a page the publish step would refuse cannot be published', async () => {
    check(validateDoc('page', unpublishable).length === 0, 'the example passes the allow-list (so only the publish check can catch it)');
    await start(() => plant('page.contact', { pending: { ...unpublishable, title: 'Contact us' }, meta: waiting({ pendingBy: ME, by: ME }) }));
    await openDoc('About us');
    seq += 1;
    await fromFrame({ type: 'patch', seq, path: ['body'], value: unpublishable.body });
    signInTooOld();
    await press('Publish');
    check(stored('page.about') === null && !$('.cms-dialog'), 'it is not published, and nobody is asked to sign in again for nothing');
    check(problems().startsWith('Not published yet. Please put this right:') && problems().includes('stores it afresh'), `the person is told what is wrong and what to do (${problems().slice(0, 160)})`);
    editDb((db) => (db.signedInAt = Date.now()));
    await typeOnPage('Note: bring water.');
    await press('Publish');
    check(!problems() && stored('page.about') && stored('page.about').meta.publishedRev === 1, `once corrected it is published (${problems() || 'no error'})`);

    // where the place is known, the page goes there
    const led = () => [...sentToFrame()].reverse().find((m) => m.type === 'go')?.path.join('.');
    const row = (url: string) => ({ type: 'mdxJsxFlowElement', name: 'ButtonRow', children: [t('')], props: { children: { type: 'root', children: [p({ type: 'a', url, title: null, children: [t('Help a family')] })] } } });
    const write = async (...children: any[]) => {
      await fromFrame({ type: 'patch', seq: (seq += 1), path: ['body'], value: { type: 'root', children } });
      await act(async () => new Promise((r) => setTimeout(r, 600)));
    };
    await write(p(t('Hello.')), row(''), p(t('Your heading')));
    check(!problems(), 'nothing is said while somebody is still at work');
    await press('Publish');
    check(problems().includes('"Help a family" has no link') && problems().includes('Still says "Your heading"') && !problems().includes('›'), `it is said without the way there (${problems().slice(0, 200)})`);
    check(led() === 'body.children.1.props.children.children.0', `the page goes to the first of them (${led()})`);
    await press('Still says "Your heading"');
    check(led() === 'body.children.2', `and each line leads to its own (${led()})`);
    await write(p(t('Hello.')), row('about.html'), p(t('Your heading')));
    check(!problems().includes('Help a family') && problems().includes('Your heading'), 'what is put right goes from the list');
    await write(p(t('Hello.')), row('about.html'), p(t('Mine.')));
    check(!problems(), 'and the list with the last of them');
    await press('Publish');
    check(stored('page.about').meta.publishedRev === 2, 'then it can be published');

    // the same for a change that was waiting for approval: whoever wrote it can put it right
    await openDoc('Contact us');
    await press('Open', '.cms-line');
    await press('Publish');
    check(stored('page.contact').meta.publishedRev === 0 && stored('page.contact').meta.pendingRev === 1 && problems().includes('stores it afresh'), `a change from before is held to the same (${problems().slice(0, 120)})`);
    await typeOnPage('Note: bring water.');
    await press('Publish');
    check(stored('page.contact').meta.publishedRev === 2 && stored('page.contact').meta.pendingRev === 0, 'and can be corrected and published too');

    check(editor.wouldBeRefused('page', unpublishable).length > 0, 'the publish check finds the problem');
    check(editor.wouldBeRefused('page', SITE['page.about'].data).length === 0 && editor.wouldBeRefused('site', SITE['settings.site'].data).length === 0, 'and passes sound documents');
    check(editor.wouldBeRefused('page', { title: '' }).length > 0, "the allow-list's own problems are still reported");
  });

  /* ---- and the everyday round still works from end to end */

  await section('the whole round, by one person: a new page is written, published, taken off the website and put back', async () => {
    await start();
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Summer camp');
    await press('Create');
    await typeOnPage('Camp text.');
    await happen('pagehide');
    check(changed() && (await badge('Summer camp')) === 'changed', `the new page's text is kept on this computer ("${status()}")`);
    await click($('.cms-backdrop'));
    await press('Publish');
    check(status() === 'Online soon' && detail().startsWith(`Published just now by ${ME}`) && (await badge('Summer camp')) === '' && !problems(), `and published, in the name of the person who wrote it ("${status()}", "${detail()}" ${problems()})`);
    await click($('.cms-backdrop'));
    check(!$$('button').some((b) => /approv/i.test(text(b))), 'nothing on the screen asks for anyone else');

    await press('Earlier versions');
    check(text(rows()[0].row).includes('You') && !text($('.cms-versions')).includes('approved by'), 'Earlier versions names the person who published it');
    await press('Close');

    await takeOff(); // offered although the page was made in the editor
    check(status() === 'Off the website' && !(await listed('Summer camp')), `it is taken off the website ("${status()}")`);
    await click($('.cms-backdrop'));
    await putBack();
    check(detail().startsWith('Published') && shownText().includes('Camp text.') && !!(await listed('Summer camp')), `and put back with its content ("${status()}")`);
    await click($('.cms-backdrop'));

    const steps = readDb().activity.filter((l: any) => l.doc === 'page.summer-camp');
    check(steps.map((l: any) => l.action).join() === 'publish,remove,restore' && steps.every((l: any) => l.by === ME), `each step has its line in the log (${steps.map((l: any) => l.action).join()})`);
    await press('Your account');
    await press('Activity');
    check(['Published Summer camp', 'Took off the website Summer camp', 'Put back on the website Summer camp'].every((did) => text($('.cms-dialog')).includes(did)), `which owners can read (${text($('.cms-dialog')).slice(0, 200)})`);
    await openDoc('About us');
    await press('Your account');
    await press('Activity');
    await click($$('.cms-log-what').find((b) => text(b).includes('Published Summer camp')));
    check(!$('.cms-dialog') && text($('.cms-where')) === 'Summer camp', `a press on a line opens the page (${text($('.cms-where'))})`);

    // the other owner finds the page as it was published, and can change it just the same
    await switchPerson();
    await openDoc('Summer camp');
    await typeOnPage('Camp text.', 'And the dates.');
    await press('Publish');
    check(stored('page.summer-camp').meta.publishedBy === OTHER && !problems(), `anyone on the list publishes in their own name (${problems() || 'no error'})`);
  });

  await section('the homepage: a setting is changed and published', async () => {
    await start();
    await openDoc('Homepage');
    await fromFrame({ type: 'patch', seq: 1, path: ['hero', 'eyebrow'], value: 'A new line above the headline' });
    check(changed(), `changing a setting marks the homepage changed ("${status()}")`);
    await press('Publish');
    check(detail().startsWith('Published') && !problems(), `it is published ("${status()}" ${problems().slice(0, 160)})`);
    await switchPerson();
    await openDoc('Homepage');
    await fromFrame({ type: 'patch', seq: 1, path: ['hero', 'eyebrow'], value: 'Something else' });
    await lookAt(0);
    check(shown().data.hero.eyebrow === 'A new line above the headline' && shown().changed.some((path: any[]) => path.join('.') === 'hero.eyebrow') && text(rows()[0].row).includes('Changed: Top of the homepage'), `and everyone else can see what was changed (${text(rows()[0].row)})`);
  });

  await section('every owner is told when nobody was emailed about the last change', async () => {
    const MINUTE = 60_000;
    const then = realNow();
    const cases: [string, any, number, string | null][] = [
      ['the email about it was sent', { at: then, state: 'sent', since: 0 }, 60, null],
      ['it was made nine minutes ago, and no email is written yet', null, 9, null],
      ['no email was written for eleven minutes', null, 11, 'no email was written'],
      ['the last email is about an earlier change', { at: then - 1, state: 'sent', since: 0 }, 11, 'no email was written'],
      ['the email is being sent', { at: then, state: 'written', since: then }, 9, null],
      ['nothing has sent the email for eleven minutes', { at: then, state: 'written', since: then }, 11, 'the email was not sent'],
      ['nor the one before it', { at: then, state: 'written', since: then - 10 * MINUTE }, 1, 'the email was not sent'],
      ['the email could not be sent', { at: then, state: 'failed', since: then }, 0, 'the email could not be sent'],
      ['the one before it could not', { at: then - MINUTE, state: 'failed', since: then - MINUTE }, 1, 'the email could not be sent'],
    ];
    for (const [when, email, minutes, wanted] of cases) {
      const got = whatIsWrong({ changedAt: then, email }, then + minutes * MINUTE);
      check(got === wanted, `${when}: ${wanted || 'nothing to say'} (${got})`);
    }
    check(whatIsWrong(null) === null, 'nothing was ever changed: nothing to say');

    let last: Record<string, any> = {};
    let looked = 0;
    const undo = swap('lastEmail', () => async (site: string) => {
      looked += 1;
      if (last[site] instanceof Error) throw last[site];
      return last[site] || null;
    });
    const failed = { changedAt: then, email: { at: then, state: 'failed', since: then } };
    try {
      await start();
      check(looked === 2 && !line('email'), 'nothing is said while all is well');
      last = { zh: failed };
      await tick(5 * MINUTE);
      check(line('email').startsWith('Nobody was emailed about the last change') && line('email').includes('Zahra Hasanaat: the email could not be sent.') && line('email').includes('“Email to everyone” in CMS-SETUP.md'), `it looks again every five minutes, and says what is wrong ("${line('email')}")`);
      last.hek = { changedAt: then - 11 * MINUTE, email: null };
      await tick(5 * MINUTE);
      check(line('email').includes('Zahra Hasanaat: the email could not be sent. Humrahe Khair: no email was written.'), `for either website ("${line('email')}")`);
      last = { zh: new Error('offline'), hek: new Error('offline') };
      await tick(5 * MINUTE);
      check(line('email').includes('could not be sent'), 'when the database cannot be reached, it stays');
      await press('Hide the bar');
      check(!!line('email'), 'also when the bar is hidden');
      await press('Show the bar');
      await press('See it');
      check(text($('.cms-dialog')).startsWith('Activity'), 'it leads to the list of what was changed');
      await press('Close');
      last = {};
      await tick(5 * MINUTE);
      check(!line('email'), 'and it goes once an email is sent');
      last = { zh: failed };
      looked = 0;
      await start(() => editDb((db) => (db.editors = [OTHER, ME].map((email) => ({ email, name: 'Test', role: 'editor', sites: ['zh', 'hek'] })))));
      check(!!$('.cms-top') && !looked && !line('email'), 'whoever is not an owner is not told');
    } finally {
      undo();
    }
  });

  await section('no number of sign-ins hides what else was done, and a list that cannot be loaded says so', async () => {
    const lines = (n: number, action: string, more = {}) => Array.from({ length: n }, (_, i) => ({ id: `${action}-${n}-${i}`, action, by: OTHER, at: 1, device: '', zone: '', ...more }));
    await start(() => editDb((db) => (db.activity = [...lines(1, 'publish', { site: 'zh', doc: 'page.about', title: 'The first one', rev: 1 }), ...lines(210, 'discard', { title: 'x' }), ...lines(450, 'sign-in'), ...lines(3, 'publish', { title: 'The newest' })])));
    const log = () => text($('.cms-dialog'));
    await press('Your account');
    await press('Activity');
    check(log().includes('The newest') && !log().includes('Signed in') && !!button('Show older'), `what was done is listed, without the sign-ins (${log().slice(0, 160)})`);
    await press('Show older');
    check(log().includes('Threw away') && !log().includes('The first one') && !!button('Show older'), 'older lines come until there is something to show, past hundreds of sign-ins');
    await press('Show older');
    check(log().includes('The first one') && !button('Show older'), 'and in the end all of them');
    await tickBox($('.cms-log-all input'));
    check($$('.cms-log-what').filter((l) => text(l).startsWith('Signed in')).length === 451, `the sign-ins are there for whoever asks (${$$('.cms-log-what').filter((l) => text(l).startsWith('Signed in')).length})`);
    await press('Close');

    // 70 versions of one page
    editDb((db) => {
      const [first] = lines(1, 'publish', { kind: 'page', title: 'About us' });
      db.docs = { 'zh/page.about': { meta: { id: 'page.about', kind: 'page', title: 'About us', rev: 70, publishedRev: 70, deleted: false, by: OTHER, at: realNow() }, draft: null, pending: null, published: page('About us', 'On the website.'), history: Array.from({ length: 70 }, (_, i) => ({ ...first, rev: i + 1, at: realNow() - (70 - i) * 60_000, author: OTHER, data: page('About us', 'On the website.') })) } };
    });
    await openDoc('About us');
    await press('Earlier versions');
    check(rows().length === 60 && !rows().some((one) => one.says === 'As it was before') && !!button('Show older'), `the newest 60 versions are listed (${rows().length})`);
    await press('Show older');
    check(rows().length === 71 && rows()[70].says === 'As it was before' && !button('Show older'), `and then the others, down to the page as it was before (${rows().length})`);
    await press('Close');

    const cut = () => async () => {
      throw new Error('No connection. Try again in a moment.');
    };
    const undo = [swap('activity', cut), swap('listPersonRequests', cut), swap('history', cut)];
    try {
      await press('Earlier versions');
      const list = text($('.cms-versions'));
      check(list.includes('No connection.') && !list.includes('Nothing published') && !!button('Try again'), `so does the list of versions when it cannot be loaded (${list.slice(0, 160)})`);
      await press('Close');
      await press('Your account');
      await press('Activity');
      check(log().includes('No connection.') && !log().includes('Nothing yet') && !!button('Try again'), `without a connection it says so (${log().slice(0, 160)})`);
      undo[0]();
      await press('Try again');
      check(log().includes('The newest') && !log().includes('No connection.'), 'and can be tried again');
      await press('Close');
      await press('Your account');
      await press('People');
      check(log().includes('No connection.'), `so do the requests about people (${log().slice(0, 160)})`);
      await press('Close');
    } finally {
      undo.forEach((back) => back());
    }

    const back = swap('access', cut);
    await start();
    back();
    check(!$('.cms-top') && text($('#root')).includes('No connection.') && !text($('#root')).includes('not on the list'), `nobody is told they are not on the list when that could not be found out (${text($('#root')).slice(0, 160)})`);
    await press('Try again');
    check(!!$('.cms-top'), 'and trying again lets them in');
  });

  await section('the list of people still takes two owners, each with a recent sign-in', async () => {
    const NEW = 'new.person@example.org';
    const people = async () => {
      await press('Your account');
      await click($$('.cms-menu-item').find((b) => text(b).startsWith('People')));
    };
    const onList = (email: string) => readDb().editors.some((e: any) => e.email === email);
    const onTop = () => $$('.cms-dialog').slice(-1)[0];
    const confirming = () => text(onTop()).includes('Sign in again to change people');
    await start();
    await people();
    const address = () => $('.cms-add-person input');
    const leave = () => act(async () => void address().dispatchEvent(new win.Event('focusout', { bubbles: true })));
    const said = () => text($('.cms-add-person .cms-error'));
    for (const [wrong, words] of [['new.person@example', 'This is no email address'], [ME, 'This is your own address']]) {
      await typeInto(address(), wrong);
      check(!said() && off('Ask to add'), 'while it is being typed, nothing is said of an address');
      await leave();
      check(said() === words && address().getAttribute('aria-invalid') === 'true', `once its box is left, it is said what is wrong ("${said()}")`);
    }
    await typeInto(address(), NEW);
    await leave();
    check(!said() && !address().hasAttribute('aria-invalid') && !off('Ask to add'), 'and nothing of a right one');
    await typeInto($$('.cms-add-person input')[1], 'The other owner');
    signInTooOld();
    await press('Ask to add');
    check(confirming() && text(onTop()).includes(ME) && !readDb().requests.length, `asking with an old sign-in asks who is there first ("${text(onTop())}")`);
    for (const key of ['a', 'Escape']) {
      check(confirming(), 'any other key does nothing');
      const pressed: any = new win.Event('keydown', { bubbles: true });
      pressed.key = key;
      await act(async () => void onTop().dispatchEvent(pressed));
    }
    check(!confirming() && $$('.cms-dialog').length === 1 && !readDb().requests.length && address().value === NEW, 'Escape calls only that off, and nothing has been asked for');
    await press('Ask to add');
    await press('Continue');
    await enterCode('123456');
    const request = () => $(`[data-request="${NEW}"]`);
    check(text(request()).includes('asked by you') && !!button('Withdraw') && !button('Approve') && !onList(NEW), `one owner can only ask ("${text(request())}")`);
    check(/Waits for .*(owner|Owner)/.test(text(request())), `and sees for whom it waits ("${text(request())}")`);
    let refused = '';
    await backend.approvePerson(readDb().requests[0]).catch((e: any) => (refused = e.message));
    check(refused.includes('Another owner has to approve this') && !onList(NEW), `not even by going around the screen ("${refused}")`);
    await press('Close');
    check(!$('.cms-avatar--asked'), 'their own request does not call them');
    await switchPerson();
    check(!!$('.cms-avatar--asked'), 'the owner it waits for sees that something does');
    await press('Your account');
    check($$('.cms-menu-item').some((b) => text(b) === 'People 1'), 'and where');
    await press('Your account');
    await people();
    signInTooOld();
    check(request().querySelector('[data-tip]').getAttribute('data-tip') === ME, `another one sees who asked ("${text(request())}")`);
    check(text(request().querySelector('strong')) === `Add ${NEW}?` && text(request()).includes('The other owner'), `and first of all which address it is for, whatever name was typed ("${text(request())}")`);
    for (const label of ['Approve', 'Decline', 'Ask to remove']) {
      await press(label);
      if (label === 'Ask to remove') check(asked.slice(-1)[0].startsWith('Ask to remove '), `the bin asks first ("${asked.slice(-1)[0]}")`);
      check(confirming() && !onList(NEW) && readDb().requests.length === 1, `"${label}" asks who is there first`);
      await click($$('.cms-dialog [aria-label="Close"]')[1]);
    }
    // the question on the screen is only a help: it is the store that refuses an old sign-in
    const undo = swap('mustConfirm', () => async () => null);
    try {
      await press('Approve');
      check(text($('.cms-dialog .cms-error')).includes('The database refused this') && !onList(NEW), `without the question, it is still refused ("${text($('.cms-dialog .cms-error'))}")`);
    } finally {
      undo();
    }
    await press('Approve');
    await press('Continue');
    await enterCode('123456');
    check(onList(NEW) && !readDb().requests.length, 'a different owner approves');
    await press('Close');
    check(!$('.cms-avatar--asked'), 'nothing waits for them any more');
    await press('Your account');
    await press('Activity');
    check(/Let The other owner edit, as .+ asked/.test(text($('.cms-dialog'))) && /Asked to let The other owner edit/.test(text($('.cms-dialog'))), `the log says it in a sentence (${text($('.cms-dialog')).slice(0, 220)})`);
    await press('Close');
  });

  await stop();
  process.exit(failures ? 1 : 0);
}

/** Runs this file once for each part, all at the same time, and tells what they said one after the other */
async function inParts(count: number) {
  const runs = Array.from({ length: count }, (_, i) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], `${i + 1}/${count}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (said += d));
    return new Promise<{ said: string; ok: boolean }>((done) => child.on('close', (code) => done({ said, ok: code === 0 })));
  });
  let failed = 0;
  for (const run of runs) {
    const { said, ok } = await run;
    process.stdout.write(said);
    if (!ok) failed++;
  }
  console.log(failed ? `${LF}FAILURES in ${failed} of ${count} parts` : `${LF}editor: ALL PASSED`);
  process.exit(failed ? 1 : 0);
}

(parts ? main() : inParts(4)).catch((e) => {
  console.error(e);
  process.exit(1);
});
