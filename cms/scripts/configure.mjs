/**
 * Connects this copy of the editor to a Firebase project. Run once, after the
 * project exists (see CMS-SETUP.md):
 *
 *   node cms/scripts/configure.mjs --project <project id> --api-key <web api key> --app-id <web app id>
 *        [--preview-site <hosting site id>] [--public-site <https address of the live website>]
 *        [--app-check <reCAPTCHA Enterprise site key>] [--support-email <the address Google shows on its sign-in screen>]
 *
 * Run it again whenever its files have to be written afresh (after this script
 * has changed, for example). Nothing needs typing twice:
 *
 *   node cms/scripts/configure.mjs --project <project id>
 *
 * reuses what the last run wrote for that project, and anything given on the
 * command line replaces what was stored.
 *
 * It writes three files, none of which are committed:
 *   .env.local      the project's web settings (these are public by design; access is controlled by the database rules)
 *   .firebaserc     which hosting sites the editor and its page frame go to
 *   firebase.json   hosting settings: the folder each address serves, and the security headers below
 */
import fs from 'fs';
import * as addresses from '../shared/urls.mjs';

const NL = String.fromCharCode(10);
const args = process.argv.slice(2);
const given = (name) => {
  const value = args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] || '' : '';
  return value.startsWith('--') ? '' : value;
};
const stop = (...lines) => {
  console.error(lines.join(NL));
  process.exit(1);
};
const USAGE = 'usage: node cms/scripts/configure.mjs --project <id> [--api-key <key> --app-id <id>] [--preview-site <id>] [--public-site <https address>] [--app-check <key>] [--support-email <address>] [--saml-provider saml.<name> --saml-label <organisation>]';
const ID = /^[a-z0-9-]{4,40}$/;
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null; // not there yet, or not readable: nothing to reuse
  }
};

// What the last run wrote. It is reused only for the project it was written
// for, so one project's key can never end up in another project's settings.
const stored = {};
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(NL)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) stored[m[1]] = m[2];
  }
}
const project = given('project');
if (!ID.test(project)) stop(USAGE);
const same = stored.NEXT_PUBLIC_FIREBASE_PROJECT_ID === project;
const lastTime = (key) => (same ? stored[key] || '' : '');

const apiKey = given('api-key') || lastTime('NEXT_PUBLIC_FIREBASE_API_KEY');
const appId = given('app-id') || lastTime('NEXT_PUBLIC_FIREBASE_APP_ID');
if (!apiKey || !appId) {
  stop(
    USAGE,
    'The web API key and the app id are needed the first time (Firebase console: Project settings, Your apps).',
    stored.NEXT_PUBLIC_FIREBASE_PROJECT_ID && !same
      ? `The .env.local here was written for another project (${stored.NEXT_PUBLIC_FIREBASE_PROJECT_ID}), so nothing in it is reused.`
      : 'After that, --project alone is enough: the rest is read back from .env.local.',
  );
}
const siteOf = (origin) => {
  const m = /^https:[/][/]([a-z0-9-]+)[.]web[.]app$/.exec(origin);
  return m ? m[1] : '';
};
const previewSite = given('preview-site') || siteOf(lastTime('NEXT_PUBLIC_CMS_PREVIEW_ORIGIN')) || `${project}-preview`;
if (!/^[a-z0-9-]+$/.test(previewSite)) stop(USAGE, '--preview-site is the id of the second hosting site (small letters, digits and hyphens).');
const publicSite = (given('public-site') || lastTime('NEXT_PUBLIC_CMS_ASSET_BASE') || 'https://hmohyud.github.io/zahrahasanaatconsolidation').replace(/[/]$/, '');
let publicOrigin = '';
try {
  const address = new URL(publicSite);
  if (address.protocol === 'https:') publicOrigin = address.origin;
} catch {
  publicOrigin = '';
}
if (!publicOrigin) stop(USAGE, '--public-site is the https address of the live website.');
const appCheck = given('app-check') || lastTime('NEXT_PUBLIC_FIREBASE_APPCHECK_KEY');
// An organisation's own sign-in (SAML), besides Google: see "Signing in with an
// organisation's accounts" in CMS-SETUP.md. Its id in Firebase, and its name on the button.
const samlProvider = given('saml-provider') || lastTime('NEXT_PUBLIC_CMS_SAML_PROVIDER');
const samlLabel = given('saml-label') || lastTime('NEXT_PUBLIC_CMS_SAML_LABEL');
if (samlProvider && !/^saml[.][a-z0-9-]+$/.test(samlProvider)) stop(USAGE, '--saml-provider is the id the sign-in was connected with, like saml.fd.');
if (samlLabel && !/^[A-Za-z0-9 .,&()'-]{1,40}$/.test(samlLabel)) stop(USAGE, '--saml-label is a short name, in letters, digits and spaces.');
const editor = `https://${project}.web.app`;
const preview = `https://${previewSite}.web.app`;

// Google sign-in, switched on by `firebase deploy --only auth`. Google shows the
// support address on its sign-in screen; it is the project owner's. It is kept
// in firebase.json only, so on a later run it is read back from there.
const before = same && (readJson('.firebaserc') || {}).projects?.default === project ? readJson('firebase.json') : null;
const storedEmail = before?.auth?.providers?.googleSignIn?.supportEmail;
const supportEmail = given('support-email') || (typeof storedEmail === 'string' ? storedEmail : '');

// The website's own rules still accept a very few files kept on another site
// (cms/shared/urls.mjs, KEPT_OFF_SITE: the film on the Mazaar page and its
// still picture). The page frame is allowed to load exactly those addresses,
// and nothing else from that site, so that such a page looks the same while it
// is edited. Each is checked before it goes into a policy: a plain address of
// one file, with nothing in it that could add to the policy.
const ONE_FILE = /^https:[/][/][a-z0-9.-]+([/][A-Za-z0-9._~%-]+)+$/;
const keptOffSite = (kind) => {
  const list = addresses.KEPT_OFF_SITE && Array.isArray(addresses.KEPT_OFF_SITE[kind]) ? addresses.KEPT_OFF_SITE[kind] : [];
  for (const address of list) {
    if (typeof address !== 'string' || !ONE_FILE.test(address)) stop(`Nothing was written. cms/shared/urls.mjs keeps a file on another site whose address cannot go into a policy: ${address}`);
  }
  return list;
};
const keptPictures = keptOffSite('image');
const keptFilms = keptOffSite('video');

fs.writeFileSync(
  '.env.local',
  [
    '# Written by cms/scripts/configure.mjs. Used only by the editor (npm run cms:dev / cms:build).',
    `NEXT_PUBLIC_FIREBASE_PROJECT_ID=${project}`,
    `NEXT_PUBLIC_FIREBASE_API_KEY=${apiKey}`,
    `NEXT_PUBLIC_FIREBASE_APP_ID=${appId}`,
    `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=${project}.web.app`,
    appCheck ? `NEXT_PUBLIC_FIREBASE_APPCHECK_KEY=${appCheck}` : '# NEXT_PUBLIC_FIREBASE_APPCHECK_KEY=',
    `NEXT_PUBLIC_CMS_EDITOR_ORIGIN=${editor}`,
    `NEXT_PUBLIC_CMS_PREVIEW_ORIGIN=${preview}`,
    `NEXT_PUBLIC_CMS_ASSET_BASE=${publicSite}`,
    samlProvider ? `NEXT_PUBLIC_CMS_SAML_PROVIDER=${samlProvider}` : '# NEXT_PUBLIC_CMS_SAML_PROVIDER=',
    samlProvider ? `NEXT_PUBLIC_CMS_SAML_LABEL=${samlLabel || 'your organisation'}` : '# NEXT_PUBLIC_CMS_SAML_LABEL=',
    '',
  ].join(NL),
);

fs.writeFileSync('.firebaserc', JSON.stringify({ projects: { default: project }, targets: { [project]: { hosting: { editor: [project], preview: [previewSite] } } } }, null, 2) + NL);

const common = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // No address is sent to other sites, Google's included. So the project's web key must be
  // restricted by API and never by web address, which Google could not see (CMS-SETUP.md, step 7).
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cache-Control', value: 'no-store' },
];
const csp = (value) => [{ key: 'Content-Security-Policy', value }];

// The editor: may only run its own code and Google's sign-in, may only talk to
// this Firebase project, may only frame its own page frame, and may not be framed.
const editorCsp = [
  "default-src 'none'",
  // (signing in, and App Check: a whole host of Google's holds scripts that could be turned to other uses)
  "script-src 'self' https://apis.google.com https://www.google.com/recaptcha/enterprise.js https://www.gstatic.com/recaptcha/",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  `img-src 'self' data: ${publicOrigin}`,
  `media-src ${publicOrigin}`,
  "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseappcheck.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com",
  `frame-src 'self' ${preview} https://${project}.firebaseapp.com https://www.google.com https://recaptcha.google.com`,
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

// The page frame: holds nothing worth stealing, and may only be shown inside the editor.
// Pictures and video load from its own address (data: and blob: are pictures the
// editor has handed over that the website does not have yet) or from the public
// website, and from nowhere else: an address typed or planted in a document is
// never fetched while someone is looking at it, so nothing can be shown to them
// before they publish and then swapped for visitors. (The only exceptions are the kept
// files above.) Other sites can be framed only if they are on the list below.
// Scripts run only from the frame's own address (FRAME_SCRIPTS, passed as `more`
// below): a page being looked at can then never pull in a script from another
// site, such as the contribution button's loader, which would otherwise run
// next to an unpublished draft. Styles may be written into the page (the site
// and the editing frame both do that) or come from the listed font services.
// After any change to these, open a page of each site in the deployed editor
// and check the browser's console: a wrong value leaves the page blank.
const FRAME_SCRIPTS = "script-src 'self'";
const PAGE_STYLES = "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com";
const HEK_STYLES = "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com";
const loaded = `'self' data: blob: ${publicOrigin}`;
const frameCsp = (framed, { pictures = [], films = [], more = [] } = {}) =>
  [
    "default-src 'none'",
    `frame-ancestors ${editor}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "connect-src 'none'",
    `img-src ${[loaded, ...pictures].join(' ')}`,
    `media-src ${[loaded, ...films].join(' ')}`,
    `frame-src ${framed.join(' ') || "'none'"}`,
    ...more,
  ].join('; ');
// the sites a page of the website may show in a frame (cms/shared/urls.mjs keeps the same list for what editors may type)
const FRAMED = ['https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://apply.zahrahasanaat.org', 'https://contribute.zahrahasanaat.org'];
// The Humrahe Khair pages are hand-written, and no editor can add or change a
// frame on them. The only one they contain is the film on the main page.
const HEK_FRAMED = ['https://player.vimeo.com'];

// Anything else on either address: nothing in it runs, loads, or can be framed.
const inert = "sandbox; default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/**
 * A pattern matching every address EXCEPT the pages named in `pages` and
 * whatever lies below the folders in `below`. Firebase Hosting reads it as an
 * RE2 expression, which has no way to say "not this", so it is built letter by
 * letter: at each point "any other character, then anything" matches, and the
 * letters of a named address lead further in. (A "?" and what follows it is
 * never part of the address.)
 */
function everythingBut(pages, below) {
  const top = { next: new Map(), page: false, below: false };
  const reach = (text) => {
    if (!/^[/][A-Za-z0-9/._-]*$/.test(text)) throw new Error(`not a plain address: ${text}`);
    let node = top;
    for (const ch of text) {
      if (!node.next.has(ch)) node.next.set(ch, { next: new Map(), page: false, below: false });
      node = node.next.get(ch);
    }
    return node;
  };
  for (const p of pages) reach(p).page = true;
  for (const b of below) reach(b).below = true;
  const one = (ch) => (ch === '.' ? '[.]' : ch);
  const not = (chars) => `[^${chars.filter((c) => c !== '-').join('')}?${chars.includes('-') ? '-' : ''}]`;
  const rest = (node) => {
    // below a named folder nothing is matched (the bare folder address still is: no page lives there)
    if (node.below) return node.page ? null : '';
    const ways = [`${not([...node.next.keys()])}[^?]*`];
    for (const [ch, child] of node.next) {
      const further = rest(child);
      if (further !== null) ways.push(one(ch) + further);
    }
    return `(?:${ways.join('|')})${node.page ? '' : '?'}`;
  };
  return `^${rest(top)}(?:[?].*)?$`;
}

// These entries cannot match anything while each folder holds only what its
// address needs (cms/scripts/with-cms.mjs). They are kept so that, even if one
// of these files ever got into a folder, it still would not be published.
const ignore = ['admin/**', 'assets/**', '**/.*'];

// Google only returns people to addresses registered here; the editor signs in on its own address.
const returnTo = [`${editor}/__/auth/handler`, `https://${project}.firebaseapp.com/__/auth/handler`];
const auth = supportEmail ? { auth: { providers: { googleSignIn: { oAuthBrandDisplayName: 'Zahra Hasanaat site editor', supportEmail, authorizedRedirectUris: returnTo } } } } : {};

fs.writeFileSync(
  'firebase.json',
  JSON.stringify(
    {
      ...auth,
      firestore: { rules: 'cms/firebase/firestore.rules' },
      // the one piece of server code: it starts the publish workflow when someone publishes, and writes the emails to everyone
      functions: [{ source: 'cms/functions', runtime: 'nodejs22', ignore: ['node_modules', '.git', '*.log', '*.local'] }],
      hosting: [
        {
          target: 'editor',
          // Only the editor is served here. This is the copy the build makes of the
          // editor's own files, never out-cms itself, which holds the whole website.
          public: 'out-cms-editor',
          ignore: [...ignore, 'cms-preview.html', 'cms-frame.html', 'cms-data/hek/site/**/*.html', 'cms-data/hek/frame.js'],
          cleanUrls: false,
          redirects: [{ source: '/', destination: '/cms.html', type: 302 }],
          headers: [
            { source: '**', headers: common },
            // the editor page itself: its own code only, and it can never be shown inside another site
            {
              source: '/cms.html',
              headers: [...csp(editorCsp), { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }],
            },
            // A backstop: any other address here is answered with the "nothing runs" policy, so a
            // page that reached this address by mistake could still do nothing. Google's sign-in
            // helper at /__/auth/ is left alone, or signing in would stop working.
            { regex: everythingBut(['/cms.html'], ['/__/']), headers: csp(inert) },
          ],
        },
        {
          target: 'preview',
          // Only the page frame and the Humrahe Khair working copy are served here: again
          // the build's own copy of just those files. The editor is never at this address.
          public: 'out-cms-frame',
          ignore: [...ignore, 'cms.html'],
          cleanUrls: false,
          headers: [
            { source: '**', headers: common },
            { source: '/cms-frame.html', headers: csp(frameCsp(FRAMED, { pictures: keptPictures, films: keptFilms, more: [FRAME_SCRIPTS, PAGE_STYLES] })) },
            { source: '/cms-data/hek/site/**', headers: csp(frameCsp(HEK_FRAMED, { more: [FRAME_SCRIPTS, HEK_STYLES] })) },
            // the same backstop as on the editor's address
            { regex: everythingBut(['/cms-frame.html'], ['/cms-data/hek/site/', '/__/']), headers: csp(inert) },
          ],
        },
      ],
    },
    null,
    2,
  ) + NL,
);

console.log([`Editor:  ${editor}`, `Preview: ${preview}`, 'Wrote .env.local, .firebaserc and firebase.json.'].join(NL));
console.log('Next: npm run cms:build, then  npx firebase-tools deploy --only firestore:rules,hosting');
