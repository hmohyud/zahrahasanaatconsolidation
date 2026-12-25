/**
 * Plants in gold, each a single piece for one kind of place, rooted in an edge of the window and off balance on purpose:
 * drawn once for a wide screen, where it stands beside the words, and once more for a phone; the climber a third time, as tall as
 * a form. They are shapes only (black, more or less see-through): the site uses them as masks over a sheet of gold, so one drawing
 * serves every ground. styles/looks/arabesque.css says where each stands. The tools are in scripts/ornaments/arabesque.mjs.
 */
import { scrollWide, scrollLow } from './plants/scroll.mjs';
import { palmWide, palmLow } from './plants/palm.mjs';
import { wheatWide, wheatLow } from './plants/wheat.mjs';
import { grapesWide, grapesLow } from './plants/grapes.mjs';
import { climberWide, climberLow, climberTall } from './plants/climber.mjs';
import { blossomWide, blossomLow } from './plants/blossom.mjs';
import { meadowWide, meadowLow } from './plants/meadow.mjs';
import { sprigWide, sprigLow } from './plants/sprig.mjs';

export const files = {
  'plant-scroll': scrollWide(),
  'plant-scroll-low': scrollLow(),
  'plant-palm': palmWide(),
  'plant-palm-low': palmLow(),
  'plant-wheat': wheatWide(),
  'plant-wheat-low': wheatLow(),
  'plant-grapes': grapesWide(),
  'plant-grapes-low': grapesLow(),
  'plant-climber': climberWide(),
  'plant-climber-low': climberLow(),
  'plant-climber-tall': climberTall(),
  'plant-blossom': blossomWide(),
  'plant-blossom-low': blossomLow(),
  'plant-meadow': meadowWide(),
  'plant-meadow-low': meadowLow(),
  'plant-sprig': sprigWide(),
  'plant-sprig-low': sprigLow(),
};
