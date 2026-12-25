/**
 * What stands together on a page. Its text falls into parts, each beginning at a heading. Inside a part,
 * words are gathered into runs, which a wide screen sets in two even columns; photo rows, galleries,
 * short topics and cards take the page's whole width. Every piece stays, in the order it was written.
 * The looks are styled in styles/page.css.
 */
type Node = any;

export type Look =
  /** words in two columns */
  | 'columns'
  /** one short paragraph, centred */
  | 'line'
  /** one piece across the page */
  | 'whole'
  /** cards side by side */
  | 'cards'
  /** drawings with their text, two to a row */
  | 'cells';
export type Run = { look: Look; nodes: Node[] };
export type Part = { heading?: Node; runs: Run[] };

const PHOTO = 480; // a photo in the text takes as much room as so many characters
const LONG = 3200; // more than this in two columns, and a reader has to scroll back up to start the second
const SHORT = 480;

export const isHeading = (n: Node): boolean => /^h[1-6]$/.test(n?.type || '');
const level = (n: Node): number => +n.type.slice(1);

export function textOf(n: Node): string {
  if (n == null) return '';
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n.text === 'string') return n.text;
  return textOf(n.children) + textOf(n.props?.children);
}
const holds = (n: Node, type: string): boolean =>
  Array.isArray(n) ? n.some((c) => holds(c, type)) : !!n && (n.type === type || holds(n.children || [], type));
const size = (nodes: Node[]): number => nodes.reduce((sum, n) => sum + textOf(n).length + (holds(n, 'img') ? PHOTO : 0), 0);

export const isArabic = (n: Node): boolean => {
  const text = textOf(n).replace(/\s/g, '');
  return (text.match(/[؀-ۿ]/g) || []).length > text.length * 0.5;
};
const isWords = (n: Node): boolean => isHeading(n) || /^(ul|ol|code_block)$/.test(n?.type) || (n?.type === 'p' && !isArabic(n));
const isPlain = (n: Node): boolean => isWords(n) && !isHeading(n) && !holds(n, 'img');
const isBlock = (n: Node, name: string): boolean => n?.name === name;
const isPhotoRow = (n: Node, layout: string): boolean => isBlock(n, 'MediaText') && n.props?.layout === layout;
const isInset = (n: Node): boolean => isPhotoRow(n, 'inset');
const firstOf = (n: Node): Node => (n?.props?.children?.children || n?.props?.children || [])[0];

/** Words between two blocks, cut where they would run longer than a reader can follow in two columns */
function runsOfWords(words: Node[]): Run[] {
  const runs: Run[] = [];
  let run: Node[] = [];
  const close = () => {
    if (!run.length) return;
    const text = run.filter((n) => !isHeading(n));
    const line = text.length === 1 && text[0].type === 'p' && size(run) < SHORT;
    runs.push({ look: line ? 'line' : 'columns', nodes: run });
    run = [];
  };
  for (const n of words) {
    if (size([...run, n]) > LONG && run.length && !isHeading(run[run.length - 1])) close();
    run.push(n);
  }
  close();
  return runs;
}

function runsOf(nodes: Node[]): Run[] {
  const runs: Run[] = [];
  let words: Node[] = [];
  const flush = () => {
    // a heading right before a photo row or a gallery belongs to it, not to the words above
    const titles: Node[] = [];
    while (words.length && isHeading(words[words.length - 1])) titles.unshift(words.pop());
    runs.push(...runsOfWords(words), ...titles.map((n): Run => ({ look: 'whole', nodes: [n] })));
    words = [];
  };
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (isWords(n) || (n.type === 'hr' && isHeading(nodes[i - 1]) && words.length)) {
      words.push(n);
      continue;
    }
    // several small photos with their text and a line between them
    let next = i;
    while (isInset(nodes[next]) && nodes[next + 1]?.type === 'hr' && isInset(nodes[next + 2])) next += 2;
    if (next > i) {
      flush();
      runs.push({ look: 'cells', nodes: nodes.slice(i, next + 1) });
      i = next;
      continue;
    }
    // one small photo stands beside the words around it, from the heading above to the next one
    if (isInset(n) && !isHeading(firstOf(n))) {
      const from = Math.max(0, words.map(isHeading).lastIndexOf(true));
      const before = size(words.slice(from)) < 1000 ? words.splice(from) : [];
      const after: Node[] = [];
      while (isPlain(nodes[i + 1]) && size([...before, n, ...after, nodes[i + 1]]) < 1400) after.push(nodes[++i]);
      flush();
      runs.push({ look: 'whole', nodes: [{ ...n, props: { ...n.props, before, after } }] });
      continue;
    }
    flush();
    // the text under a photo as wide as the page runs on into the words after it
    if (isPhotoRow(n, 'wide')) {
      const after: Node[] = [];
      while (isPlain(nodes[i + 1]) && size([n, ...after, nodes[i + 1]]) < LONG) after.push(nodes[++i]);
      runs.push({ look: 'whole', nodes: [{ ...n, props: { ...n.props, after } }] });
      continue;
    }
    const cards = [n];
    while (isBlock(n, 'CoverCard') && isBlock(nodes[i + 1], 'CoverCard')) cards.push(nodes[++i]);
    runs.push(cards.length > 1 ? { look: 'cards', nodes: cards } : { look: 'whole', nodes: [n] });
  }
  // nothing follows: a last heading stays with the words
  if (words.length) runs.push(...runsOfWords(words));
  return runs;
}

export function compose(nodes: Node[]): Part[] {
  const levels = nodes.filter(isHeading).map(level);
  const top = Math.min(...levels);
  const parts: { heading?: Node; nodes: Node[] }[] = [{ nodes: [] }];
  for (const n of nodes) {
    if (isHeading(n) && level(n) === top) parts.push({ heading: n, nodes: [] });
    else parts[parts.length - 1].nodes.push(n);
  }
  return parts.filter((p) => p.heading || p.nodes.length).map((p) => ({ heading: p.heading, runs: runsOf(p.nodes) }));
}

/**
 * Three or more short topics in a row, each a small heading and its text, are set side by side.
 * A topic that runs on into a photo stands by itself.
 */
export function withTopics(nodes: Node[]): Node[] {
  const isText = (n: Node): boolean => !/^(img|mdx|html|table)/.test(n?.type || '') && (n?.children || []).every(isText);
  const out: Node[] = [];
  for (let i = 0; i < nodes.length; ) {
    const topics: Node[] = [];
    let next = i;
    while (/^h[34]$/.test(nodes[next]?.type) && nodes[next].type === nodes[i].type) {
      let end = next + 1;
      while (nodes[end] && /^(p|ul|ol)$/.test(nodes[end].type) && isText(nodes[end])) end++;
      const after = nodes[end];
      const apart = !after || isHeading(after) || after.name === 'CoverCard' || (after.name === 'MediaText' && isHeading(firstOf(after)));
      if (end === next + 1 || !apart) break;
      topics.push({ type: 'root', children: nodes.slice(next, end) });
      next = end;
    }
    if (topics.length >= 3) {
      out.push({ type: 'mdxJsxFlowElement', name: 'Topics', children: [{ type: 'text', text: '' }], props: { topics } });
      i = next;
    } else {
      out.push(nodes[i++]);
    }
  }
  return out;
}
