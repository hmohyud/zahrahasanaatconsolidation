# Site editor: how it works and how to connect it

The editor in `cms/` edits both websites: Zahra Hasanaat (this project) and
Humrahe Khair (the `humrahekhair` folder next to it). `/admin` on the website
leads to it.

**Status (25 Dec 2026).** The editor is at
https://zahra-hasanaat-editor.web.app, on the Firebase project
`zahra-hasanaat-editor` (Blaze plan, database in Mumbai; for now on the
developer's own Google account, see "Moving to another Google account").
Google sign-in and authenticator codes are on. Until now a second owner had
to approve every change. The group has decided to do without that: **one
person publishes, and everyone is told** (see "What keeps it safe"). What
is in this repository goes live in a fixed order, the emails first ("Bringing
the live project up to date"). Zahra Hasanaat is published by a
GitHub workflow that starts the moment someone publishes (see "Publishing");
Humrahe Khair changes are applied by hand for now (see "Humrahe Khair").

**Three kinds of owner.** In these notes an *owner* is a person on the
editor's People list who also decides, together with another owner, who else
is on it. (Publishing is open to everyone on the list.) *The owner of the Google
project* is whoever holds the Firebase project: only they can use the Google
consoles, deploy the editor and run the admin scripts in `cms/scripts/`. *The
repository's owner* is the GitHub account this repository belongs to. They
may be one person or three; each step says which one it needs.

## What is still open

Besides the deployment above:

1. **Publishing by one person is new, and nobody has done it on the live
   project yet.** The first publish, the first one with an old sign-in, and
   the first removal, put-back, picture upload and change to the people list
   each need watching from start to finish ("Bringing the live project up to
   date", step 8).
2. **No email goes out yet.** They are sent by an extension of Firebase's that
   still has to be installed ("Email to everyone"). Until then nobody is told
   of a change, so that comes first, before the rules that let one person
   publish. Firebase closes its extensions on 31 March 2027: this has to be
   looked at again before then.
3. **There must always be a third owner.** With only two, neither can be
   removed, and if one is lost the people list can never be changed again
   ("People").
4. **Nothing yet ties a person to the authenticator app they set up.** Whoever
   signs in first with a listed Google account links the app, and can then
   publish. Recording each person's confirmed app, so that the database
   accepts no other, is designed but not built. Until it is, "People" has to
   be followed to the letter.
5. **Humrahe Khair is published by hand**, on the computer of the owner of the
   Google project, where one of the safeguards below does not hold ("Humrahe
   Khair").
6. **What is not published yet is in one browser only.** If that browser is
   cleared or the computer breaks, it is lost, and it cannot be gone on with on
   another device. Safari does this by itself: it forgets what a website has
   stored when that site was not opened for seven days. Keeping it in the
   database, too, is possible, but it is for the group to decide.

## Try it now (no accounts needed)

```
npm run cms:dev
```

Open http://localhost:3100/cms and choose **Open the demo**. Everything works,
but it is saved in that browser only and nothing reaches a website.

- Pages and stories are edited on the page itself: click the title or any text
  and type. The small cogs open the looks of a section, a block or the page
  ("Styling a page", below).
- The demo has two pretend owners. **Switch person**, in the line above the
  page, changes which one you are, to see how one person's changes look to the
  other, or to ask for a change to the People list as one and approve it as
  the other.
- To rehearse the two-step sign-in screens, open
  http://localhost:3100/cms?twostep=1 once (any six digits are accepted there).
  To rehearse publishing when the last sign-in is too old, open
  http://localhost:3100/cms?oldsignin=1 and press Publish.
- The demo is offered only on a copy that is not connected to a Firebase
  project. Where `configure.mjs` has been run (there is a `.env.local` file),
  the same command opens the real editor's sign-in instead. To see the demo
  there, rename `.env.local` for the moment.

## How it is put together

```
 editor ──── Google sign-in + authenticator code ──▶ EDITOR (its own address)
                                                        │ "Publish" (signed in within
                                                        ▼           the last 12 hours)
                                          private database (Firebase) ──▶ an email to everyone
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
  accounts"), then a six-digit code from an authenticator app. The database
  refuses any session without both, and any that is older than 30 days. (The
  second step protects an account only once the person it belongs to has set
  it up: see "People".)
- **One person publishes, and everyone is told.** Anyone on the People list
  can publish their own change to a site they may edit. Nobody looks at it
  first. Four things stand in for the second pair of eyes, and the first three
  are enforced by the database:
  - *A recent sign-in.* Publishing takes a sign-in, both steps of it, from the
    last 12 hours. So a session that was left open, or stolen, cannot publish.
    When the sign-in is older, Publish asks for it again on the spot and then
    carries on, and so does any change to the People list. Everything else
    works for 30 days. (The numbers here and below are functions such as
    `publishHours()` in `cms/firebase/firestore.rules`. The editor's own
    copies in `cms/backend/types.ts` have to match them, and the tests check
    that they do.)
  - *Nothing goes out quietly.* A publish is refused unless its line in the
    activity log, its line in the page's history, a copy of what was
    published and one step of the publish counter are written with it, all in
    the name of the person signed in. That counter is what starts the publish
    step and the email.
  - *Not without end.* One person can publish 30 times within an hour on each
    website. So an account that was taken over cannot bury the others in
    changes. (An owner can still put a page back on the website after that.)
  - *An email to everyone* on the list, for every change: who, which page and
    when, what is new in it that could mislead a visitor (links to other
    websites, addresses, long numbers, pictures), and a way straight to the
    page. An answer to it goes to the owners. When none goes out, every owner
    sees a line about it in the editor. A change to the People list has an
    email too, wherever it was made (see "Email to everyone").

  What this cannot do is stop a wrong change beforehand. Someone who holds a
  person's Google account and authenticator, or sits at their computer within
  12 hours of a sign-in, can publish. The others then see it in their mail,
  and anyone who may edit that site can bring back what was there before
  ("Earlier versions").
- **No drafts are kept in the database.** What someone has not published stays
  on their own computer. Otherwise a session too old to publish could leave
  words behind for somebody else to publish in their own name. A draft that an
  earlier version of the editor left there never opens by itself (see "Working
  in the editor").
- **Two owners to change who has access.** One owner asks, a different owner
  approves, each with a sign-in from the last 12 hours, and nobody can ask
  for, decline or approve a change to their own access. A request stops
  counting once the person who made it is no longer an owner. This is why
  there should always be at least three owners (see "People").
- **Everything is recorded.** The database refuses any change to a page, and
  any approved change to the people list, unless its line in the activity log
  is written with it. No editor or owner can edit or erase a line, and for a
  change to the people list the database fixes the wording as well. Each line
  says who, when, and the device and time zone the browser reported. Every
  publish also leaves a line in the document's history (the older ones name
  two people: who asked and who approved), and every published version is
  kept and can be compared and brought back. (The editor also notes sign-ins,
  picture uploads, and who asked for or declined a change to the people list,
  but the database does not insist on those lines. A picture carries who
  added it, and when, in its own record.)
- **Content is data, never HTML.** Only the site's own building blocks can be
  stored. A link has to lead where it seems to, pictures and videos must be
  files of the site itself, and very little can be shown in a frame (see "What
  the editor will not accept").
- **Everything is checked twice.** The editor runs the publish step's own
  checks before anything is published. The publish step then checks
  everything once more, and no editor's account can get round it. Anything
  that fails is left out and the site keeps what it had. Each document is
  judged by itself, and there is a limit to its size and to the time that may
  take, so one that is damaged, or made to do harm, keeps neither the others
  nor the website waiting.
- **A picture is the one that was seen when the page was published.** An
  uploaded picture is stored under a fingerprint of its own contents, which
  the database works out for itself, and can never be changed or deleted from
  the editor. The editor will not publish a page while one of its pictures
  cannot be shown. The publish step refuses a page whose picture reached the
  database after the page was published, and rebuilds every picture from its
  pixels before saving it.
- **The preview runs at a separate address** from the editor, so nothing shown
  in it can reach the editor or its sign-in. While a page is edited there,
  scripts run only from that address itself, pictures and video load only
  from that address and the public website (plus the two single files on
  another site that `cms/shared/urls.mjs` still accepts), and only a short
  list of sites can be shown in a frame. So an address planted in a document
  is never fetched in front of the person looking at it, and no other site's
  code runs beside an unpublished change.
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
  on for that GitHub account and add no other collaborators or apps. The
  editor's emails say nothing of such a change, but GitHub can: in the
  repository, Settings → Email notifications → two addresses with different
  mail providers, the owner's and another owner's → Setup notifications. From
  then on every change to the repository is an email with the files in it. The
  editor's own is called "Publish edits from the site editor", follows an
  email about a change, and touches nothing but `content/` and
  `public/assets/uploads/`. If any other comes and nobody here made it, do
  what "The GitHub account is broken into" says. (Whoever holds the account
  can switch this off, so look twice a year that it is still on.)
- **So is the Google account that owns the project.** In Google's consoles,
  and with the admin scripts in `cms/scripts/`, it reads and changes the
  database directly, and the database's rules do not apply to it. Keep
  Google's own two-step sign-in on for that account, and turn on the audit
  log (see "Where a change came from"): it is the only record of what is done
  that way.

## Working in the editor

Every page is edited as it looks on the website: pages, stories, the homepage,
the menus and footer (all three menu levels), and the stories, search, site
index and "page not found" pages. Press any words and type. The cog beside a
thing opens everything else about it ("Styling a page"). It is the same with a
mouse, on a tablet and on a phone. The mouse resting on a button for a moment,
or a finger held on it, brings up what it does, and a "?" beside a few words
says more about them.

- **Getting around.** `/admin` on the website opens the editor
  (`public/admin/index.html` sends people to the editor's own address; if the
  editor moves, change that address too). It opens where you left off. The
  website's own menus and links lead from page to page, and the arrow in the
  bar and the browser's Back and Forward go through the pages you were on. The
  name of the page, in the bar, opens the list of all pages: what is not
  published yet, "Look of the site", "Menus and footer" and all the others,
  with a search, and with "+ Page" and "+ Story" for a new one.
- **A new page or story** needs a title and can begin with photos: "+ Photos"
  takes them from this computer, the sign beside it from the website. Its web
  address is made from the title. One that was made by mistake goes with
  "Throw this page away", at the end of the panel "This page".
- **The bar** holds everything. On a phone, what it has no room for is behind
  the "…" at its right end. "Hide the bar", the arrow at its right end, folds
  it into a thin strip to show more of the page; a press on the strip brings
  it back. The editor remembers which way it was left.
- **Undo and Redo** (also Ctrl+Z and Ctrl+Y, on the page too) go back and
  forth in steps: typing in one place is one step until a pause of a second
  and a half, the end of a sentence, or work somewhere else. They still work
  after a visit to another page.
- **The words beside the page's name** say how it stands: "On the website",
  "Online soon" (published a moment ago), "Saved here" (changed on this
  computer, and not published), "New page", "Off the website" or "No
  internet". The first two are a link to the page as visitors see it. On a
  phone or an upright tablet the link is "See it on the website", in the menu
  at the right end of the bar. "Online soon" becomes "On the website" after
  four minutes: the editor does not look at the website itself. When it
  matters, follow the link. A Humrahe Khair page says "Published" until that
  site is next published by hand.
- **Changes.** What you change is kept in this browser, on this computer,
  until you publish it: moving to another page, closing the tab, being signed
  out or losing the internet loses nothing, and nothing is asked first. To
  forget it, open "Earlier versions" (the clock in the bar) and choose "Throw
  away". Undo brings it back. Work in Safari, also on an iPhone or iPad, is
  best published within the week: Safari forgets it after seven days without
  a visit.
- **Publish** puts the open page on the website, in your name, within a few
  minutes (a Humrahe Khair page the next time that site is published by
  hand). Everyone on the People list gets an email about it. If other pages
  were changed, too, the button says how many there are, and opens them as a
  list: take the tick off those that should wait. A pale "No photo, no date"
  beside a story is only a hint, and leads to the place. What does have to be
  put right first is named over the page, and a press on it leads there. If
  you signed in more than 12 hours ago, you are asked to sign in again: with
  the same account and the authenticator code. Then publishing carries on. One
  person can publish 30 times within an hour.
- **Earlier versions** lists everything that was published of a page, by whom
  and when, beside the page itself. Choose one and the page is shown as it was
  then, with what was new in it marked. "Bring back" keeps it on the screen,
  and Publish puts it on the website. "As it was before" is the page as it
  stood before anyone changed it from here.
- **Other people's work shows up by itself**, normally as it happens. If
  someone publishes the page you have open and you have no changes on it, it
  is opened again with a note. If you have changes they are left alone, and a
  line says who changed the page. "Show theirs" puts yours aside, and Undo
  brings them back. "Keep mine" goes on with yours; theirs is replaced only
  when you publish. Whoever presses Publish without choosing is asked first.
  It is the same when a page's file was changed in this repository after you
  had started on it ("Show it" and "Keep this").
- **Drafts from before 25 Dec 2026.** The editor no longer saves drafts to the
  database. One that an earlier version left there, or a change that was still
  waiting for approval (which only the person who made it sees), never opens
  by itself. The page opens as the website has it, and a line says who left
  the draft and when, with "Open" and "Throw away". In the list of all pages
  such a page is marked "draft". Whoever publishes one does so in their own
  name, so check all of it first.
- **"Nobody was emailed about the last change."** Every owner sees this line
  until an email goes out again. "Email to everyone" says what to do.
- **Signing in for the first time** links an authenticator app to the account:
  scan the square with it, or, on the phone or tablet that has the app, press
  "Add it on this device". The last of the six digits sends the code.
- **Staying signed in.** The editor remembers you on this computer. Closing
  the tab or the browser does not sign you out, and neither does being away.
  Every 30 days it asks for Google and the authenticator code again. On a
  computer other people use, choose "Sign out" when you finish: it ends the
  sign-in in every window. If something is not published yet, it is listed
  first. It stays on that computer, and is there again when you sign in.
- **A page that will not open** shows why, with what still works: "Try
  again", "Earlier versions", and throwing away what was never published. So
  one bad draft cannot lock a page for everyone.
- **Taking a page off the website** is done at the cog in the bar ("This
  page"; on a phone it is behind the "…"): at the end of its panel stands
  "Take off the website", for pages and stories only. It works like
  publishing: at once, in your name, and everyone is told. The page is kept:
  "Taken off", at the end of the list of all pages, shows it, with "Put back"
  beside it.

## Styling a page

While it is edited, a page or story looks as it does to visitors. Whatever can
be styled has one small cog. With a mouse it shows when the pointer or the
cursor is on the thing; on a tablet or a phone it is always there. A press on a
photo, or on the gold of a section, opens the same panel without the cog.

- **Beside the page's title:** the photo or the pattern behind it, the drawing
  beside the first words, what is behind the first large letter on a phone, the
  mark over the headings, and the links that close the page. (Those links also
  have a cog of their own, where they stand.) A tick there keeps the page in English
  for visitors who have chosen another language. The cog in the bar, "This page",
  opens the same.
- **At a section,** which is a heading and what is under it up to the next one:
  its background, a photo behind it, gold, the mark over its heading, and how
  its text, topics and lists are set.
- **On a photo, gallery, card, video, row of buttons or other block:** what it
  shows, and its frame or style.
- **Beside the site's name, at the top:** the "Look of the site", which is the
  colours, gold, headings and spacing of the whole website.
- **On the button beside the menu:** what it says and where it leads. To
  take the button away, empty both.
- **On the globe beside the menu:** the languages that the website offers, and the
  words around them. Google translates whatever stands on a page, so a page that is new
  or has changed needs nothing here. The three lists at the end are only there for what
  Google gets wrong. "Names" says how each language writes a name, and goes before the
  others; a person with letters of honour (RA, TUS, AS) who is new to the website needs
  an entry there, or the letters may get lost. "Words that Google gets wrong" gives it
  clearer English to translate, which readers of the English page never see; without any,
  the words stay as they are. When such a sentence changes on its page, change it here as
  well (amounts and years may). "Corrections in the translation" puts right what it writes:
  copy the wrong words from the translated page. They count as whole words, and with a
  tick also with an ending. Of two entries for the same words the later one counts.
  Without a title there is no globe.
- **On the Share button under a story:** its words, the same for all stories.
  Without words there is no button.

The panel opens at the right of the page, or along the foot of a smaller
window. Its pictures show what each choice does in this very place; one that
would change nothing there is not offered. A press on one shows it on the page
at once.

- **Auto,** the first choice, leaves it to the website, which sets every page
  out by itself. Most sections need nothing else.
- **All,** beside a choice that has many, opens the whole list with a search.
  The gold is in two parts there: single pieces, which the words make room
  for, and patterns in the ground.
- **Up, down, copy and delete,** at the top of the panel, are for the section
  or block that is named there. The arrow before the name leads to the section
  that a block stands in, and to the page.
- **The round + between two sections** adds a section there: text, photo and
  text, points, large figures, steps, a quotation, a gallery, buttons or a
  video. The + among the tools for text puts these and a few more where the
  cursor is. "New section from here", the last of them, makes the text from
  the cursor on a section of its own.
- **Photos** are chosen in "Pictures". "Upload" adds some from this computer;
  the search finds those of the website by their caption, their description or
  the title of a page they are on. A press on a place that has no photo yet
  opens it at once.
- **What must be seen of a photo:** the ring on it is dragged there. It stays
  in sight where the photo is cropped, on a computer and on a phone.
- **A link** is the name of a page, chosen from the list below the box, or a
  web address, an email address or a phone number, as people write them.
- **The words that come with something new** only keep its place. The page
  cannot be published until all of them are written over.
- **A video from YouTube:** paste its address as YouTube gives it.
- **One press of Undo** takes back one choice, one move or one thing added.
- **"As on a phone",** in the bar, shows the page as on a phone. Everything can
  be changed there too. On a phone, "As on a computer" is behind the "…".
- **Without a mouse:** Esc goes from the text to its tools and back, Enter opens
  what is selected there, and the arrow keys go through the choices.

## What the editor will not accept

The publish step applies the same rules again. The editor names the one that
was broken in a few words, and explains it behind a "?" (the explanations are in
`cms/shared/why.mjs`).

- **Pictures and videos kept on other sites.** Whoever runs the other site
  could swap the file after a page is published. A picture must be uploaded in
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
- **A link that may not lead where it seems to.** The editor says in plain
  words which of these it is:
  - one that starts with `http://`, which can be changed on its way to the
    visitor (write `https://`);
  - a site's name with a letter of another alphabet in it, which can look
    exactly like one of ours, or a name that holds "zahrahasanaat" and does
    not end in `zahrahasanaat.org`;
  - anything with an `@` before the site's name, or a `//` inside the address
    of a page of this site;
  - an email link to more than one address, or one that fills in more than the
    subject and the text (`?subject=…&body=…`);
  - a program to download (`.exe`, `.apk`, `.dmg` and the like).

  In text that is pasted, such a link arrives as plain words. No rule can see
  where a shortened link (`bit.ly` and the like) ends up, or that a name is
  spelled a little differently from the one people expect. For that, the email
  about each change lists the links that are new in it.
- **A picture or video file whose name has a space, a bracket, a quote, a
  semicolon** or another unusual character. Rename the file.
- **Curly brackets `{ }` in page text.** They break the file format pages are
  stored in. Use round brackets.
- **A page far larger than any real one:** more than 6,000 characters in one
  paragraph, heading, list item, quote or table cell, or, on the whole page,
  more than 100,000 characters, 100 uploaded pictures, 1,000 of the signs `[`,
  `]` and `<`, or 2,000 line breaks inside its text. Working through a page
  like that could hold up publishing for everyone. (The numbers are `LIMITS`
  in `cms/shared/schema.mjs`. The longest page today has under 20,000
  characters.)
- **A web address that is already in use.** The editor takes it from the title
  of a new page, with a number where it is taken, so this only stops what did
  not come from the editor. A page's name cannot start with `story-`, a
  story's must, and neither can use a name the site keeps for itself or one
  that another page or story has. A name cannot be changed later.
- **A homepage or menu with a main part missing.** The homepage keeps its
  top, its highlight and the invitation at its end; the menus keep the site
  title, the main menu and the footer.
- **An email or web address typed as plain text that runs straight into other
  words or formatting.** Put a space either side of it, or make it a link.

Formatting is sometimes tidied when text is saved, because the website's files
can hold only some forms of it: a space at the edge of bold text moves outside
it, and two lists in a row become one, for example. The words never change.

## Publishing

`.github/workflows/cms-publish.yml` is started the moment someone publishes
("What starts it", below), and also runs on a timer as a safety net.
When nothing new has been published, a run reads one record and stops.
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
   versions it read. One run takes what it can finish: up to 15 documents and
   200 pictures, removals first and then the oldest. A document that is far
   too large, nested without end or full of pictures is not worked through at
   all; it is handed on as one to refuse.
2. **apply** checks every document again, cleans the pictures and writes the
   files (`cms/pipeline/publish.ts`). Each document is written, read back and
   drawn by itself, in at most a minute. One that takes longer, breaks the
   site's own code or would not read back as what was published is refused.
   Then the files just written are checked once more
   (`cms/tests/content.test.mjs`).
   This job installs packages, without running any package's own install
   program (`npm ci --ignore-scripts`), but it has no database access and
   cannot change the repository.
3. **commit** installs and runs no packages, and no script from the
   repository. It takes the changes into git's own record without writing
   them into its folder (`git apply --cached`). It accepts them only if every
   changed file is one the fetch job named, and the record of what has been
   applied (`content/.cms-manifest.json`) shows exactly the database, the
   publish count and the versions the fetch job read. Then it commits, starts
   the site deployment, and starts the next run if more is waiting.

A removed page is not deleted: its file is moved to `content/.removed/`.
Putting it back moves it back exactly as it was, after it has passed the
checks again. If an address of the old WordPress site leads to a page that is
taken off, visitors who use that address come to the homepage instead, and
the log of the site's build has a warning about it. (To send them elsewhere,
change `scripts/old-addresses.json`.)

**What starts it.** Publishing a page, taking one off the website and putting
one back each write `sites/<site>/state/publish`, and nothing else can. Two
functions in `cms/functions/` run when that document changes, and neither can
stop the other. Two more see to the rest of the emails:

- `startPublish` asks GitHub to start the workflow, the same way Run workflow
  does (for this site only). The workflow begins within seconds, and the
  change is live about six minutes later. It is the only one of the functions
  that is given the GitHub token.
- `tellPeople` writes the email to everyone, for both sites (see "Email to
  everyone"). If it fails, Google runs it again, for up to a day.
- `tellOfAccess` does the same when the People list is changed, in the editor
  or in Google's consoles.
- `followEmail` notes whether each email was really sent.

None of them has a web address. In the database they read the People list,
its lines in the activity log and, of the page that was changed, its history
and its last two versions. They write only to `mail` and to
`sites/<site>/state/notice`, from which the editor tells the owners when no
email went out. The GitHub token is kept in Google's Secret Manager as
`GITHUB_PUBLISH_TOKEN`, and is never written to a log. It is a fine-grained
token for this one repository with only "Actions: read and write", so it can
start workflows but cannot change a file.

In the live project the token is stored and `startPublish` is at work; the
other three are new. To set all of it up, for example in another Google
project:

1. Put the project on the pay-as-you-go (Blaze) plan: Firebase console → the
   project → Usage and billing → Modify plan. Functions this small, started a
   few times a day, stay inside the free allowance.
2. Create the token: GitHub → Settings → Developer settings → Fine-grained
   tokens → Generate new token. Repository access: only this repository.
   Permissions: Actions, read and write. Note when it expires; after that,
   publishing falls back to the timer until a new token is stored.
3. `npx firebase-tools functions:secrets:set GITHUB_PUBLISH_TOKEN`, and paste
   the token when asked.
4. `npx firebase-tools deploy --only functions` (the first time on a
   computer, run `npm ci --prefix cms/functions` before it). It says that some
   functions "will newly be retried in case of failure" and asks whether to
   proceed: yes. They are made for it: running twice, they still write one
   email.
5. In a project of a newer Google organisation, the account the functions run
   as starts with no rights to the database, and the log of `tellPeople` then
   says "PERMISSION_DENIED". Google Cloud console → IAM &
   Admin → IAM: give `<project number>-compute@developer.gserviceaccount.com`
   the role "Cloud Datastore User".

To test the chain to GitHub without publishing anything, create the document
`sites/zh-rehearsal/state/publish` in the Firebase console (any field will
do). A rehearsal run should appear under GitHub → Actions within a minute.
No email is written for it. Then delete the document.

The timer is the safety net. It runs once a day, so if `startPublish` cannot
reach GitHub, the edit still goes out that day. GitHub's timer has proved unreliable for this
workflow, and GitHub itself says scheduled runs can be delayed, or dropped,
when it is busy, so it is not the main way in. The repository's owner can also
start a run by hand: GitHub → Actions → "Publish edits from the site editor" →
Run workflow, with "rehearse" left unticked. (The condition in step 6 of
"Connecting it" lets Google accept only runs started by the timer or by Run
workflow. `startPublish` starts runs the same way as that button, so the
condition needs no change.)

GitHub also pauses scheduled workflows in a public repository after 60 days
with no activity there. If that happens it emails the owner; turn it back on
from the same Actions page ("Enable workflow").

**When a published change is refused.** Everything else is still published,
the run is marked failed, and the "apply" job's log says which change and why.
GitHub emails the repository's owner, if their GitHub settings ask for mail
about failed workflow runs. The editor cannot show a refusal (there the page
still reads as published), so whoever gets that mail has to pass it on. That
version is not tried again, so there is one such mail, and later runs are not
marked failed because of it; their log only names what is still refused. Put
the reason right, then make any small change to the page and publish it
again. (Or take the page's line out of `refused` in
`content/.cms-manifest.json` and push that: it is then tried again the next
time anything is published.) The editor already catches most reasons before
anything is published. These can only come from the publish step:

- *"a picture was added after this change was published; publish the change
  again"*. The picture reached the database after the page was published, so
  whoever published it cannot have seen it. This does not happen in ordinary
  use, so look at the picture first. Then make any small change to the page
  and publish it again.
- *"... is one of the site's own files"*, or *"... is already the address of
  a story"* (or page). The web address is taken. Remove the page in the
  editor, and create it again under another name.
- *"the copy kept when this page was removed can no longer be put back"*. The
  kept file no longer passes the checks. Open the page in the editor, put
  right what the message names, and publish it.
- *"reading and drawing it took longer than 60 seconds"*, *"drawn, it comes
  to 5 MB"*, or *"the code that reads and draws it broke off"*. Pages like
  this could keep the whole website from being built or put online. Those that
  people write do not do this (the largest is under 50 kB), so ask whoever
  published it first. If it was not them, their account has been broken into
  ("People").
- *"the website has no room for more pictures"*. See the next paragraph.

**The website is full.** GitHub Pages takes a website of up to 1 GB, so the
pictures uploaded in the editor may take up 300 MB together (`MAX_UPLOADS` in
`cms/pipeline/publish.ts`). That is room for a thousand or more. If it fills
up sooner, look in the activity log at who uploads them. To make room, delete
the pictures that no page shows any more. This lists them (bash, in this
folder):
```
for f in public/assets/uploads/cms/*; do grep -rqF "$(basename "$f")" content || echo "$f"; done
```
Pages that were taken off the website still count as showing theirs, because
they can be put back. A picture that is deleted here stays in the database,
and comes back by itself with a page that shows it.

**If nothing reaches the website any more.** No document can hold up the
others, so look for what failed: GitHub → Actions.

- *No run began within a minute of publishing.* Firebase console → Functions →
  `startPublish` → View logs. If GitHub answered with status 401, or what is
  stored "is not a GitHub token", make a new token (steps 2 and 3 above) and
  deploy the functions again. Until then, start the workflow by hand.
- *The "fetch" job failed.* At "Stop unless the scripts …": a script was
  changed without its line in the workflow (see "Changing the scripts"). If
  nobody here changed it, somebody else did. At "Sign in to Google": see
  "Renaming or moving the repository". Anywhere else the database did not
  answer, and the next run tries again.
- *The "apply" job failed, and its log names no refused page.* If GitHub ended
  it after its 45 minutes, the last line that begins with "Reading" names the
  page it was at. Open that page in the editor, bring back the last good
  version ("Earlier versions") and publish it. If it broke off sooner, the
  code itself is broken: undo the last change to it.
- *The "commit" job failed with "Refused: …".* It was handed something that is
  not what was read from the database, and wrote nothing. If it happens
  again, one of the installed packages may have been tampered with: stop
  publishing (next paragraph) and have it looked at.
- *All of them are green, and the website is still the old one.* Look at the
  last run of "Build and deploy the site". If it failed, the end of its log
  names the page it could not make. Undo that commit (below).

**To stop all publishing at once**, for example while someone's account is
being recovered: GitHub → Actions → "Publish edits from the site editor" →
the "…" menu → Disable workflow. Whatever is published in the editor then
waits. Only the newest version of a page ever goes out, so put right what is
wrong there, then use "Enable workflow" and Run workflow.

**To undo a publish on GitHub.** "Earlier versions" in the editor is the easy
way ("Bring back" beside the last good one, then Publish). If the editor
cannot be used, the repository's owner puts the page's file back as it was (in
PowerShell or Git Bash). The third line names the commits that changed the
page, the newest first; put the last good one into the fourth:
```
git switch main
git pull
git log --oneline -- content/pages/<name>.mdx
git restore --source=<the last good commit> --staged --worktree -- content/pages/<name>.mdx
git commit -m 'Back as it was'
git push
```
To put everything back at once, write `content ':!content/.cms-manifest.json'`
in place of the page's file, and take the last commit before the trouble. That
also takes back what others published since: they publish it once more. (Not
`git revert`: it stops halfway at any run but the newest.)

The website is then built as it was before, and stays so: the publish step
does not bring the change back. Look at the website itself to see that it has
arrived. In the editor's database the change is still there, though. So put
the page right in the editor as well: whoever next publishes that page would
otherwise publish the change with it.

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

## Email to everyone

Every change to a website (a page published, taken off or put back) becomes
one email to every address on the People list. The person who made the change
gets it too: that is how they would notice someone else publishing in their
name. It says who, which website and page, and when. Of a page that was
published it also lists what is new in it and could mislead a visitor: links
to other websites, other websites shown inside the page, email addresses,
addresses for payments, and how many long numbers (such as a phone or account
number) and pictures.

**It never says that all is well, because it cannot tell.** A wrong sentence
is not listed, and nobody but a reader sees what a picture says. So agree who
looks at the page after each email. Its one link opens that page in the
editor. An answer goes to the owners. Everything else in it is written so
that it cannot be clicked, and a page title with an address or a long number
in it is left out, because whoever publishes could write anything there.

**A change to the People list has an email of its own**: someone added, taken
off, or given other rights. It goes to everyone on the list and to the person
concerned, and says who asked and who approved. If it was done in Google's
consoles instead of the editor, it says that: then ring the owner of the
Google project, and if it was not them, do what "The project's Google account
is broken into" says.

The functions (see "What starts it") write the emails into the database, in
the collection `mail`, which nobody can read or write from the editor. An
extension of Firebase's, "Trigger Email from Firestore", then sends them. One
that cannot be sent is tried twice more within a few minutes. Until the
extension is installed the emails just stay there, and they are not sent
later. If an email cannot be written or sent, the change is made all the
same.

**When none went out**, every owner sees a line in the editor: "Nobody was
emailed about the last change", and why (behind its "?"). Look at the change
("See it"), tell the others yourself, and then:

- *"no email was written"*: Firebase console → Functions → `tellPeople` →
  View logs. If it is not listed there, it was never deployed ("What starts
  it").
- *"the email was not sent"*: the extension is not installed, or was switched
  off.
- *"the email could not be sent"*: the newest document in `mail` says why,
  under `delivery` → `error`. Mostly it is the app password: put a new one in
  the extension's settings ("SMTP password").

The line goes away as soon as an email has gone out, so publish a small change
to see that it works again. (There is no such line for an email about the
People list. After a change to it, ask one of the others whether it came.)

**To install it** (once, about ten minutes, by the owner of the Google
project). Do this, and see an email arrive, before the rules that let one
person publish are deployed:

1. **Choose the mailbox the emails come from.** Best is one made for this,
   such as `website@` the organisation's own domain. Do not use anyone's
   personal mailbox, or the account that owns the Google project.
   - *A mailbox in the organisation's Google Workspace, or a Gmail address:*
     sign in to it, turn on 2-Step Verification, and make an app password at
     https://myaccount.google.com/apppasswords. (If that page says it is not
     available, the organisation's admin has switched it off, or the account
     allows security keys only.) Changing the mailbox's normal password
     cancels the app password.
   - *Any other mail service:* ask for its SMTP server, port (465 or 587),
     user name and password.
2. Open
   https://console.firebase.google.com/project/_/extensions/install?ref=firebase/firestore-send-email
   and choose the project. (Or: https://extensions.dev/extensions → "Trigger
   Email from Firestore", the one by Firebase → Install.) Go through the
   screens and accept what it asks to switch on.
3. On "Configure extension" fill in these, and leave the rest as it is:

   | Field | Value |
   |---|---|
   | Firestore Instance ID | `(default)` |
   | Firestore Instance Location | Mumbai (asia-south1) |
   | Authentication Type | Username & Password |
   | SMTP connection URI | `smtps://website@example.org@smtp.gmail.com:465` with the mailbox's own address in place of `website@example.org`; for another service, its own user name, server and port |
   | SMTP password | the app password, or the mail service's password |
   | Email documents collection | `mail` |
   | Default FROM address | the mailbox's address |

4. **Install extension**, and wait three to five minutes.
5. **Try it.** Firestore Database → Data → `mail` → Add document, with a field
   `to` (your own address) and a field `message` of the type map, holding
   `subject` and `text`. Within a minute the email arrives, and the document
   gets a field `delivery` whose `state` is SUCCESS. If it says ERROR, the
   reason is beside it. Then delete the document. Once the functions are
   deployed too, publish a small change to see the real thing. Its link
   should open that page in the editor, and "Reply" should put the owners'
   addresses in the "To" line. Ask everyone on the list whether it reached
   them: a first email often lands in the spam folder, and has to be marked
   as "not spam" there once.

**The password goes into the "SMTP password" field and nowhere else.** Google
then keeps it in Secret Manager. Never put it in the connection URI, in a
message, or in a file of this repository, which is public.

**This has an end date.** Firebase closes its extensions on 31 March 2027. One
that is installed by then goes on sending, but its settings can no longer be
changed, not even the password. Google's replacement (a "function kit", moved
to with `npx firebase-tools ext:migrate`) was only out as a test version for
this extension on 25 Dec 2026. Look again in early March 2027, and move over
before the end of that month.

The emails already sent stay in `mail`. They can be deleted there at any time.

## Where a change came from (network addresses)

The activity log shows the device and time zone as the browser reported them.
The network (IP) address of every request is recorded by Google itself, where
no editor can touch it. Turn it on once: Google Cloud console → IAM & Admin →
Audit Logs → Cloud Firestore API → tick Data Read and Data Write. Entries then
appear in Logging → Logs Explorer with the signed-in address and caller IP.

## What it costs

Nothing, at this size. Firebase's free allowance covers sign-in, the database
and hosting the editor; GitHub runs the publish step free for a public
repository; authenticator-app codes are free (text-message codes are not, so
they are not used). The functions and the email extension need the
pay-as-you-go plan (Blaze), which has a card attached, but a few changes a day
stay far inside its free allowance too. A budget alert (Google Cloud console →
Billing → Budgets & alerts) says so if that ever changes. The one cost to
expect later is ordinary web hosting for the sites themselves when they leave
GitHub Pages.

The free allowance is 50,000 database reads and 20,000 writes a day, and
1 GiB stored; what goes beyond it is charged. (On the free plan, Spark,
nothing is charged: the editor then gets nothing more from the database until
the allowance starts again, around midnight, Pacific time.) The websites are
not affected: they never read it. Firebase console → Firestore Database →
Usage shows the counts. Two things use them up:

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
  the validator and the editor and comes back unchanged; well over a hundred
  hostile documents, and links that mislead, are refused; and every look the
  editor offers is drawn;
- the publish step, the publish workflow's own packaging and commit checks,
  and the Humrahe Khair build run in throwaway folders;
- the scripts that run before and after the site's build, and the site's own
  page code, work through the most awkward pages the editor accepts, with a
  limit on the time that may take;
- the real editor screens are driven on a stand-in browser: one person
  changes, publishes, removes and puts back, also with a sign-in that has
  become too old, and two owners change the people list;
- every page and story is drawn by its text editor exactly as by the website;
  each look is set and cleared, every section moved, copied and deleted, and
  every ready-made one added, refused as it is and accepted when it is written;
- the emails are checked for what they say, that they find a number or an
  address however it is written, and that nothing a person typed can be
  anything but plain text in them;
- the last step of the editor's build, the hosting settings and the backup
  tool are checked on made-up files, and so is whether these notes still give
  the safe form of the commands.

It also says when the SHA-256 lines in the publish workflow need changing.
All of it takes some minutes. Each file in `cms/tests/` can also be run by
itself; its first lines say how.

The second runs in Google's own database emulator:

- more than 700 checks of the database rules: everything the editor does is
  allowed, every way round the safeguards we know of is refused, and every
  change to a website or to the People list leaves exactly one email to
  everyone;
- the editor's own database code against those rules;
- that the publish step reads exactly what was published and nothing
  private, and that no document or number of documents can stop it.

It needs the Firebase command-line tool (`npm install -g firebase-tools`) and
Java 21 or newer, with `java` on the PATH. (Without `npm ci --prefix
cms/functions` it leaves out the checks of the functions themselves, and says
so.) Run it after any change to `cms/firebase/firestore.rules`,
`cms/backend/firebase.ts`, `cms/functions/` or `cms/pipeline/fetch.mjs`.

None of these tests runs the editor against the real database, in a real
browser, or on GitHub. The checks under "Bringing the live project up to
date" are there for that.

**After any later change to the database rules**, run the second command,
deploy the rules together with the editor, and then publish one real change
to a page. Google lets the rules look up 20 other records in one step, and
publishing can use all 20, counted the strictest way. Only the live database
shows how Google really counts; the emulator is more generous. The count is
written out at the top of `cms/firebase/firestore.rules`.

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
5. Connect this copy, and switch on sign-in and authenticator codes:
   ```
   gcloud auth application-default login
   node cms/scripts/two-step.mjs enable --project <project id>
   node cms/scripts/configure.mjs --project <project id> --api-key <apiKey> --app-id <appId> --support-email <owner's address>
   npm run cms:build
   npx firebase-tools login
   npx firebase-tools deploy --only auth
   ```
   **Then the emails, before anyone can publish:** they are how the others
   hear of a change. Install the extension that sends them, and go on only
   once a real email has arrived ("Email to everyone"). Then set up the
   functions that write them and start the publishing ("Publishing", "What
   starts it"; its step 1, the pay-as-you-go plan, comes before both).

   Then the rules and the editor:
   ```
   npx firebase-tools deploy --only firestore:rules,hosting
   ```
   The editor is now at `https://<project id>.web.app`. On first sign-in each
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
   moment, so bring both up to date first (`git pull`, on `main`: what the
   website itself is built from). Pages kept in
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
   pair (publishing, for one, is refused when they are not), and the editor
   will not open a Humrahe Khair page unless the copy at the preview address
   is the one its own build was made with. If `cms/functions/` has changed
   too, end that line with `firestore:rules,hosting,functions`. Anyone who
   has the editor open should reload it after a deploy.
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
     build and deploy again. Sign in once and publish something small before
     you enforce it.)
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

Once, after the security reviews of 28 Nov and 25 Dec 2026 and the change to
one person publishing. Keep to the order: once the new rules are live, one
person can publish alone, and the emails are how the others hear of it. Step
3 is for the repository's owner, the others are for the owner of the Google
project. Steps 2 and 4 and the last part of step 8 take two owners.

1. **Install the email extension, and see a real email arrive** ("Email to
   everyone", steps 1 to 5 there).
2. **Deploy the functions** (yes to its question about functions that are
   retried: see "What starts it", step 4):
   ```
   node cms/scripts/configure.mjs --project zahra-hasanaat-editor
   npm ci --prefix cms/functions
   npx firebase-tools deploy --only functions
   ```
   Then change something small in the editor as it is today: one person asks,
   another approves. Everyone on the People list should get the email about
   it within a few minutes. Go on only when that has happened.
3. **Put this version on `main`, and rehearse publishing.** Bring it there
   with a merge commit (see "After the switch"); this also puts the new
   website online. It comes before the new editor, because the publish step
   that was on `main` until now does not know the new looks: it would refuse
   a page that has one, with no more than a line in GitHub's log. Do this and
   steps 4 and 5 on the same day, and let nobody publish in between. The old
   editor still has the pages as they were, and would take their new looks
   away.

   When the website has been built, run the rehearsal described under
   "Publishing". It is the first time the new workflow runs on GitHub: the
   first time the read-only account is asked its new question, and the first
   time the packages are installed without their install programs.

   The first real run after it leaves a page as it is when it has changed in
   the repository since it was published in the editor. Its log names these
   pages. If something of the older version is still wanted on one, it is
   under "Earlier versions" in the editor.

   The read-only account is already tied to the one exact identity of step 6
   of "Connecting it", so nothing else is left to do there. To see for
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
4. **Make sure of everyone on the list, while two still have to agree.** Until
   a listed person has linked their authenticator app, whoever gets into that
   Google account can link their own, and from step 5 on publish with it.
   - Hold what this prints against the People screen, name by name:
     `node cms/scripts/two-step.mjs status --project zahra-hasanaat-editor`.
     Ring each person: was it they who set it up? Take off whoever is not
     "set up", and tell them why: they are added again on the day they are
     ready.
   - Add a third owner if there are only two ("People").
   - Turn on the audit log ("Where a change came from").
   - Set a budget alert, for example at $10 a month: Google Cloud console →
     Billing → Budgets & alerts. It sends an email; it stops nothing.
   - Keep a copy of everything:
     `node cms/scripts/export-data.mjs --project zahra-hasanaat-editor --out ../editor-backup.jsonl`
     and make a new one every month ("After the switch").
5. **Deploy the rules and both web addresses together**, from an up-to-date
   `main`. The old editor does not work with the new rules, nor the new
   editor with the old ones.
   ```
   npm run cms:build
   npx firebase-tools deploy --only firestore:rules,hosting
   ```
   Everyone who has the editor open then reloads it: a page from before still
   has "Send for approval", which the new rules refuse. What they changed is
   kept.
   (The build refuses to start with a `firebase.json` from before the review,
   which would publish the whole build again: the first line of step 2 writes
   a new one.) Then check in a browser:
   - At the editor's address and at the preview's, `/index.html` and
     `/contribute.html` answer "Page Not Found".
   - The editor opens and signs in. One "404" for `/site.js` in the browser's
     console is expected there.
   - Zahra Hasanaat pages open for editing with their pictures: the homepage
     with its film, a page with a YouTube video, and the Mazaar page with its
     film.
   - Both Humrahe Khair pages open for editing with their pictures, the main
     page with its film, and the picture chooser shows thumbnails.
   - The browser's console (F12) while signing in and while those pages are
     open. The pages now run scripts from the preview address only and take
     their lettering from the known font services only, and the editor takes
     no more scripts from Google than signing in and App Check need. That is
     new, and it has not been tried on the live addresses. A sign-in that does
     not finish, a blank page, other lettering than on the website, or a line
     saying that a script, style or font was refused means a value in
     `cms/scripts/configure.mjs` is wrong: `git log -p` on that file shows the
     one before. One refused script is expected and intended: the contribution
     button's loader from contribute.zahrahasanaat.org.
6. **Look for drafts from before.** They are at the top of the list of all
   pages, marked "draft". Open each of these pages and read the line about it.
   Publish what is still wanted, and throw away the rest, above all what
   nobody remembers writing.
   (A change that was waiting for approval is seen only by the person who
   made it, so everyone looks once.)
7. **Harden.** Do step 7 of "Connecting it" as it is now written. If the web
   API key was ever restricted to a web address, take that restriction off.
   For anyone who is added or leaves from now on, follow "People".
8. **Watch the first of each kind of change.** Nobody has published by
   themselves in the live project yet, and no test runs the editor against
   the real database. Do each of these once and follow it to the end:
   - **A publish with a new picture.** Change a page, upload a picture into
     it and press Publish. Then look for "Published" and the page's name in
     Activity (under your account, at the right end of the bar), the email to
     everyone, the next "Publish edits from the site editor" run with all three
     jobs green, its commit (that page, the picture and
     `content/.cms-manifest.json`, nothing else), and the page on the website:
     a press on "Online soon", beside its name, leads there.
   - **A publish with an old sign-in.** More than 12 hours after signing in,
     change something and press Publish. The editor should ask you to sign in
     again, take the authenticator code, and then publish without anything
     having to be typed again. If an organisation's own sign-in is connected,
     do this once with that too.
   - **A removal and a put-back** of a page that does not matter. It should
     leave the website and come back exactly as it was.
   - **A change to the people list**, with two owners at two computers.
     Activity should then say "Let … edit" (or "Made … an owner") with the
     name and who asked, and everyone gets an email that says the same.

   If the database refuses one of these, note exactly what the editor said.
   For whoever maintains the code, the first things to suspect are:
   - *A publish answered with "Not published", also after reloading and
     signing in again.* Google's limit on how much the rules may look up in one
     step (see the end of "Tests"). ("Missing or insufficient permissions"
     comes from an editor page from before the deploy: reload it.)
   - *No email.* "When none went out", under "Email to everyone".
   - *A people approval answered with "This request has changed" when it has
     not.* The name of its log line, which is built from the moment the
     request was made.
   - *A refused upload.* The fingerprint check in the picture rule, which has
     only been tried in the emulator.

When all of it is done, take this section and points 1 and 2 of "What is
still open" out of these notes.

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
own, and can then publish to the website without anyone else. A stronger lock
is designed but not built: the database would accept only the app each person
has confirmed. Until it exists, these steps are the only protection:

- Ask to add someone only when they can sign in and set up their
  authenticator the same day. An email tells them the moment it is approved;
  ask whether it reached them, or lies in their spam folder.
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
break-in, below. So is a phone that was stolen, not lost: take the person off
the list first, and add them again once they have a new phone and a new
password.

**An account is broken into, or someone has to be removed at once.** If the
People screen can do it (one owner asks, a second approves), use it: removal
takes effect the moment it is approved. If it cannot, because there are only
two owners or the owners needed cannot be reached, the owner of the Google
project does it in the Firebase console:

1. Firestore Database → Data → `editors` → delete the document named after
   the person's address. They are locked out from their very next request:
   every rule checks that list.
2. In `peopleRequests`, delete any request about them or made by them. (Such
   a request cannot be approved while the person is off the list, but it
   would count again if the same address were ever added back.)
3. Authentication → Users → find the address → Disable account, so they
   cannot sign in at all.
4. Do not run `two-step.mjs reset` for them. It removes the authenticator
   link, which is exactly what someone holding their Google account wants.
5. If something wrong is on its way to the website, stop all publishing for
   the moment ("Publishing", "To stop all publishing at once").
6. Look through the activity log for anything published in their name since
   the trouble began. Look at the menus and the footer too: they are on every
   page, and hold the links for giving and the contact details. For a page
   that should not say what it says: open it, "Earlier versions", "Bring
   back" beside the last good one, and Publish. "Put back on the website"
   returns a page that was taken off ("Working in the editor"). If
   publishing was stopped, use "Enable workflow" and Run workflow now. Then
   look at each page on the website itself.
7. Tell the other owners what was done and when. They get an email that
   someone was taken off the list, but the console writes nothing in the
   editor's activity log (Google's audit log does record it, if it was turned
   on as described under "Where a change came from").

**To let them back in**, once their own Google account is safe again: run
`two-step.mjs reset` for them now, enable the account again under
Authentication → Users, have two owners add them in the People screen, and
let them sign in and set up their authenticator while you are on the phone.

## When the GitHub or the Google account itself is broken into

These two stand above the editor and its rules. Whoever holds one of them can
change the websites without the editor, and most of the steps above.

**Do this now, while all is well.** Print the recovery codes of both accounts
(and of the one that holds the domain: README.md, "Going live on its own
domain") and give them to another owner in a sealed envelope. Without them a
lost phone, or a thief who was quicker, leaves nobody who can do what follows.

**The GitHub account is broken into.**

1. Sign in, with a recovery code if need be. Change the password, end every
   other session (Settings → Sessions), and make new recovery codes. Remove
   any address, passkey or phone that is not yours.
2. Take away every other way in. In the account's settings: SSH and GPG keys,
   Applications, and all personal access tokens (Developer settings). In the
   repository's: Collaborators, Deploy keys, Webhooks, and Actions → Runners.
   Nobody else and nothing else belongs there.
3. See what was changed since the last good commit, apart from the pages:
   ```
   git fetch
   git diff <the last good commit> origin/main -- . ':!content' ':!public/assets/uploads'
   ```
   Put back what nobody here did, and then the pages, as under "To undo a
   publish on GitHub".
4. Make a new publish token and deploy the functions ("What starts it", steps
   2 to 4). Look at the website itself, and see that the emails about changes
   to the repository are still switched on.

**The project's Google account is broken into.**

1. Stop all publishing at once ("Publishing"): the database's rules do not
   bind whoever holds this account.
2. Get it back, with a recovery code if need be. Change the password, sign out
   everywhere, and remove any phone, address, app password or connected app
   that is not yours.
3. Google Cloud console → IAM & Admin: under IAM remove whoever does not
   belong there; under Service Accounts none should have a key.
4. Renew the two secrets kept there: the publish token ("What starts it",
   steps 2 and 3), and the mailbox's app password ("Email to everyone").
5. Put back what runs there, from an up-to-date `main`:
   ```
   npx firebase-tools login --reauth
   npm run cms:build
   npx firebase-tools deploy --only firestore:rules,hosting,functions
   ```
   Under Functions there should be the four of "What starts it" and the email
   extension's, no other. Under Authentication → Sign-in method there should
   be Google and the organisation's own sign-in, no other.
6. Firestore Database → `editors`: ring everyone whose name is there, and
   delete who does not belong. Run `two-step.mjs status` and ask each of them
   whether the app is theirs.
7. Look through what was published, and start publishing again, as in step 6
   of "An account is broken into".
8. If that leaves fewer than three owners, add one by hand as in step 3 of
   "Connecting it", and bring the list back to three.

## Signing in with an organisation's accounts

Besides Google, people can sign in with the accounts of one organisation,
through that organisation's own sign-in (SAML). Its admin decides who can
sign in that way at all; the People list still decides who gets into the
editor and what they may do. The database accepts such a sign-in only from a
provider connected to this project (`saml.<name>`), which only the owner of
the Google project can do, and the authenticator code is still required. And
it believes the organisation only about addresses of its own domain, now
`fatemidawat.com`: otherwise its admin could sign in as anyone on the People
list. For another organisation, change the domain in `googleUser()` in
`cms/firebase/firestore.rules`, and deploy the rules with the editor. (People
who sign in with Google are not touched by this, whatever their address.)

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

**If the organisation's sign-in is down**, people whose address there is a
Google account choose "Sign in with Google" with that same address: the list of
people goes by the address, not by the button. Nobody else can sign in until it
works again, and that is right. Never loosen the rules for it.

Not yet confirmed: whether the authenticator code can be set up after this
kind of sign-in. If the first person to try it cannot, the editor's code is
not available for it, and the rules would have to rely on the organisation's
own 2-Step Verification instead. Also to be tried once: confirming that it's
you before publishing, which goes through the same sign-in window.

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
   then repeat steps 2 to 7 of "Connecting it" for the new project (step 6
   replaces the three repository variables, so publishing follows). Documents,
   history, the
   activity log and the people list carry over exactly. Two things do not. A
   request to add or remove someone that was still waiting has to be asked
   again. And authenticator links belong to the old project, so everyone sets
   theirs up once more: do that on one day and confirm each person by phone
   (see "People"). The emails in `mail` stay behind, so none is sent twice.
   The publish step notices the new database and applies everything published
   there once, except to a page that was changed in the repository since.

**Decided for the organisation's own project (29 Nov 2026, changed 25 Dec
2026).**
- **One person publishes.** No second owner approves a change to a website.
- **Everyone is emailed every change:** every address on the People list,
  within a minute or so of the change.
- **Publishing needs a sign-in from the last 12 hours**, with both steps. This
  is the same for everyone. It also covers what was recorded here before as a
  special case, that the admin account may publish on its own after a fresh
  sign-in.
- **The People list still takes two people.** Until the move that is the
  People screen: one owner asks, a different owner approves. In the
  organisation's project there is no People screen: people are added and
  removed only at the root, by the admin account, which takes two people to
  open, with a script still to be written.
- **The admin account needs two people to open.** It uses Google's Advanced
  Protection and a physical security key. One person keeps the password and
  the other keeps the key and its spare. Its "Skip password when possible"
  setting stays off, so the key alone cannot sign in. It is used for nothing
  else, and it is not the mailbox the emails come from.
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
meanwhile; published changes simply wait. With `R` = the new `owner/name`,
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

And one that keeps publishing from starting by itself: `DISPATCH` in
`cms/functions/github.js` holds the repository's name. Change it, make a token
for the repository under its new name, and deploy the functions ("What starts
it").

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
taken out, and the page's own code is moved into files beside it. Each
changed piece is outlined in blue. A page cannot be published while any of
its changes cannot be shown on it.

**After a page is edited by hand.** Every set of changes records which copy
of the page it was made on, and is only ever applied to that exact copy. So
after a hand edit, `bake.mjs` builds that page exactly as it is written,
without the editor's changes, and ends with an error line for it. To get the
changes back: build and deploy the editor again, so that it has the page as
it is now; open the page in the editor; check that each change still sits
where it should; and publish it. Nothing has to be typed again, and a change
that no longer fits is listed beside the page and can be taken out.

Its site is uploaded by hand, so its publishing is too, by the owner of the
Google project (bash; the folders sit side by side). The email about a change
is the sign to do it. Three commands; the first is one long line:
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

- **A copy every month.** `export-data.mjs` ("Moving to another Google
  account") writes everything the editor holds into one file. Keep the last
  three on a private drive that isn't the computer it was made on. The words
  and pictures of the website itself are safe without it: every published
  state is in the repository's history. After a break-in put the pages back
  from there first ("Publishing", "To undo a publish on GitHub"); the copy is
  for the list of people, the earlier versions and the activity log, and
  `import-data.mjs --merge` brings them back.
- **Edit content in the editor, not in the files.** If a file in `content/`
  is changed by hand all the same:
  - Run `npx tsx cms/tests/content.test.mjs` before pushing. It names any file
    that the site, the editor or the publish step could not handle.
  - The publish step leaves the file as it is there: it writes over it only
    with what was published in the editor after that commit. The same holds
    for a page that was deleted, or brought back, in the repository.
  - Bring work from a branch to `main` with a merge commit (`git merge
    --no-ff`, or "Create a merge commit" on GitHub). It then counts from that
    day. If `main` is only moved forward, it counts from the days the work was
    done, and anything published in the editor in between replaces it.
  - Build and deploy the editor again (step 5 of "Connecting it"). It knows
    only what was in the repository when it was last built. Until then it
    opens the page as it was before, and whoever publishes that page takes the
    change off the website again.
- **A new hand-written page in `public/`** (like `gate.html`) needs its name
  added to `RESERVED_SLUGS` in `cms/shared/schema.mjs`, so that no page can
  be given its address. The same test fails until that is done.
- **The page format** is described once, in `lib/blocks.mjs` (the blocks) and
  `lib/looks.mjs` (the looks they and the pages can be given). The website,
  the editor and the publish step all read it from there, with the package
  `@tinacms/mdx`, which turns a page's file into text and back.
- **GitHub apps with access to this repository** can push to it: change the
  website without the editor, or change the scripts the publish workflow runs.
  (The SHA-256 check stops a changed script from running with the database
  access; nothing stops a change to the website itself.) Leave none installed:
  GitHub → Settings → Applications → Installed GitHub Apps.
