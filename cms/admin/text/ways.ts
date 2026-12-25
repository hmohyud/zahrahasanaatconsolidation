/**
 * From a place in a page's file to the same place in its text: something that keeps the page from being published,
 * or that differs between two versions, is known by its way through the file, such as "children, 3, props, image".
 */
import type { Node as PMNode } from '@tiptap/pm/model';
import { toFile } from './arrange';

export type Path = (string | number)[];
/** A stretch of the plain document. `setting`: the way to one of the settings of what stands there, a block, a photo or
 *  (`isLook`) a section. `isLink`: it is about where these words lead */
export type Spot = { from: number; to: number; setting?: Path; isLook?: boolean; isLink?: boolean };

const lettersOf = (text: string) => text.replace(/\s/g, '').length;
const insideOf = (node: any): any[] => node?.props?.children?.children || node?.children || [];
const lettersIn = (node: any): number => (typeof node?.text === 'string' ? lettersOf(node.text) : insideOf(node).reduce((sum, child) => sum + lettersIn(child), 0));
const countIn = (node: any, type: string): number => (node?.type === type ? 1 : insideOf(node).reduce((sum, child) => sum + countIn(child, type), 0));

/** Goes down into a block of the file: what stands there, the rest of the way (the name of one of its settings), and how much of the block comes before it */
function reach(block: any, way: Path) {
  let node = block;
  const before = { letters: 0, img: 0, a: 0 };
  let i = 0;
  for (; i < way.length && node[way[i]] && typeof node[way[i]] === 'object'; i++) {
    if (typeof way[i] === 'number')
      for (const other of node.slice(0, way[i])) {
        before.letters += lettersIn(other);
        before.img += countIn(other, 'img');
        before.a += countIn(other, 'a');
      }
    node = node[way[i]];
  }
  return { node, name: way[i], before };
}

/** `way` begins with the number of a block in the file; `start` is where the text begins that `doc` is */
export function placeIn(doc: PMNode, [i, ...way]: Path, start = 0): Spot | null {
  // Not every line is written into the file, two lists can become one, and a title has the look of its section after it.
  // So what makes so much of the file is found out by writing it
  const blocks = doc.content.content;
  const made = (n: number): any[] => toFile(doc.type.create(null, blocks.slice(0, n))).children;
  const n = blocks.findIndex((_, k) => made(k + 1).length > Number(i));
  if (n < 0) return null;
  const [block, stored] = [blocks[n], made(n + 1)[Number(i)]];
  const from = blocks.slice(0, n).reduce((at, { nodeSize }) => at + nodeSize, start);
  const whole = { from, to: from + block.nodeSize };

  if (stored.name === 'Section') return { ...whole, isLook: true, setting: way.slice(1) };
  if (way[0] === 'props') {
    if (way[1] !== 'children') return { ...whole, setting: way.slice(1) };
    if (!block.isAtom) return way.length > 3 ? placeIn(doc.type.create(null, block.content), way.slice(3), from + 1) : whole;
    // the pictures of a gallery and the buttons of a row are settings, too. (One that is still empty is not in the file)
    const { name, before } = reach(stored, way);
    const [list, nth, needed] = block.attrs.images ? (['images', before.img, 'url'] as const) : (['buttons', before.a, 'label'] as const);
    const written = block.attrs[list].flatMap((one: any, at: number) => (one?.[needed] ? [at] : []));
    return { ...whole, setting: [list, ...(way.length > 3 ? [written[nth]] : []), ...(name ? [name === 'text' ? 'label' : name] : [])] };
  }
  if (!way.length) return whole;

  const { node, name, before } = reach(stored, way);
  const length = lettersIn(node);
  const isPhoto = node.type === 'img' || (!length && countIn(node, 'img') > 0); // or a link around one
  let [letters, photos] = [before.letters, before.img];
  let first: number | undefined;
  let spot: Spot | null = null;
  doc.nodesBetween(from - start, doc.content.size, (child, at) => {
    if (spot) return false;
    if (isPhoto) {
      if (child.type.name === 'image' && child.attrs.src && photos-- === 0) spot = { from: start + at, to: start + at + 1, setting: node.type === 'img' && name ? [name === 'url' ? 'src' : name] : [] };
    } else if (child.isText)
      for (const { index } of child.text!.matchAll(/\S/g)) {
        if (letters-- === 0) first = start + at + index;
        if (first !== undefined && letters === -Math.max(length, 1)) spot = { from: first, to: length ? start + at + index + 1 : first, isLink: node.type === 'a' && name === 'url' };
        if (spot) break;
      }
  });
  return spot || whole;
}
