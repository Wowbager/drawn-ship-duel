import type { Block, ShipDesign, SymbolId } from '../../src/core/ship/design.ts';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { STEP, type BattleState, type Entrant, type Skill } from '../../src/core/battle/types.ts';
import { World } from '../../src/core/battle/world.ts';

export const enter = (design: ShipDesign): Entrant => ({ design, metal: 'plain' });
export const battle = (left: ShipDesign[], right: ShipDesign[], seed = 1, skill?: [Skill, Skill]) => new World({ teams: [left.map(enter), right.map(enter)], goal: { kind: 'lastStanding' }, seed, ...(skill && { skill }) });
export const run = (w: BattleState, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) w.step(STEP); };
/** The computer flies everyone, until someone wins or time is up. */
export function fight(w: BattleState, seconds = Infinity, each?: (w: BattleState) => void) {
  const pilots = w.ships.map((_, i) => new Pilot(w, i));
  while (w.winner === null && w.time < seconds) { w.ships.forEach((s, i) => { s.controls = pilots[i].think(STEP); }); w.step(STEP); each?.(w); }
  return w;
}

export const B = (symbol: SymbolId, x: number, y: number, w: number, h: number, more: Partial<Block> = {}): Block => ({ symbol, x, y, w, h, ...more });
export const ship = (hull: [number, number], ...blocks: Block[]): ShipDesign => ({ version: 2, name: 'Test', hull: [[[0, 0], [hull[0], 0], hull, [0, hull[1]]]], blocks });
/** A small ship with big tanks behind whatever is being tested. */
export const craft = (...blocks: Block[]) => ship([4, 8], B('tank', 0, 4, 4, 4), ...blocks);
export const target = craft(B('armour', 0, 0, 4, 4));
/** Both ships at rest, `gap` apart, the shooter facing the other one's side. */
export function range(d: ShipDesign, gap: number, foe = target) {
  const w = battle([d], [foe]), [a, b] = w.ships;
  Object.assign(a, { x: 30, y: 30, heading: Math.PI / 2 }); Object.assign(b, { x: 30 + gap, y: 30, heading: 0 });
  return { w, a, b };
}
