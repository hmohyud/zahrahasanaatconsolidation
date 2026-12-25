/**
 * Asks GitHub to run .github/workflows/cms-publish.yml, exactly as when it is
 * started by hand. If the repository is renamed or moved, change DISPATCH.
 */
const DISPATCH = 'https://api.github.com/repos/hmohyud/zahrahasanaatconsolidation/actions/workflows/cms-publish.yml/dispatches';

/**
 * Answers what to write in the log: { done } or { problem }. The token is never
 * in it. An error made with the token in hand can hold it (a token stored with
 * a line end inside is one), so its shape is checked before it is used, and no
 * error's own words are passed on.
 */
export async function startWorkflow(stored, rehearse) {
  const token = String(stored ?? '').trim(); // stored with a line end after it, it is still the token
  if (!/^[A-Za-z0-9_]{20,255}$/.test(token)) return { problem: 'What is stored as GITHUB_PUBLISH_TOKEN is not a GitHub token. Store it again (CMS-SETUP.md).' };
  let res;
  try {
    res = await fetch(DISPATCH, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'site-editor-publish',
      },
      body: JSON.stringify(rehearse ? { ref: 'main', inputs: { rehearse: 'true' } } : { ref: 'main' }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { problem: 'GitHub could not be reached, so the publish workflow was not started.' };
  }
  if (res.status !== 204) return { problem: `GitHub did not start the publish workflow (status ${res.status}).` };
  return { done: rehearse ? 'Asked GitHub for a rehearsal run.' : 'Asked GitHub to publish the change.' };
}
