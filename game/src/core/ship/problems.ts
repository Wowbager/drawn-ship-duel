/** What is wrong or odd about a ship, in words for the player. Used by the editor and after scanning. */
import { insidePoly } from '../geometry.ts';
import { remembered, cellsOf, type Block, type ShipDesign } from './design.ts';
import { partInfo, partOf } from './parts.ts';
import { isCovered, outlines, shipStats } from './stats.ts';

/** An error must be fixed before the ship can fly. A warning is only advice. */
export type Problem = { level: 'error' | 'warning'; text: string; blocks: Block[] };

/** Squares whose middle is outside every outline. */
export const outside = (d: ShipDesign, b: Block) => { const polys = outlines(d); return cellsOf(b).filter(([x, y]) => !polys.some((p) => insidePoly(p, x + 0.5, y + 0.5))); };

export const problems = remembered(look);
function look(d: ShipDesign): Problem[] {
  const out: Problem[] = [], say = (level: Problem['level'], text: string, blocks: Block[] = []) => out.push({ level, text, blocks });
  if (!d.blocks.length) { say('error', 'Add at least one block.'); return out; }
  const count = new Map<string, Block[]>();
  for (const b of d.blocks) for (const c of cellsOf(b)) count.set(c.join(), [...(count.get(c.join()) ?? []), b]);
  const twice = new Set([...count.values()].filter((v) => v.length > 1).flat());
  if (twice.size) say('error', 'Some blocks overlap.', [...twice]);
  // Hand-drawn outlines cut corners, so only a block that is mostly outside counts.
  const out2 = d.blocks.filter((b) => outside(d, b).length > cellsOf(b).length / 2);
  if (out2.length) say('error', out2.length === 1 ? 'One block is outside the hull.' : `${out2.length} blocks are outside the hull.`, out2);
  const covered = d.blocks.filter((b) => isCovered(d, b));
  if (covered.length) say('warning', covered.length === 1 ? 'One side weapon can’t fire, because the ship is in front of it.' : `${covered.length} side weapons can’t fire, because the ship is in front of them.`, covered);
  const s = shipStats(d), has = (g: string) => d.blocks.some((b) => partInfo(partOf(b)).group === g);
  if (!s.mounts.length) say('warning', 'It has no working weapon.');
  if (!has('engines')) say('warning', 'It has no engine, so it can only drift.');
  if (s.recharge <= 0) say('warning', 'It uses more energy than it makes, so its tanks never refill. Add reactors.');
  else if (s.fireSeconds < 1) say('warning', 'Its tanks are empty after a second of firing. Add tanks.');
  const gens = d.blocks.filter((b) => b.symbol === 'shieldGenerator');
  if (gens.length && !s.shield) say('warning', 'Shield generators do nothing without an energy shield.', gens);
  return out;
}
export const canFly = (d: ShipDesign) => problems(d).every((p) => p.level !== 'error');
