/**
 * Starts the site's publish workflow on GitHub the moment an edit is approved.
 *
 * Every approval in the site editor writes sites/<site>/state/publish (the
 * publish count), and only an approval can write it (cms/firebase/firestore.rules).
 * When that document changes for the Zahra Hasanaat site, this asks GitHub to
 * run .github/workflows/cms-publish.yml, which reads, checks and publishes what
 * was approved, exactly as when it is started by hand.
 *
 * It reads nothing from the database and has no web address: only the database
 * can start it. The GitHub token is kept in Google's Secret Manager as
 * GITHUB_PUBLISH_TOKEN: a fine-grained token for this one repository with only
 * "Actions: read and write", so it can start a workflow but cannot change any
 * file. If GitHub cannot be reached, the edit waits for the workflow's daily run
 * or for Run workflow on GitHub.
 *
 * To test the whole chain (this trigger, the token, GitHub), create the document
 * sites/zh-rehearsal/state/publish by hand in the Firebase console (the editor
 * never writes it), then delete it. That starts a rehearsal run, which reads no
 * documents and commits nothing.
 *
 * If the repository is renamed or moved, change DISPATCH below as well.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';

const TOKEN = defineSecret('GITHUB_PUBLISH_TOKEN');
const DISPATCH = 'https://api.github.com/repos/hmohyud/zahrahasanaatconsolidation/actions/workflows/cms-publish.yml/dispatches';
const REHEARSAL = 'zh-rehearsal';

export const startPublish = onDocumentWritten(
  {
    document: 'sites/{site}/state/publish',
    region: 'asia-south1', // a database trigger runs in its database's region
    secrets: [TOKEN],
    maxInstances: 1,
    timeoutSeconds: 30,
    retry: false,
  },
  async (event) => {
    // the Humrahe Khair site is published another way
    const site = event.params.site;
    if ((site !== 'zh' && site !== REHEARSAL) || !event.data?.after?.exists) return;
    const rehearse = site === REHEARSAL;
    const res = await fetch(DISPATCH, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${TOKEN.value()}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'site-editor-publish',
      },
      body: JSON.stringify(rehearse ? { ref: 'main', inputs: { rehearse: 'true' } } : { ref: 'main' }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 204) logger.info(rehearse ? 'Asked GitHub for a rehearsal run.' : 'Asked GitHub to publish the approved edit.');
    else logger.error(`GitHub did not start the publish workflow (status ${res.status}).`, { reply: (await res.text()).slice(0, 300) });
  },
);
