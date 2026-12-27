/**
 * Choosing which built ships fly a mission. A fleet is a list of ship ids, one for every copy that goes; the player flies the first.
 * Only what was built can fly, so a fleet never holds more of a ship than there are copies.
 */
import { fleetPoints, limitText, mostPoints, mostShips, type Mission, type Progress } from '../../core/campaign/progress.ts';
import type { Entrant } from '../../core/battle/types.ts';
import { classOf, shipClass, type ClassId } from '../../core/ship/classes.ts';
import type { SavedShip } from '../store/types.ts';

export type Fleet = readonly string[];
export type BuiltShip = SavedShip & { build: NonNullable<SavedShip['build']> };
export const isBuilt = (s: SavedShip): s is BuiltShip => s.place === 'campaign' && !!s.build;

export const find = (ships: readonly BuiltShip[], id: string) => ships.find((s) => s.id === id);
export const count = (f: Fleet, id: string) => f.filter((k) => k === id).length;
/** What really flies: the ship as it was built, not the plan. */
export const designs = (f: Fleet, ships: readonly BuiltShip[]) => f.flatMap((id) => find(ships, id)?.build.design ?? []);
export const used = (f: Fleet, ships: readonly BuiltShip[]) => designs(f, ships).reduce((n, d) => n + fleetPoints(d), 0);
export const entrants = (f: Fleet, ships: readonly BuiltShip[]): Entrant[] => f.flatMap((id) => { const b = find(ships, id)?.build; return b ? [{ design: b.design, mods: b.mods, metal: 'plain' as const }] : []; });

/** Why one more of this ship can't come, or null. The word on the mission as a whole is `whyNotFly` in the rules. */
export function whyNotAdd(f: Fleet, ships: readonly BuiltShip[], id: string, p: Progress, m: Mission): string | null {
  const s = find(ships, id);
  if (!s) return 'This ship is gone.';
  const c = classOf(s.build.design), most = mostPoints(p, m), left = most - used(f, ships);
  if (!c) return 'It is too large for every class.';
  if (m.limit?.classes && !m.limit.classes.includes(c.id as ClassId)) return limitText(m);
  if (c.fleet > most) return `It takes ${c.fleet} places. You have ${most}.`;
  if (count(f, id) >= s.build.copies) return s.build.copies === 1 ? 'You have built one of these.' : 'All of them are coming.';
  if (f.length >= mostShips(m)) return mostShips(m) === 1 ? 'Only one ship may fly this mission.' : `At most ${mostShips(m)} ships.`;
  return c.fleet > left ? 'Not enough places left.' : null;
}
export const add = (f: Fleet, ships: readonly BuiltShip[], id: string, p: Progress, m: Mission): Fleet => (whyNotAdd(f, ships, id, p, m) ? f : [...f, id]);
/** Takes out the last one of its kind, so that the ship the player flies goes last. */
export function remove(f: Fleet, id: string): Fleet { const i = f.lastIndexOf(id); return i < 0 ? f : [...f.slice(0, i), ...f.slice(i + 1)]; }
/** Puts the ship at this place first, so that the player flies it. */
export const lead = (f: Fleet, i: number): Fleet => (i > 0 && i < f.length ? [f[i], ...f.slice(0, i), ...f.slice(i + 1)] : f);

/** The part of a wished-for fleet that may fly this mission. Ships may have been scrapped since, or are too large for it. */
export const tidy = (wish: unknown, ships: readonly BuiltShip[], p: Progress, m: Mission): Fleet =>
  (Array.isArray(wish) ? wish : []).reduce<Fleet>((kept, id) => (typeof id === 'string' ? add(kept, ships, id, p, m) : kept), []);

/** A fleet to start from: one of each first, because different ships find more materials, then more copies. The largest classes go first. */
export function suggest(ships: readonly BuiltShip[], p: Progress, m: Mission): Fleet {
  const order = [...ships].sort((a, b) => fleetPoints(b.build.design) - fleetPoints(a.build.design)).map((s) => s.id);
  let f = order.reduce<Fleet>((kept, id) => add(kept, ships, id, p, m), []);
  for (const id of order) for (let more = add(f, ships, id, p, m); more !== f; more = add(f, ships, id, p, m)) f = more;
  return f;
}
/** What was chosen last, and how many of each ship there were then. */
type Wish = { ids: Fleet; had: Record<string, number> };
/** One wish for all missions, and one for each that has limits, so that a mission for one ship doesn't send the others home for good. */
export type Wishes = Record<string, Wish>;
const wishKey = (m: Mission) => (m.limit ? m.id : 'all');
export const wishFor = (old: unknown, f: Fleet, ships: readonly BuiltShip[], m: Mission): Wishes => ({ ...(old as Wishes | null), [wishKey(m)]: { ids: f, had: Object.fromEntries(ships.map((s) => [s.id, s.build.copies])) } });
/** Who flies, to begin with: the last choice, joined by what was built since then if there is room. Nobody at all is no choice. */
export function fleetFor(wishes: unknown, ships: readonly BuiltShip[], p: Progress, m: Mission): Fleet {
  const all = wishes as Wishes | null | undefined, wish = all?.[wishKey(m)] ?? all?.all, kept = tidy(wish?.ids, ships, p, m);
  if (!kept.length) return suggest(ships, p, m);
  return ships.reduce<Fleet>((f, s) => { for (let n = s.build.copies - (wish?.had?.[s.id] ?? 0); n > 0; n--) f = add(f, ships, s.id, p, m); return f; }, kept);
}
/** The same reason as `whyNotAdd` in a word or two, for the end of a line. */
export function shortWhyNot(f: Fleet, ships: readonly BuiltShip[], id: string, p: Progress, m: Mission): string {
  const c = classOf(find(ships, id)!.build.design);
  if (!c) return 'Too large';
  if (m.limit?.classes && !m.limit.classes.includes(c.id)) return `${m.limit.classes.map((k) => `${shipClass(k).name}s`).join(', ')} only`;
  if (c.fleet > mostPoints(p, m)) return `Needs ${c.fleet} places`;
  return f.length >= mostShips(m) ? `${mostShips(m)} ships at most` : 'No room';
}
