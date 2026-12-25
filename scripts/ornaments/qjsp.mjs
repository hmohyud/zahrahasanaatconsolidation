/** For the pages of the Qutbi Jubilee Scholarship Program: illumination and learning */
import { f, at, beads, gold, svg, tint } from './tools.mjs';
import { binding } from './qjsp/binding.mjs';
import * as olive from './qjsp/olive.mjs';
import * as papyrus from './qjsp/papyrus.mjs';

/** The ring around the number of a step, as around the verse markers of illuminated Qur'ans: ten lobes, a grain in each */
function numeral(ground) {
  const lobes = Array.from({ length: 10 }, (_, i) => {
    const [a, b] = [at(23, 36 * i + 18), at(23, 36 * i + 54)];
    return `${i ? '' : `M${f(a[0])} ${f(a[1])}`}A7.3 7.3 0 0 1 ${f(b[0])} ${f(b[1])}`;
  }).join('');
  return svg(
    [-29, -29, 58, 58],
    `<defs>${gold('g', ground, 150)}</defs><g fill='none' stroke='url(#g)' stroke-width='1.1'><path d='${lobes}Z'/><circle r='19.6' stroke-width='.8' ${tint(ground, 0.1)}/>${beads(23.1, 10, 1.9)}<g transform='rotate(18)'>${beads(27.4, 10, 1.6)}</g></g>`,
  );
}

export const variables = { 'orn-numeral': numeral('ivory'), 'orn-numeral-dark': numeral('dark') };
export const files = { papyrus: papyrus.wide(), 'papyrus-low': papyrus.low(), olive: olive.wide(), 'olive-low': olive.low(), binding: binding(), 'binding-low': binding(true) };
