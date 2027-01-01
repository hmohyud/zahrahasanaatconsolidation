/**
 * What becomes of a page while Google translates it (public/languages.js), on a page in memory, with Google played here and a
 * clock that is moved by hand. (The words themselves: languages.test.mjs)
 *   1. Google is blocked, or comes too late: the page is English, a line says why, nothing else is left of it;
 *   2. it is there and says nothing: English again. The page that is fetched anew asks nobody, the one after that tries again;
 *   3. it answers: signs are words again, the tab has the title of the page, and nobody is asked twice; whatever comes into the
 *      page later is for it, too, and small capitals are as large as the letters need them; a photo that is shown large has the
 *      words that the page has for it, or asks for them itself;
 *   4. on paper there are no signs, and after that the page goes on;
 *   5. a tab behind another one has all the time it needs, and what someone looked for stays here;
 *   6. a page that stays in English says so;
 *   7. the typeface of a language has the space of the site's own, by which Safari measures a line.
 * Run: node cms/tests/translated.test.mjs
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const { createWindow } = createRequire(import.meta.url)('@mixmark-io/domino');
let failures = 0;
const check = (ok, what) => {
  if (ok) return;
  failures++;
  console.log('  FAIL', what);
};
const same = (got, wanted, what) => check(got === wanted, `${what}\n       got     ${got}\n       wanted  ${wanted}`);
const source = fs.readFileSync('public/languages.js', 'utf8').replace('export default ', '').replaceAll('import.meta.url', "'https://site.test/zahra/languages.js?1'");

const store = (kept) => ({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) });
const KEY = 'zahra-hasanaat:language';

/** A rule for a typeface, as Google's list has them */
const GOOGLES = (file, letters) => `@font-face {\n  font-family: 'Tiro Devanagari Hindi';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url(https://${file}) format('woff2');\n  unicode-range: ${letters};\n}`;

/** What the settings of the site have for it: languages.json */
const SETTINGS = { clearer: [], names: [['Zahra Hasanaat', { hi: 'ज़हरा हसनात', ur: 'زہرا حسنات' }], ['Humrahe Khair', { hi: 'हमराहे ख़ैर', ur: 'ہمراہِ خیر' }]], corrections: [] };

/** One page. settings: languages.json. local, session: what the browser remembers, from one page to the next */
function visit({ local = new Map(), session = new Map(), main = '', facts = '', isPhone = false, isBlocked = false, settings = SETTINGS, title = 'Our work — Zahra Hasanaat' } = {}) {
  const window = createWindow(`<!doctype html><html class="words-turn"><head><title>${title}</title></head><body>
    <header class="site-header"><div class="site-title" translate="no"><a>Zahra Hasanaat</a></div><button class="header-globe" data-missing="No answer"></button></header>
    <ul class="menu"><li><a id="m" class="capitals">About</a></li></ul>
    <div id="languages"><a data-language="hi">हिन्दी</a> <a data-language="ur">اردو</a></div>
    <main ${main}><h1>Our work</h1><p id="d">Humrahe Khair</p><p id="e">Zahra Hasanaat <a>and its centre</a></p><p id="k" class="capitals">Programs</p>
      <p id="n" class="fact-words"><b class="fact-figure">2,500</b> families in Mumbai</p><p id="o" class="fact-words"><b class="fact-figure">40%</b> of them</p>${facts}
      <p>If you have difficulty, <a id="q" class="piece">contact us</a> first.</p><p><a id="r" class="piece">Contact us</a></p>
      <p class="story-pass"><button aria-label="Share this story"><span>Share<i> this story</i></span></button></p><p id="a">Syedna Qutbuddin RA founded it.</p><p id="b">Syedna Fakhruddin TUS leads it.</p><img alt="Syedna Fakhruddin TUS speaks">
      <div class="action"><a id="f"><strong>Click here</strong></a> for the form</div><div class="action"><a id="g">Click here</a> or <a>here</a></div>
      <div class="album" aria-label="Photos of Syedna Fakhruddin TUS"><p id="c" class="far">The Roza of Syedna Qutbuddin RA</p></div></main>
    <form><input value="zakat"><p class="search-summary">No page mentions “zakat”.</p></form>
    <dialog class="lightbox" aria-label="Photo"><figure><img alt=""><figcaption></figcaption></figure><p class="lightbox-count">1 / 3</p></dialog></body></html>`);
  const { document } = window;
  // what this page in memory can't do
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(document.body));
  const add = (el, nodes) => nodes.forEach((node) => el.appendChild(typeof node === 'string' ? document.createTextNode(node) : node));
  Object.assign(proto, {
    append(...nodes) { add(this, nodes); },
    replaceChildren(...nodes) { this.textContent = ''; add(this, nodes); },
    getBoundingClientRect() {
      const [down, aside] = ['far', 'aside'].map((name) => (this.classList.contains(name) ? 4000 : 0));
      return { top: down + 10, bottom: down + 30, left: aside + 10, right: aside + 300 };
    },
  });
  for (const one of [proto, document]) { // (it finds elements of one class, but can't go through them)
    const find = one.querySelectorAll;
    Object.defineProperty(one, 'querySelectorAll', { configurable: true, value(selector) { return Array.from(find.call(this, selector)); } });
  }
  Object.defineProperty(proto, 'dataset', { configurable: true, get() { return new Proxy({}, { get: (_, name) => this.getAttribute(`data-${name}`) ?? undefined }); } });
  Object.defineProperty(proto, 'innerText', { configurable: true, get() { return this.textContent; } });
  document.fonts = { load: async (...asked) => { it.letters = asked[1]; } };
  document.hidden = false;
  Object.defineProperty(document, 'cookie', { value: '', writable: true });
  // the clock
  let now = 0;
  const timers = new Map();
  const later = (act, time, every, given) => { const id = timers.size + 1; timers.set(id, { at: now + (time || 0), act: () => act(...given), every }); return id; };
  const turn = () => new Promise((done) => setImmediate(done));
  async function pass(time) {
    await turn();
    const until = now + time;
    for (;;) {
      const [id, next] = [...timers].filter(([, { at }]) => at <= until).sort(([, a], [, b]) => a.at - b.at)[0] || [];
      if (!id) break;
      now = next.at;
      if (next.every) next.at += next.every; else timers.set(id, { at: Infinity });
      it.task++;
      next.act();
      await turn();
    }
    now = until;
  }
  // and the browser around it
  const it = { document, local, session, pass, task: 0, navigator: { onLine: true }, reloads: 0, widgets: 0, typed: 0, applied: 0, html: document.documentElement, on: {} };
  const google = { translate: { TranslateElement: class { constructor() { it.widgets++; } } } };
  it.window = { zhView: { has: () => false, apply: () => it.applied++ }, google };
  document.querySelector('input').addEventListener('input', () => it.typed++);
  const speak = vm.runInNewContext(`${source}\n;speak`, {
    window: it.window, document, navigator: it.navigator, URL, Event: window.Event, NodeFilter: window.NodeFilter, console: { error(problem) { it.problem = problem; } }, innerHeight: 800, innerWidth: 1280,
    location: { hostname: 'site.test', reload: () => it.reloads++ },
    localStorage: store(local), sessionStorage: store(session),
    setTimeout: (act, time, ...given) => later(act, time, 0, given), setInterval: (act, time, ...given) => later(act, time, time, given), clearTimeout: (id) => timers.delete(id) && timers.set(id, { at: Infinity }),
    fetch: async (address) => (isBlocked ? Promise.reject(new TypeError('Failed to fetch')) : { json: async () => { if (!settings) throw new SyntaxError('This is no JSON'); return settings; }, text: async () => (/Tiro\+Devanagari\+Marathi&text=०१२३४५६७८९&/.test(address) ? GOOGLES('u/figures', 'U+966-96f') : /Devanagari/.test(address) ? `/* devanagari */\n${GOOGLES('u/hindi', 'U+0900-097F, U+200C-200D')}\n/* latin */\n${GOOGLES('u/latin', 'U+0000-00FF')}` : '') }),
    MutationObserver: class { constructor(tell) { it.tell = tell; } observe() {} },
    getComputedStyle: (el) => ({
      fontSize: '16px', display: el.classList.contains('piece') ? 'inline-block' : el.classList.contains('inline') ? 'inline' : 'block', textTransform: el.classList.contains('capitals') ? 'uppercase' : 'none', position: isPhone && el.localName === 'i' ? 'absolute' : 'static',
      getPropertyValue: (name) => (name !== '--font-display' ? '' : it.html.classList.contains('letters--plain') ? 'Plain, Inter' : "'Cormorant Garamond', Georgia"),
    }),
    matchMedia: () => ({ matches: false }), addEventListener: (type, act) => { it.on[type] = act; },
  });
  it.speak = async (code, chosen) => {
    it.said = undefined;
    speak(code, chosen).then((got) => { it.said = got; });
    document.querySelector('link[rel="stylesheet"]')?.onload();
    await pass(50);
  };
  it.script = () => document.querySelector('script[src*="translate.google.com"]');
  it.words = (id) => document.getElementById(id).textContent;
  it.alert = () => document.querySelector('[role="alert"]')?.textContent;
  it.status = () => document.querySelector('[role="status"]')?.textContent;
  /** Google, the older one: its answer stands in elements of its own */
  it.answers = async (id, words) => {
    const font = document.createElement('font');
    font.innerHTML = '<font></font>';
    font.firstChild.textContent = words;
    document.getElementById(id).replaceChildren(font);
    it.tell([{ type: 'childList', target: font.parentElement, addedNodes: [font] }]);
    await pass(200);
  };
  return it;
}
const isEnglish = (page, what) => {
  same(page.words('a'), 'Syedna Qutbuddin RA founded it.', `${what}: its words are there`);
  same(page.document.querySelector('img').getAttribute('alt'), 'Syedna Fakhruddin TUS speaks', `${what}: and its descriptions`);
  same(page.words('d'), 'Humrahe Khair', `${what}: and its names`);
  check(!page.document.querySelector('.words-sealed'), `${what}: nothing is hidden`);
  check(!/words-(turn|wait)/.test(page.html.className), `${what}: nor the whole page (${page.html.className})`);
  check(!page.status(), `${what}: nobody is told of a language any more (${page.status()})`);
};

// 1. blocked, or too late
{
  const page = visit({ isBlocked: true }); // (a refusal that nobody takes note of would end this test)
  await page.speak('hi', true);
  check(/in-devanagari/.test(page.html.className) && !!page.document.querySelector('link[href="https://site.test/zahra/languages.css?1"]'), 'just chosen: its styles are fetched');
  await page.pass(100);
  same(page.status(), 'हिन्दी …', 'and it is said what comes');
  page.script().onerror();
  await page.pass(50);
  same(page.said, '', 'blocked: no language');
  isEnglish(page, 'blocked');
  same(page.html.className, '', 'blocked: no class is left');
  same(page.alert(), 'No answer', 'blocked: a line says why');
  check(!page.local.size && !page.reloads, 'blocked when just chosen: it is forgotten, and the page stays as it is');

  // slow: the first try is over when its script comes, and by then there is a second one
  const slow = visit();
  await slow.speak('hi', true);
  const first = slow.window.zhTranslate;
  await slow.pass(15000);
  same(slow.said, '', 'nothing within 15 seconds: English');
  first();
  await slow.pass(50);
  check(!slow.widgets, 'and what comes after that does nothing');
  isEnglish(slow, 'too late');
  await slow.speak('hi', true);
  slow.window.zhTranslate();
  slow.window.zhTranslate();
  await slow.pass(50);
  same(slow.widgets, 1, 'chosen once more, both scripts come: one of them is enough');

  // Google is there, but not what the settings of the site know about its words
  const unlearned = visit({ settings: null });
  await unlearned.speak('ur', true);
  unlearned.window.zhTranslate();
  await unlearned.pass(50);
  check(!unlearned.widgets && unlearned.said === '', 'without the names nothing is translated');
  isEnglish(unlearned, 'no names');
  same(unlearned.alert(), 'No answer', 'no names: a line says so');
}

// 2. there, but it says nothing
{
  const local = new Map([[KEY, 'hi']]);
  const session = new Map();
  const page = visit({ local, session });
  await page.speak('hi');
  page.window.zhTranslate();
  await page.pass(7000);
  check(/ⓇⒶ/.test(page.words('a')) && page.document.getElementById('a').classList.contains('words-sealed'), 'while Google reads, the signs are hidden');
  await page.pass(1500);
  isEnglish(page, 'no answer');
  same(page.alert(), 'No answer', 'no answer: a line says why');
  await page.pass(5000);
  check(page.reloads === 1 && local.get(KEY) === 'hi', 'the page is fetched anew, and the language is not forgotten');
  const next = visit({ local, session });
  await next.speak('hi');
  check(next.said === '' && !next.script(), 'which asks nobody');
  isEnglish(next, 'fetched anew');
  const third = visit({ local, session });
  await third.speak('hi');
  check(!!third.script(), 'the page after that tries again');
  third.window.zhTranslate();
  await third.pass(14000);
  check(!local.has(KEY) && third.reloads === 1, 'and when that is for nothing too, the language is forgotten');
}
// somebody chooses while the line still says so: that counts from then on
for (const [chosen, what] of [['ur', 'another language'], ['', 'English']]) {
  const local = new Map([[KEY, 'hi']]);
  const session = new Map();
  const page = visit({ local, session });
  await page.speak('hi');
  page.window.zhTranslate();
  await page.pass(9500);
  check(page.alert() === 'No answer' && !page.reloads, `${what}: the line is there`);
  await page.speak(chosen, true);
  same(page.reloads, 1, `${what}: the page is fetched anew at once`);
  if (chosen) same(local.get(KEY), chosen, `${what} is remembered`); else check(!local.has(KEY), 'English: nothing is remembered');
  local.set(KEY, 'ur'); // (English: chosen on a later page)
  const next = visit({ local, session });
  await next.speak('ur');
  check(!!next.script(), `${what}: and Google is asked for what was chosen`);
}

// 3. an answer
{
  const page = visit();
  await page.speak('hi', true);
  page.window.zhTranslate();
  await page.pass(500);
  check(/^Syedna Qutbuddin ⓇⒶ founded it\.$/.test(page.words('a')), `Google gets signs to read (${page.words('a')})`);
  check(page.typed === 1 && !/zakat/.test(page.document.body.textContent), 'but not what someone looked for');
  check(page.document.querySelector('title').getAttribute('translate') === 'no', 'nor the title of the tab');
  check(page.applied === 1, 'what is chosen under the cog counts for the styles that came with the language');
  const get = (id) => page.document.getElementById(id);
  check(page.words('d') === 'हमराहे ख़ैर' && get('d').getAttribute('translate') === 'no', `a name by itself needs no answer (${page.words('d')})`);
  check(/^ⓏⒽ /.test(page.words('e')) && !get('e').hasAttribute('translate'), `one with other words beside it waits for theirs (${page.words('e')})`);
  const share = page.document.querySelector('.story-pass button');
  check(share.textContent === 'Share this story' && !share.hasAttribute('aria-label'), `a button that says something else later has no label, or Google would never look at that (${share.outerHTML})`);
  same(`${page.words('f')} | ${page.words('g')}`, 'Click here for the form | Click here', 'a line in a box is one link, unless there are two: else Google sets the link elsewhere, and leaves an empty one');
  same(`${get('q').style.display} | ${get('r').style.display}`, 'inline | ', 'a link that is kept in one piece is a part of its sentence for Google, unless it is all there is');
  // what a search finds: a class with "translate" in its name on any of it would make Google overlook the rest
  const found = page.document.createElement('li');
  found.innerHTML = '<h2><a>Humrahe Khair</a></h2><p>A school in Mumbra</p>';
  get('b').parentElement.appendChild(found);
  page.tell([{ type: 'childList', target: found.parentElement, addedNodes: [found] }]);
  const name = found.querySelector('a');
  check(name.textContent === 'हमराहे ख़ैर' && name.getAttribute('translate') === 'no' && !/class="[^"]*translate/.test(found.outerHTML), `a name among what comes later leaves the rest to Google (${found.outerHTML})`);
  // the newer translator puts its answers in the place of the words, and overlooks what stands in something that is done
  const label = share.querySelector('span');
  const comes = (words) => {
    label.textContent = words;
    page.tell([{ type: 'childList', target: label, addedNodes: [label.firstChild] }]);
  };
  const replaces = (words) => {
    label.firstChild.data = words;
    page.tell([{ type: 'characterData', target: label.firstChild, addedNodes: [] }]);
  };
  replaces('यह कहानी साझा करें.');
  check(label.textContent === 'यह कहानी साझा करें' && label.classList.contains('notranslate'), `a button has no full stop, and its answer is not read once more (${label.outerHTML})`);
  const space = label.appendChild(page.document.createTextNode(' '));
  page.tell([{ type: 'childList', target: label, addedNodes: [space] }]);
  check(label.classList.contains('notranslate'), 'nor for a mere space that it sets itself');
  comes('Link copied');
  check(label.textContent === 'Link copied' && !label.classList.contains('notranslate'), `what it says after that is for Google again (${label.outerHTML})`);
  comes('Humrahe Khair');
  check(label.textContent === 'हमराहे ख़ैर' && label.getAttribute('translate') === 'no', `but not a name (${label.outerHTML})`);
  comes('Share this story');
  check(label.textContent === 'Share this story' && !label.hasAttribute('translate') && !label.classList.contains('notranslate'), `and what comes after a name is (${label.outerHTML})`);
  // small capitals
  check(get('k').style.fontSize === '1.250rem' && !get('m').style.fontSize, `small capitals are larger, for letters that have none, but for the menu, whose names are some only in a row (${get('k').style.fontSize}, ${get('m').style.fontSize})`);
  await page.answers('a', 'सैयदना कुतुबुद्दीन ने इसकी ⓇⒶ स्थापना की.');
  same(page.said, 'hi', 'answered');
  same(page.words('a'), 'सैयदना कुतुबुद्दीन RA ने इसकी स्थापना की.', 'the letters of honour are with the name again');
  await page.answers('b', 'सैयदना फखरुद्दीन ⓉⓊⓈ.');
  same(page.words('b'), 'सैयदना फखरुद्दीन TUS.', 'a sentence keeps its full stop');
  check(!page.document.querySelector('#a.words-sealed, #b.words-sealed'), 'and are seen');
  // the number of a fact is large again, in figures of its own and with another comma or none
  const number = (id) => get(id).querySelector('b.fact-figure')?.textContent;
  same(`${page.words('n')} | ${number('n')}`, '2,500 families in Mumbai | undefined', 'Google gets a fact as one sentence');
  await page.answers('n', 'मुंबई में २५०० परिवार');
  same(`${page.words('n')} | ${number('n')}`, 'मुंबई में २५०० परिवार | २५००', 'and its number is large again');
  same(get('n').querySelector('b.fact-figure').style.whiteSpace, 'nowrap', 'on a line of its own if need be, but never on two');
  await page.answers('o', 'इनमें से 40%');
  same(number('o'), '४०', 'the next one too');
  // a link into which Google has put the space before the next word
  for (const [link, after, wanted] of [['यहाँ क्लिक करें ', 'और पढ़ें', 'यहाँ क्लिक करें| और पढ़ें'], ['यहाँ क्लिक करें ', ', फिर पढ़ें', 'यहाँ क्लिक करें|, फिर पढ़ें'], ['यहाँ', ' पढ़ें', 'यहाँ| पढ़ें']]) {
    get('b').parentElement.appendChild(page.document.createElement('p')).id = 'linked';
    get('linked').innerHTML = '<a>Click here</a> and read';
    const [a] = get('linked').querySelectorAll('a');
    a.firstChild.data = link;
    a.nextSibling.data = after;
    page.tell([a.firstChild, a.nextSibling].map((target) => ({ type: 'characterData', target, addedNodes: [] })));
    await page.pass(500);
    same(`${a.textContent}|${page.words('linked').slice(a.textContent.length)}`, wanted, 'a space belongs behind a link, where its arrow stands');
    get('linked').remove();
  }
  // a link whose words Google has set elsewhere in the sentence, as a second link: of the first one only the arrow would be left
  for (const [link, wanted] of [['<a href="form.html"><font>यहाँ क्लिक करें</font></a>', 'words-gone | '], ['<a href="other.html"><font>यहाँ क्लिक करें</font></a>', ' | '], ['', ' | ']]) {
    get('b').parentElement.appendChild(page.document.createElement('p')).id = 'linked';
    get('linked').innerHTML = `<a href="form.html"><font><font></font></font></a><font>फ़ॉर्म के लिए </font>${link}`;
    page.tell([{ type: 'childList', target: get('linked'), addedNodes: [...get('linked').childNodes] }]);
    await page.pass(500);
    const [first, second] = [...get('linked').querySelectorAll('a')].map((a) => a.className);
    same(`${first} | ${second || ''}`, wanted, 'a link without words goes, if another one of the sentence leads there');
    get('linked').remove();
  }
  // a sentence that comes back in pieces
  for (const [pieces, wanted] of [[['एक प्रेस मीट में ', ', सैयदना ने कहा ', '।'], 'एक प्रेस मीट में, सैयदना ने कहा।'], [['पहला ', 'और दूसरा'], 'पहला और दूसरा']]) {
    get('b').parentElement.appendChild(page.document.createElement('p')).id = 'pieces';
    get('pieces').innerHTML = pieces.map((piece) => `<font>${piece}</font>`).join('');
    page.tell([{ type: 'childList', target: get('pieces'), addedNodes: [...get('pieces').childNodes] }]);
    await page.pass(500);
    same(page.words('pieces'), wanted, 'there is no space before a comma or a full stop');
    get('pieces').remove();
  }
  for (const [is, answer, wanted] of [['We thank you.', 'हम आपके आभारी हैं।', 'हम आपके आभारी हैं।'], ['Our thanks', 'हमारा आभार।', 'हमारा आभार']]) {
    const heading = page.document.createElement('h2');
    heading.textContent = is;
    heading.id = 'heading';
    get('b').parentElement.appendChild(heading);
    page.tell([{ type: 'childList', target: heading.parentElement, addedNodes: [heading] }]);
    await page.answers('heading', answer);
    same(page.words('heading'), wanted, 'a heading has a full stop only if it had one');
    heading.remove();
  }
  // a photo that is shown large: its words are copied from the page (public/site.js), where they may still wait for their answer
  const photo = page.document.querySelector('.lightbox');
  const caption = photo.querySelector('figcaption');
  const isOpen = (el) => !el.hasAttribute('translate') && !el.classList.contains('notranslate');
  const shows = (words, alt) => {
    const copy = page.document.createElement('img');
    copy.setAttribute('alt', alt);
    photo.querySelector('img').replaceWith(copy);
    caption.textContent = words;
    page.tell([{ type: 'childList', target: photo.firstChild, addedNodes: [copy] }, { type: 'childList', target: caption, addedNodes: [caption.firstChild] }]);
    return copy;
  };
  check(!photo.hasAttribute('aria-label') && !!caption.id && photo.getAttribute('aria-labelledby') === caption.id, 'it is named by its words: Google would not look into something whose label it has translated');
  check(photo.querySelector('.lightbox-count').getAttribute('translate') === 'no', 'its number is not for Google');
  let large = shows(page.words('c'), page.document.querySelector('img').getAttribute('alt'));
  check(/ⓇⒶ/.test(caption.textContent) && isOpen(caption) && /ⓉⓊⓈ/.test(large.getAttribute('alt')) && isOpen(large), `words without an answer ask for one (${photo.innerHTML})`);
  page.on.beforeprint({ type: 'beforeprint' });
  same(`${caption.textContent} | ${large.getAttribute('alt')}`, 'The Roza of Syedna Qutbuddin RA | Syedna Fakhruddin TUS speaks', 'and are the English ones until then');
  page.on.afterprint({ type: 'afterprint' });
  large = shows('हमराहे ख़ैर में छात्र', 'हमराहे ख़ैर का मंच');
  same(`${caption.textContent} | ${large.getAttribute('alt')}`, 'हमराहे ख़ैर में छात्र | हमराहे ख़ैर का मंच', 'an answer stays as it is');
  check(caption.getAttribute('translate') === 'no' && large.getAttribute('translate') === 'no' && !/class="[^"]*translate/.test(photo.outerHTML), `and is not read once more (${photo.innerHTML})`);
  large = shows('A class in Mumbra', '');
  check(caption.textContent === 'A class in Mumbra' && isOpen(caption) && isOpen(large), `the next photo has words for Google again (${photo.innerHTML})`);
  // the title of the page
  const title = page.document.querySelector('h1');
  title.id = 'title';
  await page.answers('title', 'हमारा काम');
  same(page.document.title, 'हमारा काम — ज़हरा हसनात', 'the tab has the title of the page');
  check(/हिन्दी.*०.*९/.test(page.letters || ''), `the letters that it waits for are those of the language (${page.letters})`);
  const first = visit({ title: 'Zahra Hasanaat — Service' });
  await first.speak('ur', true);
  first.window.zhTranslate();
  await first.pass(50);
  const h1 = first.document.querySelector('h1');
  h1.id = 'h';
  await first.answers('h', 'ہمارا کام');
  same(first.document.title, 'زہرا حسنات — ہمارا کام', 'with the name of the site before it, as in English');
  await page.pass(100);
  same(page.status(), 'हिन्दी', 'it is said that it is done');
  check(page.document.querySelector('[data-language="hi"]').getAttribute('aria-current') === 'true' && page.local.get(KEY) === 'hi', 'the language is marked, and remembered');
  check(!/words-(turn|wait)/.test(page.html.className), 'and the page is seen');

  // 4. on paper
  const sign = page.document.querySelector('img').getAttribute('alt');
  check(/ⓉⓊⓈ/.test(sign), 'a description is still unanswered');
  page.on.beforeprint({ type: 'beforeprint' });
  same(page.document.querySelector('img').getAttribute('alt'), 'Syedna Fakhruddin TUS speaks', 'on paper there are no signs');
  await page.pass(9000);
  page.on.afterprint({ type: 'afterprint' });
  same(page.document.querySelector('img').getAttribute('alt'), sign, 'after that Google can go on reading');
  await page.pass(9000);
  same(page.document.querySelector('img').getAttribute('alt'), 'Syedna Fakhruddin TUS speaks', 'and what it never answers is English');
  const album = page.document.querySelector('.album');
  same(album.getAttribute('aria-label'), 'Photos of Syedna Fakhruddin TUS', 'a label without an answer too');
  check(!album.classList.contains('notranslate') && /ⓇⒶ/.test(page.words('c')), 'but what stands inside goes on waiting for Google');
  check(page.words('e') === 'Zahra Hasanaat and its centre' && get('e').classList.contains('notranslate'), `words that are English again are not for Google any more (${get('e').outerHTML})`);
  // the descriptions of photos
  for (const [is, answer, wanted] of [['A class in Mumbra', 'मुंब्रा में एक कक्षा।', 'मुंब्रा में एक कक्षा'], ['They wait.', 'वे इंतज़ार करते हैं।', 'वे इंतज़ार करते हैं।']]) {
    const img = page.document.createElement('img');
    img.setAttribute('alt', is);
    title.parentElement.appendChild(img);
    page.tell([{ type: 'childList', target: img.parentElement, addedNodes: [img] }]);
    img.setAttribute('alt', answer);
    page.tell([{ type: 'attributes', target: img, attributeName: 'alt', addedNodes: [] }]);
    same(img.getAttribute('alt'), wanted, 'the description of a photo has a full stop only if it had one');
  }
}
// what it leaves behind
{
  const page = visit({ facts: '<p id="s" class="fact-words"><b class="fact-figure">5</b> convenings since 2025</p>' });
  const get = (id) => page.document.getElementById(id);
  const comes = (html) => {
    const box = page.document.createElement('p');
    box.id = 'box';
    box.innerHTML = html;
    get('b').parentElement.appendChild(box);
    page.tell([{ type: 'childList', target: box.parentElement, addedNodes: [box] }]);
  };
  const replaces = (id, words) => {
    get(id).firstChild.data = words;
    page.tell([{ type: 'characterData', target: get(id).firstChild, addedNodes: [] }]);
  };
  await page.speak('hi', true);
  page.window.zhTranslate();
  await page.pass(500);
  await page.answers('a', 'सैयदना कुतुबुद्दीन ⓇⒶ ने इसकी स्थापना की.');
  // the pieces of a sentence
  const font = (words) => `<font>${words}</font>`;
  for (const [html, wanted, what] of [
    [['एक प्रेस मीट में ', ', सैयदना ने कहा ', '।'].map(font).join(''), 'एक प्रेस मीट में, सैयदना ने कहा।', 'there is no space before a comma or a full stop that begins a piece'],
    ['भाषण के लिए <a>यहाँ क्लिक करें</a> .', 'भाषण के लिए यहाँ क्लिक करें.', 'nor where the newer translator sets one itself'],
    [['सबको साथ लाया (', ' ', 'दलाई लामा का भाषण', ' ', ')', ' और "', ' तकरीब', '" भी'].map(font).join(''), 'सबको साथ लाया (दलाई लामा का भाषण) और "तकरीब" भी', 'nor is there one inside brackets'],
    [`${font('कृपया यहाँ लिखें:')}<a translate="no">a@b.org</a>${font('...')}`, 'कृपया यहाँ लिखें: a@b.org.', 'an address has a space before it, and one full stop'],
    [`${font('कृपया ')}<a translate="no">a@b.org</a>${font(' को लिखें')}`, 'कृपया a@b.org को लिखें', 'but not two spaces'],
    [`${font('(')}<a translate="no">a@b.org</a>${font(')')}`, '(a@b.org)', 'and none in brackets'],
    [`${font("पहली कॉन्फ्रेंस, '")}<em>${font(" अच्छे रिश्तों का प्रचार 'में कई")}</em>${font(" 'लोग'")}`, "पहली कॉन्फ्रेंस, 'अच्छे रिश्तों का प्रचार' में कई 'लोग'", 'a quotation that begins in one piece and ends in the next'],
  ]) {
    comes(html);
    await page.pass(500);
    same(page.words('box'), wanted, what);
    get('box').remove();
  }
  for (const [is, wanted] of [['For the film <a id="link">click here</a> now. It is a summary.', 'यहाँ क्लिक करें।'], ['For the form <a id="link">click here</a> now', 'यहाँ क्लिक करें']]) {
    comes(is);
    await page.pass(500);
    await page.answers('link', 'यहाँ क्लिक करें।');
    same(page.words('link'), wanted, 'the full stop of a sentence stays, also when it is set into a link, and none comes into a line without one');
    get('box').remove();
  }
  // a label under a number has no full stop, where a sentence has one
  comes(`<span class="figure"><p id="l">${font('छात्रवृत्तियां दी गईं।')}</p></span>`);
  comes(`<span class="figures">${font('छात्रवृत्तियां दी गईं।')}</span>`);
  same(page.words('l'), 'छात्रवृत्तियां दी गईं', 'a label ends without a full stop');
  same(get('box').nextSibling.textContent, 'छात्रवृत्तियां दी गईं।', 'and a sentence with one');
  get('box').remove();
  comes(`<b class="label" id="caps">${font('हमसे संपर्क करें।')}</b>`);
  same(page.words('caps'), 'हमसे संपर्क करें', 'the same for a line in capitals');
  get('box').remove();
  get('box').remove();
  // the number of a fact
  await page.answers('s', 'जनवरी 2025 और अप्रैल 2026 के बीच 5.5 घंटे के 5 आयोजन');
  same(get('s').querySelector('b.fact-figure')?.previousSibling.data, 'जनवरी २०२५ और अप्रैल २०२६ के बीच ५.५ घंटे के ', 'the 5 that is large is not the one of a year');
  // a card is one link for its title and its words, and the newer translator answers the one before the other
  comes('<a><b id="t">Our story</b><i id="u">Humrahe Khair brings people together</i><i id="v" class="aside">Humrahe Khair is open to all</i></a>');
  replaces('t', 'हमारी कहानी');
  await page.pass(500);
  same(page.words('u'), 'ⒽⓀ brings people together', 'words that wait for their answer go on waiting when the title has its own');
  replaces('u', 'ⒽⓀ लोगों को साथ लाता है');
  await page.pass(500);
  same(page.words('u'), 'हमराहे ख़ैर लोगों को साथ लाता है', 'and get it');
  await page.pass(9000);
  same(page.words('v'), 'ⒽⓀ is open to all', 'and what is beside the window, in a row of photos, waits until it is seen');
}
// an answer that gets lost on its way: Google's script never asks for it again, unless it finds a new text
{
  const page = visit({ facts: '<p id="s">The word “तकरीब” means nearness</p><ul aria-label="Menu"><li id="entry">Our programs</li></ul>', settings: { ...SETTINGS, corrections: [['hi', 'मकान', 'भवन'], ['hi', 'घर', 'मकान']] } });
  const get = (id) => page.document.getElementById(id);
  await page.speak('hi', true);
  page.window.zhTranslate();
  await page.pass(500);
  await page.answers('a', 'सैयदना कुतुबुद्दीन ⓇⒶ ने इसकी स्थापना की.');
  const ids = ['b', 'k', 'c', 'a'];
  const nodes = () => ids.map((id) => get(id).firstChild);
  const at = (before) => nodes().map((node, i) => (node === before[i] ? 'same' : 'new')).join();
  const first = nodes();
  const entry = get('entry').firstChild;
  const turnOf = {}; // in which turn of the clock
  for (const [what, node, act] of [['gone', page.document.querySelector('img'), 'setAttribute'], ['asked', first[1], 'replaceWith']]) {
    const own = node[act];
    Object.defineProperty(node, act, { value(...all) { turnOf[what] = page.task; return own.apply(this, all); } });
  }
  const asked = page.words('s');
  check(/^The word “Ⓧ[Ⓐ-Ⓩ]{2}” means nearness$/.test(asked), `words in other letters go through as a sign (${asked})`);
  await page.pass(2500);
  same(at(first), 'same,same,same,same', 'for a while it may still come');
  await page.pass(3500);
  same(at(first), 'new,new,same,same', 'after some seconds in view it is asked for once more; not what is far away, nor what has its answer');
  same(`${page.words('b')} | ${page.words('k')} | ${page.words('s')}`, `Syedna Fakhruddin ⓉⓊⓈ leads it. | Programs | ${asked}`, 'with the same words');
  check(turnOf.gone > 0 && turnOf.asked === turnOf.gone + 1, `and apart from the description of a photo that is given up, or Google's script overlooks it (${turnOf.gone}, ${turnOf.asked})`);
  check(get('b').classList.contains('words-sealed') && !get('b').classList.contains('notranslate'), 'for Google, and not to be seen');
  check(get('entry').firstChild === entry, 'in a menu, which has a label, Google would not find it: there the first question stands');
  await page.answers('entry', 'हमारे कार्यक्रम');
  same(page.words('entry'), 'हमारे कार्यक्रम', 'and its answer counts, however late');
  const second = nodes();
  await page.pass(6000);
  same(`${at(second)} | ${page.words('b')}`, 'same,same,same,same | Syedna Fakhruddin TUS leads it.', 'once: then the words of the page are there again');
  check(get('b').classList.contains('notranslate') && !get('k').classList.contains('notranslate'), 'where nothing has to be hidden they go on waiting');
  await page.answers('k', 'कार्यक्रम');
  same(page.words('k'), 'कार्यक्रम', 'an answer may still come for the others');
  await page.pass(12000);
  same(at(second).slice(0, 4), 'same', 'and nothing is asked a third time');
  // without a connection there is nobody to ask. What is hidden meanwhile comes back at once, the rest is asked for when there is one
  const alone = visit();
  const [b, k] = ['b', 'k'].map((id) => alone.document.getElementById(id));
  await alone.speak('hi', true);
  alone.window.zhTranslate();
  await alone.pass(500);
  await alone.answers('a', 'सैयदना कुतुबुद्दीन ⓇⒶ ने इसकी स्थापना की.');
  const word = k.firstChild;
  alone.navigator.onLine = false;
  await alone.pass(6000);
  check(alone.words('b') === 'Syedna Fakhruddin TUS leads it.' && !b.classList.contains('words-sealed') && k.firstChild === word, `without a connection the words come back sooner, and nobody is asked (${alone.words('b')})`);
  alone.navigator.onLine = true;
  await alone.pass(3000);
  check(k.firstChild !== word && alone.words('k') === 'Programs', 'but when it is there again');
  // the words of a photo are right already where it is shown large
  await page.answers('c', 'घर में');
  const caption = page.document.querySelector('.lightbox figcaption');
  const copy = page.document.createElement('img');
  copy.setAttribute('alt', page.words('c'));
  page.document.querySelector('.lightbox img').replaceWith(copy);
  caption.textContent = page.words('c');
  page.tell([{ type: 'childList', target: copy.parentElement, addedNodes: [copy] }, { type: 'childList', target: caption, addedNodes: [caption.firstChild] }]);
  same(`${caption.textContent} | ${copy.getAttribute('alt')}`, 'मकान में | मकान में', 'and nothing is put right twice');
}
// numbers that nobody asks Google about
for (const main of ['', 'translate="no" data-english="In English"']) {
  const page = visit({ main, facts: '<h3 id="t" data-count="296" data-suffix="+" translate="no">296+</h3><p id="u">2016</p><p id="v">Since <b class="inline">2018</b></p>' });
  const seen = () => [...['t', 'u', 'v'].map(page.words), page.document.querySelector('.lightbox-count').textContent, page.window.zhNumbered?.('3 / 16')].join(' | ');
  await page.speak('hi', true);
  page.window.zhTranslate();
  await page.pass(500);
  if (!main) same(seen(), '296+ | २०१६ | Since 2018 | 1 / 3 | ', 'until Google answers the page counts as before, and it gets the one in a sentence');
  await page.answers('m', 'परिचय');
  await page.pass(500);
  same(seen(), main ? '296+ | 2016 | Since 2018 | 1 / 3 | ' : '२९६+ | २०१६ | Since 2018 | १ / ३ | ३ / १६', main ? 'in a page that stays in English all of them do' : 'what the page counts by itself has the figures of the language, now and later');
  check(page.document.head.textContent.includes("symbols: '०' '१' '२' '३' '४' '५' '६' '७' '८' '९'; } :root { --numbers: theirs; } :where(main ol) { list-style-type: theirs; }") === !main, 'and so have its lists');
}
// on a phone
{
  const page = visit({ isPhone: true });
  await page.speak('hi', true);
  page.window.zhTranslate();
  await page.pass(500);
  const share = page.document.querySelector('.story-pass button');
  check(share.textContent === 'Share' && !share.hasAttribute('aria-label'), `"Share" is one word there, and has no label either (${share.outerHTML})`);
}

// 5. a tab behind another one
{
  const page = visit({ local: new Map([[KEY, 'ur']]) });
  page.document.hidden = true;
  await page.speak('ur');
  page.window.zhTranslate();
  await page.pass(120000);
  check(page.said === undefined && !page.reloads, 'behind another tab the time does not count');
  page.document.hidden = false;
  const seen = page.document.createEvent('Event');
  seen.initEvent('visibilitychange', false, false);
  page.document.dispatchEvent(seen);
  await page.answers('a', 'سیدنا قطب الدین کی ⓇⒶ بنیاد۔');
  same(page.said, 'ur', 'and when it is seen, it goes on');
  same(page.words('a'), 'سیدنا قطب الدین RA کی بنیاد۔', 'in Urdu too');
}

// 6. a page that stays in English
{
  const page = visit({ main: 'translate="no" data-english="It stays in English."' });
  await page.speak('ur', true);
  check(/frame-arabic/.test(page.html.className) && !/in-arabic/.test(page.html.className), 'only what surrounds its words is laid out for Urdu');
  page.window.zhTranslate();
  await page.pass(50);
  same(page.document.querySelectorAll('.words-english').length, 1, 'a line says so');
  same(page.words('a'), 'Syedna Qutbuddin RA founded it.', 'its words are never changed');
}

// 7. the typeface of a language, also where plain letters were chosen under the cog
for (const chosen of ['words', 'letters--plain']) {
  const page = visit();
  page.html.classList.add(chosen);
  const rule = (family, file, letters, slope = 'normal') => ({ style: { getPropertyValue: (name) => ({ 'font-family': `"${family}"`, src: `url("https://own/${file}")`, 'unicode-range': letters, 'font-style': slope })[name] || '' } });
  const own = page.document.createElement('style');
  own.sheet = { cssRules: [{}, rule('Plain', 'text', 'U+0-FF'), rule('Inter', 'text', 'U+0-FF'), rule('Cormorant Garamond', 'slanted', 'U+0-FF', 'italic'), rule('Cormorant Garamond', 'more', 'U+100-2BA'), rule('Cormorant Garamond', 'titles', 'U+0-FF, U+131'), rule('Cormorant Garamond', 'heavy', 'U+0-FF')] };
  page.document.head.appendChild(own);
  await page.speak('hi', true);
  const added = [...page.document.querySelectorAll('head style')].find((one) => one !== own)?.textContent || '';
  const [, letters = '', figures = '', space = '', ...more] = added.split('@font-face');
  check(/font-family: 'Their titles';/.test(letters) && /size-adjust: 88%;/.test(letters) && /u\/hindi/.test(letters), `the letters of Hindi, in a size that goes with the site's own (${letters})`);
  check(/font-family: 'Their titles';/.test(figures) && /size-adjust: 88%;/.test(figures) && /u\/figures/.test(figures) && /unicode-range: U\+966-96f;/.test(figures), `its figures are those whose 9 is no 6, and count because they come later (${figures})`);
  check(!more.length && !/u\/latin/.test(added), 'and none of its Latin ones');
  check(/font-family: 'Their titles';/.test(space) && /src: url\("https:\/\/own\/titles"\);/.test(space) && /unicode-range: U\+20;/.test(space), `the space is the one of the site's own titles (${space})`);
  check(/font-weight: 400;/.test(space) && !/size-adjust/.test(space), 'in one family with those letters, and in its own size');
  check(page.html.classList.contains(chosen), `and what was chosen stays (${page.html.className})`);
}

console.log(failures ? `${failures} failed` : 'ok: blocked, late, silent, answered, printed, behind another tab, in English, and its letters');
process.exit(failures ? 1 : 0);
