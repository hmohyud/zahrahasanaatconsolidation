/**
 * Writes one document out as its file, and says what is wrong with it. The
 * publish step (cms/pipeline/publish.ts) runs this in a process of its own for
 * each document: whatever one of them does to the code that reads and draws
 * it, also if that never comes to an end, it is only that document's loss.
 *
 *   standard input    { kind, name, data }   what was published, or
 *                     { kind, name, text }   a file that is to be put back
 *   standard output   { text, problems }     the file, and why it may not go on the website (nothing, for a sound one)
 */
import fs from 'fs';
import { drawProblem, fileProblems } from './check';
import { readBackProblems, render } from './format';

const { kind, name, data, text: kept } = JSON.parse(fs.readFileSync(0, 'utf8'));
const text: string = kept ?? render(kind, data);
// the site builds from the file, not from the published document: it must read back the same...
let problems = kept === undefined ? readBackProblems(kind, data, text) : [];
// ...and stand up to what is asked of every file on the website
if (!problems.length && (kind === 'page' || kind === 'story')) problems = fileProblems(kind, name, text).found;
if (!problems.length && (kind === 'home' || kind === 'site')) problems = [drawProblem(kind, data)].filter(Boolean);
process.stdout.write(JSON.stringify({ text, problems }));
