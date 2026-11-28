/**
 * Connects this copy of the editor to a Firebase project. Run once, after the
 * project exists (see CMS-SETUP.md):
 *
 *   node cms/scripts/configure.mjs --project <project id> --api-key <web api key> --app-id <web app id>
 *        [--preview-site <hosting site id>] [--public-site <https address of the live website>]
 *        [--app-check <reCAPTCHA Enterprise site key>]
 *
 * It writes three files, none of which are committed:
 *   .env.local      the project's web settings (these are public by design; access is controlled by the database rules)
 *   .firebaserc     which hosting sites the editor and its preview go to
 *   firebase.json   hosting settings, including the security headers below
 */
import fs from 'fs';

const args = process.argv.slice(2);
const arg = (name, fallback = '') => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const project = arg('project');
const apiKey = arg('api-key');
const appId = arg('app-id');
if (!/^[a-z0-9-]{4,40}$/.test(project) || !apiKey || !appId) {
  console.error('usage: node cms/scripts/configure.mjs --project <id> --api-key <key> --app-id <id> [--preview-site <id>] [--public-site <https address>] [--app-check <key>]');
  process.exit(1);
}
const previewSite = arg('preview-site', `${project}-preview`);
const publicSite = arg('public-site', 'https://hmohyud.github.io/zahrahasanaatconsolidation').replace(/[/]$/, '');
const appCheck = arg('app-check');
const editor = `https://${project}.web.app`;
const preview = `https://${previewSite}.web.app`;
const publicOrigin = new URL(publicSite).origin;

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
    '',
  ].join('\n'),
);

fs.writeFileSync('.firebaserc', JSON.stringify({ projects: { default: project }, targets: { [project]: { hosting: { editor: [project], preview: [previewSite] } } } }, null, 2) + '\n');

const common = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cache-Control', value: 'no-store' },
];
// The editor: may only run its own code and Google's sign-in, may only talk to
// this Firebase project, may only frame its own preview, and may not be framed.
const editorCsp = [
  "default-src 'none'",
  "script-src 'self' https://apis.google.com https://www.gstatic.com https://www.google.com",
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
// The preview: holds nothing worth stealing, and may only be shown inside the editor.
const previewCsp = [`frame-ancestors ${editor}`, "base-uri 'none'", "form-action 'none'", "object-src 'none'", "connect-src 'none'"].join('; ');
const ignore = ['admin/**', 'assets/**', '**/.*'];

// Google sign-in, switched on by `firebase deploy --only auth`. Google shows the
// support address on its sign-in screen; it is the project owner's.
const supportEmail = arg('support-email');
// Google only returns people to addresses registered here; the editor signs in on its own address.
const returnTo = [`${editor}/__/auth/handler`, `https://${project}.firebaseapp.com/__/auth/handler`];
const auth = supportEmail ? { auth: { providers: { googleSignIn: { oAuthBrandDisplayName: 'Zahra Hasanaat site editor', supportEmail, authorizedRedirectUris: returnTo } } } } : {};

fs.writeFileSync(
  'firebase.json',
  JSON.stringify(
    {
      ...auth,
      firestore: { rules: 'cms/firebase/firestore.rules' },
      hosting: [
        {
          target: 'editor',
          public: 'out-cms',
          // only the editor itself is served here: none of the site's pages, and not the preview
          ignore: [...ignore, 'cms-preview.html', 'cms-frame.html', 'cms-data/hek/site/**/*.html', 'cms-data/hek/frame.js'],
          cleanUrls: false,
          redirects: [{ source: '/', destination: '/cms.html', type: 302 }],
          headers: [
            { source: '**', headers: common },
            // the editor page itself: its own code only, and it can never be shown inside another site.
            // (Kept off the rest of the site, so Google's sign-in helper at /__/auth/ still works.)
            {
              source: '/cms.html',
              headers: [
                { key: 'Content-Security-Policy', value: editorCsp },
                { key: 'X-Frame-Options', value: 'DENY' },
                { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
              ],
            },
          ],
        },
        {
          target: 'preview',
          public: 'out-cms',
          // the preview address never serves the editor
          ignore: [...ignore, 'cms.html'],
          cleanUrls: false,
          headers: [{ source: '**', headers: [...common, { key: 'Content-Security-Policy', value: previewCsp }] }],
        },
      ],
    },
    null,
    2,
  ) + '\n',
);

console.log(`Editor:  ${editor}\nPreview: ${preview}\nWrote .env.local, .firebaserc and firebase.json.`);
console.log('Next: npm run cms:build, then  npx firebase-tools deploy --only firestore:rules,hosting');
