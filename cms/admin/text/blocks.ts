/** The blocks in the text as things. Every change is made in the plain document (editing.ts runs it there) */
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection, type EditorState } from '@tiptap/pm/state';
import { moved } from './arrange';
import { blockOf } from './nodes';

export type Block = { node: PMNode; at: number };

const isThing = (node: PMNode) => !!blockOf(node) || node.type.name === 'image';
/** The photo or the block that is selected, or the block that the cursor is in */
export function blockIn({ selection }: EditorState): Block | null {
  if (selection instanceof NodeSelection && isThing(selection.node)) return { node: selection.node, at: selection.from };
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) if (isThing($from.node(depth))) return { node: $from.node(depth), at: $from.before(depth) };
  return null;
}

/** Selects what was just put at a place: all of its first words, or a block without any */
export function select(doc: PMNode, at: number): Selection {
  const node = doc.nodeAt(at);
  if (node?.isAtom && NodeSelection.isSelectable(node)) return NodeSelection.create(doc, at);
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
  const to = from + (here?.nodeSize || 0);
  const at = here?.type.name === 'paragraph' && !here.content.size ? from : to;
  const tr = state.tr.replaceWith(at, to, node);
  view.dispatch(tr.setSelection(select(tr.doc, at)));
  return true;
}

export function setBlock({ state, view }: Editor, { node, at }: Block, changes: Record<string, any>): boolean {
  const tr = state.tr.setNodeMarkup(at, null, { ...node.attrs, ...changes });
  view.dispatch(state.selection instanceof NodeSelection ? tr.setSelection(NodeSelection.create(tr.doc, at)) : tr);
  return true;
}

/** The block next to it that it can change places with */
const neighbour = (state: EditorState, { node, at }: Block, by: number) => (by < 0 ? state.doc.resolve(at).nodeBefore : state.doc.resolve(at + node.nodeSize).nodeAfter);
export const canMove = (state: EditorState, block: Block, by: number): boolean => !block.node.isInline && !!neighbour(state, block, by);
export function move({ state, view }: Editor, { node, at }: Block, by: 1 | -1): boolean {
  const other = neighbour(state, { node, at }, by);
  if (!other || node.isInline) return false;
  const from = by < 0 ? at - other.nodeSize : at;
  const tr = state.tr.replaceWith(from, from + node.nodeSize + other.nodeSize, by < 0 ? [node, other] : [other, node]);
  view.dispatch(tr.setSelection(moved(state.selection, tr.doc, (pos) => pos + by * other.nodeSize)));
  return true;
}

export function duplicate({ state, view }: Editor, { node, at }: Block): boolean {
  const next = at + node.nodeSize;
  const tr = state.tr.insert(next, node);
  view.dispatch(tr.setSelection(moved(state.selection, tr.doc, (pos) => pos + node.nodeSize)));
  return true;
}

export function remove({ state, view, schema }: Editor, { node, at }: Block): boolean {
  const { parent } = state.doc.resolve(at);
  const alone = parent.childCount === 1 && !parent.isTextblock;
  const tr = alone ? state.tr.replaceWith(at, at + node.nodeSize, schema.nodes.paragraph.create()) : state.tr.delete(at, at + node.nodeSize);
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size)))));
  return true;
}
