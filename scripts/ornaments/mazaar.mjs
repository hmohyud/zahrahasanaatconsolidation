/**
 * Marble and gold for the pages about the mausoleum and the two Syednas (styles/looks/mazaar.css). Each
 * drawing is plain shapes for a CSS mask: its lines are solid, its washes thin, and the gold comes from
 * the ground they lie on.
 */
import { svg } from './tools.mjs';
import { dome } from './mazaar/dome.mjs';
import { lighthouse } from './mazaar/lighthouse.mjs';
import { nightSky } from './mazaar/night-sky.mjs';
import { paving } from './mazaar/paving.mjs';

/** Courses of white marble: beside every joint a line of light. A repeating tile */
function marble() {
  const [w, h] = [360, 160]; // one slab
  const joints = `M0 .5H${w}M0 ${h + 0.5}H${w}M${w / 4 + 0.5} 1V${h}M${(w * 3) / 4 + 0.5} ${h + 1}V${2 * h}`;
  return svg([0, 0, w, 2 * h], `<g fill='none'><path stroke='#fff' d='${joints}' transform='translate(1 1)'/><path stroke='#e4d8bf' d='${joints}'/></g>`, w, 2 * h);
}

export const variables = { 'orn-marble': marble() };
export const files = {
  'ribbed-dome': dome({ box: [0, 0, 720, 720], eye: [0.25, -0.2], height: 2.2, scale: 660, zenith: [589, 110] }),
  'ribbed-dome-phone': dome({ box: [-60, 0, 630, 160], eye: [0.2, -0.15], height: 2.2, scale: 560, zenith: [330, -271] }),
  paving: paving({ box: [0, 0, 760, 640], horizon: [20, -230], focus: 1050, eye: 4, turn: -7, shows: (x, y) => Math.hypot((760 - x) / 1.2, (640 - y) / 1.25) < 660 }),
  'paving-phone': paving({ box: [0, 0, 430, 190], horizon: [40, -130], focus: 520, eye: 3.1, turn: -7, shows: (x, y) => Math.hypot((430 - x) / 2.2, 190 - y) < 200 }),
  lighthouse: lighthouse({
    box: [0, 0, 900, 450],
    foot: [745, 408],
    size: 42,
    merlons: [[1, 2, 2, 1], [6, 2]],
    beams: [[166, 2.4], [181, 3.2], [194, 2], [-7, 3.4]],
    horizon: { level: 380, from: 0 },
    rows: [
      { from: 40, to: 960, level: 400, length: (t) => 44 + 26 * t, height: (t) => 3 + 32 * t ** 2 },
      { from: 10, to: 960, level: 424, length: (t) => 56 + 44 * t, height: (t) => 4 + 58 * t ** 2 },
      { from: -40, to: 980, level: 455, length: (t) => 70 + 80 * t, height: (t) => 5 + 96 * t ** 2.1 },
    ],
  }),
  'lighthouse-phone': lighthouse({
    box: [0, 0, 430, 216],
    foot: [330, 212],
    size: 23.8,
    merlons: [[1, 1, 1, 1], [4, 1]],
    beams: [[187, 2.4], [176, 3], [163, 2.2], [-6, 4]],
    horizon: { level: 181, from: 0 },
    rows: [
      { from: 0, to: 460, level: 194, length: (t) => 34 + 12 * t, height: (t) => 3 + 17 * t ** 1.6 },
      { from: -20, to: 470, level: 217, length: (t) => 46 + 34 * t, height: (t) => 4 + 46 * t ** 1.8 },
    ],
  }),
  'night-sky': nightSky({ box: [0, 0, 800, 600], still: [540, 200], turned: 42, radii: [40, 660, 124], seed: 7 }),
  'night-sky-faint': nightSky({ box: [0, 0, 800, 600], still: [540, 200], turned: 42, radii: [40, 660, 124], seed: 7, faint: [178, 396] }),
  'night-sky-phone': nightSky({ box: [0, 0, 430, 230], still: [292, 96], turned: 42, radii: [50, 330, 46], seed: 7 }),
};
