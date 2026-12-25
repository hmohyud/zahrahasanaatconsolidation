/**
 * Single pieces from the buildings, the metalwork and the cloth of Fatimid Cairo, each a drawing for one
 * important place, off balance on purpose. They are shapes only (black, more or less see-through): the site
 * uses them as masks over a sheet of gold, so one drawing serves every ground. styles/looks/relics.css
 * says where each stands. Drawn for words on the left; for words on the right the page mirrors them.
 */
import { cloth } from './relics/cloth.mjs';
import { filigree } from './relics/filigree.mjs';
import { lamps } from './relics/lamps.mjs';
import { roofs } from './relics/roofs.mjs';
import { threads } from './relics/threads.mjs';
import { wall } from './relics/wall.mjs';
import { water } from './relics/water.mjs';

export const files = { cloth: cloth(), filigree: filigree(), lamps: lamps(), roofs: roofs(), threads: threads(), wall: wall(), water: water() };
