/**
 * Draws the tree that parseMDX makes of a page's Markdown (lib/content.ts).
 * `blocks` says how to draw a heading, a link, a photo row and so on; what it
 * leaves out is drawn as the plain HTML element. Text is only ever drawn as
 * text: a page's words cannot add markup or code to the site.
 */
import React, { createContext, useContext } from 'react';

export type RichNode = any;
export type Blocks = Record<string, (props: any) => React.ReactNode>;

/** The blocks of the page around a piece of text */
export const Around = createContext<Blocks>({});

/** From the outside in: bold around italic, and so on */
const MARKS = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strikethrough', 's'],
  ['code', 'code'],
] as const;

const marked = (node: RichNode): React.ReactNode =>
  MARKS.reduceRight<React.ReactNode>((inside, [mark, Tag]) => (node[mark] ? <Tag>{inside}</Tag> : inside), node.text);

const PLAIN = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ol', 'ul', 'li', 'blockquote']);

/** Each cell holds paragraphs; every one becomes a cell of its own, as wide as its column says */
function Table({ rows, align = [], head }: { rows: RichNode[][]; align?: string[]; head?: boolean }) {
  const row = (cells: RichNode[], Cell: 'th' | 'td', key?: number) => (
    <tr key={key}>
      {cells.map((content, i) => (
        <RichText key={i} content={content} blocks={{ p: ({ children }) => <Cell style={align[i] ? { textAlign: align[i] as any } : undefined}>{children}</Cell> }} />
      ))}
    </tr>
  );
  return (
    <table>
      {head && <thead>{row(rows[0] || [], 'th')}</thead>}
      <tbody>{rows.slice(head ? 1 : 0).map((cells, i) => row(cells, 'td', i))}</tbody>
    </table>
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
  const nodes: RichNode[] = Array.isArray(content) ? content : content?.children || [];
  const drawn = nodes.map((node, i) => <Drawn node={node} blocks={blocks || around} key={i} />);
  return blocks ? <Around.Provider value={blocks}>{drawn}</Around.Provider> : <>{drawn}</>;
}
