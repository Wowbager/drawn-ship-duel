/** What a quick battle is made of: what was picked, remembered between visits, and the fight that comes of it. */
import type { BattleSetup, Entrant, Skill } from '../../core/battle/types.ts';
import { fly, tidy, type Fleet } from './fleet.ts';
import type { QuickShip } from './ships.ts';

/** The player flies the first ship of `mine`. */
export type Choice = { mine: Fleet; foes: Fleet; skill: Skill };
export const SKILLS: readonly { id: Skill; name: string }[] = [{ id: 'easy', name: 'Easy' }, { id: 'normal', name: 'Normal' }, { id: 'hard', name: 'Hard' }];

/** A first opponent: the campaign ship nearest in strength, so that the first fight is a fair one. */
function fair(mine: QuickShip, ships: readonly QuickShip[]): Fleet {
  const enemies = ships.filter((s) => s.kind === 'enemy'), from = enemies.length ? enemies : ships.filter((s) => s.key !== mine.key);
  const best = [...from].sort((a, b) => Math.abs(a.points - mine.points) - Math.abs(b.points - mine.points))[0];
  return best ? [best.key] : [];
}
/** Someone who took every ship out should find it that way again; that is no reason to pick for them. */
const emptied = (v: unknown) => Array.isArray(v) && !v.length;

/** What was picked last time, as far as it still holds. `wish` is a ship asked for by the address. */
export function readChoice(old: unknown, ships: readonly QuickShip[], wish?: string): Choice {
  // Earlier versions kept the ship the player flies apart from its allies.
  const o = (typeof old === 'object' && old ? old : {}) as Partial<Record<keyof Choice | 'ship' | 'allies', unknown>>, was = Array.isArray(o.mine) ? o.mine : [o.ship, ...(Array.isArray(o.allies) ? o.allies : [])];
  let mine = tidy(was, ships), foes = tidy(o.foes, ships);
  if (!mine.length && !emptied(was)) mine = [(ships.find((s) => s.kind === 'ready') ?? ships.find((s) => !s.grounded)!).key];
  if (wish) mine = fly(mine, ships, wish);
  if (!foes.length && !Array.isArray(o.foes)) foes = fair(ships.find((s) => s.key === mine[0]) ?? ships[0], ships);
  return { mine, foes, skill: SKILLS.find((s) => s.id === o.skill)?.id ?? 'normal' };
}

/** On the player's side every ship has the metal of its type. */
export function teamsOf(c: Choice, ships: readonly QuickShip[]): [Entrant[], Entrant[]] {
  const side = (f: Fleet, mine: boolean) => f.map((k): Entrant => { const s = ships.find((x) => x.key === k)!; return { design: s.design, metal: mine ? 'plain' : s.metal, ...(s.mods && { mods: s.mods }) }; });
  return [side(c.mine, true), side(c.foes, false)];
}
/** The chosen skill is how well the opponents fly. Allies always do their best, and when watching both sides are equal. */
export const setupOf = (c: Choice, ships: readonly QuickShip[], watch: boolean, seed: number): BattleSetup =>
  ({ teams: teamsOf(c, ships), goal: { kind: 'lastStanding' }, seed, skill: [watch ? c.skill : 'hard', c.skill] });
