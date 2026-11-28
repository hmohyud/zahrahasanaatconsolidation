/**
 * Two-step sign-in, from the owner's side. Run on the owner's own computer,
 * signed in with:  gcloud auth application-default login
 *
 *   node cms/scripts/two-step.mjs enable --project <project id>
 *       Switches on authenticator-app codes for the project. Needed once,
 *       after "Upgrade to Identity Platform" in the Firebase console.
 *
 *   node cms/scripts/two-step.mjs status --project <project id>
 *       Lists everyone who has signed in and whether their authenticator app is set up.
 *
 *   node cms/scripts/two-step.mjs reset --project <project id> --email <address>
 *       For someone who has lost their phone: removes their authenticator
 *       link and signs them out everywhere. They set it up again on next sign-in.
 *       Confirm it is really them (a phone call) before running this.
 */
import { arg, openProject } from './lib/transfer.mjs';

const command = process.argv[2];
if (!['enable', 'status', 'reset'].includes(command)) {
  console.error('usage: node cms/scripts/two-step.mjs enable|status|reset --project <project id> [--email <address>]');
  process.exit(1);
}
const { auth } = await openProject(arg('project'));

if (command === 'enable') {
  await auth.projectConfigManager().updateProjectConfig({
    multiFactorConfig: { providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } }] },
  });
  console.log('Authenticator-app codes are switched on for this project.');
}

if (command === 'status') {
  let page;
  do {
    page = await auth.listUsers(1000, page && page.pageToken);
    for (const u of page.users) {
      const factors = (u.multiFactor && u.multiFactor.enrolledFactors) || [];
      console.log(`${(u.email || '(no email)').padEnd(40)} ${factors.length ? 'set up' : 'NOT set up'}   last sign-in: ${u.metadata.lastSignInTime || 'never'}`);
    }
  } while (page.pageToken);
}

if (command === 'reset') {
  const email = arg('email').trim().toLowerCase();
  if (!email) {
    console.error('Give the address with --email <address>');
    process.exit(1);
  }
  const user = await auth.getUserByEmail(email);
  await auth.updateUser(user.uid, { multiFactor: { enrolledFactors: null } });
  await auth.revokeRefreshTokens(user.uid);
  console.log(`${email}: authenticator link removed and all sessions signed out. They will set it up again on next sign-in.`);
}
