/** Trying out a ship against one simple enemy of its class. Works for plans too: nothing has to be built, and nothing is won. */
import { metalOf } from '../../core/campaign/progress.ts';
import { ENEMIES, type EnemyId } from '../../core/content/index.ts';
import { classOf, type ClassId } from '../../core/ship/classes.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Mods } from '../../core/ship/modifiers.ts';
import { facts, verdict } from '../outcome.ts';
import type { BattleRequest } from '../types.ts';
import { h } from '../ui.ts';
import { newSeed } from './mission-fight.ts';

/** Plain gunships: they fight back, but have no tricks. */
const SPARRING: Record<ClassId, EnemyId> = { scout: 'nib', frigate: 'setSquare', cruiser: 'tSquare' };
export const sparringFor = (d: ShipDesign): EnemyId => SPARRING[classOf(d)?.id ?? 'cruiser'];

export function testFlight(d: ShipDesign, mods: Mods): BattleRequest {
  const id = sparringFor(d), enemy = ENEMIES[id].design;
  return {
    mode: 'test', back: { screen: 'shipyard' }, names: [d.name, enemy.name], tip: 'A test flight. Nothing to win and nothing to lose.',
    ended: (state) => ({ title: verdict(state, ['', '']), body: h('div', null, facts(state), h('p', { style: 'margin-top:10px' }, `This was a test flight against ${enemy.name}. It brings no materials and costs nothing.`)) }),
    setup: () => ({ goal: { kind: 'lastStanding' }, seed: newSeed(), skill: ['hard', 'easy'], teams: [[{ design: d, mods, metal: 'plain' }], [{ design: enemy, mods: ENEMIES[id].mods, metal: metalOf(id) }]] }),
  };
}
