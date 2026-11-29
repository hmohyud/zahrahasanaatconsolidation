/**
 * Proves the editor's own screens by drawing the real ones (the whole editor:
 * list, page editor, review bar, sign-in) on a stand-in for the browser and
 * using them the way people do: clicking buttons, typing on the page, and
 * having a second person change things from "another computer".
 *
 *   - the document list keeps itself fresh, so a change someone else made can
 *     be worked with, and unsaved work is never thrown away to do it;
 *   - a draft or request that cannot be opened never locks a document;
 *   - work inside the page frame counts as activity, and the editor remembers
 *     the person (no idle sign-out; a sign-in is asked for again after 30 days);
 *   - unsent changes are kept on this computer on every way out, without asking;
 *   - a page that is on the website can always be taken off it, and is never
 *     opened as an empty page;
 *   - a new page cannot take a web address that is already used;
 *   - a change cannot be approved while one of its pictures cannot be seen;
 *   - what the publish step would refuse is refused here first.
 *
 * Nothing leaves this computer: the store is the editor's own demo store, and
 * the "website" is a handful of made-up pages.   Run: npx tsx cms/tests/editor.test.ts
 */
import { spawnSync } from 'child_process';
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
function makeWindow(address: string): any {
  const w: any = domino.createWindow('<!doctype html><html><head></head><body><div id="root"></div></body></html>', address);
  w.localStorage = storage();
  w.sessionStorage = storage();
  return w;
}
const win = makeWindow(`${EDITOR}/cms.html`);
g.window = win;
g.document = win.document;
Object.defineProperty(g, 'navigator', { value: win.navigator, configurable: true, writable: true });
for (const name of ['HTMLElement', 'HTMLIFrameElement', 'Node', 'Element', 'Event', 'CustomEvent', 'MouseEvent']) g[name] = win[name];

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
win.confirm = (question: string) => {
  asked.push(question);
  return answer;
};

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
function siteFiles() {
  const out: Record<string, any> = {
    '/cms-data/zh/index.json': Object.entries(SITE).map(([id, d]) => ({ id, kind: d.kind, title: d.title })),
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
    if (!quiet) realError(...args);
  };

  const { getBackend } = await import('../backend');
  const { createDemoBackend } = await import('../backend/demo');
  const admin: any = await import('../admin/AdminApp');
  const editor: any = await import('../admin/DocEditor');
  const util: any = await import('../admin/util');
  const { validateDoc } = await import('../shared/validate.mjs');
  const AdminApp = admin.default;
  const backend: any = getBackend();
  const elsewhere: any = createDemoBackend(); // the same store, reached from "another computer": this window is never told
  const KEY = 'zh-cms-demo';
  const OTHER = 'first.owner@example.org'; // the person at the editor here is second.owner@example.org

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
  /** Puts a document straight into the store, as a modified copy of the editor could. */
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
  /** The record of a request by the other owner, waiting for approval. */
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
  const text = (el: any) => (el ? String(el.textContent).split(/[ ]+/).join(' ').trim() : '');
  const pane = () => text($('.cms-main'));
  const button = (label: string) => $$('button').find((b) => text(b) === label) || null;
  /** A button known by what it is called rather than what it shows (the arrows and icons in the bars). */
  const labelled = (label: string) => $$('button').find((b) => b.getAttribute('aria-label') === label) || null;
  /** Whether a button known by its label is switched off. */
  const offL = (label: string) => !!labelled(label) && labelled(label).hasAttribute('disabled');
  const off = (label: string) => !!(button(label) && button(label).hasAttribute('disabled'));
  async function click(el: any) {
    if (!el) throw new Error(`nothing to click (the screen says: ${pane().slice(0, 200)})`);
    await act(async () => {
      el.dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
    });
    await settle();
  }
  async function press(label: string) {
    const b = button(label);
    if (!b) throw new Error(`there is no "${label}" button (the screen says: ${pane().slice(0, 200)})`);
    if (b.hasAttribute('disabled')) throw new Error(`the "${label}" button is switched off`);
    await click(b);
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
    if (!$('.cms-drop[aria-label="All pages"]') && labelled('All pages')) await click(labelled('All pages'));
    return $$('.cms-drop .cms-nav-item').find((b) => text(b.querySelector('.cms-nav-name')) === title) || null;
  }
  async function badge(title: string) {
    const item = await listed(title);
    return item ? text(item.querySelector('.cms-badge')) : '(not listed)';
  }
  /** The "+ New" button beside Pages (0) or Stories (1), in "All pages". */
  async function newButton(which: 0 | 1) {
    await listed('Homepage');
    return $$('.cms-drop .cms-nav-title button')[which];
  }
  /** "Show pages taken off the website", in "All pages". */
  async function showRemoved() {
    await listed('Homepage');
    await tickBox($('.cms-drop .cms-check input'));
  }
  /** What this computer keeps of a page's unsent changes (written a moment after typing, and at once when the tab is hidden). */
  const kept = (id: string): any => {
    for (let i = 0; i < win.localStorage.length; i++) {
      const k = win.localStorage.key(i);
      if (k && k.endsWith(`|zh|${id}`)) return JSON.parse(win.localStorage.getItem(k)).data;
    }
    return null;
  };
  const SAVED = 'Saved on this computer · not sent yet';
  /** The page has changes of its own: just made (being kept), or kept on this computer. */
  const changed = () => status() === 'Saving…' || status() === SAVED;
  const detail = () => ($('.cms-status') && $('.cms-status').getAttribute('title')) || '';
  const status = () => text($('.cms-status'));
  const banner = () => text($('.cms-main .cms-banner'));
  const problems = () => text($('.cms-problems'));
  const frame = () => $('iframe');
  const sentToFrame = (): any[] => (frame() ? frame().contentWindow.got : []);
  const shown = (): any => [...sentToFrame()].reverse().find((m) => m.type === 'doc') || null;
  const shownText = () => (shown() ? JSON.stringify(shown().data) : '');
  let seq = 0;
  async function fromFrame(message: any, origin = PREVIEW, source?: any) {
    const ev: any = new win.Event('message');
    ev.data = { source: 'zh-cms-frame', ...message };
    ev.origin = origin;
    ev.source = source || frame().contentWindow;
    await act(async () => {
      win.dispatchEvent(ev);
    });
    await settle(3);
  }
  /** Lets the page frame of whatever is open say it is ready, so the editor sends it the document. */
  async function frameReady() {
    if (!frame()) return;
    seq = 0;
    await fromFrame({ type: 'ready' });
  }
  /** Opens a document from the list. */
  async function openDoc(title: string) {
    await click(await listed(title));
    await frameReady();
  }
  /** Types on the page, the way the page frame reports it. */
  async function typeOnPage(...paragraphs: string[]) {
    seq += 1;
    await fromFrame({ type: 'patch', seq, path: ['body'], value: body(...paragraphs) });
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
    win.sessionStorage.clear();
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
  }
  /** Closes the tab and opens the editor again, keeping what this computer stores. */
  async function reopenTab() {
    await stop();
    root = createRoot(win.document.getElementById('root'));
    await act(async () => {
      root.render(React.createElement(AdminApp));
    });
    await settle();
    // the demo may still be signed in, as a real tab would be
    const signIn = button(backend.mode === 'demo' ? 'Open the demo' : 'Sign in with Google');
    if (signIn) await click(signIn);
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

  async function section(name: string, run: () => Promise<void>) {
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
    await other(() => elsewhere.request('zh', ref('page.about'), 'publish', page('About us', 'Text the other owner wants.'), 0));
    check((await badge('About us')) === '', 'nothing has told this window yet (so the next check is a real one)');
    await comeBack();
    check((await badge('About us')) === 'to approve', `coming back to the window shows the new request (badge: "${await badge('About us')}")`);
    check(text($('.cms-approve')) === 'Pending 1', `and "Pending" counts it ("${text($('.cms-approve'))}")`);

    await other(() => elsewhere.saveDraft('zh', ref('page.contact'), page('Contact us', 'A draft by the other owner.'), 0));
    await tick(60_000);
    check((await badge('Contact us')) === 'draft', `the list is read again every minute (badge: "${await badge('Contact us')}")`);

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
    await other(() => elsewhere.request('zh', ref('page.about'), 'publish', page('About us', 'Text the other owner wants.'), 0));
    // no coming back, no minute passing: the list on screen still knows nothing of the request
    await openDoc('About us');
    check(text($('.cms-review')).includes(`${OTHER} asked to publish these changes.`), 'the request that arrived meanwhile is there to review');
    check(shownText().includes('Text the other owner wants.'), 'and the page shows what is waiting');
    await press('Approve and publish');
    check(stored('page.about').meta.publishedRev === 2 && !problems(), `it can be approved straight away (${problems() || 'no error'})`);

    // the same when a "new" page turns out to have been created by someone else a moment earlier
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Camp 2027');
    await other(() => elsewhere.saveDraft('zh', { id: 'page.camp-2027', kind: 'page', title: 'Camp 2027' }, page('Camp 2027', 'What the other owner wrote.'), 0));
    await press('Create');
    await frameReady();
    check(shownText().includes('What the other owner wrote.') && status().startsWith('Draft saved'), `it opens as the other person left it, not as an empty page that could never be sent ("${status()}")`);
    await typeOnPage('What the other owner wrote.', 'And a line of mine.');
    await happen('pagehide');
    check(!problems() && kept('page.camp-2027').body.children.length === 2 && changed(), `and can be worked on (${problems() || status()})`);
  });

  await section('reading the list again never throws away unsent work', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My own unsent words.');
    check(changed(), `typing on the page marks it changed ("${status()}")`);
    await other(() => elsewhere.saveDraft('zh', ref('page.about'), page('About us', 'The other owner got there first.'), 0));
    const theFrame = frame();
    await comeBack();
    await tick(60_000);
    check(frame() === theFrame && shownText().includes('My own unsent words.') && changed(), 'the open page and its unsent words are left exactly as they were');
    check(banner().includes(`${OTHER} changed this after it was opened here`), `a line above it says who changed it meanwhile ("${banner().slice(0, 80)}")`);
    await press('Reload, keeping my changes');
    await frameReady();
    check(asked.length === 0 && shownText().includes('My own unsent words.') && changed() && !banner(), 'reloading asks nothing and keeps my words on top');
    check(text($('.cms-notice')).includes('changed since you started your changes'), `and says the page changed meanwhile ("${text($('.cms-notice')).slice(0, 80)}")`);
  });

  await section('a request refused because someone else got there first can be got past', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My own unsent words.');
    await other(() => elsewhere.saveDraft('zh', ref('page.about'), page('About us', 'The other owner got there first.'), 0));
    await press('Send for approval');
    check(problems().includes('Someone else changed this page after you opened it'), `sending over the other change is refused (${problems().slice(0, 80)})`);
    check(stored('page.about').draft.body.children[0].children[0].text === 'The other owner got there first.' && stored('page.about').meta.pendingRev === 0, 'nothing was overwritten');
    check(shownText().includes('My own unsent words.') && changed(), 'and my words are still there');
    check(banner().includes('changed this after it was opened here'), `the list was read again at once (the line above the page: "${banner().slice(0, 60)}")`);

    await press('Reload, keeping my changes');
    await frameReady();
    check(asked.length === 0 && shownText().includes('My own unsent words.') && !banner(), 'reloading keeps my words, without a question');
    await press('Send for approval');
    check(!problems() && JSON.stringify(stored('page.about').pending).includes('My own unsent words.') && status() === 'Waiting for approval', `then sending works, knowingly replacing the other change (${problems() || status()})`);
    check(kept('page.about') === null, 'and this computer forgets what it kept, now that it is sent');
  });

  await section('with nothing unsaved, a document someone else changed is simply opened again', async () => {
    await start();
    await openDoc('Contact us');
    check(status() === 'Same as the website' && !$('.cms-review'), 'the page is open, with nothing waiting');
    await other(() => elsewhere.request('zh', ref('page.contact'), 'publish', page('Contact us', 'New opening hours.'), 0));
    await comeBack();
    await frameReady();
    check(text($('.cms-review')).includes('asked to publish these changes'), 'the request that has just arrived is there to approve');
    check(banner().includes(`${OTHER} has just changed this`), `a line says why the page was opened again ("${banner().slice(0, 80)}")`);
    check(shownText().includes('New opening hours.'), 'and the page shows the waiting version');

    // the other owner withdraws it at the very moment this one approves
    await other(() => elsewhere.sendBack('zh', ref('page.contact'), 1));
    await press('Approve and publish');
    await frameReady();
    check(stored('page.contact').meta.publishedRev === 0, 'the approval that came too late was refused');
    check(banner().includes('That was not done') && !$('.cms-review'), `and the page is shown as it now stands, with the reason ("${banner().slice(0, 90)}")`);
  });

  await section('every request reads the list again; an older reading never undoes a newer record', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('A sentence of mine.');
    await other(() => elsewhere.request('zh', ref('page.contact'), 'publish', page('Contact us', 'Something else.'), 0));

    // the list happens to be read while my request's answer is still on its way
    const theFrame = frame();
    const held = holdBack('request');
    try {
      await click(button('Send for approval'));
      await comeBack();
      check(frame() === theFrame && !banner(), `my own request, read back early, raises no alarm ("${banner().slice(0, 60)}")`);
      await held.answer();
    } finally {
      held.undo();
    }
    check(!banner() && status() === 'Waiting for approval', `and the request finishes as usual ("${status()}")`);
    check((await badge('About us')) === 'to approve' && (await badge('Contact us')) === 'to approve', `afterwards the list shows both requests ("${await badge('About us')}", "${await badge('Contact us')}")`);

    // a change of my own made in another window is a different matter: after a moment a line says so
    await openDoc('Medical camp');
    const storyFrame = frame();
    await elsewhere.saveDraft('zh', ref('story.story-camp'), page('Medical camp', 'Saved from my other window.'), 0);
    await comeBack();
    check(frame() === storyFrame && !banner(), 'at first nothing is said (it could still be this window finishing something)');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 4300));
    });
    check(frame() === storyFrame && banner().includes('You (in another window'), `a few seconds on, the line is there ("${banner().slice(0, 60)}")`);

    const mine = { id: 'page.a', kind: 'page', title: 'A', rev: 5, publishedRev: 0, pendingRev: 0, hasDraft: true, deleted: false };
    const merged = util.mergeMetas({ 'page.a': mine }, [
      { ...mine, rev: 4, hasDraft: false },
      { ...mine, id: 'page.b', rev: 1 },
    ]);
    check(merged['page.a'] === mine && merged['page.b'].rev === 1, 'a slower, older reading does not replace a newer record, and new documents are added');
    check(util.mergeMetas(merged, [{ ...mine, rev: 5 }]) === merged, 'nothing changes when nothing is newer');
    check(util.mergeMetas(merged, [{ ...mine, rev: 6 }])['page.a'].rev === 6, 'a newer record replaces an older one');
  });

  /* ---- a document that cannot be opened is never a trap (#28) */

  const HOSTILE = { title: { toString: 0 } }; // drawing this as text throws
  await section('a hostile draft does not take the editor down, and can be thrown away', async () => {
    await start(() => plant('page.about', { draft: HOSTILE }));
    check((await badge('About us')) === 'draft', 'the draft is listed');
    quiet = true;
    await openDoc('About us');
    check(!!(await listed('Contact us')) && !!$('.cms-main'), 'the editor is still standing after opening it');
    check(!!button('Discard') && !!button('History'), `Discard changes and History are offered (the screen says: ${pane().slice(0, 120)})`);
    await press('Discard');
    await frameReady();
    check(stored('page.about').draft === null && stored('page.about').meta.hasDraft === false, 'the draft is gone from the store');
    check(shownText().includes('Original about text.'), 'and the page opens again as the website has it');
    check(editor.titleOf('page', HOSTILE, 'About us') === 'About us' && editor.titleOf('page', { title: 'Real' }, 'x') === 'Real', 'a title that is not text falls back to the name in the list');
  });

  await section('a hostile request is not shown, and an owner can send it back and discard it', async () => {
    await start(() => plant('story.story-camp', { pending: HOSTILE, meta: waiting() }));
    quiet = true;
    await openDoc('Medical camp');
    check(!!(await listed('About us')), 'the editor is still standing');
    await click($('.cms-backdrop')); // "All pages" closes again
    check(!frame() && pane().includes('does not pass the editor'), `the request is not drawn (the screen says: ${pane().slice(0, 140)})`);
    check(!button('Approve and publish'), 'it cannot be approved');
    check(!!button('Send back') && !!button('History'), 'Send back and History are offered');
    await press('Send back');
    check(stored('story.story-camp').meta.pendingRev === 0 && stored('story.story-camp').meta.hasDraft === true, 'sending it back made it a draft');
    check(!!button('Discard'), `which can be thrown away (the screen says: ${pane().slice(0, 120)})`);
    await press('Discard');
    await frameReady();
    check(stored('story.story-camp').draft === null && shownText().includes('Original story text.'), 'after that the story opens as the website has it');
  });

  await section('content that cannot be read, or is nested without end, leaves the same way out', async () => {
    await start(() => {
      plant('settings.home', { draft: { hero: {} } });
      plant('page.contact', { draft: page('Deep') });
    });
    let deep: any = 'x';
    for (let i = 0; i < 20000; i++) deep = [deep];
    const undo = swap('loadContent', (real) => async (site: string, id: string, which: string) => {
      if (id === 'settings.home' && which === 'draft') return JSON.parse('{'); // what a draft of "{" does in the real store
      if (id === 'page.contact' && which === 'draft') return { title: 'Deep', body: deep };
      return real(site, id, which);
    });
    try {
      await openDoc('Homepage');
      check(pane().includes('The draft could not be read'), `the message says which part is broken (${pane().slice(0, 140)})`);
      check(!!button('Discard draft') && !!button('History') && !!button('Try again'), 'Discard draft, History and Try again are offered');
      await press('History');
      check(text($('.cms-dialog')).includes('Nothing has been published from the editor yet'), 'History opens');
      await press('Close');
      await press('Discard draft');
      await frameReady();
      check(stored('settings.home').meta.hasDraft === false && !!frame(), 'discarding the draft brings the homepage back');

      check(util.tooDeep({ title: 'x', body: deep }) && !util.tooDeep(SITE['page.about'].data), 'depth is measured without running out of stack');
      check(util.uploadsIn({ body: deep }, 'zh').length === 0, 'and so are the pictures in a document');
      await openDoc('Contact us');
      check(pane().includes('nested too deeply') && !!button('Discard draft'), `a bottomless draft is refused, with the way out beside it (${pane().slice(0, 140)})`);
    } finally {
      undo();
    }
  });

  await section('a document that fails while being drawn is fenced off, with the way out beside it', async () => {
    await start(() => plant('page.about', { draft: { title: 'Broken list', related: 'not a list', body: body('Text.') } }));
    await openDoc('About us');
    check(!!frame() && !!button('Settings'), 'the draft opens (its page is drawn in the separate frame)');
    quiet = true;
    await press('Settings'); // the settings form cannot draw "related"
    check(!!(await listed('Contact us')), 'the list is still there');
    await click($('.cms-backdrop'));
    check(pane().includes('stopped the editor from drawing it') && !!button('Discard draft'), `the failure is fenced off and Discard draft offered (${pane().slice(0, 140)})`);
    await press('Discard draft');
    await frameReady();
    check(stored('page.about').draft === null && shownText().includes('Original about text.'), 'discarding it brings the page back');
  });

  /* ---- work on the page counts as activity; the editor remembers the person (#32, #41) */

  await section('the page frame reports activity, and only for real input', async () => {
    // the real page frame, in a window that has a parent
    await stop();
    const frameWin = makeWindow(`${PREVIEW}/cms-frame.html`);
    const toEditor: any[] = [];
    Object.defineProperty(frameWin, 'parent', { value: { postMessage: (m: any, origin: string) => toEditor.push({ ...m, to: origin }) } });
    g.window = frameWin;
    g.document = frameWin.document;
    let frameRoot: any = null;
    try {
      const SiteFrame: any = (await import('../frame/SiteFrame')).default;
      frameRoot = createRoot(frameWin.document.getElementById('root'));
      await act(async () => {
        frameRoot.render(React.createElement(SiteFrame, { site: {}, home: {}, stories: [] }));
      });
      await settle(3);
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
    } finally {
      if (frameRoot) {
        await act(async () => {
          frameRoot.unmount();
        });
      }
      g.window = win;
      g.document = win.document;
    }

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
      check(text($('.cms-notice')).includes('every 30 days'), `and the sign-in screen says why ("${text($('.cms-notice'))}")`);
      await start(() => {
        backend.mode = 'firebase';
        backend.signedInAt = async () => realNow() - 29 * 24 * 60 * 60_000;
      });
      check(!!$('.cms-top'), 'one from 29 days ago is');
    } finally {
      backend.signedInAt = realSignedInAt;
    }
  });

  /* ---- unsent changes are kept on this computer, so nothing needs asking (#42) */

  await section('every way out of a page keeps its changes, without asking', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('My words.');
    const stillHere = () => !!frame() && shownText().includes('My words.') && changed();
    asked = [];
    await click(await listed('Contact us'));
    await frameReady();
    check(asked.length === 0 && shownText().includes('Original contact text.'), 'another page opens without a question');
    check(JSON.stringify(kept('page.about')).includes('My words.'), 'and the words typed on the first are kept on this computer');
    check((await badge('About us')) === 'changed', `which "All pages" shows (badge: "${await badge('About us')}")`);
    await click($('.cms-backdrop'));
    await click(labelled('Back'));
    await frameReady();
    check(stillHere(), `Back returns to it, with the words ("${status()}")`);

    await fromFrame({ type: 'open', docId: 'page.contact' });
    await frameReady();
    check(asked.length === 0 && shownText().includes('Original contact text.'), 'a link on the page goes to that page, without a question');
    await click(labelled('Back'));
    await frameReady();
    await fromFrame({ type: 'open', docId: 'settings.site', menus: true, focus: 'nav.1' });
    await frameReady();
    await settle();
    check(text($('.cms-where')).includes('Menus and footer') && shown().menus === true, `the cog opens the menus and footer for editing ("${text($('.cms-where'))}")`);
    check(shown().focus === 'nav.1', 'the menu item whose cog was clicked is passed on, to be opened at once');
    check(!!shown().under && shown().under.kind === 'page' && JSON.stringify(shown().under.data).includes('My words.'), 'and the page it was clicked on is drawn beneath the menus, with its unsent changes');
    await fromFrame({ type: 'open', docId: 'settings.site', view: 'stories' });
    await frameReady();
    check(text($('.cms-where')).includes('Stories') && shown().menus === false && shown().view === 'stories', `the Stories tab opens the stories page ("${text($('.cms-where'))}")`);
    await fromFrame({ type: 'open', docId: 'page.nowhere' });
    check(banner().includes('cannot be changed in the editor'), `a link to a page the editor does not have says so ("${banner().slice(0, 60)}")`);
    await click(labelled('Back'));
    await frameReady();
    await click(labelled('Back'));
    await frameReady();
    check(stillHere() && asked.length === 0, 'and Back finds the way to the first page again');

    const closing: any = new win.Event('beforeunload', { cancelable: true });
    win.dispatchEvent(closing);
    check(closing.defaultPrevented === false, 'closing the tab does not warn: nothing would be lost');

    // bringing an older version back from History would replace the words, so that still asks first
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
    await press('History');
    asked = [];
    await press('Bring back as a draft');
    check(asked.length === 1 && stillHere(), `bringing back an older version asks (${asked.length})`);
    await press('Close');
    editDb((db) => delete db.docs['zh/page.about']);

    // Discard changes forgets them, after asking
    answer = true;
    asked = [];
    await press('Discard');
    await frameReady();
    check(asked.length === 1 && kept('page.about') === null && shownText().includes('Original about text.') && status() === 'Same as the website', `Discard changes asks, then forgets them ("${status()}")`);

    // a new page opens straight away; nothing is stored until it is sent
    asked = [];
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Summer camp');
    await press('Create');
    await frameReady();
    check(asked.length === 0 && status() === 'New page · nothing written yet', `the new page opens ("${status()}")`);
    check(stored('page.summer-camp') === null && stored('page.about') === null, 'and nothing reached the store');
    check(!button('Ask to remove from website'), 'a page that has never been on the website is not offered for removal');
  });

  await section('undo and redo go back and forth in useful steps', async () => {
    await start();
    await openDoc('About us');
    check(offL('Undo') && offL('Redo'), 'there is nothing to undo or redo at first');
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

    await click(labelled('Undo'));
    await frameReady();
    check(shownText().includes('Third') && !shownText().includes('Third part'), 'Undo takes back what was typed after the pause');
    await click(labelled('Undo'));
    await frameReady();
    check(shownText().includes('Second one.') && !shownText().includes('Third'), 'then the words before it');
    await click(labelled('Undo'));
    await frameReady();
    check(shownText().includes('Hello world.') && !shownText().includes('Second'), 'then the second sentence, as a whole');
    await click(labelled('Undo'));
    await frameReady();
    check(shownText().includes('Original about text.') && status() === 'Same as the website' && kept('page.about') === null && offL('Undo'), `and all the way back: no changes, nothing kept ("${status()}")`);

    await click(labelled('Redo'));
    await frameReady();
    check(shownText().includes('Hello world.') && changed(), `Redo brings the first sentence back ("${status()}")`);
    await fromFrame({ type: 'undo' });
    await frameReady();
    check(shownText().includes('Original about text.'), 'Ctrl+Z on the page asks the editor to undo a step, the same way');
    await fromFrame({ type: 'redo' });
    await frameReady();
    check(shownText().includes('Hello world.'), 'and Ctrl+Y to redo one');
    await typeOnPage('Hello world.', 'Something new.');
    check(offL('Redo') && !offL('Undo'), 'a new change ends what could be redone');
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
    check(text($('.cms-where')).includes('Homepage'), 'a fresh tab opens on the homepage');
    await openDoc('About us');
    check(shownText().includes('And more.') && changed(), `the changes are still there ("${status()}")`);
    await press('Send for approval');
    check(JSON.stringify(stored('page.about').pending).includes('And more.') && kept('page.about') === null, 'sending them puts them in the request, and this computer forgets them');
  });

  await section('the bar folds away and a small tab brings it back; the page keeps its tools and changes meanwhile', async () => {
    await start();
    await openDoc('About us');
    await typeOnPage('Folded words.');
    await click(labelled('Hide the bar'));
    const folded = () => String($('.cms-top').className).includes('cms-top--hidden');
    check(folded() && !!labelled('Show the bar'), 'hiding it leaves only the small tab');
    check(!!button('Send for approval') && changed(), "the page's tools are only out of sight, and its changes are untouched");
    check(win.localStorage.getItem('zh-cms-bar-hidden') === '1', 'this computer remembers that it is folded');
    await happen('pagehide');
    await reopenTab();
    check(folded() && !!labelled('Show the bar'), 'a new tab opens with it folded');
    await click(labelled('Show the bar'));
    check(!folded() && !labelled('Show the bar'), 'the tab brings the bar back');
    check(win.localStorage.getItem('zh-cms-bar-hidden') === null, 'and this computer forgets that it was folded');
    await openDoc('About us');
    check(shownText().includes('Folded words.') && changed(), `the changes are still there ("${status()}")`);
  });

  await section('while a request is on its way the page takes no changes, and what waits is what is shown', async () => {
    await start();
    await openDoc('Contact us');
    await typeOnPage('Edit A.');
    const held = holdBack('request');
    try {
      await click(button('Send for approval'));
      check(shown().locked === true, 'the page is told to take no changes while the request is sent');
      await typeOnPage('Edit A.', 'Edit B, slipped in while sending.');
      await held.answer();
    } finally {
      held.undo();
    }
    check(status() === 'Waiting for approval', 'the request is waiting');
    check(JSON.stringify(stored('page.contact').pending).includes('Edit A.') && !JSON.stringify(stored('page.contact').pending).includes('Edit B'), 'it holds what was sent');
    check(!shownText().includes('Edit B') && shownText().includes('Edit A.'), 'and the page shows exactly that, not words that are not in the request');
    check(text($('.cms-notice')).includes('not part of the request'), `the person is told ("${text($('.cms-notice')).slice(0, 90)}")`);
  });

  /* ---- taking pages off the website, and never opening one empty (#45, #9) */

  await section('a page created in the editor and published can be taken off the website', async () => {
    await start(() => plant('page.summer-camp', { published: page('Summer camp', 'Camp text.'), meta: { title: 'Summer camp', rev: 3, publishedRev: 3, publishedBy: OTHER, publishedAt: realNow(), hasDraft: false } }));
    await openDoc('Summer camp');
    check(detail().startsWith('Published') && shownText().includes('Camp text.'), 'the published page opens with its content');
    await press('Settings');
    check(!!button('Ask to remove from website'), 'and "Ask to remove from website" is offered in Settings');
    await press('Ask to remove from website');
    check(stored('page.summer-camp').meta.pendingAction === 'remove', 'the request to remove it is made');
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
    check(!frame() && !shownText(), 'no page is drawn, least of all an empty one');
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

  await section('the review bar says when it cannot compare, instead of showing everything as new', async () => {
    await start(() => {
      plant('page.about', { pending: page('About us', 'One short line.'), meta: waiting() });
      plant('page.fresh', { pending: page('Fresh page', 'Brand new.'), meta: waiting({ title: 'Fresh page' }) });
    });
    await openDoc('About us');
    files['/cms-data/zh/page.about.json'] = NOT_ANSWERING; // the website's version cannot be fetched just now
    await press('What would change');
    check(text($('.cms-review')).includes('could not be loaded') && !$('.cms-diff'), `the comparison is reported as unavailable (${text($('.cms-review')).slice(-170)})`);

    files = siteFiles();
    await press('Hide changes');
    await press('What would change');
    const lines = $$('.cms-diff-line').map((l) => text(l));
    check(lines.some((l) => l.includes('Original about text.')) && lines.some((l) => l.includes('One short line.')), 'once it can be fetched, what would go is listed beside what would come');

    await openDoc('Fresh page');
    await press('What would change');
    check(text($('.cms-review')).includes('everything in it is listed as new') && $$('.cms-diff-line').length > 0, 'for something that has never been on the website the bar says there is nothing to compare with');
  });

  await section('the editor is given the pages that were taken off the website', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-cms-export-'));
    try {
      const mdx = (title: string, line: string) => ['---', `title: ${title}`, '---', '', line, ''].join(LF);
      for (const dir of ['content/pages', 'content/stories', 'content/settings', 'content/.removed/pages', 'content/.removed/stories']) fs.mkdirSync(path.join(work, dir), { recursive: true });
      fs.writeFileSync(path.join(work, 'content/pages/here.mdx'), mdx('Here', 'A page that is on the website.'));
      fs.writeFileSync(path.join(work, 'content/.removed/pages/gone.mdx'), mdx('Gone', 'A page that was taken off the website.'));
      fs.writeFileSync(path.join(work, 'content/.removed/pages/here.mdx'), mdx('Here (old)', 'An older copy of a page that is back.'));
      fs.writeFileSync(path.join(work, 'content/.removed/stories/story-gone.mdx'), mdx('Gone story', 'A story that was taken off the website.'));
      fs.writeFileSync(path.join(work, 'content/settings/home.json'), '{}');
      fs.writeFileSync(path.join(work, 'content/settings/site.json'), '{}');
      const repo = process.cwd();
      const tsx = path.join(repo, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
      const script = path.join(repo, 'cms', 'scripts', 'export-content.ts');
      const run = spawnSync(`"${tsx}"`, [`"${script}"`], { cwd: work, encoding: 'utf8', shell: true });
      check(run.status === 0, `the export runs (${String(run.stderr).slice(0, 200)})`);
      const out = path.join(work, 'public', 'cms-data', 'zh');
      const index: any[] = fs.existsSync(path.join(out, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')) : [];
      const read = (name: string) => (fs.existsSync(path.join(out, name)) ? fs.readFileSync(path.join(out, name), 'utf8') : '');
      check(index.some((e) => e.id === 'page.gone' && e.kind === 'page' && e.title === 'Gone'), 'a removed page is in the list the editor is built with');
      check(index.some((e) => e.id === 'story.story-gone' && e.kind === 'story'), 'and so is a removed story');
      check(read('page.gone.json').includes('A page that was taken off the website.'), 'with its content, so it never opens blank');
      check(validateDoc('page', JSON.parse(read('page.gone.json') || '{}')).length === 0, 'in the form the editor works with');
      check(index.filter((e) => e.id === 'page.here').length === 1 && read('page.here.json').includes('A page that is on the website.'), 'a page that is on the website keeps its live copy');
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });

  /* ---- a new page cannot take an address that is in use (#44) */

  await section('the New dialog refuses a web address that is already taken', async () => {
    // a story whose address is simply "fair.html", so far only in the editor's store
    await start(() => plant('story.fair', { draft: page('Village fair', 'Fair.'), meta: { title: 'Village fair' } }));
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Summer camp');
    check(!off('Create') && !text($('.cms-dialog .cms-error')), 'a new page with a free address can be created');
    await typeInto($$('.cms-dialog input')[1], 'fair');
    check(off('Create') && text($('.cms-dialog')).includes('already used'), `typing the address of that story switches Create off (${text($('.cms-dialog .cms-error'))})`);
    await typeInto($$('.cms-dialog input')[1], 'story-camp');
    check(off('Create'), "and so does the address of one of the website's stories");
    await press('Close');
    await click(await newButton(1));
    await typeInto($('.cms-dialog input'), 'About');
    await typeInto($$('.cms-dialog input')[1], 'about');
    check(off('Create'), 'a new story cannot take the address of a page');

    const taken = ['page.about', 'page.story-old', 'story.story-camp', 'story.fair', 'settings.home'];
    const used = 'That web address is already used';
    check(admin.newDocProblem('page', 'Fair', 'fair', taken) === used, 'a page cannot take the address of a story');
    check(admin.newDocProblem('story', 'Old', 'story-old', taken) === used, 'a story cannot take the address of a page');
    check(admin.newDocProblem('page', 'About', 'about', taken) === used && admin.newDocProblem('story', 'Camp', 'story-camp', taken) === used, 'nor can either take one of its own kind');
    check(admin.newDocProblem('page', 'Summer camp', 'summer-camp', taken) === null && admin.newDocProblem('story', 'Summer camp', 'story-summer-camp', taken) === null, 'a free address is accepted');
    check(admin.newDocProblem('page', '', 'summer-camp', taken) !== null && admin.newDocProblem('page', 'Index', 'index', taken) !== null, "a title is needed, and the site's own names stay refused");
  });

  /* ---- an approver sees every picture they approve (#1) */

  const HASH = 'ab12'.repeat(10);
  const PICTURE = `/assets/uploads/cms/${HASH}.webp`;
  const withPicture = { title: 'About us', heroImage: PICTURE, body: body('With a new banner.') };
  await section('a change cannot be approved while one of its pictures cannot be seen', async () => {
    check(validateDoc('page', withPicture).length === 0, 'the example is a request the checks accept');
    await start(() => plant('page.about', { pending: withPicture, meta: waiting() }));
    await openDoc('About us');
    check(!!button('Approve and publish') && off('Approve and publish'), 'Approve is switched off while the picture is in neither the store nor the website');
    check(text($('.cms-review')).includes('cannot be shown') && text($('.cms-review')).includes('Nobody should approve'), `and the bar says why (${text($('.cms-review')).slice(-200)})`);
    check(!off('Send back'), 'it can still be sent back');

    // the picture turning up afterwards does not help: the request has to be opened again to see it
    editDb((db) => (db.media[`zh/assets/uploads/cms/${HASH}.webp`] = 'data:image/webp;base64,AAAA'));
    await comeBack();
    check(off('Approve and publish'), 'a picture stored after the request was opened was still never seen, so Approve stays off');
    await openDoc('About us');
    check(!off('Approve and publish'), 'once the request is opened again with the picture in the store, it can be approved');
    const shots = $$('.cms-shots img');
    check(shots.length === 1 && shots[0].getAttribute('src') === 'data:image/webp;base64,AAAA', 'and the bar itself shows the new picture');

    // a picture the website already has needs nothing from the store
    await start(() => {
      files['/cms-data/zh/media.json'] = [{ path: PICTURE, bytes: 10 }];
      plant('page.about', { pending: withPicture, meta: waiting() });
    });
    await openDoc('About us');
    check(!off('Approve and publish') && $$('.cms-shots img').length === 0, 'a picture that is already on the website does not hold an approval up');

    const asks: string[] = [];
    const fake: any = { imageUrl: async (site: string, where: string) => (asks.push(`${site}:${where}`), where.includes('c'.repeat(40)) ? 'data:image/webp;base64,BBBB' : null) };
    const hek = { images: { 'i-0123456789': { src: `images/cms/${'c'.repeat(40)}.webp` }, 'i-0123456780': { src: `images/cms/${'d'.repeat(40)}.jpg` }, 'i-0123456781': { src: 'images/team.jpg' } } };
    const found = await util.checkUploads(fake, 'hek', hek, []);
    check(found.fresh.length === 1 && found.fresh[0].path === `assets/uploads/cms/${'c'.repeat(40)}.webp`, 'a Humrahe Khair picture in the store is found under the name the store uses');
    check(found.missing.join() === `assets/uploads/cms/${'d'.repeat(40)}.jpg`, 'and one that is nowhere is reported missing');
    check(asks.every((a) => a.startsWith('hek:assets/uploads/cms/')) && asks.length === 2, "only uploaded pictures are looked up, in that site's own store");
    const onSite = await util.checkUploads(fake, 'hek', hek, [{ path: `images/cms/${'d'.repeat(40)}.jpg`, bytes: 1 }]);
    check(onSite.missing.length === 0, 'a Humrahe Khair picture that is already on its website is not missing');
    const failing: any = {
      imageUrl: async () => {
        throw new Error('offline');
      },
    };
    check((await util.checkUploads(failing, 'zh', withPicture, [])).missing.length === 1, 'a picture that cannot be looked up counts as one nobody can see');
  });

  /* ---- what the publish step would refuse is refused here first (#11, #17) */

  // bold that runs straight into the next word: the allow-list accepts it, but the file written for it reads back as stars
  const unpublishable = { title: 'About us', body: { type: 'root', children: [p(t('Note:', { bold: true }), t('Bring water.'))] } };
  await section('a page the publish step would refuse cannot be sent or approved', async () => {
    check(validateDoc('page', unpublishable).length === 0, 'the example passes the allow-list (so only the publish check can catch it)');
    await start(() => plant('page.contact', { pending: { ...unpublishable, title: 'Contact us' }, meta: waiting() }));
    await openDoc('About us');
    seq += 1;
    await fromFrame({ type: 'patch', seq, path: ['body'], value: unpublishable.body });
    await press('Send for approval');
    check(stored('page.about') === null, 'it is not sent');
    check(problems().length > 0 && problems().includes('stores the text afresh'), `and the person is told what is wrong and what to do (${problems().slice(0, 160)})`);
    await typeOnPage('Note: bring water.');
    await press('Send for approval');
    check(stored('page.about') && stored('page.about').meta.pendingRev > 0, 'once corrected it is sent');

    await openDoc('Contact us');
    check(!off('Approve and publish'), 'a waiting request that would be refused can still be looked at');
    await press('Approve and publish');
    check(stored('page.contact').meta.publishedRev === 0 && stored('page.contact').meta.pendingRev === 1, 'but it is not approved');
    check(problems().includes('cannot be approved as it is') && !problems().includes('Click into the text'), `and the approver is told to send it back, not how to edit it (${problems().slice(0, 200)})`);
    await press('Send back');
    check(stored('page.contact').meta.pendingRev === 0, 'which still works');

    check(editor.wouldBeRefused('page', unpublishable).length > 0, 'the publish check finds the problem');
    check(editor.wouldBeRefused('page', SITE['page.about'].data).length === 0 && editor.wouldBeRefused('site', SITE['settings.site'].data).length === 0, 'and passes sound documents');
    check(editor.wouldBeRefused('page', { title: '' }).length > 0, "the allow-list's own problems are still reported");
  });

  /* ---- and the everyday round still works from end to end */

  const switchPerson = async () => {
    await press('Switch person');
    await settle();
  };
  await section('the whole two-person round: a new page is written, approved, taken off the website and put back', async () => {
    await start();
    await click(await newButton(0));
    await typeInto($('.cms-dialog input'), 'Summer camp');
    await press('Create');
    await frameReady();
    await typeOnPage('Camp text.');
    await happen('pagehide');
    check(changed() && (await badge('Summer camp')) === 'changed', `the new page's text is kept on this computer ("${status()}")`);
    await click($('.cms-backdrop'));
    await press('Send for approval');
    check(status() === 'Waiting for approval' && (await badge('Summer camp')) === 'to approve' && !problems(), `and sent for approval ("${status()}" ${problems()})`);
    await click($('.cms-backdrop'));
    check(!button('Approve and publish') && !!button('Withdraw (back to a draft)'), 'the person who asked cannot approve it, but can withdraw it');

    await switchPerson();
    check((await badge('Summer camp')) === 'to approve', 'the other owner sees the request');
    await openDoc('Summer camp');
    await press('Approve and publish');
    await frameReady();
    check(detail().startsWith('Published') && !problems(), `the other owner approves it ("${status()}" ${problems()})`);
    await press('History');
    await press('What changed');
    check($$('.cms-dialog .cms-diff-line').some((l) => text(l).includes('Camp text.')), 'History lists what was published');
    await press('Close');
    await press('Settings');
    await press('Ask to remove from website'); // offered although the page was made in the editor
    check(text($('.cms-review')).includes('You asked to take this page off the website'), 'its removal is asked for');

    await switchPerson();
    await openDoc('Summer camp');
    await press('Approve');
    await frameReady();
    check(status() === 'Taken off the website' && !(await listed('Summer camp')), `the first owner approves the removal ("${status()}")`);
    await click($('.cms-backdrop'));
    await press('Settings');
    await press('Ask to put back on the website');
    await switchPerson();
    await showRemoved();
    await openDoc('Summer camp');
    await press('Approve');
    await frameReady();
    check(detail().startsWith('Published') && shownText().includes('Camp text.'), `and it is put back with its content ("${status()}")`);
  });

  await section('the homepage: a setting is changed, sent and approved', async () => {
    await start();
    await openDoc('Homepage');
    await press('Settings');
    await click($('.cms-settings button.cms-group-head'));
    await typeInto($('.cms-settings .cms-group-body input'), 'A new line above the headline');
    check(changed(), `changing a setting marks the homepage changed ("${status()}")`);
    await press('Send for approval');
    check(status() === 'Waiting for approval' && !problems(), `it is sent ("${status()}" ${problems().slice(0, 160)})`);
    await switchPerson();
    await openDoc('Homepage');
    await press('What would change');
    check($$('.cms-diff-line').some((l) => text(l).includes('A new line above the headline')), 'the other owner is shown the change');
    await press('Approve and publish');
    await frameReady();
    check(detail().startsWith('Published') && !problems(), `and approves it ("${status()}" ${problems()})`);
  });

  await stop();
  console.log(failures ? `${LF}${failures} FAILURES` : `${LF}editor: ALL PASSED`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
