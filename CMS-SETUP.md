# Site editor: how it works and how to connect it

The editor in `cms/` edits both websites: Zahra Hasanaat (this project) and
Humrahe Khair (the `humrahekhair` folder next to it). It replaces nothing yet:
the Tina editor at `/admin` keeps working until the switch is made.

**Status (29 Nov 2026).** The editor is at
https://zahra-hasanaat-editor.web.app, on the Firebase project
`zahra-hasanaat-editor` (Blaze plan, database in Mumbai; for now on the
developer's own Google account, see "Moving to another Google account").
Google sign-in and authenticator codes are on, and the first two owners are on
the People list. The live editor and database rules are the ones in this
repository. Changes have been published from it while a testing mode let one
owner approve their own changes. That mode is gone: every change now needs a
second owner, and none has been approved that way yet. Zahra Hasanaat is
published by a GitHub workflow that starts the moment a change is approved
(see "Publishing"); Humrahe Khair changes are applied by hand for now (see
"Humrahe Khair").

**Three kinds of owner.** In these notes an *owner* is a person on the
editor's People list who may approve changes. *The owner of the Google
project* is whoever holds the Firebase project: only they can use the Google
consoles, deploy the editor and run the admin scripts in `cms/scripts/`. *The
repository's owner* is the GitHub account this repository belongs to. They
may be one person or three; each step says which one it needs.

## What is still open

Besides the deployment above:

1. **No change has been approved by a second owner yet.** Publishing was tried
   while a testing mode (now removed) let one owner approve their own changes.
   The first two-person approval, and the first removal, put-back, send-back,
   picture upload and change to the people list, each need watching from
   start to finish ("Bringing the live project up to date", step 5).
2. **There are only two owners.** Every change waits for the one other owner,
   neither can be removed, and if one is lost the people list can never be
   changed again. Add a third ("People").
3. **Nothing yet ties a person to the authenticator app they set up.** Whoever
   signs in first with a listed Google account links the app. Recording each
   person's confirmed app, so that the database accepts no other, is designed
   but not built. Until it is, "People" has to be followed to the letter.
4. **Publishing starts the moment an edit is approved.** The function in
   `cms/functions/` starts the workflow, and a daily run is the safety net
   ("Publishing", "What starts it").
5. **Humrahe Khair is published by hand**, on the computer of the owner of the
   Google project, where one of the safeguards below does not hold ("Humrahe
   Khair").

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
- The demo is offered only on a copy that is not connected to a Firebase
  project. Where `configure.mjs` has been run (there is a `.env.local` file),
  the same command opens the real editor's sign-in instead. To see the demo
  there, rename `.env.local` for the moment.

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
  is in them (every build of the site first removes any editor file left
  behind), so there is nothing on the web host to break into.
- **Two steps to sign in.** A Google account (or an account of an organisation
  whose own sign-in is connected: see "Signing in with an organisation's
  accounts"), then a six-digit code from an
  authenticator app. The database refuses any session without both. (The
  second step protects an account only once the person it belongs to has set
  it up: see "People".)
- **Two people to publish.** One person asks, a different person (an owner)
  approves. The database enforces it and only lets the approver publish exactly
  what was asked for. While a request waits, nobody but the person who made it
  can put another in its place, and sending it back never loses it: it becomes
  the draft again. A request stops counting once the person who made it can no
  longer edit that site; it can then only be sent back.
- **Two owners to change who has access.** One owner asks, a different owner
  approves, and nobody can ask for, decline or approve a change to their own
  access. A request stops counting once the person who made it is no longer
  an owner. This is why there should always be at least three owners (see
  "People").
- **Everything is recorded.** The database refuses a save, request, approval,
  send-back or discard, and any approved change to the people list, unless its
  line in the activity log is written with it. No editor or owner can edit or
  erase a line, and for a change to the people list the database fixes the
  wording as well. Each line says who, when, and the device and time zone the
  browser reported. Every approval also leaves a line in the document's
  history, with who asked and who approved, and every published version is
  kept and can be compared and brought back. (The editor also notes sign-ins,
  picture uploads, and who asked for or declined a change to the people list,
  but the database does not insist on those lines. A picture carries who
  added it, and when, in its own record.)
- **Content is data, never HTML.** Only the site's own building blocks can be
  stored. Links are limited to https, http, mailto, tel and pages on the site.
  Pictures and videos must be files of the site itself, and very little can be
  shown in a frame (see "What the editor will not accept").
- **Everything is checked twice.** The editor runs the publish step's own
  checks before a request is sent and again before it is approved. The publish
  step then checks everything once more, and no editor's account can get round
  it. Anything that fails is left out and the site keeps what it had.
- **A picture is the one the approver saw.** An uploaded picture is stored
  under a fingerprint of its own contents, which the database works out for
  itself, and can never be changed or deleted from the editor. The editor will
  not let a request be approved while one of its pictures cannot be shown. The
  publish step refuses a page whose picture reached the database after the
  page's words were approved, and rebuilds every picture from its pixels
  before saving it.
- **The preview runs at a separate address** from the editor, so nothing shown
  in it can reach the editor or its sign-in. While a page is edited or
  reviewed there, scripts run only from that address itself, pictures and
  video load only from that address and the public website (plus the two
  single files on another site that `cms/shared/urls.mjs` still accepts), and
  only a short list of sites can be shown in a frame. So an address planted in
  a document is never fetched in front of the person approving it, and no
  other site's code runs beside an unpublished draft.
- **Each address serves only its own page.** The editor's address serves the
  editor and nothing else; the preview's address serves the page frame and the
  Humrahe Khair working copy. The build copies just those files, by name, into
  the two folders that are deployed (`out-cms-editor/` and `out-cms-frame/`),
  so no page of the public website, and no script such a page loads from
  another site, is ever at the address people sign in on. Anything else asked
  for at either address is answered with a policy under which nothing runs.
- **Publishing is split so no part holds more than it needs** (see
  "Publishing"). The part that can read the database runs only scripts whose
  exact contents are written into the workflow, and none of the installed
  packages. The part that installs packages cannot reach the database or
  change the repository. The part that can change the repository installs
  nothing and accepts only the files of the documents read in that run. This
  is true of the GitHub workflow, which is how Zahra Hasanaat is published.
  Humrahe Khair is still published by hand, on the computer of the owner of
  the Google project, where it is not (see "Humrahe Khair").
- **The GitHub account is a key to the website too.** Whoever can push to this
  repository can change the site without the editor, so keep two-step sign-in
  on for that GitHub account and add no other collaborators. The Tina Cloud
  app was one until the repository's owner removed its access (28 Nov 2026).
- **So is the Google account that owns the project.** In Google's consoles,
  and with the admin scripts in `cms/scripts/`, it reads and changes the
  database directly, and the database's rules do not apply to it. Keep
  Google's own two-step sign-in on for that account, and turn on the audit
  log (see "Where a change came from"): it is the only record of what is done
  that way.

## Working in the editor

Every page is edited as it looks on the website: pages, stories, the homepage,
the menus and footer (all three menu levels), and the stories, search, site
index and "page not found" pages. Click any text and type; click a picture,
button or menu item to change it or add, move and remove items.

- **Getting around.** `/admin` on the website opens the editor
  (`public/admin/index.html` sends people to the editor's own address; if the
  editor moves, change that address too). The editor opens on the homepage.
  Click a menu tab or link to go to that page, as on the website; Back
  returns. A small cog on each menu item, shown when the mouse is over it,
  edits the menus and footer. Where you are, at the left of the bar, opens
  "All pages": every page and story of both sites (with "+ New"). Owners see
  "Pending" when something is waiting for approval.
- **The bar** at the top holds everything. The arrow at its right end folds
  it into a thin strip to show more of the page; the small tab in the middle
  of the strip brings it back. The editor remembers which way it was left.
- **Undo and Redo** (also Ctrl+Z and Ctrl+Y, on the page too) go back and
  forth in steps: typing in one place is one step until a pause of a second
  and a half, the end of a sentence, or work somewhere else.
- **The label in the bar** says where the page stands: "Same as the
  website", "Saving…", "Saved on this computer · not sent yet", or "Waiting
  for approval".
- **Changes and requests.** What you change is kept in this browser, on this
  computer, until you send it: moving to another page, closing the tab or
  being signed out loses nothing, and nothing is asked first. It reaches the
  database only with "Send for approval", which sets the change aside under
  your name. From then on the page is locked for everyone until an owner
  other than you approves it or sends it back, or you withdraw it. "Discard
  changes" forgets what you have not sent. Drafts that earlier versions of
  the editor saved to the database still open and can still be discarded.
- **Other people's work shows up by itself**, normally as it happens. A new
  request shows under "Pending" and in "All pages" without reloading. If
  someone changes the page you have open and you have no changes on it, it is
  opened again with a note. If you have changes they are left alone: a yellow
  line says who changed the page and offers "Reload, keeping my changes";
  sending yours then replaces theirs.
- **Staying signed in.** The editor remembers you on this computer. Closing
  the tab or the browser does not sign you out, and neither does being away.
  Every 30 days it asks for Google and the authenticator code again. On a
  computer other people use, click Sign out when you finish.
- **A page that will not open** shows why, with what still works: Send back
  or Withdraw, Discard draft, History and Try again. One bad draft or request
  cannot lock a page for everyone.
- **Taking a page off the website** is a request like any other ("Ask to
  remove from website"), for pages and stories only. The page is kept: tick
  "Show removed" to find it, and "Ask to put back on the website" returns it.

## What the editor will not accept

The publish step applies the same rules again. The editor names the one that
was broken.

- **Pictures and videos kept on other sites.** Whoever runs the other site
  could swap the file after a page is approved. A picture must be uploaded in
  the editor or already be on the site. A video must be a file of the site,
  written as `assets/video/name.mp4`; videos cannot be uploaded in the editor,
  so the file is first added under `public/assets/` in this repository. The
  only two exceptions are the photo and the film the Mazaar page already used
  (`KEPT_OFF_SITE` in `cms/shared/urls.mjs`). Do not add to that list: copy
  the file into the site instead.
- **Anything in a frame**, except one YouTube video or a page on
  apply.zahrahasanaat.org or contribute.zahrahasanaat.org. The video is
  written as `https://www.youtube.com/embed/` plus its 11-character code, with
  nothing after it (`www.youtube-nocookie.com` works too). Playlists, live
  streams, Vimeo and Google forms cannot be framed; link to them instead.
- **A picture or video file whose name has a space, a bracket, a quote, a
  semicolon** or another unusual character. Rename the file.
- **Curly brackets `{ }` in page text.** They break the file format pages are
  stored in. Use round brackets.
- **Very long text:** more than 20,000 characters in one paragraph, heading,
  list item, quote or table cell, more than 1,000 `]` characters on a page, or
  more than 2,000 line breaks inside a page's text. Real pages are far below
  these; text like that could hold up publishing for everyone.
- **A web address that is already in use.** A page's name cannot start with
  `story-`, a story's must, and neither can use a name the site keeps for
  itself or one that another page or story has. A name cannot be changed
  later.
- **A homepage or menu with a main part missing.** The homepage keeps its
  hero, feature band and bottom call-to-action; the menus keep the site title,
  the main menu and the footer.
- **An email or web address typed as plain text that runs straight into other
  words or formatting.** Put a space either side of it, or make it a link.

Formatting is sometimes tidied when text is saved, because the website's files
can hold only some forms of it: a space at the edge of bold text moves outside
it, and two lists in a row become one, for example. The words never change.

## Publishing

`.github/workflows/cms-publish.yml` is started the moment an edit is approved
("What starts it", below), and also runs on a timer as a safety net.
When nothing new has been approved, a run reads one record and stops.
Otherwise three jobs run, each holding only what it needs:

1. **fetch** signs in to Google for five minutes as a read-only account that
   only this workflow, on `main`, can use (no key is stored anywhere). It runs
   `cms/pipeline/fetch.mjs`, which uses nothing but Node's own modules, so
   none of the site's installed packages ever runs with database access. It
   runs that script only if it is exactly the reviewed one: the file's
   SHA-256 is written in the workflow, and the job stops before it signs in if
   the two differ. The script asks the database only for documents that have
   a published version, so drafts are never read; nor are the people list and
   the activity log. It also tells the commit job, in a way the job in
   between cannot alter, exactly which files this run may change and which
   versions it read.
2. **apply** checks every document again, cleans the pictures and writes the
   files (`cms/pipeline/publish.ts`). Each file is read back first, and a
   document whose file would not read back as what was approved is refused.
   Then the whole site's content is checked (`cms/tests/content.test.mjs`).
   This job installs packages, without running any package's own install
   program (`npm ci --ignore-scripts`), but it has no database access and
   cannot change the repository.
3. **commit** installs and runs no packages, and no script from the
   repository. It takes the changes into git's own record without writing
   them into its folder (`git apply --cached`). It accepts them only if every
   changed file is one the fetch job named, and the record of what has been
   applied (`content/.cms-manifest.json`) shows exactly the database, the
   publish count and the versions the fetch job read. Then it commits and
   starts the site deployment.

A removed page is not deleted: its file is moved to `content/.removed/`.
Putting it back moves it back exactly as it was, after it has passed the
checks again.

**What starts it.** Every approval writes `sites/<site>/state/publish`, and
only an approval can. The function in `cms/functions/index.js` runs when that
document changes for this site and asks GitHub to start the workflow, the same
way Run workflow does. Publishing begins seconds after the approval, and the
change is live about six minutes later. The function has no web address and
reads nothing from the database. Its GitHub token is kept in Google's Secret
Manager as `GITHUB_PUBLISH_TOKEN`. It is a fine-grained token for this one
repository with only "Actions: read and write", so it can start workflows but
cannot change a file. It is set up. To set it up again, for example in
another Google project:

1. Put the project on the pay-as-you-go (Blaze) plan: Firebase console → the
   project → Usage and billing → Modify plan. A function this small, started a
   few times a day, stays inside the free allowance.
2. Create the token: GitHub → Settings → Developer settings → Fine-grained
   tokens → Generate new token. Repository access: only this repository.
   Permissions: Actions, read and write. Note when it expires; after that,
   publishing falls back to the timer until a new token is stored.
3. `npx firebase-tools functions:secrets:set GITHUB_PUBLISH_TOKEN`, and paste
   the token when asked.
4. `npx firebase-tools deploy --only functions`

To test the whole chain without publishing anything, create the document
`sites/zh-rehearsal/state/publish` in the Firebase console (any field will
do). A rehearsal run should appear under GitHub → Actions within a minute.
Then delete the document.

The timer is the safety net. It runs once a day, so if the function cannot
reach GitHub, the edit still goes out that day. GitHub's timer has proved unreliable for this
workflow, and GitHub itself says scheduled runs can be delayed, or dropped,
when it is busy, so it is not the main way in. The repository's owner can also
start a run by hand: GitHub → Actions → "Publish edits from the site editor" →
Run workflow, with "rehearse" left unticked. (The condition in step 6 of
"Connecting it" lets Google accept only runs started by the timer or by Run
workflow. The function starts runs the same way as that button, so the
condition needs no change.)

GitHub also pauses scheduled workflows in a public repository after 60 days
with no activity there. If that happens it emails the owner; turn it back on
from the same Actions page ("Enable workflow").

**When an approved change is refused.** Everything else is still published,
the run is marked failed, and the "apply" job's log says which change and why.
GitHub emails the repository's owner, if their GitHub settings ask for mail
about failed workflow runs. The editor cannot show a refusal (there the page
still reads as published), so whoever gets that mail has to pass it on. The
change is tried again the next time anything is published, and that run is
marked failed too, until the change is put right. The editor already catches
most reasons before a request is sent. Three can only come from the publish
step:

- *"a picture was added after this change was approved; approve the change
  again"*. The picture reached the database after the page's words were
  approved, so the approver cannot have seen it. This does not happen in
  ordinary use, so look at the picture first. Then make any small change to
  the page, send it for approval and have it approved again.
- *"... is one of the site's own files"*, or *"... is already the address of
  a story"* (or page). The web address is taken. Ask to remove the page in
  the editor, and create it again under another name.
- *"the copy kept when this page was removed can no longer be put back"*. The
  kept file no longer passes the checks. Open the page in the editor, put
  right what the message names, and send it for approval.

**Limits.** One run handles up to 5,000 published documents, and roughly a
thousand newly published ones at a time. Only owners' approvals could ever
reach either. The run then stops with a message: the first limit is `MAX_DOCS`
in `cms/pipeline/fetch.mjs`; for the second, the message says how the batch
can be applied by hand.

**Rehearsal.** To check it all works without publishing anything: GitHub →
Actions → "Publish edits from the site editor" → Run workflow, tick
"rehearse". All three jobs run on a made-up page and nothing is committed. No
page is read from the database, but the run does check that the scripts are
the reviewed ones, that the read-only account may ask what a real run asks,
and that the commit job accepts the made-up page.

**Changing the scripts.** `cms/pipeline/fetch.mjs` and
`cms/tests/rehearsal.mjs` run only while they match the SHA-256 values in the
workflow's "reviewed" step. After any change to either, even to a comment,
run `npm run cms:test`: it prints the line to put in the workflow. Put the
script and the workflow in the same push, or publishing stops until they
agree. The check protects only as long as nobody but the repository's owner
can change the workflow file itself (see "After the switch").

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

The free plan has limits instead: 50,000 database reads and 20,000 writes a
day, and 1 GiB stored. Past a daily limit the editor gets nothing more from
the database until the allowance starts again (around midnight, Pacific
time). The websites are not affected: they never read it. Firebase console →
Firestore Database → Usage shows the counts. Two things use them up:

- **Reads.** The editor is told of other people's changes as they happen, at
  one read for each document that changes. Only if that connection fails does
  it go back to reading the whole list again every minute, at one read each
  time for every document ever saved in the editor.
- **Storage.** Uploaded pictures stay in the database for good. The editor
  shrinks each to under 1 MB first, so 1 GiB holds more than a thousand.

## Tests

```
npm run cms:test
npm run cms:test:rules
```

The first needs git, bash and Python 3, and the `humrahekhair` folder beside
this one (it is only read). In it:

- every page, story and settings file of the site (93 today) goes through
  the validator and the editor and comes back unchanged, and well over a
  hundred hostile documents are refused;
- the publish step, the publish workflow's own packaging and commit checks,
  and the Humrahe Khair build run in throwaway folders;
- the real editor screens are driven through the two-person round on a
  stand-in browser;
- the last step of the editor's build, the hosting settings and the backup
  tool are checked on made-up files, and so is whether these notes still give
  the safe form of the commands.

It also says when the SHA-256 lines in the publish workflow need changing.

The second runs the database rules in Google's own emulator: 362 checks that
everything the editor does is allowed and every way round the safeguards we
know of is refused, then 49 checks that the publish step reads exactly what
was published and nothing private. It needs the Firebase command-line tool
(`npm install -g firebase-tools`) and Java 21 or newer, with `java` on the
PATH. Run it after any change to `cms/firebase/firestore.rules` or
`cms/pipeline/fetch.mjs`.

None of these tests runs the editor against the real database, in a real
browser, or on GitHub. The checks under "Bringing the live project up to
date" are there for that.

**After any later change to the database rules**, run the second command,
deploy the rules together with the editor, and then approve one real change
to a page. Google lets the rules look up 20 other records in one step, and
approving a publish uses all 20, counted the strictest way. Only the live
database shows how Google really counts; the emulator is more generous. The
count is written out at the top of `cms/firebase/firestore.rules`.

## Connecting it (one-off)

Best done in the Google account that should own it long term (see "Moving to
another Google account" below). Only that account can do steps 1 to 4.

1. **Create the project.** https://console.firebase.google.com → Add project.
   Stay on the free (Spark) plan.
2. **Authentication.** Google sign-in is switched on by two commands in step
   5: `configure.mjs --support-email <owner's address>` puts it (and the
   editor's return addresses, which Google requires) into `firebase.json`, and
   `firebase deploy --only auth` switches it on. New projects already have the
   "Identity Platform" upgrade that authenticator codes need; if an older
   project does not, upgrade it under Authentication → Settings (free at this
   size).
3. **Firestore Database** → Create database → production mode. In the Data
   tab create the first **two** owners by hand (after that, the editor's
   People screen takes over, and every change there needs two owners):
   collection `editors`, document ID = the Google address in lower case,
   fields `role` = `owner`, `name`, `sites` = array `zh`, `hek`. As soon as
   both can sign in, add a **third** owner through the People screen: with
   only two, neither can ever be removed (see "People").
4. **Hosting** → add a second site for the preview, named `<project>-preview`
   (for another name, add `--preview-site <its id>` to the `configure.mjs`
   line in step 5). **Project settings** → Your apps → add a Web app and note
   its `apiKey` and `appId`.
5. Connect this copy, switch on sign-in and authenticator codes, and deploy:
   ```
   gcloud auth application-default login
   node cms/scripts/two-step.mjs enable --project <project id>
   node cms/scripts/configure.mjs --project <project id> --api-key <apiKey> --app-id <appId> --support-email <owner's address>
   npm run cms:build
   npx firebase-tools login
   npx firebase-tools deploy --only auth
   npx firebase-tools deploy --only firestore:rules,hosting
   ```
   The editor is then at `https://<project id>.web.app`. On first sign-in each
   person links their authenticator app.

   `npm run cms:build` builds everything into `out-cms/` and then copies what
   each web address may serve into a folder of its own: `out-cms-editor/` and
   `out-cms-frame/`. Only those two are deployed, and the build stops if a
   file it expects is missing. It ends by saying how many pages each folder
   holds: one for the editor, three for the preview address (the page frame
   and the two Humrahe Khair pages). (`node cms/scripts/with-cms.mjs stage`
   repeats just that last step.) The lists of what each address serves are in
   `cms/scripts/with-cms.mjs`: a new file that the editor or the page frame
   has to load must be added there, or it will be missing after a deploy.

   The build takes the websites as they are in the two folders at that
   moment, so bring both up to date first (`git pull`). Pages kept in
   `content/.removed/` are included, so a removed page still opens with its
   real content. Without the `humrahekhair` folder beside this one, that site
   cannot be edited.

   `configure.mjs` can be run again at any time with only
   `--project <project id>`: it reuses what it wrote before (it reads
   `.env.local` and `firebase.json`, so keep those files), and an option given
   with it replaces that one value. Run it again, then build and deploy,
   whenever `configure.mjs` or `cms/shared/urls.mjs` changes. If the sites
   that may be framed (`IFRAME_HOSTS` in `urls.mjs`) ever change, change
   `FRAMED` in `configure.mjs` to match; `npm run cms:test` fails until they
   agree.

   **Always deploy the rules and both web addresses together, from one
   build**, as the last line does. The rules and the editor only work as a
   pair (an approval of a change to the people list, for one, is refused when
   they are not), and the editor will not open a Humrahe Khair page unless
   the copy at the preview address is the one its own build was made with.
   Anyone who has the editor open should reload it after a deploy.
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
   gcloud iam service-accounts add-iam-policy-binding site-publish@P.iam.gserviceaccount.com --project P --role roles/iam.workloadIdentityUser --member principal://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/subject/repo:R:ref:refs/heads/main
   gh variable set CMS_FIREBASE_PROJECT --repo R --body P
   gh variable set CMS_WIF_PROVIDER --repo R --body projects/N/locations/global/workloadIdentityPools/github/providers/site-publish
   gh variable set CMS_SERVICE_ACCOUNT --repo R --body site-publish@P.iam.gserviceaccount.com
   ```
   Then run the rehearsal described under "Publishing".

   The `--member` on the last `gcloud` line names one exact identity: a
   workflow of this repository running on `main`. It is deliberately not
   "anything that carries this repository's id". The provider's condition
   above narrows it further, to the publish workflow alone. Keep the `github`
   pool for this one provider. If another job ever needs to sign in to Google
   (a deployment to another host, say), give it a pool and an account of its
   own; never add a second provider to this pool, and never loosen this
   provider's condition to let another workflow in. Because the identity
   contains the repository's name, three things have to be changed when the
   repository is renamed or moved (see "Renaming or moving the repository").
7. **Further hardening**, all in the Google consoles:
   - **App Check** with reCAPTCHA Enterprise, then enforce it for Firestore.
     (Give the site key to `configure.mjs` with `--app-check <key>`, then
     build and deploy again.)
   - **Restrict the web API key by API, not by web address.** Google Cloud
     console → APIs & Services → Credentials → the browser key → API
     restrictions → Restrict key, and tick only the four the editor calls:
     Identity Toolkit API and Token Service API (signing in, and staying
     signed in), Cloud Firestore API (the database), and Firebase App Check
     API (once App Check is on). Leave "Application restrictions" on None.
     Do **not** choose "Websites" there: the editor deliberately tells the
     browser to send no referrer, so Google would see no web address and
     refuse the database and the hourly sign-in renewal, and the editor would
     stop working for everyone. After saving, wait five minutes, then sign in
     and open a page to check.
   - Turn on the audit log described above.
   - Authentication → Settings → Authorised domains: remove `localhost`, and
     make sure the preview's address is not on the list (nobody ever signs in
     there).

Lost phones, adding and removing people, and what to do when an account is
broken into are under "People".

## Bringing the live project up to date

Once, after the security review of 28 Nov 2026. Steps 1, 3 and 4 are for the
owner of the Google project, step 2 for the repository's owner, and step 5
needs two owners.

1. **Deploy.** Write the hosting settings again, build, and deploy the rules
   and both web addresses together:
   ```
   node cms/scripts/configure.mjs --project zahra-hasanaat-editor
   npm run cms:build
   npx firebase-tools deploy --only firestore:rules,hosting
   ```
   (The build refuses to start with a `firebase.json` from before the review,
   which would publish the whole build again, so the first line cannot be
   forgotten.) Then check in a browser:
   - At the editor's address and at the preview's, `/index.html` and
     `/contribute.html` answer "Page Not Found".
   - The editor opens and signs in. One "404" for `/site.js` in the browser's
     console is expected there.
   - Zahra Hasanaat pages open for editing with their pictures: the homepage
     with its film, a page with a YouTube video, and the Mazaar page with its
     film.
   - Both Humrahe Khair pages open for editing with their pictures, the main
     page with its film, and the picture chooser shows thumbnails.
   - The browser's console (F12) while those pages are open. The pages now
     run scripts from the preview address only. That is new, and it has not
     been tried on the live addresses. A blank page, or a line saying that
     one of the page's own scripts or styles was refused, means a value in
     `cms/scripts/configure.mjs` is wrong. One refused script is expected and
     intended: the contribution button's loader from
     contribute.zahrahasanaat.org.
2. **Rehearse publishing.** Once this version is on `main`, run the rehearsal
   described under "Publishing". It is the first time the new workflow runs
   on GitHub: the first time the read-only account is asked its new question,
   and the first time the packages are installed without their install
   programs. That account is already tied to the one exact identity of step
   6 of "Connecting it", so nothing else is left to do there. To see for
   yourself (this changes nothing; `P`, `N` and `RID` as in that step):
   ```
   gcloud iam service-accounts get-iam-policy site-publish@P.iam.gserviceaccount.com --project P
   ```
   It should list one member, the `principal://` one of step 6. If a member
   starting `principalSet://` is listed as well, it is the wider one from
   before the review; take it away:
   ```
   gcloud iam service-accounts remove-iam-policy-binding site-publish@P.iam.gserviceaccount.com --project P --role roles/iam.workloadIdentityUser --member principalSet://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/attribute.repository_id/RID
   ```
3. **Harden.** Do step 7 of "Connecting it" as it is now written. If the web
   API key was ever restricted to a web address, take that restriction off.
4. **Add a third owner**, and from then on follow "People".
5. **Watch the first of each kind of change.** No change has yet been
   approved by a second owner in the live project, and no test runs the
   editor against the real database. With two owners at two computers, do each of these once and
   follow it to the end:
   - **A publish with a new picture.** One owner changes a page, uploads a
     picture into it and sends it for approval. The request should appear in
     the other owner's list without reloading, with the picture shown in the
     bar above the page. They approve it. Then look for the request and the
     approval in the activity log, the next "Publish edits from the site
     editor" run with all three jobs green, its commit (that page, the
     picture and `content/.cms-manifest.json`, nothing else), and the page on
     the website.
   - **A send-back.** Send another change and have the other owner send it
     back. It should be a draft again, with nothing lost.
   - **A removal and a put-back** of a page that does not matter. It should
     leave the website and come back exactly as it was.
   - **A change to the people list.** Adding the third owner is one. The
     activity log should get its "Approved a change of access" line.

   If the database refuses one of these, note exactly what the editor said.
   For whoever maintains the code, the first things to suspect are:
   - *An approval to publish answered with "Missing or insufficient
     permissions".* Google's limit on how much the rules may look up in one
     step (see the end of "Tests").
   - *A people approval answered with "The request has changed or gone" when
     it has not.* The name of its log line, which is built from the moment
     the request was made.
   - *A refused upload.* The fingerprint check in the picture rule, which has
     only been tried in the emulator.

When all five are done, take this section and point 1 of "What is still
open" out of these notes.

## People

The commands in this section are run by the owner of the Google project, on
a computer where `gcloud auth application-default login` has been done.

**Keep at least three owners.** Every change to the people list takes two
owners: one asks, a different one approves. To remove someone, or change
their access, neither of the two can be the person concerned. So with only
two owners, neither can ever be removed. And if one of the two leaves, loses
their Google account or has it broken into, the other can no longer add or
remove anyone: the list is frozen, with the lost account still on it. With
three, any two can remove the third. So as soon as the first two owners can
sign in, one asks to add a third in the People screen and the other
approves. Never let it drop below three.

**Add a person only when they are ready to sign in.** The first person to
sign in with a listed Google account is the one who links an authenticator
app to it. Until the real person has done that, the second step protects
nothing: whoever gets into that Google account first can link an app of their
own. A stronger lock is designed but not built: the database would accept
only the app each person has confirmed. Until it exists, these steps are the
only protection:

- Ask to add someone only when they can sign in and set up their
  authenticator the same day, and tell them the moment it is approved.
- Afterwards run `node cms/scripts/two-step.mjs status --project <id>`. It
  lists everyone who has signed in and whether their app is set up. Then
  confirm with the person, by phone, that it was they who set it up.
- Treat anyone on the People list who is not shown there as "set up" (added
  but never signed in, or signed in without finishing) as a risk. Chase
  them, or ask to remove them until they are ready.
- Ask people not to keep their authenticator in the same Google account they
  sign in with (the Google Authenticator app's cloud backup does that): one
  stolen account would then hold both steps.
- After a move to a new project (see "Moving to another Google account")
  everyone is in this position at once. Have everyone sign in and set up on
  the same day, and confirm each of them by phone.

**Lost phone.** `node cms/scripts/two-step.mjs reset --project <id> --email <address>`
removes the person's authenticator link and signs them out everywhere.
Confirm by phone that it is really them before running it. A reset reopens
the gap described above, so have them sign in and set up again straight
away, while you are still talking, and check `status` afterwards. If someone
says they are being asked for a code they never set up, do not reset:
somebody else may have linked an app to their account. Treat it as a
break-in, below.

**An account is broken into, or someone has to be removed at once.** If the
People screen can do it (one owner asks, a second approves), use it: removal
takes effect the moment it is approved. If it cannot, because there are only
two owners or the owners needed cannot be reached, the owner of the Google
project does it in the Firebase console:

1. Firestore Database → Data → `editors` → delete the document named after
   the person's address. They are locked out from their very next request:
   every rule checks that list.
2. In `peopleRequests`, delete any request about them or made by them. In
   the editor, send back anything they had asked to publish that is still
   waiting. (Such requests cannot be approved while the person is off the
   list, but they would count again if the same address were ever added
   back.)
3. Authentication → Users → find the address → Disable account, so they
   cannot sign in at all.
4. Do not run `two-step.mjs reset` for them. It removes the authenticator
   link, which is exactly what someone holding their Google account wants.
5. Tell the other owners what was done and when. The console writes nothing
   in the editor's activity log (Google's audit log does record it, if it
   was turned on as described under "Where a change came from").
6. If that leaves fewer than three owners, add one by hand as in step 3 of
   "Connecting it", and bring the list back to three.

## Signing in with an organisation's accounts

Besides Google, people can sign in with the accounts of one organisation,
through that organisation's own sign-in (SAML). Its admin decides who can
sign in that way at all; the People list still decides who gets into the
editor and what they may do. The database accepts such a sign-in only from a
provider connected to this project (`saml.<name>`), which only the owner of
the Google project can do, and the authenticator code is still required.

1. **The organisation's admin** adds a custom SAML app (Google Workspace:
   Admin console, Apps, Web and mobile apps, Add app). The values to enter
   are printed by step 2 without `--apply`. Roles and groups are not needed:
   permissions are set in the editor. The app is turned on only for the
   people who will edit, with 2-Step Verification enforced for them. They
   send back the app's metadata file.
2. **The owner of the Google project** connects it (bash, one line, token in
   front as always):
   ```
   CMS_ACCESS_TOKEN=$(gcloud auth print-access-token) node cms/scripts/saml.mjs --project <id> --metadata <file> --provider saml.fd --name "<organisation>" --apply
   ```
3. Then shows the button and deploys:
   ```
   node cms/scripts/configure.mjs --project <id> --saml-provider saml.fd --saml-label "<organisation>"
   npm run cms:build
   npx firebase-tools deploy --only hosting
   ```
4. Each person's address on that domain is added in "People" like any other.

The sign-in returns to the editor's own address (the ACS URL is
`https://<editor address>/__/auth/handler`), so after a move to another
project or address the organisation's admin changes that one value, and step
2 is run again for the new project.

Not yet confirmed: whether the authenticator code can be set up after this
kind of sign-in. If the first person to try it cannot, the editor's code is
not available for it, and the rules would have to rely on the organisation's
own 2-Step Verification instead.

## Moving the websites to another host

Nothing in the code is tied to GitHub Pages. The build produces plain files;
where they go is one setting (repository variables, used by
`.github/workflows/pages.yml`):

| Variable | Meaning |
|---|---|
| `DEPLOY_TARGET` | not set / `github-pages` = GitHub Pages; `none` = build only, and download the finished site ("site") from the run to upload anywhere |
| `SITE_BASE_PATH` | not set = `/zahrahasanaatconsolidation`; `/` once the site has its own domain |
| `SITE_INDEXABLE` | `1` lets search engines list the site |

To add a host, copy the `deploy-github-pages` job and replace every step
after "Fetch the built site" with that host's upload. (If that upload has to sign in to Google from
GitHub, give it a pool and an account of its own: see step 6.) Then tell the
editor the website's new address, and build and deploy the editor again as in
step 5:
```
node cms/scripts/configure.mjs --project <project id> --public-site <new address>
```
Its picture previews then load from the new address, which is also the only
other place the editor and the page frame are allowed to load pictures from.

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
   activity log and the people list carry over exactly. Two things do not. A
   request to add or remove someone that was still waiting has to be asked
   again. And authenticator links belong to the old project, so everyone sets
   theirs up once more: do that on one day and confirm each person by phone
   (see "People"). The publish step notices the new database and applies
   everything published there once.

**Decided for the organisation's own project (29 Nov 2026).**
- **No People screen in the editor.** People are added and removed only at
  the root, by the project's admin account, with a script still to be
  written. Until the move, the People screen stays: one owner asks, a
  different owner approves.
- **The admin account needs two people to open.** It uses Google's Advanced
  Protection and a physical security key. One person keeps the password and
  the other keeps the key and its spare. Its "Skip password when possible"
  setting stays off, so the key alone cannot sign in. It is used for nothing
  else.
- **The admin account may publish on its own**, after a fresh sign-in, since
  opening it already takes two people. Everyone else needs a second owner.
- **Nobody keeps standing admin rights.** Admin rights are granted for a few
  hours at a time, and a second person approves each grant.
- **Every owner is told of any change made outside the editor.**

`export-data.mjs` is also the backup tool. Keep its output private: it holds
email addresses, unpublished drafts and the activity log. It refuses to write
inside either project folder, or any other git repository, because one
"commit everything" there would publish the file. Save it outside both
folders, as in the example above, or better on a private drive.

## Renaming or moving the repository

The read-only identity from step 6 names the repository, so after a rename,
or a move to another GitHub account or organisation, every publish run fails
at "Sign in to Google" until three things are changed. Nothing is exposed
meanwhile; approved edits simply wait. With `R` = the new `owner/name`,
`OLD` = the old one, and `OID` = the new owner's numeric id
(`gh api repos/R --jq '.owner.id'`; the repository's own id, `RID`, stays the
same):

1. The provider's condition:
   ```
   gcloud iam workload-identity-pools providers update-oidc site-publish --project P --location global --workload-identity-pool github --attribute-condition "assertion.repository_id == 'RID' && assertion.repository_owner_id == 'OID' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'R/.github/workflows/cms-publish.yml@refs/heads/main' && assertion.event_name in ['schedule', 'workflow_dispatch']"
   ```
2. The binding: add the new identity, then remove the old one.
   ```
   gcloud iam service-accounts add-iam-policy-binding site-publish@P.iam.gserviceaccount.com --project P --role roles/iam.workloadIdentityUser --member principal://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/subject/repo:R:ref:refs/heads/main
   gcloud iam service-accounts remove-iam-policy-binding site-publish@P.iam.gserviceaccount.com --project P --role roles/iam.workloadIdentityUser --member principal://iam.googleapis.com/projects/N/locations/global/workloadIdentityPools/github/subject/repo:OLD:ref:refs/heads/main
   ```
3. The three repository variables (`CMS_FIREBASE_PROJECT`,
   `CMS_WIF_PROVIDER`, `CMS_SERVICE_ACCOUNT`). Their values do not change,
   but they belong to the repository: check they are still there
   (`gh variable list --repo R`) and set them again as in step 6 if not.

Then run the rehearsal described under "Publishing". If the website's own
address changed with the move (a GitHub Pages address contains the
repository's name), also give the editor the new address as described under
"Moving the websites to another host".

## Humrahe Khair

Its HTML files are never changed by the editor. Changes are stored as a list
beside the pages (`cms-content/`), pictures published from the editor go to
`images/cms/`, and `node cms/hek/bake.mjs <humrahekhair folder> <output
folder>` builds a complete copy of the site with the changes applied, ready
to upload. The editor knows two pages, `index.html` and `atlas.html`. A third
would have to be added in four places: `HEK_PAGES` in `cms/hek/core.mjs`, the
database rules, `cms/pipeline/fetch.mjs` and `cms/pipeline/publish.ts`.

**The editor's copy of the pages** is made when the editor is built. It runs
no other site's code: the analytics tags and the contribution pop-up are
taken out, and the page's own code is moved into files beside it. While a
change waits for approval the page shows the stored request, with each
changed piece outlined in blue, and "What would change" names the piece each
change belongs to. A request cannot be approved if any part of it cannot be
shown on the page.

**After a page is edited by hand.** Every set of changes records which copy
of the page it was made on, and is only ever applied to that exact copy. So
after a hand edit, `bake.mjs` builds that page exactly as it is written,
without the editor's changes, and ends with an error line for it. To get the
changes back: build and deploy the editor again, so that it has the page as
it is now; open the page in the editor; check that each change still sits
where it should; send it for approval and have it approved. Nothing has to be
typed again, and a change that no longer fits is listed beside the page and
can be taken out. A request made on the earlier copy cannot be approved: send
it back first.

Its site is uploaded by hand, so its publishing is too, by the owner of the
Google project (bash; the folders sit side by side). Three commands; the
first is one long line:
```
CMS_FIREBASE_PROJECT=zahra-hasanaat-editor CMS_QUOTA_PROJECT=zahra-hasanaat-editor CMS_ACCESS_TOKEN=$(gcloud auth print-access-token) node cms/pipeline/fetch.mjs --site hek --root ../humrahekhair --out ../hek-published.json
npx tsx cms/pipeline/publish.ts --site hek --root ../humrahekhair --from ../hek-published.json
node cms/hek/bake.mjs ../humrahekhair ../humrahekhair-upload
```
(When `fetch.mjs` says nothing has been published, there is nothing to do.)
Then zip `../humrahekhair-upload` for upload, and commit `cms-content/` and
`images/cms/` in the humrahekhair repository (`git add cms-content
images/cms`; the last command prints this reminder). The first is the record
of what was applied. Without the second, a fresh copy of that repository
could not build the pages that use those pictures.

About the last command:

- It empties the output folder first. So it refuses, and deletes nothing, if
  that folder is the Humrahe Khair folder, inside it or around it, a home
  folder or a whole drive, a folder with a Git repository in it, or a folder
  that is not empty and is not an earlier build.
- It copies website files only: pages, styles, scripts, pictures, fonts,
  sound, video and PDFs. Nothing whose name starts with a dot, no
  `cms-content/`, no `node_modules/`. Any other file it leaves out is named at
  the end; if the site needs one, add its kind to `SITE_FILE` in
  `cms/hek/bake.mjs`.
- An error line for a page means that page was built exactly as it is in the
  source. The line says why and what to do.

Type the first command exactly like that, with the settings in front of
`node` on the same line. The Google token then exists for that one command
only, and that command, `fetch.mjs`, uses nothing but Node's own modules.
Never `export` the token: it would then stay in the terminal and be handed to
everything run there afterwards, starting with the two commands below it,
which run installed packages and have no use for it.

What this does not protect against: those two commands still run on a
computer where `gcloud` is signed in as the owner of the Google project. A
tampered package running there does not need to be handed a token. It can
ask `gcloud` for one itself, or read the sign-in that `gcloud` keeps on the
disk. The same goes for anything else run on that computer: `npm run
cms:build`, `npm run cms:test`, the admin scripts in `cms/scripts/`. So the
promise that no installed package runs where the database can be reached
holds for the GitHub workflow and not here. To have it for Humrahe Khair as
well, either run the second and third commands where no Google sign-in
exists (another Windows user, or a container: they need no Google access,
only the file the first command wrote), or publish Humrahe Khair from a
workflow in its own private repository, with the same three jobs as
`cms-publish.yml`.

## After the switch

- **Edit content in the editor, not in the files.** The publish step writes
  the files in `content/` and would overwrite hand edits to a document the
  next time that document is published. If a file there is edited by hand all
  the same, run `npx tsx cms/tests/content.test.mjs` before pushing. It names
  any file the editor and the publish step could not handle. The publish
  workflow runs the same test, so such a file would stop all publishing until
  it is put right.
- **A new hand-written page in `public/`** (like `gate.html`) needs its name
  added to `RESERVED_SLUGS` in `cms/shared/schema.mjs`, so that no page can
  be given its address. The same test fails until that is done.
- **Tina can then go:** the Tina Cloud app's access to this repository, and
  the repository secrets that `.github/workflows/pages.yml` reads for it
  (`TINA_CLIENT_ID`, `TINA_TOKEN`, `TINA_SEARCH_TOKEN`). Without them the
  site is built without the Tina editor at `/admin`. Keep `tina/templates.ts`
  and the `@tinacms/mdx` package: the website, the editor and the publish
  step all read the page format from them. (`tina/templates.ts` takes one
  type from the `tinacms` package; replace that import before removing the
  package.)
- **Until the Tina Cloud app is removed**, whoever controls it can push to
  this repository: change the website without the editor, or change the
  scripts the publish workflow runs. The SHA-256 check stops a changed script
  from running with the database access. Nothing stops a change to the
  website itself. Removing the app is the repository owner's decision: GitHub
  → Settings → Applications → Installed GitHub Apps → Configure. The same
  page lists the app's permissions. Make sure "Workflows" is not among them:
  with it, an app could change the workflow file and the check inside it.
