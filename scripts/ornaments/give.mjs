/**
 * Single pieces for the pages where the site asks something of people, and where people ask it for help.
 * Each is drawn for one place (styles/looks/give.css) and used as a mask, so its gold, light on a dark
 * ground and deep on a light one, comes from the section it stands in.
 */
import { bridgeLow, bridgeOfStones } from './give/bridge.mjs';
import { ears, earsLow } from './give/ears.mjs';
import { ropeLow, ropeMid, ropeOfSeven } from './give/rope.mjs';
import { sunlight, sunlightLow, sunlightMid } from './give/sunlight.mjs';

export const files = { ears: ears(), 'ears-low': earsLow(), sunlight: sunlight(), 'sunlight-mid': sunlightMid(), 'sunlight-low': sunlightLow(), rope: ropeOfSeven(), 'rope-mid': ropeMid(), 'rope-low': ropeLow(), bridge: bridgeOfStones(), 'bridge-low': bridgeLow() };
