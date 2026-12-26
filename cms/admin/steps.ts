/**
 * Undo and redo, in steps that belong together. Every page has its own, which stay for as long as the editor is open,
 * whatever else is looked at in between; those that lead to changes not published yet are kept with them on this
 * computer (local.ts). A step is only what goes back where, so that a hundred of them are small.
 */
import { useReducer, useRef } from 'react';

/** What a version was made from: which version of the page's record (OLD_FILE in local.ts: none of them), and whether that was a draft left in the database (LeftBehind.tsx) */
export type From = { rev: number; isDraft?: boolean };
/** The way from one version, written out, to the one before or after it: how much of it goes at one place, what comes there instead, and what that version was made from.
 *  `where`: what the step was about, a place in the document */
export type Step = { at: number; out: number; put: string; where: string; from: From };
export type Steps = {
  /** What is on the screen, or was when the page was left */
  now: string;
  from: From;
  past: Step[];
  future: Step[];
};
export const noSteps = (): Steps => ({ now: '', from: { rev: 0 }, past: [], future: [] });

/** The page went to the website from here: what was made from the version before it goes on from the new one. */
export function goesOn(steps: Steps, before: number, rev: number) {
  for (const made of [steps, ...steps.past, ...steps.future]) if (made.from.rev === before) made.from = { rev };
}

/** Typing in one place is one step until a pause this long, the end of a sentence, or work somewhere else */
const PAUSE_MS = 1500;
const MOST = 100;

/** Ends of sentences and paragraphs in a document: a step of typing ends once one more of them appears */
function sentenceEnds(written: string): number {
  let n = 0;
  for (let i = 0; i < written.length - 1; i++) {
    const c = written[i];
    if ((c === '.' || c === '!' || c === '?') && (written[i + 1] === ' ' || written[i + 1] === '"')) n++;
  }
  return n + (written.split('"type":"p"').length - 1) + (written.split('"type":"li"').length - 1);
}

function between(from: string, to: string): Pick<Step, 'at' | 'out' | 'put'> {
  const most = Math.min(from.length, to.length);
  let at = 0;
  while (at < most && from[at] === to[at]) at++;
  let end = 0;
  while (end < most - at && from[from.length - 1 - end] === to[to.length - 1 - end]) end++;
  return { at, out: from.length - at - end, put: to.slice(at, to.length - end) };
}

export function useSteps(steps: Steps) {
  const [, tell] = useReducer((n: number) => n + 1, 0);
  /** What is being typed goes on with the last step: how it was before that, and what is known of it */
  const typing = useRef<{ was: string; where: string; last: number; ends: number } | null>(null);
  return {
    steps,
    /** A page is opened with this on it. Its steps go on if that is how it was left; if not, with those that are `kept` */
    begin(doc: any, from: From, kept: Step[] = []) {
      const now = JSON.stringify(doc);
      typing.current = null;
      if (now !== steps.now) Object.assign(steps, { now, past: kept, future: [] });
      steps.from = from;
      tell();
    },
    /** What is on the screen, and all that was made from the same version, goes on from the newest one */
    goOn(rev: number) {
      goesOn(steps, steps.from.rev, rev);
      tell();
    },
    /** Something else comes on the screen: a step of its own, or, while typing goes on in one place, still the same one */
    add(doc: any, where: string, { isTyped = false, from = steps.from } = {}) {
      const next = JSON.stringify(doc);
      const [at, ends, on] = [Date.now(), sentenceEnds(next), typing.current];
      if (isTyped && on?.where === where && at - on.last <= PAUSE_MS) {
        steps.past = [...steps.past.slice(0, -1), { ...steps.past[steps.past.length - 1], ...between(next, on.was) }];
        typing.current = ends > on.ends ? null : { ...on, last: at, ends };
      } else {
        steps.past = [...steps.past.slice(1 - MOST), { ...between(next, steps.now), where, from: steps.from }];
        typing.current = isTyped ? { was: steps.now, where, last: at, ends } : null;
      }
      Object.assign(steps, { now: next, from, future: [] });
      tell();
    },
    /** One step back, or forward again: what comes on the screen, and what the step was about. Null when there is none */
    go(to: 'past' | 'future'): { doc: any; where: string } | null {
      const step = steps[to][steps[to].length - 1];
      if (!step) return null;
      const next = steps.now.slice(0, step.at) + step.put + steps.now.slice(step.at + step.out);
      const back = { ...between(next, steps.now), where: step.where, from: steps.from };
      typing.current = null;
      if (to === 'past') Object.assign(steps, { past: steps.past.slice(0, -1), future: [...steps.future, back] });
      else Object.assign(steps, { future: steps.future.slice(0, -1), past: [...steps.past, back] });
      Object.assign(steps, { now: next, from: step.from });
      tell();
      return { doc: JSON.parse(next), where: step.where };
    },
  };
}
