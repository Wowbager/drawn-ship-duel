/** Words for how a fight ended, the same in every mode. */
import type { BattleState, TeamId } from '../core/battle/types.ts';
import { h, plural } from './ui.ts';

export function verdict(state: BattleState, names: [string, string], watch = false): string {
  const w = state.winner;
  if (w === null || w < 0) return state.ships.some((s) => s.alive) ? 'A draw' : 'Everyone is out';
  if (watch) return `${names[w as TeamId]} ${state.setup.teams[w as TeamId].length > 1 ? 'win' : 'wins'}`;
  return w === 0 ? 'You win' : state.setup.teams[0].length > 1 ? 'Your fleet is destroyed' : 'Your ship is destroyed';
}
export function facts(state: BattleState): HTMLElement {
  const s = Math.round(state.time), time = s < 60 ? plural(s, 'second') : `${plural(Math.floor(s / 60), 'minute')}${s % 60 ? ` ${plural(s % 60, 'second')}` : ''}`, w = state.winner;
  const side = w !== null && w >= 0 ? state.ships.filter((x) => x.team === w) : [], sum = (f: (x: (typeof side)[number]) => number) => side.reduce((n, x) => n + f(x), 0);
  const left = side.length ? Math.max(1, Math.round((sum((x) => (x.alive ? x.armour : 0)) / sum((x) => x.stats.armour)) * 100)) : 0;
  if (w !== 0 && w !== 1 && state.ships.some((x) => x.alive)) return h('p', { class: 'facts' }, 'Nobody did any real damage for a minute, so nobody wins this one.');
  return h('p', { class: 'facts' }, side.length ? `After ${time}, with ${left}% of the winner’s armour left.` : `After ${time}.`);
}
