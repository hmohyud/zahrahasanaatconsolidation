/**
 * Gold from illuminated manuscripts and their bindings: large single pieces, each for one place in a section
 * (`ART` in lib/looks.mjs, styles/looks/illumination.css). Each has a file of its own in illumination/.
 */
import { carpet, carpetLow } from './illumination/carpet.mjs';
import { corner } from './illumination/corner.mjs';
import { headpiece } from './illumination/headpiece.mjs';
import { leaves } from './illumination/leaves.mjs';
import { markers, markersLow } from './illumination/markers.mjs';
import { medallion, finial } from './illumination/medallion.mjs';
import { ribbon, ribbonSmall } from './illumination/ribbon.mjs';
import { tree } from './illumination/tree.mjs';

const twice = (name, draw) => ({ [name]: draw('ivory'), [`${name}-dark`]: draw('dark') });

export const files = {
  ...twice('margin-tree', tree),
  ...twice('headpiece', headpiece),
  ...twice('page-corner', corner),
  ...twice('medallion', medallion),
  ...twice('medallion-finial', finial),
  ...twice('ribbon', ribbon),
  ...twice('ribbon-small', ribbonSmall),
  ...twice('carpet', carpet),
  ...twice('carpet-low', carpetLow),
  ...twice('markers', markers),
  ...twice('markers-low', markersLow),
  ...twice('leaves', leaves),
};
