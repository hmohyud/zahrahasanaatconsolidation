/**
 * When people changed the site's content in the repository itself. The editor's
 * database knows nothing of such a change, and may still hold what was
 * published before it: then the file in the repository is the newer one. The
 * publish step (publish.ts) leaves it as it is, and the editor opens the page
 * from it (cms/scripts/export-content.ts).
 */
import { spawnSync } from 'child_process';

const COMMIT_MESSAGE = 'Publish edits from the site editor'; // the workflow's own commits (.github/workflows/cms-publish.yml)

/**
 * When someone last changed each file in a folder, or last added it (with
 * only: 'added'), in milliseconds since 1970. What only the publish step ever
 * changed is not there. Removing a file changes it. A branch counts from when
 * it was merged: that is when its changes reached the website.
 */
export function changedByHand(root: string, folder: string, only?: 'added'): Map<string, number> {
  /** What git answers; '' where there is no repository. */
  const git = (...args: string[]) => {
    const { status, stdout } = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 100_000_000 });
    return status === 0 ? String(stdout) : '';
  };
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('this copy of the repository lacks its history, without which every page seems to have been changed by the newest commit (the workflow gets it with "fetch-depth: 0")');
  }
  const found = new Map<string, number>();
  let at = 0;
  // newest first: each commit's time, and the files it changed
  for (const line of git('log', '--first-parent', '--format=@%ct', '--name-only', '--no-renames', '--relative', '--invert-grep', `--grep=^${COMMIT_MESSAGE}$`, ...(only ? ['--diff-filter=A'] : []), '--', folder).split(/\r?\n/)) {
    if (line.startsWith('@')) at = Number(line.slice(1)) * 1000;
    else if (line && !found.has(line)) found.set(line, at);
  }
  return found;
}
