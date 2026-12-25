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
  doors: doors(),
  'doors-phone': doorsPhone(),
  court: court(),
};
