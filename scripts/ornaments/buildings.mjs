/**
 * Seven drawings from the buildings of Fatimid Cairo, each a file of its own in ./buildings/, and each drawn three
 * times: beside a page's opening words on ivory (lib/looks.mjs: DRAWINGS), about 7 wide by 5 high; `header`, behind
 * a page's title on green (HEADERS), as high as the band and nearly twice as wide; and `small`, that one again for
 * phones and for the tile beside a link, plainer and with heavier lines. All have their weight on the right and
 * dissolve to the left, towards the words.
 */
import * as courtyard from './buildings/courtyard.mjs';
import * as knocker from './buildings/knocker.mjs';
import * as door from './buildings/door.mjs';
import * as arches from './buildings/arches.mjs';
import * as tree from './buildings/tree.mjs';
import * as niche from './buildings/niche.mjs';
import * as dome from './buildings/dome.mjs';

const drawings = Object.entries({ courtyard, knocker, door, arches, tree, niche, dome });
export const emblems = Object.fromEntries(drawings.map(([name, drawn]) => [name, drawn.default]));
export const files = Object.fromEntries(drawings.flatMap(([name, drawn]) => [[`header-${name}`, drawn.header], [`header-${name}-small`, drawn.small]]));
