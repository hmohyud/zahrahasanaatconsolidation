/**
 * What the two drawn looks of a card share (lib/looks.mjs: CARDS, "medallion" and "stem"): the box, its heading and the
 * sentences of its list, each with its number set large. lib/facts.ts reads the sentences, medallion.tsx and stem.tsx
 * draw them, styles/looks/facts.css sets the type.
 */
import React, { useId } from 'react';
import RichText from '../RichText';
import { cut, textOf } from '../../lib/compose';
import { readFact, type Fact } from '../../lib/facts';
import type { Card } from './cards';

type Node = any;
/** One point of the list: the words of its sentence, what stands under them, and what the sentence says */
export type Point = { words: Node[]; more: Node[]; text: string; fact: Fact };
/** How a look sets one point: its classes and variables, its drawing, and its words where they are not simply the sentence */
export type Place = { name?: string; style?: React.CSSProperties; drawing?: React.ReactNode; words?: React.ReactNode };

export const pointsOf = (list: Node): Point[] =>
  (list?.children || []).filter(Boolean).map((point: Node) => {
    const words: Node[] = point.children?.[0]?.children || [];
    const text = textOf(words);
    return { words, more: (point.children || []).slice(1), text, fact: readFact(text) };
  });

type Box = { card: Card; points: Point[]; name?: string; style?: React.CSSProperties; behind?: React.ReactNode; place: (point: Point, i: number) => Place };

/** Its number stands at its beginning, and more is said of it: in type alone these are two columns (styles/looks/register.css) */
const isRow = ({ text, fact: { figure } }: Point): boolean => !!figure && figure[0] < 15 && figure[1] < text.length;

/** `behind` is a drawing for the whole box. Every drawing is an svg with aria-hidden: the words say it all. The slanting
 *  sheen on their gold is one for the box, as the variable --sheen */
export function FactBox({ card: { look, head, list, rest }, points, name = '', style, behind, place }: Box) {
  const List = list.type;
  const sheen = useId();
  return (
    <div className={`highlight-card fact-box highlight-card--${look}`}>
      <div className={`facts ${name}`.trim()} style={{ '--sheen': `url(#${sheen})`, ...style } as React.CSSProperties}>
        <svg className="facts-sheen" aria-hidden="true" focusable="false">
          <linearGradient id={sheen} x2=".9" y2="1">
            {[0, 0.3, 0.52, 0.76, 1].map((offset) => <stop offset={offset} key={offset} />)}
          </linearGradient>
        </svg>
        {head.length > 0 && (
          <div className="highlight-head">
            <RichText content={head} />
          </div>
        )}
        {behind}
        <List role="list">
          {points.map((point, i) => {
            const { name = '', style, drawing, words } = place(point, i);
            return (
              <li className={`fact reveal ${isRow(point) ? 'fact--row ' : ''}${name}`.trim()} style={style} key={i}>
                {drawing}
                <div className="fact-words">
                  {words || <Sentence point={point} />}
                  <RichText content={point.more} />
                </div>
              </li>
            );
          })}
        </List>
        {rest.length > 0 && (
          <div className="highlight-rest">
            <RichText content={rest} />
          </div>
        )}
      </div>
    </div>
  );
}

/** What stays on one line in type of this size: "grades 5–8", "Phase 1", "six-month", "12 months", two short last words */
const WHOLE = /(?:\w+ )?\d+[-–]\d+|[A-Z]\w+ \d+|(?:\w+[-–])+\w+|\d[\d.,]* \w{1,8}(?: \S{1,6}$)?|\S{1,8} \S{1,8}$/.source;
/** With what stands before it and the space after it, unless that is the space before the next */
const PIECES = new RegExp(`(^|[\\s(])(${WHOLE})( (?!${WHOLE})|)`);

/** The words of a point from one letter to another */
export function Words({ of: { words, text }, from = 0, to = text.length }: { of: Point; from?: number; to?: number }) {
  let end = from;
  return (
    <span>
      {text.slice(from, to).split(PIECES).map((piece, i) => {
        const content = <RichText content={cut(words, end, (end += piece.length))} />;
        if (i % 4 === 2 && piece.length < 21) return <span className="unbroken" key={i}>{content}</span>;
        // without <wbr> Chrome does not end a balanced line here; the editor finds it only in an element with words (cms/admin/text)
        if (i % 2 && piece === ' ') return <span key={i}>{content}<wbr /></span>;
        return <React.Fragment key={i}>{content}</React.Fragment>;
      })}
    </span>
  );
}

/** How wide the letters of the display type are, in em: an M is more than three times as wide as an i */
const WIDTHS: [RegExp, number][] = [[/[ ,.'’]/, 0.24], [/[ijl]/, 0.27], [/[frstIJ-]/, 0.35], [/[ace]/, 0.42], [/[gvxyz0-9]/, 0.46], [/[MW]/, 0.92], [/[mGHNOQ]/, 0.77], [/[wA-Z]/, 0.7]];
const widthOf = (said: string): number => Math.round(Array.from(said).reduce((sum, letter) => sum + (WIDTHS.find(([of]) => of.test(letter))?.[1] ?? 0.51), 0) * 100) / 100;

/** Its number, set large; styles/looks/facts.css fits it into the column */
export function Figure({ of: { words, text }, from, to }: { of: Point; from: number; to: number }) {
  const said = text.slice(from, to);
  return (
    <b className={`fact-figure${/[gjpqy,;]/.test(said) ? ' deep' : ''}`} style={{ '--ems': widthOf(said) } as React.CSSProperties}>
      <RichText content={cut(words, from, to)} />
    </b>
  );
}

/** Its sentence, whole and in its order, with the number set large */
export function Sentence({ point }: { point: Point }) {
  const { words, text, fact } = point;
  if (!fact.figure) return <Words of={point} />;
  const [from, to] = fact.figure;
  const space = (i: number) => text[i] === ' ' && <span className="fact-space"><RichText content={cut(words, i, i + 1)} /></span>;
  return (
    <>
      <Words of={point} to={text.slice(0, from).trimEnd().length} />
      {space(from - 1)}
      <Figure of={point} from={from} to={to} />
      {space(to)}
      <Words of={point} from={text.length - text.slice(to).trimStart().length} />
    </>
  );
}
