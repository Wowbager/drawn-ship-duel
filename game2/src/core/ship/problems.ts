/** What is wrong or odd about a ship, in words for the player. Used by the editor and after scanning. */
import { insidePoly, polyArea } from '../geometry.ts';
import { remembered, cellsOf, isEmpty, type Block, type ShipDesign } from './design.ts';
import { aimingOf } from './aiming.ts';
import { partInfo, partOf, sizeProblem } from './parts.ts';
import { isCovered, outlines, shipStats } from './stats.ts';

/** An error must be fixed before the ship can fly. A warning is only advice. */
export type Problem = { level: 'error' | 'warning'; text: string; blocks: Block[] };

/** Squares whose middle is outside every outline. */
export const outside = (d: ShipDesign, b: Block) => { const polys = outlines(d); return cellsOf(b).filter(([x, y]) => !polys.some((p) => insidePoly(p, x + 0.5, y + 0.5))); };

/** Squares of hull that are counted more than once, because outlines lie on top of each other or one runs around twice. Measured on a fine grid, so a little less than one square means nothing. */
function hullTwice(d: ShipDesign): number {
  const polys = outlines(d), all = polys.reduce((n, p) => n + polyArea(p), 0), xs = polys.flat().map((v) => v.x), ys = polys.flat().map((v) => v.y), step = 0.25;
  let seen = 0;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) if (polys.some((p) => insidePoly(p, x, y))) seen += step * step;
  return all * 0.98 - seen;
}

export const problems = remembered(look);
function look(d: ShipDesign): Problem[] {
  const out: Problem[] = [], say = (level: Problem['level'], text: string, blocks: Block[] = []) => out.push({ level, text, blocks });
  if (!d.blocks.length) { say('error', 'Add at least one block.'); return out; }
  if (d.blocks.every(isEmpty)) say('error', 'It has only empty fields. Put a part in at least one.');
  if (hullTwice(d) > 1) say('error', 'Parts of the hull lie on top of each other. Move them apart.');
  const count = new Map<string, Block[]>();
  for (const b of d.blocks) for (const c of cellsOf(b)) count.set(c.join(), [...(count.get(c.join()) ?? []), b]);
  const twice = new Set([...count.values()].filter((v) => v.length > 1).flat());
  if (twice.size) say('error', 'Some fields overlap.', [...twice]);
  // Hand-drawn outlines cut corners, so only a block that is mostly outside counts.
  const out2 = d.blocks.filter((b) => outside(d, b).length > cellsOf(b).length / 2);
  if (out2.length) say('error', out2.length === 1 ? 'One field is outside the hull.' : `${out2.length} fields are outside the hull.`, out2);
  for (const b of d.blocks) { const why = sizeProblem(b); if (why && !d.blocks.slice(0, d.blocks.indexOf(b)).some((o) => o.symbol === b.symbol && sizeProblem(o) === why)) { const all = d.blocks.filter((o) => o.symbol === b.symbol && sizeProblem(o) === why); say('warning', `${partInfo(partOf(b)).name} ${why}. On this field it does nothing.`, all); } }
  const aim = aimingOf(d), covered = d.blocks.filter((b) => aim.turned.has(b) && isCovered(d, b)), more = aim.need - aim.power;
  if (aim.without.length) say('warning', `${aim.without.length === 1 ? 'One weapon fires' : `${aim.without.length} weapons fire`} forward instead of to the side. ${aim.power ? `${more} more aiming power is needed` : `It needs an aiming unit with ${more} power`}.`, aim.without);
  if (covered.length) say('warning', covered.length === 1 ? 'One side weapon can’t fire, because the ship is in front of it.' : `${covered.length} side weapons can’t fire, because the ship is in front of them.`, covered);
  const s = shipStats(d), has = (g: string) => d.blocks.some((b) => partInfo(partOf(b)).group === g);
  if (!s.mounts.length) say('warning', 'It has no working weapon.');
  if (!has('engines')) say('warning', 'It has no engine, so it can only drift.');
  if (s.recharge <= 0) say('warning', 'It uses more energy than it makes, so its tanks never refill. Add reactors.');
  else if (s.fireSeconds < 1) say('warning', 'Its tanks are empty after a second of firing. Add tanks.');
  const gens = d.blocks.filter((b) => b.symbol === 'shieldGenerator');
  const aimers = d.blocks.filter((b) => b.symbol === 'aimingUnit');
  if (aimers.length && !d.blocks.some((b) => partInfo(partOf(b)).weapon?.sideways)) say('warning', 'An aiming unit does nothing without a weapon that can turn.', aimers);
  if (gens.length && !s.shield) say('warning', 'Shield generators do nothing without an energy shield.', gens);
  return out;
}
export const canFly = (d: ShipDesign) => problems(d).every((p) => p.level !== 'error');
