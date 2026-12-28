/** The single pieces of the pages Education, Grants & Livelihoods and Art Wellness Workshop, a file for each in
 *  learn/. Each is drawn twice: for the wide page, and (-s) for a phone's single column */
import { kites, kitesSmall } from './learn/kites.mjs';
import { library, librarySmall } from './learn/library.mjs';
import { painting, paintingSmall } from './learn/painting.mjs';
import { steelyard, steelyardSmall } from './learn/steelyard.mjs';

const flight = kites(); // the roof with the reel, and what is in the sky (looks/moments.css)

export const files = {
  library: library(),
  'library-s': librarySmall(),
  kites: flight.roof,
  'kites-sky': flight.sky,
  'kites-s': kitesSmall(),
  steelyard: steelyard(),
  'steelyard-far': steelyard(760),
  'steelyard-s': steelyardSmall(),
  painting: painting(),
  'painting-s': paintingSmall(),
};
