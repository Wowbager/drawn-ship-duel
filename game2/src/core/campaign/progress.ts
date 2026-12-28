/** How far the player is, and what a mission brings: materials for a win, a little scrap for a lost one. Losing costs nothing. */
import type { Entrant, MetalId } from '../battle/types.ts';
import { seededRandom } from '../geometry.ts';
import { ENEMIES, type EnemyId } from '../content/index.ts';
import { MATERIALS, plus, stock, type MaterialId, type Stock } from '../economy/materials.ts';
import { classOf, shipClass, type ClassId } from '../ship/classes.ts';
import type { ShipDesign } from '../ship/design.ts';
import { TUNING } from '../tuning.ts';
import { DEMO, MISSIONS, SECTORS, START, type Mission, type SectorId } from './missions.ts';

export type Progress = {
  /** How often each mission was won. Missions never won are missing. Unknown ids count for nothing. */
  wins: Readonly<Record<string, number>>;
  bank: Stock;
  /** Materials that were in the bank at least once. */
  found: readonly MaterialId[];
};
export const newProgress = (): Progress => ({ wins: {}, bank: stock(START.bank), found: MATERIALS.filter((m) => (START.bank as Partial<Stock>)[m]) });

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
export const isWon = (p: Progress, id: string) => (p.wins[id] ?? 0) > 0;
/** Open once any mission before it is won, and its sector has been reached. */
export const isOpen = (p: Progress, m: Mission) => !m.after.length || m.after.some((id) => isWon(p, id));
export const command = (p: Progress) => MISSIONS.reduce((n, m) => n + (isWon(p, m.id) ? m.command : 0), START.command);
export const classesOf = (p: Progress): ClassId[] => ['scout', ...MISSIONS.flatMap((m) => (m.unlocks && isWon(p, m.id) ? [m.unlocks] : []))];
export const isSectorOpen = (p: Progress, s: SectorId) => MISSIONS.some((m) => m.sector === s && isOpen(p, m));
/** The mission to look at first: the next one beyond the furthest win. Missions that were passed by wait until there is nothing further on. */
export function nextMission(p: Progress): Mission {
  const far = MISSIONS.findLastIndex((m) => isWon(p, m.id)), fresh = (m: Mission) => isOpen(p, m) && !isWon(p, m.id);
  return MISSIONS.find((m, i) => i > far && fresh(m)) ?? MISSIONS.find(fresh) ?? LAST;
}
export const LAST = MISSIONS[MISSIONS.length - 1];
/** The last mission is won. Others may still be waiting. */
export const isEndReached = (p: Progress) => isWon(p, LAST.id);
export const missionsWon = (p: Progress, s?: SectorId) => MISSIONS.filter((m) => (!s || m.sector === s) && isWon(p, m.id)).length;
export const isFinished = (p: Progress) => MISSIONS.every((m) => isWon(p, m.id));

/** Fleet points of a ship; ships too large for every class can't come at all. */
export const fleetPoints = (d: ShipDesign): number => classOf(d)?.fleet ?? Infinity;
/** Most fleet points this mission lets the player bring. */
export const mostPoints = (p: Progress, m: Mission) => Math.min(command(p), m.limit?.points ?? Infinity);
export const mostShips = (m: Mission) => Math.min(TUNING.fleet, m.limit?.ships ?? Infinity);
/** What is asked of the fleet, in words, or null. */
export function limitText(m: Mission): string | null {
  const l = m.limit; if (!l) return null;
  const only = l.classes ? `Only ${l.classes.map((c) => `${shipClass(c).name.toLowerCase()}s`).join(' and ')}` : null, ships = l.ships ? (l.ships === 1 ? 'one ship' : `up to ${l.ships} ships`) : null, points = l.points ? `up to ${l.points} places` : null;
  const parts = [only, ships, points].filter((v) => v !== null), text = parts.join(', ');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
/** Why this fleet can't fly this mission, or null. */
export function whyNotFly(p: Progress, m: Mission, fleet: readonly ShipDesign[]): string | null {
  if (!isOpen(p, m)) return 'This mission is still locked.';
  if (!fleet.length) return 'Choose at least one ship.';
  if (fleet.length > mostShips(m)) return mostShips(m) === 1 ? 'Only one ship may fly this mission.' : `At most ${mostShips(m)} ships.`;
  if (m.limit?.classes && fleet.some((d) => !m.limit!.classes!.includes(classOf(d)?.id as ClassId))) return limitText(m);
  const used = fleet.reduce((n, d) => n + fleetPoints(d), 0), most = mostPoints(p, m);
  return used > most ? `That takes ${used} places. You have ${most}.` : null;
}

/** The Compass Order builds in violet, the Ruler Guard in rust. The player's ships are blue. */
export const metalOf = (id: EnemyId): MetalId => (ENEMIES[id].faction === 'order' ? 'dusk' : 'rust');
/** Who is waiting. The first time it is always the same fleet. After that a patrol of about the same worth holds the place, a new one each time. */
export function enemiesOf(p: Progress, m: Mission): EnemyId[] {
  const times = p.wins[m.id] ?? 0;
  if (!times) return m.enemies;
  const r = seededRandom([...m.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) + times * 101), kinds = [...new Set([...m.enemies, ...(m.patrol ?? [])])], out: EnemyId[] = [];
  let left = m.enemies.reduce((n, id) => n + fleetPoints(ENEMIES[id].design), 0);
  while (out.length < TUNING.fleet) {
    const fit = kinds.filter((id) => fleetPoints(ENEMIES[id].design) <= left);
    if (!fit.length) break;
    const id = fit[Math.min(fit.length - 1, Math.floor(r() * fit.length))];
    out.push(id); left -= fleetPoints(ENEMIES[id].design);
  }
  return out.length ? out : m.enemies;
}
export const enemyFleet = (p: Progress, m: Mission): Entrant[] => enemiesOf(p, m).map((id) => ({ design: ENEMIES[id].design, metal: metalOf(id), ...(ENEMIES[id].mods && { mods: ENEMIES[id].mods }) }));

export const REPEAT = 0.4;
/** Every different design (other blocks, not just another outline) in the fleet after the first brings this much more, up to three of them: a mixed fleet finds more. */
export const MIXED = { each: 0.1, most: 3 };
export const mixedBonus = (fleet: readonly ShipDesign[]) => 1 + MIXED.each * Math.min(MIXED.most, new Set(fleet.map((d) => JSON.stringify(d.blocks))).size - 1);
export type Reward = { stock: Stock; /** First time this mission was won. */ first: boolean; /** Fleet points gained. */ command: number; unlocks?: ClassId; /** Materials never seen before. */ found: MaterialId[]; /** How much the mixed fleet added, such as 1.2. */ bonus: number; /** That was the last mission, or the last one that was left. */ finished: boolean };
/** What winning would bring now. Repeats bring less, but always at least a little of the common ones. */
export function rewardFor(p: Progress, m: Mission, fleet: readonly ShipDesign[]): Reward {
  const first = !isWon(p, m.id), bonus = fleet.length ? mixedBonus(fleet) : 1, share = first ? 1 : REPEAT;
  const got = Object.fromEntries(MATERIALS.map((id) => [id, Math.round((m.reward[id] ?? 0) * share * bonus)])) as Stock;
  const after = { ...p.wins, [m.id]: (p.wins[m.id] ?? 0) + 1 };
  return { stock: got, first, command: first ? m.command : 0, ...(first && m.unlocks && { unlocks: m.unlocks }), found: MATERIALS.filter((id) => got[id] > 0 && !p.found.includes(id)), bonus, finished: first && (m === LAST || isFinished({ ...p, wins: after })) };
}
export function win(p: Progress, m: Mission, fleet: readonly ShipDesign[]): { progress: Progress; reward: Reward } {
  const reward = rewardFor(p, m, fleet);
  return { reward, progress: { wins: { ...p.wins, [m.id]: (p.wins[m.id] ?? 0) + 1 }, bank: plus(p.bank, reward.stock), found: [...p.found, ...reward.found] } };
}
/** A lost fight still brings scrap from the ships that were shot down: this share of the metal a win would bring now, by how much of the enemy fleet is gone.
 * Only metal, so that new materials, and the parts they open, still have to be won. Always less than winning. */
export const SCRAP = 0.5;
export function scrapFor(p: Progress, m: Mission, down: readonly ShipDesign[], all: readonly ShipDesign[]): Stock {
  const worth = (ds: readonly ShipDesign[]) => ds.reduce((n, d) => n + fleetPoints(d), 0);
  return stock(down.length ? { metal: Math.max(1, Math.round(rewardFor(p, m, []).stock.metal * SCRAP * (worth(down) / worth(all)))) } : {});
}
export const salvage = (p: Progress, scrap: Stock): Progress => ({ ...p, bank: plus(p.bank, scrap) });
export { DEMO, MISSIONS, SECTORS, type Mission, type SectorId };
