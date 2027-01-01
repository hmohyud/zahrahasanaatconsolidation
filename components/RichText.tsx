/**
 * Draws the tree that parseMDX makes of a page's Markdown (lib/content.ts).
 * `blocks` says how to draw a heading, a link, a photo row and so on; what it
 * leaves out is drawn as the plain HTML element. Text is only ever drawn as
 * text: a page's words cannot add markup or code to the site.
 */
import React, { createContext, useContext } from 'react';
import { textOf } from '../lib/compose';
import { said } from '../lib/words';

export type RichNode = any;
export type Blocks = Record<string, (props: any) => React.ReactNode>;

/** The blocks of the page around a piece of text */
export const Around = createContext<Blocks>({});
/** Only the site editor gives one: it marks where each node is drawn, so that the text can be edited there */
export const Marking = createContext<(node: RichNode, drawn: React.ReactNode) => React.ReactNode>((_, drawn) => drawn);

/** From the outside in: bold around italic, and so on */
const MARKS = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strikethrough', 's'],
  ['code', 'code'],
] as const;

/** A written-out address, too long for its line, goes on after a slash */
const written = (text: string): React.ReactNode =>
  /^https?:\/\/\S+$/.test(text) ? text.split(/(\/+)/).map((part, i) => (part === '/' ? <React.Fragment key={i}>/<wbr /></React.Fragment> : part)) : said(text);

const marked = (node: RichNode): React.ReactNode =>
  MARKS.reduceRight<React.ReactNode>((inside, [mark, Tag]) => (node[mark] ? <Tag>{inside}</Tag> : inside), written(node.text));

const PLAIN = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ol', 'ul', 'li']);

/** A cell that holds a number: 850, 53.3%, ₹50,000 */
const isFigure = (cell: RichNode): boolean => /^[₹$€£]? ?\d[\d.,]* ?%?$/.test(textOf(cell).trim());
/** 53.3 for a cell that says 53.3%, and not a number for any other */
const shareOf = (cell: RichNode): number => Number(/^(\d+(?:\.\d+)?) ?%$/.exec(textOf(cell).trim())?.[1]);

/** Each cell holds paragraphs; every one becomes a cell of its own, as wide as its column says. The first
 *  row is the table's heading, as Markdown has it, unless it holds figures like the rows below. */
function Table({ rows, align = [], head = rows.length > 1 && !rows[0].some(isFigure) }: { rows: RichNode[][]; align?: string[]; head?: boolean }) {
  const around = useContext(Around);
  const columns = (are: (cell: RichNode) => boolean) => (rows[0] || []).map((_, i) => rows.length > 1 && rows.slice(1).every((cells) => are(cells[i])));
  const figures = columns(isFigure);
  const shares = columns((cell) => shareOf(cell) <= 100).indexOf(true);
  // the line under a row is gold as far as its share
  const lined = (share: number) => share <= 100 && { className: 'share', style: { '--share': `${share}%` } as React.CSSProperties };
  const row = (cells: RichNode[], Cell: 'th' | 'td', key?: number) => (
    <tr key={key} {...lined(shareOf(cells[shares]))}>
      {cells.map((content, i) => {
        const p: Blocks[string] = ({ children }) => (
          <Cell scope={Cell === 'th' ? 'col' : undefined} className={figures[i] ? 'cell-figure' : undefined} style={align[i] ? { textAlign: align[i] as any } : undefined}>
            {children}
          </Cell>
        );
        return <RichText key={i} content={content} blocks={{ ...around, p }} />;
      })}
    </tr>
  );
  return (
    <div className="table-frame" role="group" aria-label="Table" tabIndex={0}>
      <table>
        {head && <thead>{row(rows[0] || [], 'th')}</thead>}
        <tbody>{rows.slice(head ? 1 : 0).map((cells, i) => row(cells, 'td', i))}</tbody>
      </table>
    </div>
  );
}

/** A quotation. Where it comes from stands under it: its last line, if that begins with a dash or a bracket, or the brackets at its end */
function Quotation({ content, verse }: { content: RichNode[]; verse?: boolean }) {
  const from = content.findIndex((n, i) => {
    const line = content[i - 1]?.type === 'break';
    return (line || (i > 0 && i === content.length - 1)) && (line ? /^\s*[—–(]/ : /^\s*\(.+\)\s*$/).test(n.text || '');
  });
  const own = verse && ({ translate: 'no' } as const);
  if (from < 0) return <blockquote {...own}><RichText content={content} /></blockquote>;
  return (
    <blockquote {...own}>
      <RichText content={content.slice(0, content[from - 1].type === 'break' ? from - 1 : from)} />
      <cite>
        <RichText content={content.slice(from)} />
      </cite>
    </blockquote>
  );
}

function Drawn({ node, blocks }: { node: RichNode; blocks: Blocks }) {
  const { children, ...props } = node;
  const inside = children && <RichText content={children} blocks={blocks} />;
  const Block = blocks[node.type];

  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    const Own = blocks[node.name];
    if (Own) return <Own {...node.props} />;
    if (node.name !== 'table') return null;
    const { tableRows = [], align, firstRowHeader } = node.props || {};
    return <Table rows={tableRows.map((r: any) => (r?.tableCells || []).map((c: any) => c.value))} align={align} head={!!firstRowHeader} />;
  }
  if (typeof node.text === 'string') return <>{marked(node)}</>;
  if (Block) return <Block {...props}>{inside}</Block>;
  if (PLAIN.has(node.type)) return React.createElement(node.type, null, inside);
  switch (node.type) {
    case 'lic':
      return <div>{inside}</div>;
    case 'blockquote':
      return <Quotation content={children || []} verse={node.verse} />;
    case 'hr':
      return <hr />;
    case 'break':
      return <br />;
    case 'table':
      return <Table rows={(children || []).map((r: any) => (r.children || []).map((c: any) => c.children))} align={node.props?.align} />;
    case 'code_block':
      return (
        <pre>
          <code>{Array.isArray(children) ? children.map((line: any) => (line.children || []).map((t: any) => t.text).join('')).join('\n') : node.value}</code>
        </pre>
      );
    default:
      return null;
  }
}

/** Without `blocks` of its own, text is drawn with those of the page it stands in */
export default function RichText({ content, blocks }: { content: RichNode; blocks?: Blocks }) {
  const around = useContext(Around);
  const mark = useContext(Marking);
  const nodes: RichNode[] = Array.isArray(content) ? content : content?.children || [];
  const one = (node: RichNode, i: number) => <React.Fragment key={i}>{mark(node, <Drawn node={node} blocks={blocks || around} />)}</React.Fragment>;
  // a small heading and a text that stays whole form one box: only Chrome knows how to keep them in one column otherwise
  const kept = (i: number) => /^h[2-4]$/.test(nodes[i]?.type) && nodes[i + 1]?.mark === 'uncut';
  const drawn = nodes.map((node, i) => (kept(i) ? <div key={i} className="kept">{[one(node, 0), one(nodes[i + 1], 1)]}</div> : kept(i - 1) ? null : one(node, i)));
  return blocks ? <Around.Provider value={blocks}>{drawn}</Around.Provider> : <>{drawn}</>;
}
