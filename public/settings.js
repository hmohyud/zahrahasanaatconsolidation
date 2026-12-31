/* The panel under the cog in the bar: larger letters, more contrast, other colours. public/site.js fetches this when a finger,
   the mouse or the keyboard comes to the cog. What is chosen here, public/view.js puts on the page and remembers for the others.
   The words are those of the site's settings, and one that was left empty there is not offered. They are only ever set as text. */

const view = window.zhView;
const SIZES = [['', 'Normal'], ['large', 'Large'], ['larger', 'Larger'], ['largest', 'Largest']];
/* What the computer or the phone asks for by itself is on, with nothing to choose here */
const SWITCHES = { contrast: '(prefers-contrast: more)', colours: '', plain: '', still: '(prefers-reduced-motion: reduce)' };

function make(name, given, ...inside) {
  const el = document.createElement(name);
  for (const [key, value] of Object.entries(given)) el.setAttribute(key, value);
  el.append(...inside);
  return el;
}

/** The words under the bar stay where they are, whatever becomes larger above them */
function inPlace(change) {
  const main = document.getElementById('main');
  const under = document.querySelector('.site-header').getBoundingClientRect().bottom + 8;
  const at = scrollY > 0 && document.elementsFromPoint(innerWidth / 2, under).find((el) => el !== main && main.contains(el));
  const before = at && at.getBoundingClientRect().top;
  change();
  if (at) scrollBy({ top: at.getBoundingClientRect().top - before, behavior: 'instant' });
}

let panel;
let cog;

/** What is on, as the page has it */
function show() {
  for (const input of panel.querySelectorAll('input')) {
    const given = SWITCHES[input.value];
    input.disabled = !!given && matchMedia(given).matches;
    input.checked = input.disabled || (input.value ? view.has(input.value) : !SIZES.some(([size]) => size && view.has(size)));
  }
}
function choose(words) {
  inPlace(() => view.set(words));
  show();
}

function build(words) {
  panel = make('div', { class: 'view-panel', id: 'viewPanel', role: 'group', 'aria-labelledby': 'viewTitle', hidden: '' }, make('p', { class: 'view-title', id: 'viewTitle' }, words.title));
  if (words.letters) {
    const sizes = make('div', { class: 'view-letters', role: 'radiogroup', 'aria-labelledby': 'viewLetters' });
    for (const [size, name] of SIZES) sizes.append(make('label', {}, make('input', { type: 'radio', name: 'letters', value: size, 'aria-label': name }), make('span', { 'aria-hidden': 'true' }, 'A')));
    panel.append(make('div', { class: 'view-row' }, make('span', { id: 'viewLetters' }, words.letters), sizes));
  }
  for (const name of Object.keys(SWITCHES)) if (words[name]) panel.append(make('label', { class: 'view-row' }, words[name], make('input', { type: 'checkbox', role: 'switch', value: name })));
  if (words.reset) panel.append(make('button', { type: 'button' }, words.reset));
  panel.addEventListener('change', () => choose([...panel.querySelectorAll('input:checked:enabled')].map((input) => input.value)));
  panel.addEventListener('click', (e) => { if (e.target.closest('button')) choose([]); });
  document.addEventListener('view', show); // chosen in another tab
}

const LEAVES = ['pointerdown', 'focusin', 'keydown'];
function open(on) {
  panel.hidden = !on;
  cog.setAttribute('aria-expanded', on);
  for (const type of LEAVES) document[on ? 'addEventListener' : 'removeEventListener'](type, leave, true);
}
/** It closes when one goes on elsewhere, with a finger, the mouse or the keyboard */
function leave(e) {
  if (e.type === 'keydown') {
    if (e.key !== 'Escape') return;
    open(false);
    cog.focus();
  } else if (!panel.contains(e.target) && !cog.contains(e.target)) open(false);
}

export default function toggle(button) {
  if (!panel) {
    cog = button;
    build(JSON.parse(cog.dataset.words));
    cog.after(panel);
    cog.setAttribute('aria-controls', panel.id);
  }
  if (panel.hidden) show();
  open(panel.hidden);
}
