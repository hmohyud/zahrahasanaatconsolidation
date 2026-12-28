/** The endings that are things people make and use: each a module in objects/, with a wide drawing and a small one */
import * as globe from './objects/globe.mjs';
import * as key from './objects/key.mjs';
import * as lantern from './objects/lantern.mjs';
import * as letters from './objects/letters.mjs';
import * as needle from './objects/needle.mjs';
import * as optics from './objects/optics.mjs';
import * as parasol from './objects/parasol.mjs';
import * as pen from './objects/pen.mjs';
import * as star from './objects/star.mjs';

export const files = Object.fromEntries(Object.entries({ needle, pen, globe, star, lantern, key, parasol, optics, letters }).flatMap(([name, { wide, small }]) => [[`ending-${name}`, wide], [`ending-${name}-small`, small]]));
