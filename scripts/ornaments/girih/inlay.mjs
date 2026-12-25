import { svg } from '../tools.mjs';
import { apart, from, pattern } from '../girih.mjs';

/** Inlaid wood: ten-pointed stars held by straps in the corner; past them the pieces lie alone, smaller and
 *  smaller, down to grains near the words */
export function inlay() {
  const large = [0, 0, 672, 640];
  const small = [0, 0, 390, 112];
  return {
    'girih-inlay': svg(large, apart(pattern({ tiling: 'ten', scale: 46, at: [642, 74], box: large }), { value: from([672, 0], [690, 760]) })),
    'girih-inlay-small': svg(small, apart(pattern({ tiling: 'ten', scale: 25, at: [362, 40], box: small }), { value: from([390, -6], [404, 112], 2.1), width: 4, line: 1.15, whole: 0.4 })),
  };
}
