/**
 * Single pieces for three pages, each drawn for one place (styles/looks/roots.css puts them there):
 * About, the Centre and Community Outreach.
 */
import { astrolabe, astrolabeNarrow, astrolabePhone } from './roots/astrolabe.mjs';
import { canopy, canopyNarrow, canopyPhone } from './roots/canopy.mjs';
import { court } from './roots/court.mjs';
import { doors, doorsPhone } from './roots/doors.mjs';
import { house, housePhone } from './roots/house.mjs';
import { quarter, quarterPhone } from './roots/quarter.mjs';

/* The lane in two drawings that lie on each other: its lines, and under them the light of its lamps (styles/looks/moments.css) */
const [lane, lanePhone] = [doors(), doorsPhone()];

export const files = {
  canopy: canopy(),
  'canopy-narrow': canopyNarrow(),
  'canopy-phone': canopyPhone(),
  astrolabe: astrolabe(),
  'astrolabe-narrow': astrolabeNarrow(),
  'astrolabe-phone': astrolabePhone(),
  house: house(),
  'house-phone': housePhone(),
  quarter: quarter(),
  'quarter-phone': quarterPhone(),
  doors: lane.dark,
  'doors-lights': lane.lights,
  'doors-phone': lanePhone.dark,
  'doors-lights-phone': lanePhone.lights,
  court: court(),
};
