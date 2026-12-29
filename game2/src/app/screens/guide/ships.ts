/** The chapter on ships: what a hull tells about them, and what their shape has earned. */
import { APART, LEVELS, MOD_IDS, MODIFIERS, perLevel, SOURCES, type ModId, type Source } from '../../../core/ship/modifiers.ts';
import { lamps } from '../../pieces.ts';
import { plated } from '../../ships/ship-card.ts';
import { SOURCE_NAMES } from '../../ships/words.ts';
import { h } from '../../ui.ts';
import { shown } from './flying.ts';
import { sample, showing, TYPES } from './samples.ts';

const HOW: Record<Source, string> = {
  mixed: 'Earned when the fields are so mixed up that the biggest parts don’t fit. Scouts only use small parts, so only frigates and cruisers can earn it.',
  apart: `Earned when every weapon and engine stands away from the next one, with ${LEVELS.apart.slice(0, -1).join(', ')} or ${LEVELS.apart.at(-1)} free squares in between. It takes at least ${APART} of them.`,
  arms: `Earned with tanks at the ends of ${LEVELS.arms.slice(0, -1).join(', ')} or ${LEVELS.arms.at(-1)} separate arms, far from the reactors. The arms point in clearly different ways, with open space between them. Bent arms are fine. The shipyard shows which arms count.`,
  space: 'Earned with hull that has no field on it. Wide wings help. Empty fields don’t count.',
};
/** What each does to the hull, so that it can be told from outside. */
const LOOK: Record<ModId, string> = {
  engine: 'Sharp corners with blades mounted on them, yellow and black stripes beside the engines, pale wings, and engines that burn brighter.', light: 'Plates with nothing under them come off, and the pale frame shows.', reload: 'Black cooling plates with hot, bright seams around the guns, and fins at the edge.',
  storage: 'Violet tubes run from the reactors to the tanks in the arms, with crystal around them.', thrift: 'Copper cables run from every gun and engine to the middle.', regen: 'The hull is alive: knobs and rough skin, then a backbone, ribs and horns.',
};

export function ships(): HTMLElement[] {
  return [
    h('h3', null, 'The metal tells the type'), h('p', null, 'What a ship has most of decides what it is made of. Nobody has to choose it.'),
    h('ul', { class: 'pictures' }, TYPES.map(([, id, name, about]) => shown(plated(sample(id)), name, about))),
    h('h3', null, 'Modifiers'),
    h('p', null, `An awkward ship gets something in return. There are four ways to earn up to ${LEVELS.most} levels, and every ship can have one modifier. You see on the hull what a ship has, and more of it with every level.`),
    ...SOURCES.flatMap((source) => [
      h('h4', { class: 'lit' }, SOURCE_NAMES[source], lamps(LEVELS.most)), h('p', null, HOW[source]),
      h('ul', { class: 'pictures' }, MOD_IDS.filter((id) => MODIFIERS[id].source === source).map((id) => shown(plated(showing(id), { mods: { id } }), MODIFIERS[id].name, `${perLevel(id)} a level. ${LOOK[id]}`))),
    ]),
    h('p', { class: 'soft' }, 'These pictures show each modifier at level 3, on an enemy you will meet that has it. Pick them on the Modifiers page of the shipyard, or right after a drawing became a ship.'),
  ];
}
