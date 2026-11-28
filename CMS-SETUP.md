# Site editor: how it works and how to connect it

The editor in `cms/` edits both websites: Zahra Hasanaat (this project) and
Humrahe Khair (the `humrahekhair` folder next to it). It replaces nothing yet:
the Tina editor at `/admin` keeps working until the switch is made.

**Status (28 Nov 2026).** Live at https://zahra-hasanaat-editor.web.app, on
the Firebase project `zahra-hasanaat-editor` (free plan, database in Mumbai;
for now on the developer's own Google account, see "Moving to another Google
account"). Google sign-in and authenticator codes are on, and the first two
owners are set up. Approved changes reach the Zahra Hasanaat website within
about ten minutes (see "Publishing" below); Humrahe Khair changes are applied
by hand for now (see "Humrahe Khair").

Every page is edited as it looks on the website: pages, stories, the homepage,
the menus and footer (all three menu levels), and the stories, search, site
index and "page not found" pages. Click any text and type; click a picture,
button or menu item to change it or add, move and remove items.

## Try it now (no accounts needed)

```
npm run cms:dev
```

Open http://localhost:3100/cms and choose **Open the demo**. Everything works,
but it is saved in that browser only and nothing reaches a website.

- Pages and stories are edited on the page itself: click the title or any text
  and type. Hover a block (picture row, gallery, buttons) for its settings.
- The demo has two pretend owners. **Switch person** in the yellow bar changes
  which one you are, so you can ask for a change as one and approve it as the other.
- To rehearse the two-step sign-in screens, open
  http://localhost:3100/cms?twostep=1 once (any six digits are accepted there).

## How it is put together

```
 editor A ── Google sign-in + authenticator code ──▶ EDITOR (its own address)
                                                        │ drafts, "please publish this"
 editor B ── signs in the same way, approves ──────────▶│
                                                        ▼
                                          private database (Firebase)
                                                        │ read-only
                                                        ▼
                             PUBLISH STEP (GitHub Actions): checks everything again
                                                        │
                                                        ▼
                          content files in this repository ──▶ site build ──▶ any web host
```

## What keeps it safe

- **The websites stay plain files.** No editor, login or database connection
  is in them (the build is checked for this), so there is nothing on the web
  host to break into.
- **Two steps to sign in.** A Google account, then a six-digit code from an
  authenticator app. The database refuses any session without both.
- **Two people to publish.** One person asks, a different person (an owner)
  approves. The database enforces it and only lets the approver publish exactly
  what was asked for. The same applies to adding or removing people.
- **Everything is recorded.** Every sign-in, save, request, approval, upload and
  change of access is written to an activity log that cannot be edited or
  erased, with who, when, and the device and time zone the browser reported.
  Every published version is kept and can be compared and brought back.
- **Content is data, never HTML.** Only the site's own building blocks can be
  stored. Links are limited to https, http, mailto, tel and pages on the site;
  framed sites to a short list (`cms/shared/urls.mjs`).
- **Everything is checked twice**: in the editor, and again by the publish
  step, which no editor's account can bypass. Anything that fails is left out
  and the site keeps what it had.
- **Uploaded pictures are rebuilt from their pixels** before they are saved.
- **The preview runs at a separate address** from the editor, so nothing shown
  in it can reach the editor or its sign-in.
- **Publishing is split so no part holds more than it needs** (see
  "Publishing"): the part that can read the database runs none of the
  installed packages, and the part that can change the repository installs
  none and accepts only content files.
- **The GitHub account is a key to the website too.** Whoever can push to this
  repository can change the site without the editor, so keep two-step sign-in
  on for that GitHub account and add no other collaborators.

The database rules are tested in Google's own emulator: 185 checks that
everything the editor does is allowed and every way round the safeguards we
know of is refused, then 23 checks that the publish step reads exactly what
was published and nothing private (`npm run cms:test:rules`; needs Java 21,
with `JAVA_HOME` set). Run them after any change to
`cms/firebase/firestore.rules` or `cms/pipeline/fetch.mjs`.

A removed page is not deleted: the publish step moves it to
`content/.removed/`, and putting it back moves it back exactly as it was.
Curly brackets `{ }` cannot be used in page text (they break the file format
pages are stored in), and every page is read back after it is written and
refused if it would not come out the same.

## Publishing

Every ten minutes GitHub runs `.github/workflows/cms-publish.yml`. When
nothing new has been approved it reads one record and stops. Otherwise:

1. **fetch** signs in to Google as a read-only account that only this
   workflow, on `main`, can use (no key is stored anywhere), and reads the
   newly published documents and their pictures with
   `cms/pipeline/fetch.mjs`. That script uses nothing but Node's own modules,
   so none of the site's installed packages ever runs with database access.
   It never reads drafts, the people list or the activity log.
2. **apply** checks every document again and writes the files
   (`cms/pipeline/publish.ts`), then checks the whole site's content. It
   installs packages, but has no database access and cannot change the
   repository.
3. **commit** accepts only page, story, settings and picture files, commits
   them and starts the site deployment. It installs and runs no packages.

If an approved change is refused (it fails a check), everything else is still
published, the run is marked failed and GitHub emails the repository's owner;
the run's "apply" log says which change and why. It is tried again the next
time anything is published.

To check it all works without publishing anything: GitHub → Actions →
"Publish edits from the site editor" → Run workflow, tick "rehearse". All
three jobs run on a made-up page; the database is only checked for access and
nothing is committed.

GitHub pauses scheduled workflows in a public repository after 60 days with no
activity there. If that happens it emails the owner; turn it back on from the
same Actions page ("Enable workflow").

## Where a change came from (network addresses)

The activity log shows the device and time zone as the browser reported them.
The network (IP) address of every request is recorded by Google itself, where
no editor can touch it. Turn it on once: Google Cloud console → IAM & Admin →
Audit Logs → Cloud Firestore API → tick Data Read and Data Write. Entries then
appear in Logging → Logs Explorer with the signed-in address and caller IP.

## What it costs

Nothing, at this size. Firebase's free plan covers sign-in, the database and
hosting the editor; GitHub runs the publish step free for a public repository;
authenticator-app codes are free (text-message codes are not, so they are not
used). No card is attached to the project, so it cannot run up a bill. The one
cost to expect later is ordinary web hosting for the sites themselves when they
leave GitHub Pages.

## Tests

```
npm run cms:test
```

All 93 documents on the site go through the validator and the editor and come
back unchanged; the publish step and the Humrahe Khair build run in a
throwaway folder; about 75 hostile inputs are refused; the export/import
format and the workflow files are checked.

## Connecting it (one-off)

Best done in the Google account that should own it long term (see "Moving to
another Google account" below). Only that account can do steps 1 to 4.

1. **Create the project.** https://console.firebase.google.com → Add project.
   Stay on the free (Spark) plan.
2. **Authentication**: `configure.mjs --support-email <owner's address>` puts
   Google sign-in (and the editor's return addresses, which Google requires)
   into `firebase.json`, and `firebase deploy --only auth` switches it on.
   New projects already have the "Identity Platform" upgrade that
   authenticator codes need; if an older project does not, upgrade it under
   Authentication → Settings (free at this size).
3. **Firestore Database** → Create database → production mode. In the Data
   tab create the first **two** owners by hand (after that, the editor's
   People screen takes over, and every change there needs both of them):
   collection `editors`, document ID = the Google address in lower case,
   fields `role` = `owner`, `name`, `sites` = array `zh`, `hek`.
4. **Hosting** → add a second site for the preview (for example
   `<project>-preview`). **Project settings** → Your apps → add a Web app and
   note its `apiKey` and `appId`.
5. Connect this copy, switch on authenticator codes, and deploy:
   ```
   gcloud auth application-default login
   node cms/scripts/two-step.mjs enable --project <project id>
   node cms/scripts/configure.mjs --project <project id> --api-key <apiKey> --app-id <appId>
   npm run cms:build
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,hosting
   ```
   The editor is then at `https://<project id>.web.app`. On first sign-in each
   person links their authenticator app.
6. **Publishing.** Give GitHub a read-only identity for the database that only
   the publish workflow on `main` can use (Workload Identity Federation: no key
   is stored anywhere). In a terminal signed in to the owning Google account,
   with `P` = the project id, `N` = its project number (Project settings),
   `R` = the repository (`owner/name`), and `RID` and `OID` = its numeric id and
   its owner's (`gh api repos/R --jq '.id, .owner.id'`):
   ```
   gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com --project P
   gcloud iam workload-identity-pools create github --project P --location global --display-name "GitHub Actions"
   gcloud iam workload-identity-pools providers create-oidc site-publish --project P --location global --workload-identity-pool github --display-name "Site publish workflow" --issuer-uri https://token.actions.githubusercontent.com --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" --attribute-condition "assertion.repository_id == 'RID' && assertion.repository_owner_id == 'OID' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'R/.github/workflows/cms-publish.yml@refs/heads/main' && assertion.event_name in ['schedule', 'workflow_dispatch']"
   gcloud iam service-accounts create site-publish --project P --display-name "Site publish step (read-only)"
   gcloud projects add-iam-policy-binding P --member serviceAccount:site-publish@P.iam.gserviceaccount.com --role roles/datastore.viewer --condition None
   gcloud iam service-accounts add-iam-policy-binding site-publish@P.iam.gserviceaccount.com --project P --role roles/iam.workloadIdentityUser --member principalSet://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/attribute.repository_id/RID
   gh variable set CMS_FIREBASE_PROJECT --repo R --body P
   gh variable set CMS_WIF_PROVIDER --repo R --body projects/N/locations/global/workloadIdentityPools/github/providers/site-publish
   gh variable set CMS_SERVICE_ACCOUNT --repo R --body site-publish@P.iam.gserviceaccount.com
   ```
   Then run the rehearsal described under "Publishing".
7. **Further hardening**, all in the Google consoles: App Check with reCAPTCHA
   Enterprise (then enforce it for Firestore), restrict the web API key to the
   editor's address, turn on the audit log above, and remove `localhost` from
   the authorised domains.

Someone lost their phone: `node cms/scripts/two-step.mjs reset --project <id> --email <address>`
(after confirming by phone that it is really them).

## Moving the websites to another host

Nothing in the code is tied to GitHub Pages. The build produces plain files;
where they go is one setting (repository variables, used by
`.github/workflows/pages.yml`):

| Variable | Meaning |
|---|---|
| `DEPLOY_TARGET` | not set / `github-pages` = GitHub Pages; `none` = build only, and download the finished site ("site") from the run to upload anywhere |
| `SITE_BASE_PATH` | not set = `/zahrahasanaatconsolidation`; `/` once the site has its own domain |
| `SITE_INDEXABLE` | `1` lets search engines list the site |

To add a host, copy the `deploy-github-pages` job and replace its last three
steps with that host's upload. Then re-run `configure.mjs` with
`--public-site <new address>` and redeploy the editor, so its picture previews
load from the new address.

## Moving to another Google account

Three ways, easiest first:

1. **Start there.** Have the organisation's Google account create the project
   and add you as an owner. Nothing to move later.
2. **Hand over the same project.** Firebase console → Project settings → Users
   and permissions → add their account as Owner, then remove yours. Same
   project, same address, nothing to redeploy.
3. **Move the data to a new project.**
   ```
   node cms/scripts/export-data.mjs --project <old id> --out ../editor-backup.jsonl
   node cms/scripts/import-data.mjs --project <new id> --from ../editor-backup.jsonl
   ```
   then repeat steps 2 to 7 above for the new project (step 6 replaces the
   three repository variables, so publishing follows). Documents, history, the
   activity log and the people list carry over exactly. Authenticator links do
   not (they belong to the old project), so everyone sets theirs up once more.
   The publish step notices the new database and applies everything published
   there once.

`export-data.mjs` is also the backup tool. Keep its output private: it holds
email addresses and unpublished drafts.

## Humrahe Khair

Its HTML files are never changed by the editor. Changes are stored as a list
beside the pages (`cms-content/`), and `node cms/hek/bake.mjs <humrahekhair
folder> <output folder>` builds a complete copy of the site with them applied,
ready to upload. If a piece of a page is later edited by hand, the stored
change for that piece is simply no longer applied.

Its site is uploaded by hand, so its publishing is too, by the owner of the
Google project (bash; the folders sit side by side):
```
export CMS_FIREBASE_PROJECT=zahra-hasanaat-editor CMS_QUOTA_PROJECT=zahra-hasanaat-editor
export CMS_ACCESS_TOKEN=$(gcloud auth print-access-token)
node cms/pipeline/fetch.mjs --site hek --root ../humrahekhair --out ../hek-published.json
npx tsx cms/pipeline/publish.ts --site hek --root ../humrahekhair --from ../hek-published.json
node cms/hek/bake.mjs ../humrahekhair ../humrahekhair-upload
```
(When `fetch.mjs` says nothing has been published, there is nothing to do.)
Then zip `../humrahekhair-upload` for upload, and commit `cms-content/` in the
humrahekhair repository so the next run knows what was applied.

## After the switch

- Edit content in the editor, not in the files: the publish step writes the
  files in `content/` and would overwrite hand edits to a document the next
  time that document is published.
- Tina (`/admin`, the `tina/` folder and its two repository secrets) can then
  be removed.
