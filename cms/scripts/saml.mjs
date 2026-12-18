/**
 * Connects an organisation's own sign-in (SAML) to the editor, next to Google.
 * See "Signing in with an organisation's accounts" in CMS-SETUP.md.
 *
 * It reads the identity provider's metadata file (Google Workspace: Admin
 * console, Apps, Web and mobile apps, the app, Download metadata) and creates
 * or updates the provider in the Google project's sign-in settings. Without
 * --apply it only shows what it would set, and what the organisation's admin
 * enters on their side. Uses nothing but Node's own modules.
 *
 *   node cms/scripts/saml.mjs --project <id> --metadata <file> [--provider saml.fd] [--name <organisation>] [--entity zahrahasanaat-editor] [--callback <https address>]
 *   CMS_ACCESS_TOKEN=$(gcloud auth print-access-token) node cms/scripts/saml.mjs --project <id> --metadata <file> ... --apply
 *
 * Type the second form on one line, with the token in front of node, so that it
 * exists for that one command only. Never export it.
 */
import fs from 'fs';

const NL = String.fromCharCode(10);
const args = process.argv.slice(2);
const given = (name) => {
  const value = args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] || '' : '';
  return value.startsWith('--') ? '' : value;
};
const USAGE =
  'usage: node cms/scripts/saml.mjs --project <id> --metadata <file> [--provider saml.<name>] [--name <organisation>] [--entity <id>] [--callback <https address>] [--apply]';
function stop(...lines) {
  console.error(lines.join(NL));
  process.exit(1);
}

const project = given('project');
const metadata = given('metadata');
const provider = given('provider') || 'saml.fd';
const name = given('name') || 'Organisation';
const entity = given('entity') || 'zahrahasanaat-editor';
const callback = given('callback') || `https://${project}.web.app/__/auth/handler`;
const apply = args.includes('--apply');

if (!project || !metadata) stop(USAGE);
if (!/^[a-z][a-z0-9-]{4,}$/.test(project)) stop(USAGE, '--project is the Google project id.');
if (!/^saml[.][a-z0-9-]+$/.test(provider)) stop(USAGE, '--provider must be saml.<name>, in small letters, digits and dashes.');
if (!/^[A-Za-z0-9 .,&()'-]{1,40}$/.test(name)) stop(USAGE, '--name is a short name, in letters, digits and spaces.');
if (!/^[A-Za-z0-9:/._-]{3,200}$/.test(entity)) stop(USAGE, '--entity is a short id with no spaces.');
if (!/^https:[/][/][a-z0-9.-]+[/]__[/]auth[/]handler$/.test(callback)) stop(USAGE, '--callback is https://<the editor address>/__/auth/handler.');

// ---- the identity provider's metadata
const xml = fs.readFileSync(metadata, 'utf8');
const decode = (s) => s.split('&amp;').join('&');
const first = (re) => decode((xml.match(re) || [])[1] || '');
const idpEntityId = first(/entityID="([^"]+)"/);
const ssoUrl =
  first(/SingleSignOnService[^>]*Binding="urn:oasis:names:tc:SAML:2[.]0:bindings:HTTP-Redirect"[^>]*Location="([^"]+)"/) ||
  first(/SingleSignOnService[^>]*Location="([^"]+)"/);
// a certificate as one PEM block, whatever line breaks the file used
const pem = (text) => {
  const body = [...text].filter((c) => c.charCodeAt(0) > 32).join('');
  return ['-----BEGIN CERTIFICATE-----', ...(body.match(/.{1,64}/g) || []), '-----END CERTIFICATE-----'].join(NL);
};
const certificates = [...xml.matchAll(/<(?:ds:)?X509Certificate>([^<]+)<[/](?:ds:)?X509Certificate>/g)].map((m) => pem(m[1]));

if (!idpEntityId) stop('The metadata has no entityID. Is it the identity provider metadata file?');
if (!/^https:[/][/]/.test(ssoUrl)) stop('The metadata has no https sign-in address (SingleSignOnService Location).');
if (!certificates.length) stop('The metadata has no signing certificate (X509Certificate).');

const config = {
  displayName: name,
  enabled: true,
  idpConfig: { idpEntityId, ssoUrl, signRequest: false, idpCertificates: certificates.map((x509Certificate) => ({ x509Certificate })) },
  spConfig: { spEntityId: entity, callbackUri: callback },
};

console.log(
  [
    `Sign-in ${provider} ("${name}") for project ${project}:`,
    `  identity provider: ${idpEntityId}`,
    `  its sign-in page:  ${ssoUrl}`,
    `  certificates:      ${certificates.length}`,
    '',
    "What the organisation's admin enters for the app (Google Workspace: Service provider details):",
    `  ACS URL:        ${callback}`,
    `  Entity ID:      ${entity}`,
    '  Start URL:      (blank)',
    '  Name ID format: EMAIL',
    '  Name ID:        Basic Information > Primary email',
    '  Attributes:     Primary email > email, First name > firstName, Last name > lastName',
    '  User access:    on for the people who edit the websites only, with 2-Step Verification enforced',
    '',
  ].join(NL),
);
if (!apply) {
  console.log('Nothing was changed. Add --apply (with CMS_ACCESS_TOKEN, see the top of this file) to connect it.');
  process.exit(0);
}

// ---- create or update the provider
const token = process.env.CMS_ACCESS_TOKEN;
if (!token) stop('CMS_ACCESS_TOKEN is not set. See the top of this file.');
const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/inboundSamlConfigs`;
const headers = { Authorization: `Bearer ${token}`, 'x-goog-user-project': process.env.CMS_QUOTA_PROJECT || project, 'Content-Type': 'application/json' };
const call = async (url, method, body) => {
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
};

const now = await call(`${base}/${provider}`, 'GET');
let done;
if (now.status === 404) done = await call(`${base}?inboundSamlConfigId=${provider}`, 'POST', config);
else if (now.status === 200) done = await call(`${base}/${provider}?updateMask=displayName,enabled,idpConfig,spConfig`, 'PATCH', config);
else stop(`Could not read the sign-in settings (${now.status}): ${(now.j.error && now.j.error.message) || 'no reason given'}`);
if (done.status !== 200) stop(`Google refused it (${done.status}): ${(done.j.error && done.j.error.message) || 'no reason given'}`);
console.log(`${now.status === 404 ? 'Connected' : 'Updated'} ${provider}. Then: configure.mjs --saml-provider ${provider} --saml-label "${name}", build and deploy the editor.`);
