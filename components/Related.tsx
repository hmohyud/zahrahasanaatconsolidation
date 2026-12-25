/** The links that close a page, each with the photo, or the gold pattern, of the page it leads to */
import React from 'react';
import { filling, pictureProps, sizes } from '../lib/picture';
import { link } from '../lib/url';
import { said } from '../lib/words';
import type { Tile } from '../lib/content';

type Props = {
  title?: string | null;
  links: { label?: string | null; href?: string | null }[];
  look: string;
  /** By the address of the link; one that leaves the site has none */
  tiles: Record<string, Tile>;
  /** Whether this site has drawings (lib/looks.mjs: drawsGold) */
  drawn: boolean;
};

/** The patterns that fill a row from end to end. The others lean to one side, and would leave some of its tiles bare */
const FILL = ['lattice', 'arcade', 'palmettes', 'rosette', 'roundel', 'keel', 'wheel'];

/** Two of the looks are tall pictures and something more: they climb if three to five of them stand in one row, and stand in
 *  a court if this site has drawings */
const classFor = (look: string, count: number, drawn: boolean) => {
  if (look === 'rising') return `related--tall${count > 2 && count < 6 ? ' related--rising' : ''}`;
  if (look === 'court') return `related--tall${drawn ? ' related--court' : ''}`;
  return `related--${look}`;
};

/** How high the pictures of each look are in windows up to 719, 959 and 1239px wide, in hundredths of the window, and in wider ones,
 *  as a part of the page's width (styles/looks/pieces.css; rising in give.css, court in roots.css) */
const HIGH: Record<string, number[]> = { tiles: [26, 36, 27, 0.22], tall: [26, 40, 31, 0.345], rising: [26, 40, 28, 0.315], court: [26, 40, 27, 0.31] };
/** And how many of them stand in a row, by how many there are (--across in pieces.css) */
const ACROSS = [[1, 1, 1], [2, 2, 2], [3, 3, 3], [2, 4, 4], [3, 3, 5], [3, 3, 6], [3, 4, 4], [3, 4, 4], [3, 3, 5]];

/** How wide a photo is drawn. Most tiles are higher than their photo would be, so that it is their height that counts */
function drawnAt({ picture, zoom }: NonNullable<Tile['photo']>, look: string, i: number, count: number): string {
  if (!HIGH[look]) return sizes([[[719, 45], [959, 30]], { page: 0.2 }]);
  // the last row has fewer, and they are as wide as it needs
  const [two, three, four] = (ACROSS[count - 1] || [3, 3, 3]).map((across) => Math.min(across, count - i + (i % across)));
  const [a, b, c, d] = [30, 90 / two, 90 / three, 1 / four].map((wide, n) => filling(picture, wide, HIGH[look][n], zoom));
  return sizes([[[719, a], [959, b], [1239, c]], { page: d }]);
}

export default function Related({ title, links, look, tiles, drawn }: Props) {
  if (!links.length) return null;
  const pictures = links.map((l): Tile => {
    const { photo, ornament } = tiles[l.href || ''] || { photo: null, ornament: 'lattice' };
    return { photo, ornament: drawn ? ornament : 'plain' };
  });
  // several of one such pattern are a single large drawing, which runs through them as through the panels of a screen
  const isShared = (one: Tile) => !one.photo && FILL.includes(one.ornament) && pictures.some((p) => p !== one && !p.photo && p.ornament === one.ornament);
  return (
    <div className={`related ${classFor(look, links.length, drawn)}`}>
      <h2 className="related-title">{title}</h2>
      <div className={`related-links related-links--${links.length}`}>
        {links.map((l, i) => {
          const { photo, ornament } = pictures[i];
          return (
            <a href={link(l.href)} style={{ '--i': i } as React.CSSProperties} key={i}>
              <span className={`tile tile--${photo ? 'photo' : ornament}${isShared(pictures[i]) ? ' tile--shared' : ''}`}>
                {photo && <img {...pictureProps(photo.src, photo.picture, drawnAt(photo, look, i, links.length))} style={{ '--focus': photo.focus || undefined, '--zoom': photo.zoom || undefined } as React.CSSProperties} alt="" loading="lazy" />}
              </span>
              <span className="related-label">{said(l.label)}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
