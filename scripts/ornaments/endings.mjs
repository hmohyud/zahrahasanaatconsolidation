/** What the stories end with, each a wide drawing and a small one (lib/looks.mjs: ENDINGS): ending-<name> and ending-<name>-small,
 *  gathered from every file in endings/ */
import { readdirSync } from 'node:fs';

export const files = {};
for (const name of readdirSync(new URL('endings/', import.meta.url)).sort()) if (name.endsWith('.mjs')) Object.assign(files, (await import(`./endings/${name}`)).files);
