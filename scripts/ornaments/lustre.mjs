/**
 * Single pieces from the workshops of Fatimid Cairo: lustre pottery, rock crystal, cut glass, ivory and
 * inlaid metal. Each is composed for one kind of place and chosen as a section's gold (lib/looks.mjs: ART);
 * styles/looks/lustre.css says where it stands. They are plain shapes, stronger and fainter, used as a mask:
 * the gold is that of the ground they lie on. Each has a file of its own in lustre/. The bowl that is still being
 * painted stands behind a page's title (HEADERS, styles/looks/headers-drawn.css) and brings its own gold.
 */
import { bowl } from './lustre/bowl.mjs';
import { crystal } from './lustre/crystal.mjs';
import { glass } from './lustre/glass.mjs';
import { brass } from './lustre/brass.mjs';
import { ivory } from './lustre/ivory.mjs';
import { shards } from './lustre/shards.mjs';
import { beads } from './lustre/beads.mjs';
import { jars } from './lustre/jars.mjs';
import * as dish from './lustre/dish.mjs';

export const files = { lustre: bowl(), crystal: crystal(), glass: glass(), brass: brass(), ivory: ivory(), shards: shards(), beads: beads(), jars: jars(), 'header-dish': dish.header, 'header-dish-small': dish.small };
