/**
 * A decent player, for tools/campaign.ts. Builds the largest fleet the materials and fleet points allow, tries the next mission, and repeats
 * won ones for materials after losing twice. Uses only the game's own rules, so whatever it can do, a person can do.
 */
import type { Skill } from '../src/core/battle/types.ts';
import { enemyFleet, isFinished, isOpen, isWon, MISSIONS, mostPoints, mostShips, newProgress, classesOf, salvage, scrapFor, whyNotFly, win, type Mission, type Progress } from '../src/core/campaign/progress.ts';
import { buildPrice, covers, MATERIALS, missing, plus, stock, type Stock } from '../src/core/economy/materials.ts';
import { build, scrap, whyNotBuild, type Build } from '../src/core/economy/yard.ts';
import { seededRandom } from '../src/core/geometry.ts';
import { CLASSES, classOf, classRank, type ClassId } from '../src/core/ship/classes.ts';
import { parseDesign, type ShipDesign } from '../src/core/ship/design.ts';
import { fightOut } from './crew.ts';

/** `ships` are all plans, the ones this player likes best first. Three of each class are used; more after losing often. */
export type Life = { seed: number; ships: ShipDesign[]; most?: number; skill?: Skill };
export type Try = { mission: string; repeat: boolean; won: boolean; fight: number; wins: Record<string, number>; fleet: string[]; designs: ShipDesign[]; points: number; allowed: number; bank: Stock; /** Everything the player owns, ships included. */ worth: Stock };
export type Story = { tries: Try[]; finished: boolean };

const price = new WeakMap<ShipDesign, Stock>();
const costOf = (d: ShipDesign) => { if (!price.has(d)) price.set(d, buildPrice(d)); return price.get(d)!; };
const minus = (a: Stock, b: Stock) => missing(b, a);
const total = (ds: readonly ShipDesign[]) => ds.reduce((n, d) => plus(n, costOf(d)), stock({}));

export function live({ seed, ships: raw, most = 250, skill = 'hard' }: Life): Story {
  const ships = raw.map((d) => parseDesign(d)), r = seededRandom(seed * 7919 + 5), tries: Try[] = [], lost: Record<string, number> = {}, shares: Record<string, number> = {};
  let p: Progress = newProgress(), owned: Build[] = [], turn = 0;
  const flying = () => owned.flatMap((b) => Array<ShipDesign>(b.copies).fill(b.design)), worth = () => plus(p.bank, total(flying()));

  /** The best fleet for a mission: as many fleet points as possible, but rather one large ship than many small ones. Different designs first, so that fleets are mixed.
   * `how` is what it may cost: anything, what is in the bank (`keep`), or that and every ship taken apart (`scrap`). With `only`, nothing of another class is bought. */
  function dream(m: Mission, how: 'any' | 'keep' | 'scrap', only?: ClassId): ShipDesign[] {
    const classes = classesOf(p).filter((c) => !m.limit?.classes || m.limit.classes.includes(c)), can = ships.filter((d) => !whyNotBuild(d, { found: p.found, classes }) && classes.includes(classOf(d)!.id));
    const of = (id: ClassId) => { const all = can.filter((d) => classOf(d)!.id === id).filter((d, i) => i < 3 + turn || owned.some((b) => b.design === d)), at = turn % Math.max(1, all.length); return [...all.slice(at), ...all.slice(0, at)]; };
    const lists = CLASSES.map((c) => of(c.id)), points = mostPoints(p, m), room = mostShips(m);
    let best: ShipDesign[] = [], score = -1;
    for (let c = 0; c <= (lists[2].length ? Math.floor(points / 10) : 0); c++) for (let f = 0; f <= (lists[1].length ? Math.floor((points - 10 * c) / 3) : 0); f++) {
      const s = lists[0].length ? Math.min(room - c - f, points - 10 * c - 3 * f) : 0;
      for (let k = s; k >= 0; k--) {
        const fleet: ShipDesign[] = [];
        const free = new Map(how === 'keep' ? owned.map((b) => [b.design, b.copies]) : []), pay = (d: ShipDesign) => how === 'any' || !!free.get(d) || ((!only || classOf(d)!.id === only) && covers(left, costOf(d)));
        let left = how === 'keep' ? p.bank : worth();
        // Takes each in turn, and one that is still affordable when the favourite isn't.
        const take = (list: ShipDesign[], n: number) => { for (let i = 0; i < n; i++) { const d = Array.from({ length: list.length }, (_, j) => list[(i + j) % list.length]).find(pay); if (!d) return false; fleet.push(d); if (free.get(d)) free.set(d, free.get(d)! - 1); else if (how !== 'any') left = plus(left, costOf(d), -1); } return true; };
        if (c + f + k > room || !take(lists[2], c) || !take(lists[1], f) || !take(lists[0], k)) continue;
        const used = 10 * c + 3 * f + k, v = used - 0.3 * fleet.length;
        if (v > score) { score = v; best = fleet; }
        break;
      }
    }
    return best;
  }
  /** Builds a fleet, taking other ships apart only when their materials are needed. */
  function prepare(fleet: ShipDesign[]) {
    const need = new Map<ShipDesign, number>();
    for (const d of fleet) need.set(d, (need.get(d) ?? 0) + 1);
    const spare = () => owned.find((b) => b.copies > (need.get(b.design) ?? 0));
    for (const [d, n] of [...need].sort((a, b) => classRank(classOf(b[0])!.id) - classRank(classOf(a[0])!.id))) for (;;) {
      const mine = owned.find((b) => b.design === d) ?? null;
      if ((mine?.copies ?? 0) >= n) break;
      const deal = build({ design: d, mods: {}, build: mine }, { bank: p.bank, found: p.found, classes: classesOf(p) });
      if (deal) { p = { ...p, bank: deal.bank }; owned = [...owned.filter((b) => b !== mine), deal.build!]; continue; }
      const old = spare();
      if (!old) break;
      const back = scrap({ design: old.design, mods: {}, build: old }, p.bank)!;
      p = { ...p, bank: back.bank }; owned = [...owned.filter((b) => b !== old), ...(back.build ? [back.build] : [])];
    }
  }
  /** Ships are kept as long as things go well. Someone who keeps losing takes old ones apart for better ones. */
  const best = (m: Mission) => {
    if ((lost[m.id] ?? 0) >= 4) return dream(m, 'scrap');
    // Whoever just learned to build a larger class saves for the first one, as long as the old fleet still does.
    const newest = classesOf(p).at(-1)!, saving = !owned.some((b) => classOf(b.design)!.id === newest), now = dream(m, 'keep', saving ? newest : undefined);
    return saving && value(now) < value(dream(m, 'any')) * 0.6 ? dream(m, 'keep') : now;
  };
  const value = (f: ShipDesign[]) => f.reduce((n, d) => n + classOf(d)!.fleet - 0.3, 0);
  function fly(m: Mission) {
    const fleet = best(m);
    prepare(fleet);
    const why = whyNotFly(p, m, fleet);
    if (why || !fleet.length) throw new Error(`${m.id}: ${why}`);
    const repeat = isWon(p, m.id), before = p.wins, allowed = mostPoints(p, m), foes = enemyFleet(p, m), end = fightOut({ teams: [fleet.map((design) => ({ design, metal: 'plain' })), foes], seed: Math.floor(r() * 1e9), skill: [skill, m.skill] }), won = end.won === 1;
    p = won ? win(p, m, fleet).progress : salvage(p, scrapFor(p, m, end.down, foes.map((e) => e.design)));
    shares[m.id] = (shares[m.id] ?? 0.6) * 0.7 + (won ? 0.3 : 0); lost[m.id] = won ? 0 : (lost[m.id] ?? 0) + 1;
    tries.push({ mission: m.id, repeat, won, fight: tries.length + 1, wins: before, fleet: fleet.map((d) => d.name), designs: fleet, points: fleet.reduce((n, d) => n + classOf(d)!.fleet, 0), allowed, bank: p.bank, worth: worth() });
  }
  /** Repeats the won mission that brings most of what is missing. */
  function gather(m: Mission) {
    const wish = total(dream(m, 'any')), short = missing(p.bank, minus(wish, total(flying()))), won = MISSIONS.filter((x) => isWon(p, x.id));
    const brings = (x: Mission) => MATERIALS.reduce((n, id) => n + (short[id] ? Math.min(1, (x.reward[id] ?? 0) * 0.4 / short[id]) : 0), 0) * (shares[x.id] ?? 0.6);
    fly(!won.length ? m : won.reduce((a, b) => (brings(b) > brings(a) ? b : a)));
  }
  // Whether a much better one could be had for more materials.
  const short = (m: Mission, share: number) => value(best(m)) < value(dream(m, 'any')) * share;
  while (!isFinished(p) && tries.length < most) {
    // The first open mission there are enough ships for, but another one after losing.
    const open = MISSIONS.filter((m) => isOpen(p, m) && !isWon(p, m.id)), ready = open.filter((m) => !short(m, 0.6)), m = (ready.length ? ready : open).reduce((a, b) => ((lost[b.id] ?? 0) + 1 < (lost[a.id] ?? 0) ? b : a)), times = lost[m.id] ?? 0;
    if (tries.length && (!ready.length || (times >= 2 && short(m, 0.95)))) { gather(m); if (tries.at(-1)?.won) lost[m.id] = Math.max(0, times - 1); continue; }
    // The whole fleet was not enough, so try another mixture.
    if (times && times % 3 === 0) turn++;
    fly(m);
  }
  return { tries, finished: isFinished(p) };
}
