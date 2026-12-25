/**
 * Nine plants for the ends of the stories, one for what each story is about. Every one comes in from the right edge of the window and
 * hangs over into what follows, each in the way it grows: crooked, bowed, jointed, thorny, trailing. They stand in the same place
 * as the pomegranate (styles/stories.css, "The end"): a wide drawing, and one composed anew for phones and tablets.
 */
import { almondWide, almondSmall } from './plants/almond.mjs';
import { caneWide, caneSmall } from './plants/cane.mjs';
import { citronWide, citronSmall } from './plants/citron.mjs';
import { datesWide, datesSmall } from './plants/dates.mjs';
import { jasmineWide, jasmineSmall } from './plants/jasmine.mjs';
import { miswakWide, miswakSmall } from './plants/miswak.mjs';
import { nigellaWide, nigellaSmall } from './plants/nigella.mjs';
import { oliveWide, oliveSmall } from './plants/olive.mjs';
import { riceWide, riceSmall } from './plants/rice.mjs';

export const files = {
  'ending-almond': almondWide(),
  'ending-almond-small': almondSmall(),
  'ending-cane': caneWide(),
  'ending-cane-small': caneSmall(),
  'ending-citron': citronWide(),
  'ending-citron-small': citronSmall(),
  'ending-dates': datesWide(),
  'ending-dates-small': datesSmall(),
  'ending-jasmine': jasmineWide(),
  'ending-jasmine-small': jasmineSmall(),
  'ending-miswak': miswakWide(),
  'ending-miswak-small': miswakSmall(),
  'ending-nigella': nigellaWide(),
  'ending-nigella-small': nigellaSmall(),
  'ending-olive': oliveWide(),
  'ending-olive-small': oliveSmall(),
  'ending-rice': riceWide(),
  'ending-rice-small': riceSmall(),
};
