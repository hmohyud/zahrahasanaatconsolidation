/**
 * What happens the moment someone publishes in the site editor, or the list of
 * the people who may is changed.
 *
 * Every publish (and every page taken off a website or put back) writes
 * sites/<site>/state/publish, the publish counter. Only publishing can write
 * it, and nothing can be published without it (cms/firebase/firestore.rules).
 * These have no web address: only the database can start them.
 *
 *   startPublish  asks GitHub to run the publish workflow (github.js), which
 *                 reads, checks and publishes what is new on the Zahra Hasanaat
 *                 site. (The Humrahe Khair site is published another way.) Its
 *                 GitHub token is kept in Google's Secret Manager as
 *                 GITHUB_PUBLISH_TOKEN: a fine-grained token for this one
 *                 repository with only "Actions: read and write", so it can
 *                 start a workflow but cannot change any file. If GitHub cannot
 *                 be reached, the change waits for the workflow's daily run or
 *                 for Run workflow on GitHub.
 *   tellPeople    writes the email that tells everyone on the list who changed
 *                 what, on both sites (mail.js). It has nothing to do with the
 *                 first, so neither can stop the other; and if it fails, Google
 *                 runs it again, for up to a day.
 *   tellOfAccess  writes the email about a change to the People list
 *                 (editors/<address>), wherever that was made: also in the
 *                 Firebase console, which leaves no line in the editor's log.
 *   followEmail   sending the email is the job of an extension (CMS-SETUP.md,
 *                 "Email to everyone"). This passes on what became of it, for
 *                 the editor to show the owners, and asks for another try when
 *                 it could not be sent.
 *
 * To test the first (this trigger, the token, GitHub), create the document
 * sites/zh-rehearsal/state/publish by hand in the Firebase console (the editor
 * never writes it), then delete it. That starts a rehearsal run, which reads no
 * documents and commits nothing. No email is written for it.
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import { startWorkflow } from './github.js';
import { followDelivery, tellEveryone, tellOfAccess as writeOfAccess } from './mail.js';

const db = getFirestore(initializeApp());
const TOKEN = defineSecret('GITHUB_PUBLISH_TOKEN');
const REHEARSAL = 'zh-rehearsal';
const COUNTER = 'sites/{site}/state/publish';
const region = 'asia-south1'; // a database trigger runs in its database's region
const editorOf = (event) => `https://${event.project}.web.app`;

export const startPublish = onDocumentWritten({ document: COUNTER, region, secrets: [TOKEN], maxInstances: 1, timeoutSeconds: 30, retry: false }, async (event) => {
  const rehearse = event.params.site === REHEARSAL;
  if (!event.data?.after?.exists || !(rehearse || event.params.site === 'zh')) return;
  const { done, problem } = await startWorkflow(TOKEN.value(), rehearse);
  if (done) logger.info(done);
  else logger.error(problem);
});

// Nobody's address is ever put in the log by the three below.
export const tellPeople = onDocumentWritten({ document: COUNTER, region, maxInstances: 1, timeoutSeconds: 60, retry: true }, async (event) => {
  if (!event.data?.after?.exists) return;
  const id = await tellEveryone(db, { site: event.params.site, change: event.data.after.data(), editor: editorOf(event) });
  logger.info(id ? `Wrote the email about this change (mail/${id}).` : 'There was no email to write for this change.');
});

export const tellOfAccess = onDocumentWritten({ document: 'editors/{person}', region, maxInstances: 1, timeoutSeconds: 60, retry: true }, async (event) => {
  const [was, is] = [event.data?.before, event.data?.after].map((entry) => (entry?.exists ? entry.data() : undefined));
  const id = await writeOfAccess(db, { person: event.params.person, was, is, at: Date.parse(event.time), id: event.id, editor: editorOf(event) });
  logger.info(id ? `Wrote the email about a change to the People list (mail/${id}).` : 'Nobody may do more or less than before, so there is no email to write.');
});

export const followEmail = onDocumentWritten({ document: 'mail/{id}', region, maxInstances: 1, timeoutSeconds: 300, retry: true }, async (event) => {
  if (!event.data?.after?.exists) return;
  const state = await followDelivery(db, event.params.id);
  if (state === 'failed') logger.error(`The email mail/${event.params.id} could not be sent. The reason is beside it in the database, under "delivery".`);
});
