/**
 * The sections of a page as things: each has its look, and can be moved, copied, taken out, and put between two
 * others. Which stretch of the text is a section is read from the page as the site divided it. Every change is
 * made in the plain document, where a section is a row of blocks (editing.ts runs it there).
 */
import type { Editor } from '@tiptap/core';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { Selection, type Transaction } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';
import { WORDS_BESIDE } from '../../../lib/looks.mjs';
import { sectionOf, type Ready } from '../../shared/ready.mjs';
import { BLOCKS } from '../../shared/schema.mjs';
import { chosen, flatten, fromFile, moved, titlesIn } from './arrange';
import { select } from './blocks';

/** `from` and `to` are places in the plain document, `page` is where its element stands on the page. It is `apart` where
 *  someone let it begin (a Section block does), and not one of the page's main headings */
export type Section = { index: number; from: number; to: number; page: number; headed: boolean; apart: boolean; look: Record<string, any> };

/** Does this heading begin a section by itself? A smaller one doesn't, nor one below a photo that takes it to its other side */
const beginsAlone = (doc: PMNode, at: number): boolean => titlesIn(new Transform(doc).setNodeAttribute(at, 'look', null).doc).has(doc.resolve(at).index(0));

export function sectionsOf(page: PMNode): Section[] {
  const { doc, spots } = flatten(page);
  const out: Section[] = [];
  page.forEach((node, at) => {
    if (!node.attrs.part) return;
    const from = Math.min(...spots.filter((s) => s.page >= at && s.page < at + node.nodeSize).map((s) => s.plain));
    const headed = node.attrs.part === 'headed';
    out.push({ index: out.length, from, to: doc.content.size, page: at, headed, apart: false, look: (headed ? doc.nodeAt(from)!.attrs.look : node.attrs.look) || {} });
  });
  const levels = out.map(({ headed, from }) => (headed ? doc.nodeAt(from)!.attrs.level : undefined));
  const top = Math.min(...levels.filter(Boolean));
  out.forEach((section, i) => {
    const above = out[i - 1];
    Object.assign(section, { to: out[i + 1]?.from ?? section.to, apart: levels[i] !== top || (!!above && !above.headed && !beginsAlone(doc, section.from)) });
  });
  return out;
}
export const sectionAt = (sections: Section[], pos: number): Section => [...sections].reverse().find((s) => s.from <= pos) || sections[0];

/** What tells the sections of a page apart: their first words */
export const wordsOf = (page: PMNode): string[] => {
  const { doc } = flatten(page);
  return sectionsOf(page).map(({ from, to }) => doc.textBetween(from, to, ' ').slice(0, 200));
};
/** Which section a section is after an undo, if it is still there: `before` and `after` are the words of them all */
export function sameIn(before: string[], after: string[], index: number): number | undefined {
  const isIt = (words: string) => words === before[index];
  if (before.length === after.length && (isIt(after[index]) || !after.some(isIt))) return index;
  if (before.filter(isIt).length === 1 && after.filter(isIt).length === 1) return after.findIndex(isIt);
  // the ones above it are the same as before, or the ones below it
  const most = Math.min(before.length, after.length);
  const same = (from: number, by: 1 | -1, limit: number) => {
    let n = 0;
    while (n < limit && before.at(from + by * n) === after.at(from + by * n)) n++;
    return n;
  };
  const above = same(0, 1, most);
  if (index < above) return index;
  return before.length - index <= same(-1, -1, most - above) ? index + after.length - before.length : undefined;
}

/**
 * After a change, sections still begin at these places: a heading that would not begin one by itself has an empty
 * look for it. At the top of the text an empty look says nothing, and goes.
 */
function keep(tr: Transaction, ...places: number[]): Transaction {
  for (const at of places) {
    const node = tr.doc.nodeAt(at);
    if (node?.type.name === 'heading' && !Object.keys(node.attrs.look || {}).length) tr.setNodeAttribute(at, 'look', beginsAlone(tr.doc, at) ? null : {});
  }
  const { firstChild: first, childCount } = tr.doc;
  if (childCount > 1 && first!.type.name === 'section' && !Object.keys(chosen(first!.attrs)).length) tr.delete(0, 1);
  return tr;
}

const NAMES: string[] = BLOCKS.Section.fields.map((field: any) => field.name);

/** Sets some of a section's looks; an empty value leaves the choice to the site */
export function setLook({ state, view, schema }: Editor, { from, to, headed, look }: Section, changes: Record<string, any>): boolean {
  const all = chosen({ ...look, ...changes });
  const next = Object.fromEntries(NAMES.filter((name) => name in all).map((name) => [name, all[name]]));
  const { section } = schema.nodes;
  const { tr } = state;
  if (headed) tr.setNodeAttribute(from, 'look', next);
  else if (state.doc.nodeAt(from)!.type !== section) tr.insert(from, section.create(next));
  else tr.setNodeMarkup(from, null, next);
  view.dispatch(keep(tr, from, tr.mapping.map(to)));
  return true;
}

/**
 * The changes that come with another drawing. Beside a single piece the words stand on one side by themselves, but where
 * something else was chosen for them it would lie behind them. So that gives way to the piece, and `before`, what it was,
 * comes back with a drawing that leaves the words the whole width.
 */
export function withDrawing({ text }: Section['look'], art?: string, before?: string): Record<string, any> {
  if (art && art in WORDS_BESIDE) return { art, ...(text && !/^(left|right)$/.test(text) && { text: undefined }) };
  return { art, ...(!text && before && { text: before }) };
}

/** What a section takes along. Words without a heading are one only behind a Section block, which those that open a page may lack */
function blocksOf({ state, schema }: Editor, { from, to, headed }: Section): Fragment {
  const { section } = schema.nodes;
  const { content } = state.doc.slice(from, to);
  return headed || content.firstChild!.type === section ? content : Fragment.from(section.create()).append(content);
}

export const canMove = (sections: Section[], { index }: Section, by: number): boolean => !!sections[index + by];

export function move(editor: Editor, sections: Section[], section: Section, by: 1 | -1): boolean {
  if (!canMove(sections, section, by)) return false;
  const { state, view } = editor;
  const other = sections[section.index + by];
  const [a, b] = by < 0 ? [other, section] : [section, other];
  const [first, second] = [blocksOf(editor, b), blocksOf(editor, a)];
  const middle = a.from + first.size;
  const end = middle + second.size;
  const tr = keep(state.tr.replaceWith(a.from, b.to, first.append(second)), a.from, middle, end);
  // the cursor goes along
  const since = tr.mapping.slice(1);
  view.dispatch(tr.setSelection(moved(state.selection, tr.doc, (pos) => since.map(pos < a.from || pos >= b.to ? pos : pos < a.to ? pos + end - a.to : pos + a.from - b.from))));
  return true;
}

export function duplicate(editor: Editor, section: Section): boolean {
  const { state, view } = editor;
  const tr = state.tr.insert(section.to, blocksOf(editor, section));
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(section.to + 1))));
  return true;
}

export function remove({ state, view, schema }: Editor, { from, to }: Section): boolean {
  const { tr } = state;
  if (to - from === state.doc.content.size) tr.replaceWith(from, to, schema.nodes.paragraph.create());
  else keep(tr.delete(from, to), from);
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size)))));
  return true;
}

/** How large the headings are that begin the sections of a page */
export const levelOf = (doc: PMNode, sections: Section[]): number => doc.nodeAt(sections.find((s) => !s.apart)?.from ?? 0)!.attrs.level || 2;

/** Puts a ready-made section after another one, with its first words selected */
export function addAfter({ state, view, schema }: Editor, sections: Section[], { to }: Section, ready: Ready): boolean {
  const { content } = fromFile({ type: 'root', children: sectionOf(ready, levelOf(state.doc, sections)) }, schema);
  const tr = keep(state.tr.insert(to, content), to, to + content.size);
  view.dispatch(tr.setSelection(select(tr.doc, content.firstChild!.type === schema.nodes.section ? to + 1 : to)));
  return true;
}

/** Where the first thing of a section stands, after its title */
export function insideOf(doc: PMNode, { from, headed }: Section): number {
  const first = doc.nodeAt(from)!;
  return headed || first.type.name === 'section' ? from + first.nodeSize : from;
}

/** Where a new section can begin at the cursor: not at the first words of one */
function placeHere(state: Editor['state'], section: Section): number | null {
  const { $from } = state.selection;
  const at = $from.depth ? $from.before(1) : $from.pos;
  return at > insideOf(state.doc, section) ? at : null;
}
export const canBegin = (state: Editor['state'], section: Section): boolean => placeHere(state, section) !== null;

/** From the block with the cursor on, the words are a section of their own; a smaller heading right above them is its title */
export function beginHere({ state, view, schema }: Editor, section: Section): boolean {
  const at = placeHere(state, section);
  if (at !== null) view.dispatch(state.tr.insert(at, schema.nodes.section.create()));
  return at !== null;
}

/** What was set apart becomes one with the section above it */
export const canJoin = ({ index, apart }: Section): boolean => index > 0 && apart;
export function join({ state: { tr }, view }: Editor, section: Section): boolean {
  const { from, to, headed } = section;
  if (!canJoin(section)) return false;
  if (headed) tr.setNodeAttribute(from, 'look', null);
  else tr.delete(from, from + 1);
  view.dispatch(keep(tr, tr.mapping.map(to)));
  return true;
}
