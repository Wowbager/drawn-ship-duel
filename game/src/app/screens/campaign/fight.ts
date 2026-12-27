/** Turns a star and a fleet into a fight, and a result into news. */
import { asleepParts, enemyFleet, learned, type Star } from '../../../core/campaign/rules.ts';
import type { SymbolId } from '../../../core/ship/design.ts';
import { FAMILIES, type FamilyId } from '../../../core/ship/parts.ts';
import { blockSvg } from '../../../paper/index.ts';
import type { Pick } from '../../hangar.ts';
import { facts, verdict } from '../../outcome.ts';
import type { App, BattleRequest } from '../../types.ts';
import { h, plural } from '../../ui.ts';
import { reward, wakes, type Reward } from './progress.ts';

export const FAMILY_ICON: Record<FamilyId, SymbolId> = { waves: 'area', shields: 'energyShield', light: 'laser', boosters: 'amplifier' };
export const familyIcon = (f: FamilyId) => blockSvg({ symbol: FAMILY_ICON[f], w: 2, h: 2 });

/** What a win brought, and which of these ships it wakes. */
export function news(r: Reward, ships: readonly Pick[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (r.family) {
    const f = r.family, woke = ships.map((s) => ({ name: s.design.name, n: wakes(s.design, f) })).filter((w) => w.n);
    out.push(h('div', { class: 'learned', html: familyIcon(f) }), h('p', null, `You learned ${FAMILIES[f].name}: ${FAMILIES[f].about}.`),
      h('p', null, woke.length ? `Now awake: ${woke.slice(0, 3).map((w) => `${plural(w.n, 'block')} in ${w.name}`).join(', ')}${woke.length > 3 ? ' and more' : ''}.` : 'None of your ships use it yet.'));
  }
  if (r.points) out.push(h('p', { class: 'points' }, `${r.points} more fleet points.`));
  if (r.last) out.push(h('p', null, 'That was the last star. The whole map is yours.'));
  return out;
}

export function starFight(app: App, star: Star, fleet: Pick[], ships: readonly Pick[]): BattleRequest {
  const enemies = enemyFleet(star);
  return {
    mode: 'campaign', names: [fleet.length > 1 ? 'Your fleet' : `${fleet[0].design.name} (you)`, enemies.length > 1 ? star.name : enemies[0].design.name], tip: star.about, back: { screen: 'campaign' },
    setup: () => {
      const asleep = asleepParts(learned(app.store.won()));
      return { goal: { kind: 'lastStanding' }, seed: (Math.random() * 2 ** 31) | 0, teams: [fleet.map((s) => ({ design: s.design, metal: 'blue' as const, asleep })), enemies] };
    },
    ended(state) {
      const title = verdict(state, ['', '']);
      if (state.winner !== 0) return { title, body: h('div', { class: 'news' }, state.winner === -1 ? facts(state) : null, h('p', null, star.about), h('p', null, `${star.name} holds. Try again, or bring another fleet.`)) };
      const r = reward(app.store.won(), star);
      if (r.first) app.store.setWon(r.won);
      return { title: r.last ? 'You won the map' : title, body: h('div', { class: 'news' }, news(r, ships), !r.first && facts(state)), next: { label: 'Back to the map', route: { screen: 'campaign' } } };
    },
  };
}
