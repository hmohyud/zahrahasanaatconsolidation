/**
 * Gold drawings to stand beside a page's opening words (lib/looks.mjs: DRAWINGS): things from the workshops
 * of Fatimid Cairo, each for the work its page tells of. The thing itself stands at the right, true and
 * symmetrical; what belongs to it reaches over to the left, towards the words, and grows fainter there.
 *
 *   bowl      lustre bowl, with ears of wheat leaning out of it       (meals)
 *   jar       albarello under its tied cloth, chamomile beside it     (medical care)
 *   ewer      rock crystal ewer, four beakers waiting beside it       (service)
 *   vase      a bough in flower reaching far out of its vase          (giving)
 *   lantern   pierced brass on its chains, its light on the wall      (outreach)
 *   lotus     open on its water line, with bud, leaf and seed pod     (wellness)
 *   table     round tray table from above, its circle of seats widening (Humrahe Khair)
 *   loom      a band of tiraz half woven, its yarn lying beside it   (livelihoods)
 *
 * One file each in scripts/ornaments/vessels/. They share its shapes.mjs (curves and paint), turned.mjs
 * (round vessels in true perspective) and leaves.mjs (palmettes, and leaves that find their own place).
 */
import bowl from './vessels/bowl.mjs';
import jar from './vessels/jar.mjs';
import ewer from './vessels/ewer.mjs';
import vase from './vessels/vase.mjs';
import lantern from './vessels/lantern.mjs';
import lotus from './vessels/lotus.mjs';
import table from './vessels/table.mjs';
import loom from './vessels/loom.mjs';

export const emblems = { bowl, jar, ewer, vase, lantern, lotus, table, loom };
