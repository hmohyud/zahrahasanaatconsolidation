/** The blocks in the text as things. Every change is made in the plain document (editing.ts runs it there) */
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection, type EditorState } from '@tiptap/pm/state';
import { moved } from './arrange';
import { blockOf } from './nodes';

export type Block = { node: PMNode; at: number };
/** What a block takes of the text. `caption`: the line in italics right below a photo; none (undefined) where it cannot have one */
export type Stretch = { from: number; to: number; caption?: PMNode | null };

const isThing = (node: PMNode) => !!blockOf(node) || node.type.name === 'image';
/** The photo or the block that is selected, or the block that the cursor is in */
export function blockIn({ selection }: EditorState): Block | null {
  if (selection instanceof NodeSelection && isThing(selection.node)) return { node: selection.node, at: selection.from };
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) if (isThing($from.node(depth))) return { node: $from.node(depth), at: $from.before(depth) };
  return null;
}

/** The site sets no longer line under a photo (withCaptions in lib/compose.ts) */
const LONGEST = 200;
const isPhoto = (node?: PMNode | null) => node?.type.name === 'paragraph' && node.childCount === 1 && node.firstChild!.type.name === 'image';
const isCaption = (node?: PMNode | null) =>
  node?.type.name === 'paragraph' && node.childCount > 0 && node.textContent.length <= LONGEST && node.content.content.every((child) => child.isText && child.marks.some(({ type }) => type.name === 'italic'));
/** A photo that has a line of the text to itself takes that line, and its caption. One among words is a part of them: null */
export function stretchOf(doc: PMNode, { node, at }: Block): Stretch | null {
  if (!node.isInline) return { from: at, to: at + node.nodeSize };
  const $at = doc.resolve(at);
  if (!isPhoto($at.parent)) return null;
  const [from, to] = [$at.before(), $at.after()];
  const below = doc.resolve(to).nodeAfter;
  if (isPhoto(doc.resolve(from).nodeBefore) || isPhoto(below)) return { from, to }; // several in a row share the lines below them
  return isCaption(below) ? { from, to: to + below!.nodeSize, caption: below } : { from, to, caption: null };
}

/** The words that are selected lead there, or no longer anywhere (''). Where none are, its name is written. What is typed next is no part of the link */
export function setLink({ state, view, schema }: Editor, href: string, name: string): boolean {
  const { from, to, empty } = state.selection;
  if (empty && !href) return false;
  const { tr } = state;
  if (empty) tr.insertText(name, from);
  const end = empty ? from + name.length : to;
  tr.removeMark(from, end, schema.marks.link);
  if (href) tr.addMark(from, end, schema.marks.link.create({ href }));
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).removeStoredMark(schema.marks.link));
  return true;
}

/** Selects what was just put at a place: all of its first words, or a photo or a block without any */
export function select(doc: PMNode, at: number): Selection {
  const node = doc.nodeAt(at);
  if (node?.isAtom && NodeSelection.isSelectable(node)) return NodeSelection.create(doc, at);
  if (node?.firstChild?.type.name === 'image') return NodeSelection.create(doc, at + 1);
  const { $from } = Selection.near(doc.resolve(at + 1));
  return $from.parent.isTextblock ? TextSelection.create(doc, $from.start(), $from.end()) : Selection.near($from);
}

/** Puts a block after the one with the cursor, in place of an empty line; inside a photo row or a card, into it where it may stand there */
export function add({ state, view }: Editor, node: PMNode): boolean {
  const { $from } = state.selection;
  const inside = $from.depth > 1 && $from.node(1).type.spec.group === 'container' && node.type.spec.group !== 'container';
  const depth = Math.min($from.depth, inside ? 2 : 1);
  const here = depth ? $from.node(depth) : $from.nodeAfter;
  const from = depth ? $from.before(depth) : $from.pos;
  let at = from;
  let to = from + (here?.nodeSize || 0);
  if (here?.type.name !== 'paragraph' || here.content.size) {
    // (a photo comes neither before the caption of another one, nor before a line that would become its own)
    while ((isPhoto(here) || isPhoto(node)) && isCaption(state.doc.nodeAt(to))) to += state.doc.nodeAt(to)!.nodeSize;
    at = to;
  }
  const tr = state.tr.replaceWith(at, to, node);
  view.dispatch(tr.setSelection(select(tr.doc, at)));
  return true;
}

export function setBlock({ state, view }: Editor, { node, at }: Block, changes: Record<string, any>): boolean {
  const tr = state.tr.setNodeMarkup(at, null, { ...node.attrs, ...changes });
  view.dispatch(state.selection instanceof NodeSelection ? tr.setSelection(NodeSelection.create(tr.doc, at)) : tr);
  return true;
}

/** What a photo in the text shows, in words under it */
export function setCaption({ state, view, schema }: Editor, block: Block, words = ''): boolean {
  const { to, caption } = stretchOf(state.doc, block)!;
  const text = words.replace(/\s*\n\s*/g, ' ').slice(0, LONGEST);
  const tr = state.tr.replaceWith(to - (caption?.nodeSize || 0), to, text ? schema.nodes.paragraph.create(null, schema.text(text, [schema.marks.italic.create()])) : []);
  view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, block.at)));
  return true;
}

/** What it can change places with, above it or below it: another block, or the beginning of a section, but not that of the page */
function next(state: EditorState, block: Block, by: number): PMNode | null {
  const stretch = stretchOf(state.doc, block);
  if (!stretch) return null;
  const other = by < 0 ? state.doc.resolve(stretch.from).nodeBefore : state.doc.resolve(stretch.to).nodeAfter;
  return other === state.doc.firstChild && other.type.name === 'section' ? null : other;
}
export const canMove = (state: EditorState, block: Block, by: number): boolean => !!next(state, block, by);
export function move({ state, view }: Editor, block: Block, by: 1 | -1): boolean {
  const other = next(state, block, by);
  if (!other) return false;
  const { from, to } = stretchOf(state.doc, block)!;
  const { content } = state.doc.slice(from, to);
  const tr = state.tr.delete(from, to);
  tr.insert(from + by * other.nodeSize, content);
  view.dispatch(tr.setSelection(moved(state.selection, tr.doc, (pos) => pos + by * other.nodeSize)));
  return true;
}

export function duplicate({ state, view }: Editor, block: Block): boolean {
  const { from, to } = stretchOf(state.doc, block)!;
  const tr = state.tr.insert(to, state.doc.slice(from, to).content);
  view.dispatch(tr.setSelection(moved(state.selection, tr.doc, (pos) => pos + to - from)));
  return true;
}

export function remove({ state, view, schema }: Editor, block: Block): boolean {
  const { from, to } = stretchOf(state.doc, block) || { from: block.at, to: block.at + block.node.nodeSize };
  const { parent } = state.doc.resolve(from);
  const alone = parent.content.size === to - from && !parent.isTextblock;
  const tr = alone ? state.tr.replaceWith(from, to, schema.nodes.paragraph.create()) : state.tr.delete(from, to);
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size)))));
  return true;
}
