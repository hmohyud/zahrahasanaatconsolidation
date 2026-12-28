/**
 * The homepage's drawings (styles/home.css), each made for one place on it and used nowhere else. One idea joins
 * them: a point is a person, a line what joins them.
 *
 *   home-lattice     welcome: stars out of single points (below); -tall for a tablet held upright
 *   home-hub -loops -arch -growth -run   the four thoughts, drawn by one cord (home/frieze.mjs)
 *   home-stair       the programme of grants, which has no photo: a staircase in two flights (home/stair.mjs)
 *   home-signs       ten quiet signs, for any other that has none (home/signs.mjs)
 *   home-tree -plait figures and outreach: strands plaited under the photo, that go up as the trunk of the tree
 *                    round the largest figure (home/tree.mjs)
 *   home-doors       the call: seven doorways, light in the last (home/doorway.mjs)
 *
 * Those that end in -phone are drawn for the measure of a phone.
 */
import { svg } from './tools.mjs';
import { drawn, from, pattern } from './girih.mjs';
import { doors, doorsPhone } from './home/doorway.mjs';
import { frieze } from './home/frieze.mjs';
import { signs } from './home/signs.mjs';
import { stairs } from './home/stair.mjs';
import { trees } from './home/tree.mjs';

/** Welcome: a lattice of twelve-pointed stars, whole in the upper left corner and undone towards the words
 *  into single lines, circles, open arcs and points. One radius runs on, level, to the heading's first line. */
const wide = [0, 0, 760, 720];
const tall = [0, 0, 760, 1040]; // on a tablet held upright it goes down along the words
/** On a phone there is room for one row of them: a star that grows in from the left edge, and what it is made of */
const phone = [0, 0, 390, 164];
const row = 82;

export const files = {
  ...frieze(),
  ...trees(),
  ...stairs(),
  ...signs(),
  'home-doors': doors('dark'),
  'home-doors-light': doors('light'), // lies under it (styles/home.css)
  'home-doors-phone': doorsPhone(),
  'home-lattice': svg(
    wide,
    drawn(pattern({ tiling: 'twelve', scale: 54, at: [0, -28], box: wide }), { value: from([0, -28], [800, 850], 1.35), steps: { circles: 0.28 } }) +
      "<path d='M503.8 146.5H593' stroke='#000' stroke-width='.8' opacity='.85'/><circle cx='596' cy='146.5' r='3'/>",
  ),
  'home-lattice-tall': svg(
    tall,
    drawn(pattern({ tiling: 'twelve', scale: 54, at: [0, -28], box: tall }), {
      width: 6.6,
      line: 1.5,
      fine: 0.95,
      value: from([0, 40], [660, 1180], 1.4),
      steps: { whole: 0.64, circles: 0.28, arcs: 0.17, points: 0.06 },
    }) + "<path d='M503.8 146.5H593' stroke='#000' stroke-width='1' opacity='.85'/><circle cx='596' cy='146.5' r='3.6'/>",
  ),
  'home-lattice-phone': svg(
    phone,
    drawn(pattern({ tiling: 'twelve', scale: 34, at: [28, row], box: phone }), {
      width: 4.6,
      line: 1.15,
      value: ([x, y]) => (Math.abs(y - row) < 30 ? 1 - x / 420 : -1),
      steps: { whole: 0.8, lines: 0.5, tiles: 1, circles: 0.2, arcs: 0.02, points: 0 },
    }),
  ),
};
