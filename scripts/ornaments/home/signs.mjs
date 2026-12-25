/**
 * Signs for a programme that has no photo, in the double line of the cord that runs through the opening statement.
 * They stand in one row, in the order of HOME_SIGNS in lib/looks.mjs, and styles/home.css shows one of them.
 */
import { painted } from './plant.mjs';
import { range } from './tools.mjs';

const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const ray = (a, from, to) => { const at = (r) => `${(12 + r * Math.sin(a)).toFixed(2)} ${(12 - r * Math.cos(a)).toFixed(2)}`; return `M${at(from)}L${at(to)}`; };
/** each 24 by 24: its lines, and its points */
const SIGNS = {
  book: ['M12 6.6C10 4.7 6.6 4.1 2.6 4.5V18.6C6.6 18.2 10 18.9 12 20.5C14 18.9 17.4 18.2 21.4 18.6V4.5C17.4 4.1 14 4.7 12 6.6V20.5'],
  globe: [`${ring(12, 12, 9.4)}M2.6 12H21.4M12 2.6C17.2 7.7 17.2 16.3 12 21.4C6.8 16.3 6.8 7.7 12 2.6Z`],
  heart: ['M12 20.6C6.4 16.6 2.6 13 2.6 8.9C2.6 5.9 4.8 3.9 7.4 3.9C9.4 3.9 11.1 5 12 6.9C12.9 5 14.6 3.9 16.6 3.9C19.2 3.9 21.4 5.9 21.4 8.9C21.4 13 17.6 16.6 12 20.6Z'],
  coin: [ring(8.7, 13.2, 6.1) + ring(15.3, 10.8, 6.1), [[8.7, 13.2], [15.3, 10.8]]],
  shield: ['M12 2.6L20 5.4V11.6C20 16.5 16.7 19.7 12 21.5C7.3 19.7 4 16.5 4 11.6V5.4Z', [[12, 11.6]]],
  home: ['M2.8 11L12 3.2L21.2 11M5 9.2V20.6H19V9.2M9.6 20.6V15.2A2.4 2.4 0 0 1 14.4 15.2V20.6'],
  leaf: ['M4.4 20.4C4.8 11.2 9 4.6 20 3.6C20.6 13.4 15.6 18.8 7.2 17.4M4.4 20.4C7.2 15 11 11.2 15.2 8.6'],
  users: [ring(12, 8.4, 5.2) + ring(8.2, 15, 5.2) + ring(15.8, 15, 5.2), [[12, 6], [6, 16.4], [18, 16.4]]],
  sun: [ring(12, 12, 4.4) + range(11, 0, 11).map((i) => ray((i * Math.PI) / 6, i % 2 ? 7 : 6.8, i % 2 ? 8.6 : 10)).join(''), [[12, 12]]],
  hands: ['M9.8 6.4L14.6 11.2Q15.4 12 14.6 12.8L9.8 17.6Q9 18.4 8.2 17.6L3.4 12.8Q2.6 12 3.4 11.2L8.2 6.4Q9 5.6 9.8 6.4ZM15.8 6.4L20.6 11.2Q21.4 12 20.6 12.8L15.8 17.6Q15 18.4 14.2 17.6L9.4 12.8Q8.6 12 9.4 11.2L14.2 6.4Q15 5.6 15.8 6.4Z'],
};

export const signs = () => {
  const all = Object.values(SIGNS).map(([d, points = []], i) => `<g transform='translate(${24 * i} 0)'>` +
    // a wide line with a dark one on it is a double line, open where two of them cross
    `<path d='${d}'/><path d='${d}' stroke='#000' stroke-width='.44'/>${points.map(([x, y]) => `<circle cx='${x}' cy='${y}' r='.5' fill='#fff' stroke='none'/>`).join('')}</g>`);
  return { 'home-signs': painted([0, 0, 24 * all.length, 24], all, { wash: 'none', line: 0.74 }) };
};
