/**
 * Single pieces of geometry, each made for one kind of place beside or around a section's words
 * (lib/looks.mjs: ART; styles/looks/girih.css says where each stands). They are drawn as plain shapes and
 * used as masks over the section's --gold-line, so one drawing serves the light and the dark grounds. Each
 * has a small drawing too, for phones and for where the words leave less room.
 */
import { inlay } from './girih/inlay.mjs';
import { knots } from './girih/knots.mjs';
import { screen } from './girih/screen.mjs';
import { stardome } from './girih/stardome.mjs';
import { tiles } from './girih/tiles.mjs';
import { vault } from './girih/vault.mjs';

export const files = { ...inlay(), ...tiles(), ...stardome(), ...screen(), ...vault(), ...knots() };
