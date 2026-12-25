/** Highlight cards, and short topics side by side (styles/looks/cards.css) */
import React from 'react';
import RichText from '../RichText';
import { cut, isHeading, textOf } from '../../lib/compose';
import { figureIn } from '../../lib/figure';
import { drawnLook } from '../../lib/facts';
import { Medallion } from './medallion';
import { Stem } from './stem';

type Block = (props: any) => React.ReactNode;
type Node = any;

const isList = (n: Node): boolean => /^[ou]l$/.test(n?.type);
const lengthOf = (n: Node): number => textOf(n).length;

/* ------------------------------------------------------------------ cards */

/** A card taken apart: what stands over its list, the list, and what follows it. Without a list all of it is in `head` */
export type Card = { look: string; head: Node[]; list?: Node; rest: Node[] };

/** Who draws which look (lib/looks.mjs: CARDS). `words` is a card without a list that nobody chose a look for */
const LOOKS: Record<string, (card: Card) => React.ReactNode> = {
  points: Points,
  figures: Points,
  steps: Points,
  medallion: Medallion,
  stem: Stem,
  plaque: Words,
  quote: Words,
  woven: Words,
  words: Words,
};

export const CoverCard: Block = ({ children, style }: any) => {
  const nodes: Node[] = (children?.children || children || []).filter(Boolean);
  if (!nodes.length) return null;
  const at = nodes.findIndex(isList);
  const list = nodes[at];
  const head = list ? nodes.slice(0, at) : nodes;
  const rest = list ? nodes.slice(at + 1) : [];
  // the looks for a list need one
  const chosen = LOOKS.hasOwnProperty(style) && (list || LOOKS[style] === Words);
  // facts are drawn if they can be: where somebody wants it, and in a list that nobody chose a look for
  const drawn = chosen ? /^(?:medallion|stem)$/.test(style) : list?.type === 'ul';
  const points: string[] = (list?.children || []).map((point: Node) => textOf(point?.children?.[0]));
  // a point with a list of its own has no room in a drawing, nor under a large number
  const nested = (list?.children || []).some((point: Node) => point?.children?.some(isList));
  const said = drawn ? drawnLook(points, style) : chosen ? style : list ? 'points' : 'words';
  const look = nested && /^(?:medallion|stem|figures)$/.test(said) ? 'points' : said;
  const Look = LOOKS[look];
  // a woven card is a quotation with another drawing
  const name = look === 'woven' ? 'quote highlight-card--woven' : look;
  // a card without a box is a plain one, opened up on a wide screen (styles/looks/gather.css). Facts have none in any case:
  // there they are set in type alone, for a page whose drawings are elsewhere (styles/looks/register.css)
  const open = style !== 'open' ? '' : /^(?:medallion|stem)$/.test(look) ? ' in-type' : ' highlight-card--open';
  return <Look look={name + open} head={head} list={list} rest={rest} />;
};

const Part = ({ name, nodes }: { name: string; nodes: Node[] }) =>
  nodes.length > 0 && (
    <div className={`highlight-${name}`}>
      <RichText content={nodes} />
    </div>
  );

/** The last words of a quotation say whose it is, if they are short or begin with a dash */
const isSource = (n: Node): boolean => n?.type === 'p' && lengthOf(n) < 110 && (/^\s*[–—-]/.test(textOf(n)) || !/[.!?…]["'”’]?\s*$/.test(textOf(n)));

function Words({ look, head, list, rest }: Card) {
  const words = [...head, ...(list ? [list] : []), ...rest];
  const from = words.findIndex((n) => !isHeading(n) && n.type !== 'hr');
  const title = words.splice(0, from < 0 ? words.length : from);
  const source = look.startsWith('quote') && words.length > 1 && isSource(words[words.length - 1]) ? [words.pop()] : [];
  return (
    <div className={`highlight-card highlight-card--${look}`}>
      <div className="highlight-body">
        <Part name="head" nodes={title} />
        <Part name="words" nodes={words} />
        <Part name="source" nodes={source} />
      </div>
    </div>
  );
}

function Points({ look, head, list, rest }: Card) {
  const points: Node[] = (list.children || []).filter(Boolean);
  const alone = head.filter((n) => n.type !== 'hr').length === 1 && isHeading(head[0]);
  const { cols, rows, title } = gridOf(look, points.length, Math.max(0, ...points.map(lengthOf)), alone);
  const left = cols * rows - points.length;
  const vars = { '--cols': cols, '--rows': rows, '--first': title === 'above' ? left + 1 : 1 } as Record<string, number>;
  if (look === 'figures') {
    // the longest number decides how large they all can be
    vars['--longest'] = Math.max(3, ...points.map((p) => figureIn(textOf(p.children?.[0]))).map((found) => (found ? found[1] - found[0] : 0)));
  }
  const List = list.type;
  return (
    <div className={`highlight-card highlight-card--${look}`}>
      <div className="highlight-body">
        <div className={`highlight-grid title-${head.length ? title : 'none'}${left ? ' place-left' : ''}`} style={vars as React.CSSProperties}>
          <Part name="head" nodes={head} />
          <List role="list">
            {points.map((point, i) => (
              <li className={look === 'steps' && (i + 1) % cols === 0 ? 'row-end' : undefined} key={i}>
                {(point.children || []).map((piece: Node, j: number) =>
                  look === 'figures' && j === 0 ? <Figure words={piece.children || []} key={j} /> : <RichText content={[piece]} key={j} />,
                )}
              </li>
            ))}
          </List>
        </div>
        <Part name="rest" nodes={rest} />
      </div>
    </div>
  );
}

/**
 * On a wide screen the points of a card are an even grid without a hole. Where one would be left, the title
 * fills it: the first cell, or the whole first column. If there is more over the list than a title, or nothing,
 * the first point is as wide as it takes. Large figures and steps leave the last cell free: there a drawing comes
 * in from the side, and the thread of the steps runs out.
 */
function gridOf(look: string, n: number, longest: number, titled: boolean): { cols: number; rows: number; title: 'above' | 'cell' | 'side' } {
  const sizes = longest > 180 ? [3] : [4, 3];
  const whole = (cells: number) => sizes.find((cols) => cells % cols === 0);
  if (look === 'steps') {
    const cols = n < 3 ? n : whole(n) || whole(n + 1) || 2;
    return { cols, rows: Math.ceil(n / cols), title: 'above' };
  }
  if (look === 'figures') {
    if (whole(n + 1)) return { cols: whole(n + 1)!, rows: (n + 1) / whole(n + 1)!, title: 'above' };
    if (whole(n + 2)) return { cols: whole(n + 2)!, rows: (n + 2) / whole(n + 2)!, title: titled ? 'cell' : 'above' };
    return { cols: 4, rows: Math.ceil(n / 3), title: 'above' };
  }
  if (!titled) {
    const cols = n < 3 ? n || 1 : whole(n) || whole(n + 1) || 3;
    return { cols, rows: Math.ceil(n / cols), title: 'above' };
  }
  for (const cols of sizes) {
    if ((n + 1) % cols === 0) return { cols, rows: (n + 1) / cols, title: 'cell' };
    if (n % (cols - 1) === 0) return { cols, rows: n / (cols - 1), title: 'side' };
  }
  return { cols: 2, rows: Math.ceil((n + 1) / 2), title: 'cell' };
}

/** A sentence with its number set large. It stays one sentence, in its order, for whoever hears or copies it */
function Figure({ words }: { words: Node[] }) {
  const found = figureIn(textOf(words));
  if (!found) {
    return (
      <span className="figure-words">
        <RichText content={words} />
      </span>
    );
  }
  return (
    <>
      <span className="figure-before">
        <RichText content={cut(words, 0, found[0])} />
      </span>
      <b className="figure-number">
        <RichText content={cut(words, found[0], found[1])} />
      </b>
      <span className="figure-after">
        <RichText content={cut(words, found[1], Infinity)} />
      </span>
    </>
  );
}

/* ------------------------------------------------------------------ topics */

const Heading = ({ topic }: { topic: Node }) => <RichText content={topic.children.filter(isHeading)} />;
const wordsOf = (topic: Node): Node[] => topic.children.slice(topic.children.findIndex(isHeading) + 1);
/** The photo that some topics begin with */
const Photo = ({ topic }: { topic: Node }) => {
  const photo = topic.children.slice(0, topic.children.findIndex(isHeading));
  return (
    photo.length > 0 && (
      <div className="topic-photo">
        <RichText content={photo} />
      </div>
    )
  );
};
const Text = ({ topic }: { topic: Node }) => (
  <div className="topic-words">
    <RichText content={wordsOf(topic)} />
  </div>
);

/**
 * How many topics share the row of each. Every row is full, and of all ways to part the rows it takes the lowest
 * and most even: rows alike, no narrow column with many lines. `line` is how many letters go across the whole
 * width, `inset` how many of them each topic loses to its margins.
 */
function rowsOf(lengths: number[], line: number, inset: number, sizes: number[]): number[] {
  const best: { cost: number; rows: number[] }[] = [{ cost: 0, rows: [] }];
  for (let end = 1; end <= lengths.length; end++) {
    for (const size of sizes) {
      const before = best[end - size];
      if (!before) continue;
      const across = line / size - inset;
      const lines = lengths.slice(end - size, end).map((length) => length / across);
      const most = Math.max(...lines);
      const uneven = lines.reduce((sum, l) => sum + most - l, 0) / size;
      const unlike = Math.abs(size - (before.rows[before.rows.length - 1] || size));
      const cost = before.cost + 3 + most + 2 * Math.max(0, most - across / 5) + uneven / 2 + unlike;
      if (!best[end] || cost < best[end].cost) best[end] = { cost, rows: [...before.rows, ...Array(size).fill(size)] };
    }
  }
  return best[lengths.length]?.rows || lengths.map(() => 1);
}

/** The last topics of their rows: the thread of the steps goes no further there */
const endsOf = (rows: number[]): boolean[] => {
  let place = 0;
  return rows.map((size) => (place = (place % size) + 1) === size);
};

/** Not in the content: compose() gathers short topics into it */
export const Topics: Block = ({ topics, style }: any) => {
  if (style === 'fold') {
    // two columns on a wide screen: opening one moves only those under it. All are closed at first, or one column would
    // stand half empty beside the other
    const half = Math.ceil(topics.length / 2);
    return (
      <div className="topics topics--fold">
        <div className="topic-grid">
          {[topics.slice(0, half), topics.slice(half)].map((column: Node[], i) => (
            <div key={i}>
              {column.map((topic, j) => (
                <details className="topic" key={j}>
                  <summary>
                    <Heading topic={topic} />
                  </summary>
                  <Photo topic={topic} />
                  <Text topic={topic} />
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }
  const lengths = topics.map((topic: Node) => lengthOf(wordsOf(topic)));
  const inset = style === 'cards' ? 9 : 3;
  const narrow = rowsOf(lengths, 86, inset, [1, 2, 3]);
  const middle = rowsOf(lengths, 108, inset, [1, 2, 3]);
  const wide = rowsOf(lengths, 160, inset, [2, 3, 4]);
  const ends = style === 'steps' ? Object.entries({ narrow, middle, wide }).map(([name, rows]) => [` ends-${name}`, endsOf(rows)] as const) : [];
  return (
    <div className={`topics topics--${style || 'columns'}`}>
      <div className="topic-grid">
        {topics.map((topic: Node, i: number) => (
          <section className={`topic${ends.map(([name, last]) => (last[i] ? name : '')).join('')}`} style={{ '--place': i + 1, '--narrow': 12 / narrow[i], '--middle': 12 / middle[i], '--wide': 12 / wide[i] } as React.CSSProperties} key={i}>
            <Photo topic={topic} />
            <Heading topic={topic} />
            <Text topic={topic} />
          </section>
        ))}
      </div>
    </div>
  );
};
