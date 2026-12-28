/** One piece of advice in the hangar about the chosen ship and the fleet, from what the player owns right now. */
import { command, fleetPoints, isOpen, MISSIONS, rewardFor, type Mission, type Progress } from '../../core/campaign/progress.ts';
import { READY_SHIPS } from '../../core/content/index.ts';
import { buildPrice, covers, MATERIAL_INFO, MATERIALS, missing, type MaterialId } from '../../core/economy/materials.ts';
import { whyNotBuild } from '../../core/economy/yard.ts';
import { classOf } from '../../core/ship/classes.ts';
import { findFold } from '../../core/ship/mirror.ts';
import { tipFor } from '../screens/editor/tips.ts';
import type { SavedShip, Store } from '../store/types.ts';
import { tipsOn } from '../tips-on.ts';
import { meansOf, nextStep, whyNever } from './yard.ts';

export type Advice = { text: string; /** A button that helps: the shipyard, a plan to take, or a fight. */ go?: { label: string; to: 'shipyard' | 'plans' | { mission: string } } };

/** The open fight that brings most of a material now, or null. */
export function bringsMost(p: Progress, m: MaterialId): Mission | null {
  const open = MISSIONS.filter((x) => isOpen(p, x)).map((x) => ({ x, n: rewardFor(p, x, []).stock[m] })).filter((o) => o.n > 0);
  return open.sort((a, b) => b.n - a.n)[0]?.x ?? null;
}

export function adviceFor(store: Pick<Store, 'progress' | 'ships' | 'recall'>, s: SavedShip): Advice | null {
  if (!tipsOn(store)) return null;
  const p = store.progress(), m = meansOf(store), ships = store.ships('campaign'), built = ships.filter((x) => x.build), step = nextStep(s, m);
  if (!built.length && step?.kind === 'build' && !step.offer.why) return { text: s.design.blocks.some((b) => b.symbol === 'empty') ? 'This plan has room for more. Build it as it is, or fill it up first.' : 'Build it as it is, or change it first.', ...(store.recall('learned.yard') !== true && { go: { label: 'Show me how', to: 'shipyard' as const } }) };
  if (step && !whyNever(s.design, m)) {
    const short = missing(m.bank, step.offer.price), need = [...MATERIALS].reverse().find((k) => short[k] > 0), from = need && bringsMost(p, need);
    // Without a ship nobody can fight, so the hint would lead nowhere.
    if (need && from && built.length) return { text: `${from.name} brings ${MATERIAL_INFO[need].name.toLowerCase()}, which this ship still needs.`, go: { label: `Go to ${from.name}`, to: { mission: from.id } } };
    if (need) return { text: 'A smaller plan would cost less.', go: { label: 'Take a plan', to: 'plans' } };
  }
  const room = command(p) - built.reduce((n, x) => n + fleetPoints(x.build!.design) * x.build!.copies, 0);
  if (step === null && room > 0) {
    const fits = (price: Parameters<typeof covers>[1]) => covers(m.bank, price), other = ships.find((x) => !x.build && !nextStep(x, m)?.offer.why && fleetPoints(x.design) <= room);
    if (other) return { text: `Your fleet has room for another ship, and you can pay for ${other.design.name}.` };
    if (READY_SHIPS.some((r) => fleetPoints(r.design) <= room && !whyNotBuild(r.design, m) && fits(buildPrice(r.design)) && !ships.some((x) => x.design.name === r.design.name))) return { text: 'Your fleet has room for another ship, and you can pay for one. Two different ships bring more materials than two of a kind.', go: { label: 'Take a plan', to: 'plans' } };
  }
  const c = classOf(s.design), tip = c && tipFor({ design: s.design, mods: s.mods, fold: findFold(s.design), means: m, build: s.build });
  return tip ? { text: tip.text, go: { label: 'Open the shipyard', to: 'shipyard' } } : null;
}
