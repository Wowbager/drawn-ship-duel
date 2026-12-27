/**
 * Building ships. A ship in the shipyard is a plan; what flies is what was built from it, and every copy has to be built.
 * Nothing is ever lost: changing a built ship costs or returns the difference, and scrapping gives everything back.
 */
import { CLASSES, classOf, classRank, fieldType, type ClassId } from '../ship/classes.ts';
import { cellsOf, sameDrawing, type Block, type ShipDesign } from '../ship/design.ts';
import { modOf, type Mods } from '../ship/modifiers.ts';
import { fieldsOf, partInfo, partOf } from '../ship/parts.ts';
import { problems } from '../ship/problems.ts';
import { buildPrice, covers, isNothing, MATERIAL_INFO, MATERIALS, missing, needsOf, plus, stock, type MaterialId, type Stock } from './materials.ts';

/** What was built from a plan. All copies are alike. */
export type Build = { design: ShipDesign; mods: Mods; copies: number; /** What all copies cost together, so that a later version with other prices still returns what was paid. */ paid?: Stock };
const paidFor = (b: Build): Stock => b.paid ?? times(buildPrice(b.design, b.mods), b.copies);
/** What comes back for one copy. The last one brings whatever is left. */
export const scrapValue = (b: Build): Stock => { const all = paidFor(b); return Object.fromEntries(MATERIALS.map((m) => [m, Math.floor(all[m] / b.copies)])) as Stock; };
export type Plan = { design: ShipDesign; mods: Mods; build: Build | null };
/** What the player may build with. */
export type Means = { bank: Stock; found: readonly MaterialId[]; classes: readonly ClassId[] };

export type Unlocks = Pick<Means, 'found' | 'classes'>;
/** What has to happen before the player can use a part, or null. */
export function lockOf(b: Block, u: Unlocks | null): string | null {
  if (!u) return null;
  const rare = needsOf(b).find((m) => !u.found.includes(m)), c = CLASSES.find((k) => fieldsOf(b) <= k.largest[fieldType(b)]);
  if (rare) return `Find ${MATERIAL_INFO[rare].name.toLowerCase()} first`;
  return !c ? 'Too big for any class' : u.classes.includes(c.id) ? null : `Needs a ${c.name.toLowerCase()}`;
}
/** A part is unlocked once every material it needs has been found. */
export const isUnlocked = (b: Block, found: readonly MaterialId[]) => needsOf(b).every((m) => found.includes(m));
/** Parts of this ship that can't be built yet, and the materials nobody has found so far. */
export function locked(d: ShipDesign, found: readonly MaterialId[]): { blocks: Block[]; needs: MaterialId[] } {
  const blocks = d.blocks.filter((b) => !isUnlocked(b, found));
  return { blocks, needs: MATERIALS.filter((m) => blocks.some((b) => needsOf(b).includes(m)) && !found.includes(m)) };
}

const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
export const stockText = (s: Stock) => list(MATERIALS.filter((m) => s[m] > 0).map((m) => `${s[m]} ${MATERIAL_INFO[m].name.toLowerCase()}`));

/** Why this plan can't be built at all, whatever is in the bank, in words for the player. Null when it can. */
export function whyNotBuild(d: ShipDesign, m: Pick<Means, 'found' | 'classes'>): string | null {
  const wrong = problems(d).find((p) => p.level === 'error');
  if (wrong) return wrong.text;
  if (d.blocks.some((b) => partInfo(partOf(b)).enemyOnly || b.weak)) return 'It has a part that only enemies know how to build.';
  const c = classOf(d);
  if (!c) return 'It is too large for every class.';
  if (!m.classes.includes(c.id)) return `It is a ${c.name.toLowerCase()}. You can’t build those yet.`;
  const no = locked(d, m.found);
  return no.blocks.length ? `It needs ${list(no.needs.map((id) => MATERIAL_INFO[id].name.toLowerCase()))}, which you haven’t found yet.` : null;
}

export type Offer = { /** What it costs. */ price: Stock; /** What comes back. */ back: Stock; /** Why not, or null. */ why: string | null };
const offer = (cost: Stock, bank: Stock, why: string | null): Offer => {
  const price = Object.fromEntries(MATERIALS.map((m) => [m, Math.max(0, cost[m])])) as Stock, back = Object.fromEntries(MATERIALS.map((m) => [m, Math.max(0, -cost[m])])) as Stock, short = missing(bank, price);
  return { price, back, why: why ?? (covers(bank, price) ? null : `You need ${stockText(short)} more.`) };
};
/** True when the plan was changed since it was built. A modifier the ship doesn't earn does nothing, so it is no difference. */
export const isOutdated = (p: Plan) => !!p.build && !(sameDrawing(p.design, p.build.design) && modOf(p.design, p.mods)?.id === modOf(p.build.design, p.build.mods)?.id);
/** One more copy. Of an outdated ship the copies must be brought up to date first, because all copies are alike. */
export const offerBuild = (p: Plan, m: Means): Offer => offer(buildPrice(p.design, p.mods), m.bank, isOutdated(p) ? 'Refit the ones you have first.' : whyNotBuild(p.design, m));
/** Brings every copy up to date with the plan for the difference. */
export const offerRefit = (p: Plan, m: Means): Offer => offer(p.build ? plus(times(buildPrice(p.design, p.mods), p.build.copies), paidFor(p.build), -1) : stock({}), m.bank, p.build ? whyNotBuild(p.design, m) : 'It has not been built yet.');
const times = (s: Stock, n: number) => plus(stock({}), s, n);

export type Deal = { bank: Stock; build: Build | null };
export function build(p: Plan, m: Means): Deal | null { const o = offerBuild(p, m); return o.why ? null : { bank: plus(m.bank, o.price, -1), build: { design: p.design, mods: { ...p.mods }, copies: (p.build?.copies ?? 0) + 1, paid: plus(p.build ? paidFor(p.build) : stock({}), o.price) } }; }
export function refit(p: Plan, m: Means): Deal | null { const o = offerRefit(p, m); return o.why || !p.build ? null : { bank: plus(plus(m.bank, o.price, -1), o.back), build: { design: p.design, mods: { ...p.mods }, copies: p.build.copies, paid: times(buildPrice(p.design, p.mods), p.build.copies) } }; }
/** Takes one copy apart and returns everything it cost. */
export function scrap(p: Plan, bank: Stock): Deal | null {
  if (!p.build) return null;
  const back = scrapValue(p.build), b = p.build;
  return { bank: plus(bank, back), build: b.copies > 1 ? { ...b, copies: b.copies - 1, paid: plus(paidFor(b), back, -1) } : null };
}

/** What `d` has room for in its class: points left, and how many empty fields wait for a part. */
export const emptyFields = (d: ShipDesign) => d.blocks.filter((b) => b.symbol === 'empty').reduce((n, b) => n + cellsOf(b).length, 0);
export const mayUse = (d: ShipDesign, classes: readonly ClassId[]) => { const c = classOf(d); return !!c && classes.some((id) => classRank(id) >= classRank(c.id)); };
export { isNothing };
