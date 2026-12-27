/** Turns a choice into what the battle screen asks for. */
import { facts, verdict } from '../outcome.ts';
import type { BattleRequest } from '../types.ts';
import { plural } from '../ui.ts';
import { setupOf, teamsOf, type Choice } from './choice.ts';
import type { QuickShip } from './ships.ts';

export function quickFight(c: Choice, ships: readonly QuickShip[], watch: boolean): BattleRequest {
  const teams = teamsOf(c, ships), side = (n: number, name: string) => (n > 1 ? plural(n, 'ship') : name);
  const names: [string, string] = [side(teams[0].length, teams[0][0].design.name + (watch ? '' : ' (you)')), side(teams[1].length, teams[1][0].design.name)];
  return {
    mode: 'quick', names, watch, back: { screen: 'quick' },
    tip: watch ? 'The computer flies both sides.' : ships.find((s) => s.key === c.mine[0])?.tip || undefined,
    setup: () => setupOf(c, ships, watch, (Math.random() * 2 ** 31) | 0),
    ended: (state) => ({ title: verdict(state, watch ? names : ['', ''], watch), body: facts(state) }),
  };
}
