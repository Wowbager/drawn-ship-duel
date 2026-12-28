/**
 * One tip for the ship on the bench: the change that helps most and that the player can really make, with what they own. A tip comes with the change itself,
 * so that a button can do it, and Undo can take it back. No DOM, so it can be tested.
 */
import { buildPrice, covers, isNothing, MATERIAL_INFO, MATERIALS, needsOf, plus, stock } from '../../../core/economy/materials.ts';
import { locked, offerBuild, offerRefit, lockOf, type Build, type Means } from '../../../core/economy/yard.ts';
import { classOf, classRank, fieldType } from '../../../core/ship/classes.ts';
import { isEmpty, SYMBOLS, type Block, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import type { Fold } from '../../../core/ship/mirror.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { problems } from '../../../core/ship/problems.ts';
import { shipStats } from '../../../core/ship/stats.ts';
import { inWords } from '../../materials.ts';
import { aPart, SYMBOL_NAMES } from '../../symbol-words.ts';
import { addPart, isDone, leastSize, middleOf, misfit, type Done, type Result } from './blocks.ts';
import { place } from './place.ts';

export type TipId = 'locked' | 'need' | 'fill' | 'gun';
export type Tip = { id: TipId; text: string; label: string; result: Done };
/** The ship as it is now. `means` is null where parts cost nothing. */
export type Bench = { design: ShipDesign; mods: Mods; fold: Fold; means: Means | null; build: Build | null };

/** Firing for less than this many seconds is short, and refilling for more than that is slow. */
const SHORT = 3, SLOW = 8, FAR_TOO_SHORT = 1.6;
const seconds = (n: number) => `${n.toFixed(1)} s`;
/** How rare the rarest material in a part is. */
const rarity = (b: Block) => Math.max(...needsOf(b).map((m) => MATERIALS.indexOf(m)), 0);
const isGun = (b: Block) => !!partInfo(partOf(b)).weapon;

/** Whether the ship may become this: no larger class, nothing new that is locked, and paid for. */
function may(b: Bench, next: ShipDesign): boolean {
  const was = classOf(b.design), is = classOf(next), m = b.means;
  if (was && (!is || classRank(is.id) > classRank(was.id))) return false;
  if (problems(next).filter((p) => p.level === 'error').length > problems(b.design).filter((p) => p.level === 'error').length) return false;
  if (!m) return true;
  const plan = { design: next, mods: b.mods, build: b.build };
  return locked(next, m.found).blocks.length <= locked(b.design, m.found).blocks.length && covers(m.bank, (b.build ? offerRefit(plan, m) : offerBuild(plan, m)).price);
}
/** What the change adds to the price of all copies, as a sentence, or nothing. */
function priceOf(b: Bench, next: ShipDesign): string {
  if (!b.means) return '';
  const more = plus(buildPrice(next, b.mods), buildPrice(b.design, b.mods), -1), n = b.build?.copies ?? 1, up = stock(Object.fromEntries(MATERIALS.map((m) => [m, Math.max(0, more[m]) * n])));
  return isNothing(up) ? '' : ` It costs ${inWords(up)}.`;
}
/** Weapons for this place, the rarest first: at equal points those win more fights. */
const guns = (on: Pick<Block, 'w' | 'h'>, means: Means | null) => SYMBOLS.map((symbol): Block => ({ symbol, x: 0, y: 0, w: on.w, h: on.h })).filter((g) => !isEmpty(g) && !misfit(g) && isGun(g) && !lockOf(g, means)).sort((p, q) => rarity(q) - rarity(p)).map((g) => g.symbol);

/** What the ship lacks most, in order, each with the sentence that says so and a check that it really helps. */
function wants(b: Bench): { symbol: SymbolId | 'gun'; needed: boolean; say: (s: SymbolId, next: ShipDesign, where: string) => string; helps: (next: ShipDesign) => boolean }[] {
  const s = shipStats(b.design, b.mods), then = (d: ShipDesign) => shipStats(d, b.mods), group = (g: string) => b.design.blocks.some((o) => partInfo(partOf(o)).group === g), out: ReturnType<typeof wants> = [];
  const capital = (t: string) => t[0].toUpperCase() + t.slice(1), always = () => true;
  if (!s.mounts.length) out.push({ symbol: 'gun', needed: true, helps: (d) => then(d).mounts.length > 0, say: (g, _, where) => `This ship has no weapon yet. ${capital(aPart(g))} fits ${where}.` });
  if (!group('engines')) out.push({ symbol: 'engine', needed: true, helps: always, say: (_, __, where) => `Without an engine this ship can only drift. One fits ${where}.` });
  if (s.recharge <= 0) out.push({ symbol: 'reactor', needed: true, helps: (d) => then(d).recharge > s.recharge, say: (_, __, where) => `This ship uses more energy than it makes. A reactor fits ${where}.` });
  const tank = { symbol: 'tank' as const, helps: (d: ShipDesign) => then(d).fireSeconds > s.fireSeconds + 0.05, say: (_: SymbolId, d: ShipDesign, where: string) => `With a tank ${where} you can fire for ${seconds(then(d).fireSeconds)} instead of ${seconds(s.fireSeconds)}.` };
  const reactor = { symbol: 'reactor' as const, helps: (d: ShipDesign) => then(d).refillSeconds < s.refillSeconds - 0.05, say: (_: SymbolId, d: ShipDesign, where: string) => `With a reactor ${where} your energy is full again after ${seconds(then(d).refillSeconds)} instead of ${seconds(s.refillSeconds)}.` };
  if (s.mounts.length && s.fireSeconds < SHORT) out.push({ ...tank, needed: s.fireSeconds < FAR_TOO_SHORT });
  if (s.recharge > 0 && s.refillSeconds > SLOW) out.push({ ...reactor, needed: false });
  out.push({ symbol: 'armour', needed: false, helps: (d) => then(d).armour > s.armour, say: (_, d, where) => `With armour ${where} your ship can take ${Math.round(then(d).armour)} damage instead of ${Math.round(s.armour)}.` },
    { symbol: 'engine', needed: false, helps: (d) => then(d).topSpeed > s.topSpeed && then(d).recharge > 0, say: (_, d, where) => `With an engine ${where} your ship flies ${Math.round((then(d).topSpeed / s.topSpeed - 1) * 100) || 1}% faster.` },
    { ...tank, needed: false }, { ...reactor, needed: false });
  return out;
}
/** The best change that `tryOut` makes possible, for what the ship lacks. */
function best(b: Bench, needed: boolean, on: Pick<Block, 'w' | 'h'> | null, where: string, tryOut: (s: SymbolId) => Result): { symbol: SymbolId; needed: boolean; text: string; result: Done } | null {
  for (const w of wants(b)) {
    if (needed && !w.needed) continue;
    for (const symbol of w.symbol === 'gun' ? guns(on ?? { w: 1, h: 2 }, b.means) : [w.symbol]) {
      const r = tryOut(symbol);
      if (isDone(r) && may(b, r.design) && w.helps(r.design)) return { symbol, needed: w.needed, text: w.say(symbol, r.design, where) + priceOf(b, r.design), result: r };
    }
  }
  return null;
}
/** What would do most good on this empty field, or null. */
export const goodOn = (b: Bench, i: number): SymbolId | null => (isEmpty(b.design.blocks[i]) ? best(b, false, b.design.blocks[i], '', (s) => place(b.design, i, s, b.fold))?.symbol ?? null : null);

/** Parts nobody can build yet make way for ones that fit the same fields. */
function swapLocked(b: Bench): Tip | null {
  const m = b.means, no = m && locked(b.design, m.found);
  if (!m || !no?.blocks.length) return null;
  const usual: Partial<Record<ReturnType<typeof fieldType>, SymbolId>> = { energy: 'reactor', defence: 'armour', engine: 'engine' };
  let d = b.design, first: SymbolId | null = null;
  for (const old of no.blocks) {
    const i = d.blocks.findIndex((o) => o.x === old.x && o.y === old.y && o.symbol === old.symbol), usually = usual[fieldType(old)];
    if (i < 0) continue;                                         // its twin has taken it along
    for (const s of usually ? [usually] : guns(old, m)) {
      const r = place(d, i, s, b.fold);
      if (lockOf({ ...old, symbol: s }, m) || !isDone(r)) continue;
      d = r.design; first ??= s;
      break;
    }
  }
  if (!first) return null;
  const all = locked(d, m.found).blocks.length === 0, few = no.blocks.length === 1;
  return { id: 'locked', label: few ? 'Swap it' : 'Swap them', result: { design: d, at: null }, text: `You haven’t found ${MATERIAL_INFO[no.needs[0]].name.toLowerCase()} yet. ${few ? `Until then ${aPart(first)} can stand there` : 'Until then other parts can stand on those fields'}${all ? ', and you can build the ship.' : '.'}` };
}
/** A weapon of a newly found material where one of plain metal stands. Only that far: which of two rare ones is better depends on the ship. */
function betterGun(b: Bench): Tip | null {
  if (!b.means) return null;
  const now = shipStats(b.design, b.mods);
  for (const [i, old] of b.design.blocks.entries()) {
    if (!isGun(old) || rarity(old)) continue;
    for (const s of guns(old, b.means)) {
      const next = { ...old, symbol: s };
      if (rarity(next) <= rarity(old)) break;
      const r = place(b.design, i, s, b.fold);
      if (!isDone(r) || !may(b, r.design)) continue;
      const then = shipStats(r.design, b.mods);
      if (then.recharge <= 0 || then.fireSeconds < Math.min(FAR_TOO_SHORT, now.fireSeconds)) continue;
      const m = MATERIALS[rarity(next)];
      return { id: 'gun', label: 'Try it', result: r, text: `You have found ${MATERIAL_INFO[m].name.toLowerCase()}, so ${aPart(s)} can take the place of the ${SYMBOL_NAMES[old.symbol].toLowerCase()}. Worth a test flight.${priceOf(b, r.design)}` };
    }
  }
  return null;
}

/** The one tip that matters most now, without the kinds the player has put aside. */
export function tipFor(b: Bench, aside: ReadonlySet<TipId> = new Set()): Tip | null {
  const c = classOf(b.design), on = (id: TipId) => !aside.has(id);
  // Too large for what the player may build: the line under the ship says what to do about that.
  if (b.means && (!c || !b.means.classes.includes(c.id))) return null;
  const swap = on('locked') && swapLocked(b);
  if (swap) return swap;
  const empty = b.design.blocks.flatMap((o, i) => (isEmpty(o) ? [i] : [])), where = 'on an empty field';
  const fills = empty.map((i) => best(b, false, b.design.blocks[i], where, (s) => place(b.design, i, s, b.fold))).filter((f) => f !== null), need = fills.find((f) => f.needed);
  if (on('need')) {
    if (need) return { id: 'need', label: 'Put it there', ...need };
    const ys = b.design.hull.flat().map((p) => p[1]), middle = { x: middleOf(b.design), y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const add = best(b, true, null, 'on the free hull', (s) => { const [w, h] = leastSize(s); return addPart(b.design, s, middle, b.fold, h === 1 && w === 1 ? [1, 1] : [w, h]); });
    if (add) return { id: 'need', label: 'Put it there', text: add.text, result: add.result };
  }
  const fill = fills[0];
  if (fill && on('fill')) return { id: 'fill', label: 'Put it there', text: fill.text, result: fill.result };
  return on('gun') ? betterGun(b) : null;
}
