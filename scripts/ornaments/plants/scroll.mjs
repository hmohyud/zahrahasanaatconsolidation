/** A running scroll of split leaves: low at one side, it swells on its way and rises at the other. */
import { mix, clamp, through, Plant, Sheet } from '../arabesque.mjs';

export const scrollWide = () => {
  const p = new Plant({
    field: [[-70, 548], [150, 528], [420, 492], [700, 452], [860, 400], [960, 310], [1040, 190], [1120, 80], [1200, 10], [1290, -10], [1450, -10], [1450, 594], [-70, 594]],
    seed: 3,
    air: 0.13,
    // it swells on its way: small at the left, full size at the right
    scale: ([x]) => mix(0.26, 1, clamp((x + 50) / 1050) ** 1.5),
  });
  const main = p.stem(through([[-50, 570], [-8, 588], [30, 566], [68, 545], [108, 566], [150, 588], [200, 560], [248, 530], [300, 560], [352, 586], [412, 545], [470, 506], [535, 548], [598, 585], [672, 528], [742, 473], [820, 528], [900, 584], [1010, 560], [1086, 470], [1120, 370], [1190, 300], [1245, 230], [1262, 150]]), [1.3, 2.6, 4.6, 3.4, 1.8]);
  p.close(main, [1228, 78], 48, -1, { end: 'trefoil' });
  p.curl({ most: 132, least: 56, end: ({ R }) => (R > 50 ? 'half' : 'trefoil') });
  const right = ([x]) => x > 330;
  p.dress({ most: 130, least: 78, kinds: ({ st, s }) => (st.turn === s ? ['half'] : ['split', 'half']), where: right, many: 34 });
  p.tendrils({ most: 30, least: 15, many: 14, where: right });
  p.dots({ least: 15, many: 14, where: right });
  return p.onto(new Sheet([0, 0, 1440, 600])).svg({ tol: 0.25 });
};
export const scrollLow = () => {
  const p = new Plant({
    field: [[-40, 150], [60, 134], [150, 112], [220, 70], [280, 16], [330, 6], [400, 6], [400, 196], [-40, 196]],
    seed: 5,
    air: 0.13,
    scale: ([x]) => mix(0.5, 1, clamp(x / 300)),
  });
  const main = p.stem(through([[-30, 186], [8, 172], [44, 156], [84, 176], [122, 190], [170, 160], [214, 134], [262, 168], [300, 170], [318, 120], [336, 84]]), [1.4, 3, 1.6]);
  p.close(main, [354, 50], 34, 1, { end: 'half' });
  p.curl({ most: 54, least: 22, end: ({ R }) => (R > 24 ? 'half' : 'trefoil') });
  p.dress({ most: 60, least: 34, kinds: ({ st, s }) => (st.turn === s ? ['half'] : ['split', 'half']), every: 6, many: 14 });
  p.tendrils({ most: 14, least: 9, many: 4 });
  p.dots({ least: 9, many: 8 });
  return p.onto(new Sheet([0, 0, 390, 200])).svg({ tol: 0.25 });
};
