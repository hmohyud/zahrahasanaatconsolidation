/**
 * Each page of the built site brings the part of the stylesheet it needs (scripts/page-styles.mjs). What a page could
 * need must be in that part, for a phone draws the page with it alone. Run: node cms/tests/styles.test.mjs
 */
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

console.log(failures ? `${failures} failed` : "ok: a page's own styles hold everything it could need");
process.exit(failures ? 1 : 0);
