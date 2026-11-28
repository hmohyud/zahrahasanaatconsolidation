/**
 * Writing a document out as the files the site is built from, and making sure
 * it reads back as the same thing.
 *
 * The code lives in cms/shared/format.ts, because the editor runs the very
 * same check in the browser before a request is sent. This file is the publish
 * step's door to it, so there is one copy of the check and the two can never
 * disagree.
 */
export { render, readBack, readBackProblems } from '../shared/format';
