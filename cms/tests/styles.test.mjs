/**
 * Each page of the built site brings the part of the stylesheet it needs (scripts/page-styles.mjs). What a page could
 * need must be in that part, for a phone draws the page with it alone. Nothing grows or moves under a finger that
 * only wants to scroll. And a name that is registered with @property has one meaning on the whole site.
 * Run: node cms/tests/styles.test.mjs
 */
import fs from 'node:fs';
import postcss from 'postcss';
import pageStyles from '../../scripts/page-styles.mjs';

let failures = 0;
const PAGE = '<html lang="en" class="colours--wine"><body><main id="main"><h2 class="medal medal--keel">Food</h2><ul class="cards"><li style="color:var(--given)">One</li></ul><svg viewBox="0 0 1 1"><path d="M0 0"/></svg></main></body></html>';
const SCRIPT = "/* absent, for it isn't 'missing' */ html.classList.add('js'); html.classList.toggle('nav-open', open); // what's absent\nvar absent = 'https://site.example'; el.className = 'lightbox';";
const is = (what, css, expected) => {
  const got = pageStyles(css, SCRIPT)(PAGE).replace(/\s+/g, ' ');
  if (got === expected) return;
  failures++;
  console.log('  FAIL', what, '\n    expected:', expected, '\n    got:     ', got);
};
const stays = (what, css) => is(`stays: ${what}`, css, css);
const goes = (what, css) => is(`goes: ${what}`, css, '');

stays('a class on the page', '.cards{gap:1rem}');
stays('an element', 'ul li{margin:0}');
stays('an id', '#main{padding:0}');
stays('everything', '*{box-sizing:border-box}');
stays('a class on the root', '.colours--wine .cards{color:red}');
stays('a class the script gives', '.nav-open .cards{display:none}');
stays('an element the script makes', '.lightbox::before{content:""}');
stays('a state', '.cards>li:hover:not(.away)::after{color:red}');
stays('an attribute', 'li[data-kind="a.b"]{color:red}');
stays('one of several', ':is(.absent,.cards) li{color:red}');
stays('a list of which one is there', '.absent,.cards{color:red}');
stays('what stands in :not and :nth-child', 'li:not(.absent):nth-child(2n+1){color:red}');
stays('an escaped name', '.a\\:b{color:red}');
stays('capitals in a drawing', 'svg Path{fill:red}');
goes('a class that is nowhere, though the script has a part of that name', '.absent{color:red}');
goes('a class that is nowhere, inside one that is', '.cards .absent li{color:red}');
goes('none of several', ':is(.absent,.missing) li{color:red}');
goes(':has of what is nowhere', '.cards:has(.absent){color:red}');
goes('an element that is nowhere', 'table td{color:red}');

stays('a rule for some widths', '@media (min-width:960px){.cards{gap:2rem}}');
stays('a rule for paper', '@media print{.cards{gap:2rem}}');
stays('a rule in a container, in one for some widths', '@media screen{@container (min-width:30rem){.cards{gap:2rem}}}');
goes('a rule for some widths, of a class that is nowhere', '@media (min-width:960px){.absent{gap:2rem}}');
is('of two rules for some widths one stays', '@media screen{.absent{gap:0}.cards{gap:1rem}}', '@media screen{.cards{gap:1rem}}');

stays('a variable that a rule asks for', ':root{--gap:1rem}.cards{gap:var(--gap)}');
stays('a variable that another asks for', ':root{--one:1rem;--two:var(--one)}.cards{gap:var(--two,0)}');
stays('a variable that the page itself asks for', ':root{--given:red}');
is('a variable that only an absent class asks for', ':root{--gap:1rem;--given:red}.absent{gap:var(--gap)}', ':root{--given:red}');
goes('a variable that nothing asks for', ':root{--gap:1rem}');

stays('a movement in use', '@keyframes grow{0%{opacity:0}to{opacity:1}}.cards{animation:grow 1s}');
is('a movement nobody uses', '@keyframes grow{0%{opacity:0}to{opacity:1}}.cards{gap:0}', '.cards{gap:0}');
is('the order', '.cards{gap:0}.absent{gap:1px}ul{gap:2px}', '.cards{gap:0}ul{gap:2px}');

let refused = false;
try { pageStyles('.cards::after{content:"</style>"}')(PAGE); } catch { refused = true; }
if (!refused) failures++, console.log('  FAIL a style that closes the tag it stands in is not refused');

/* A phone counts what a finger rests on as :hover, and keeps doing so after the finger has scrolled on */
const MOUSE = /\(hover: hover\) and \(pointer: fine\)/;
const MOVES = /^(transform|translate|scale|rotate|zoom|font-size|gap|top|right|bottom|left|(min-|max-)?(width|height)|(margin|padding|inset).*)$/;
const underMouse = (node) => Boolean(node) && ((node.type === 'atrule' && MOUSE.test(node.params)) || underMouse(node.parent));
const movesUnderFinger = (css) => {
  const found = [];
  postcss.parse(css).walkDecls(MOVES, (decl) => { if (/:hover/.test(decl.parent.selector) && !underMouse(decl)) found.push(`${decl.parent.selector} { ${decl} }`); });
  return found;
};
if (movesUnderFinger('.card:hover img{transform:scale(1.03)}').length !== 1) failures++, console.log('  FAIL a photo that grows under a finger is not noticed');
if (movesUnderFinger('@media (hover: hover) and (pointer: fine){.card:hover img{transform:scale(1.03)}}.card:hover{color:red}').length) failures++, console.log('  FAIL what only a mouse sets off is taken for a fault');
const folder = new URL('../../styles/', import.meta.url);
const sheets = Object.fromEntries(fs.readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.css')).map((name) => [name.replaceAll('\\', '/'), fs.readFileSync(new URL(name.replaceAll('\\', '/'), folder), 'utf8')]));
for (const [file, css] of Object.entries(sheets)) for (const rule of movesUnderFinger(css)) failures++, console.log('  FAIL grows or moves under a finger, too:', file, rule);

/* What @property says of a name holds on the whole site: where another sheet means something else by it, its value is thrown away */
const registeredTwice = (all) =>
  Object.entries(all).flatMap(([file, css]) =>
    [...css.matchAll(/@property (--[\w-]+)/g)].flatMap(([, name]) =>
      Object.keys(all).filter((other) => other !== file && new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(all[other])).map((other) => `${name} of ${file} stands in ${other}, too`),
    ),
  );
if (registeredTwice({ 'a.css': "@property --reach { syntax: '<number>'; }", 'b.css': '.b { --reach: 2rem; }', 'c.css': '.art--reach, .c { --reaching: 1; }' }).length !== 1) failures++, console.log('  FAIL a registered name that another sheet uses is not noticed');
for (const what of registeredTwice(sheets)) failures++, console.log('  FAIL a registered name with two meanings:', what);

console.log(failures ? `${failures} failed` : "ok: a page's own styles hold everything it could need, nothing moves under a finger, and a registered name has one meaning");
process.exit(failures ? 1 : 0);
