/**
 * When people changed the site's content in the repository itself. The editor's
 * database knows nothing of such a change, and may still hold what was
 * published before it: then the file in the repository is the newer one. The
 * publish step (publish.ts) leaves it as it is, and the editor opens the page
 * from it (cms/scripts/export-content.ts).
 */
import { spawnSync } from 'child_process';

const COMMIT_MESSAGE = 'Publish edits from the site editor'; // the workflow's own commits (.github/workflows/cms-publish.yml)

/** What git answers; '' where there is no repository, or no such thing in it. */
function git(root: string, ...args: string[]): string {
  const { status, stdout } = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 100_000_000 });
  return status === 0 ? String(stdout) : '';
}

/** The commit in which someone last changed each file in a folder, or last added it (with only: 'added'), and when. See below. */
export function lastByHand(root: string, folder: string, only?: 'added'): Map<string, { at: number; commit: string }> {
  if (git(root, 'rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('this copy of the repository lacks its history, without which every page seems to have been changed by the newest commit (the workflow gets it with "fetch-depth: 0")');
  }
  const found = new Map<string, { at: number; commit: string }>();
  let last = { at: 0, commit: '' };
  // newest first: each commit's time and name, and the files it changed
  for (const line of git(root, 'log', '--first-parent', '--format=@%ct %H', '--name-only', '--no-renames', '--relative', '--invert-grep', `--grep=^${COMMIT_MESSAGE}$`, ...(only ? ['--diff-filter=A'] : []), '--', folder).split(/\r?\n/)) {
    if (line.startsWith('@')) last = { at: parseInt(line.slice(1), 10) * 1000, commit: line.split(' ')[1] };
    else if (line && !found.has(line)) found.set(line, last);
  }
  return found;
}

/**
 * When someone last changed each file in a folder, or last added it (with
 * only: 'added'), in milliseconds since 1970. What only the publish step ever
 * changed is not there. Removing a file changes it. A branch counts from when
 * it was merged: that is when its changes reached the website.
 */
export const changedByHand = (root: string, folder: string, only?: 'added'): Map<string, number> => new Map([...lastByHand(root, folder, only)].map(([file, { at }]) => [file, at]));

/** A file as it was then; '' when it was not there. */
export const fileAsOf = (root: string, commit: string, file: string): string => git(root, 'show', `${commit}:./${file}`);
