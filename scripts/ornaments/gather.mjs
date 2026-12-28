/**
 * Single pieces for the pages of Humrahe Khair and Taqreeb, each drawn for one place and used nowhere
 * else. How they are set into their sections: styles/looks/gather.css.
 */
import { boats } from './gather/boats.mjs';
import { circles } from './gather/circles.mjs';
import { columns } from './gather/columns.mjs';
import { rays } from './gather/rays.mjs';
import { ribbons } from './gather/ribbons.mjs';
import { road } from './gather/road.mjs';
import { files as roadOn } from './gather/road-on.mjs';
import { streams } from './gather/streams.mjs';
import { table } from './gather/table.mjs';
import { trunk } from './gather/trunk.mjs';

export const files = {
  'gather-boats': boats('ivory', [-280, -40, 1080, 840]),
  'gather-circles': circles('dark', [-760, -110, 760, 1120], [
    { centre: [-60, 330], space: 27, count: 16, line: [1.1, ''], petals: 12 },
    { centre: [-345, 640], space: 19, count: 13, line: [1.7, '0 5'], petals: 8 },
    { centre: [-450, 210], space: 15, count: 10, line: [0.9, '9 5'], petals: 5 },
    { centre: [-90, 790], space: 23, count: 9, line: [0.8, ''], petals: 10 },
  ]),
  'gather-columns': columns('ivory'),
  'gather-rays': rays('dark', [0, 0, 1240, 1120], { focus: [46, 1000], rise: 45, radius: 165, count: 29, open: 0.9 }),
  'gather-ribbons': ribbons(
    [0, 0, 340, 176],
    { points: [[-30, 34], [36, 38], [104, 76], [178, 122], [252, 146], [340, 158]], wide: 44, woven: 0.76, threads: 7 },
    { points: [[60, 220], [84, 160], [130, 100], [190, 58], [252, 37], [324, 27]], wide: 32, woven: 0.7, threads: 6 },
  ),
  'gather-ribbons-tall': ribbons(
    [0, 0, 270, 270],
    { points: [[-30, 52], [26, 58], [78, 104], [122, 168], [176, 216], [262, 236]], wide: 48, woven: 0.76, threads: 7 },
    { points: [[26, 320], [42, 250], [82, 172], [134, 104], [192, 62], [262, 40]], wide: 35, woven: 0.72, threads: 6 },
  ),
  'gather-road': road('dark', [860, 2100]),
  ...roadOn,
  'gather-streams': streams('ivory', [0, -1150, 600, 3450]),
  'gather-table': table('dark', [-1000, -640, 1500, 840]),
  'gather-trunk': trunk('ivory', [0, 0, 640, 1060], [70, 530], 62),
};
