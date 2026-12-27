/**
 * Parts and the fields they stand on. A part always fills its field and never changes the field's size. With a fold both sides change together. Pure, like blocks.ts.
 */
import { canTurn, pointed } from '../../../core/ship/aiming.ts';
import { cellsOf, isEmpty, SHAPES, type Block, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { mirrorBlock, twinBlock, type Fold } from '../../../core/ship/mirror.ts';
import { middleOf, misfit, overlaps, type Done, type Result } from './blocks.ts';

const field = (x: number, y: number, w = 1, h = 1): Block => ({ symbol: 'empty', x, y, w, h });
/** The field a part leaves. A shaped one leaves its squares when neighbours stand in its corners. */
function leftBy(b: Block, others: readonly Block[]): Block[] {
  const whole = field(b.x, b.y, b.w, b.h);
  return SHAPES[b.symbol] && overlaps([whole, ...others]) ? cellsOf(b).map(([x, y]) => field(x, y)) : [whole];
}
const tooSmall = (b: Block) => `${misfit(b)} This field is ${b.w} by ${b.h}.`;
/** The part on another symbol's field, still pointing the same way if it can. */
const instead = (b: Block, symbol: SymbolId): Block => { const { weak: _, ...rest } = b, n = { ...rest, symbol }; return canTurn(n) ? n : pointed(n, 'forward'); };

export function place(d: ShipDesign, i: number, symbol: SymbolId, fold: Fold = null): Result {
  const old = d.blocks[i], twin = twinBlock(d, i, fold), b = instead(old, symbol);
  if (old.symbol === symbol) return { design: d, at: i };
  if (misfit(b)) return { why: tooSmall(b) };
  const blocks = d.blocks.map((o, k) => (k === i ? b : k === twin && fold !== null ? mirrorBlock(b, fold) : o));
  return overlaps(blocks) ? { why: 'There is no room for it here.' } : { design: { ...d, blocks }, at: i };
}

/** The part goes, its field stays. */
export function takeOut(d: ShipDesign, i: number, fold: Fold = null): Done {
  const gone = new Set([i, twinBlock(d, i, fold) ?? i]), more: Block[] = [];
  const blocks = d.blocks.map((b, k) => { if (!gone.has(k) || isEmpty(b)) return b; const [first, ...rest] = leftBy(b, d.blocks.filter((_, n) => n !== k)); more.push(...rest); return first; });
  return { design: { ...d, blocks: [...blocks, ...more] }, at: i };
}

/** Moves a part to another field. What stood there takes its old one. The fields stay as they are, so both parts may become stronger or weaker. */
export function trade(d: ShipDesign, i: number, j: number, fold: Fold = null): Result {
  const a = d.blocks[i], b = d.blocks[j], ti = twinBlock(d, i, fold), tj = twinBlock(d, j, fold);
  // The two sides are alike already.
  if (i === j || ti === j) return { design: d, at: j };
  // Only from pair to pair can both sides move together. Otherwise one part would become two, or two would become one.
  const both = ti !== null && tj !== null && ti !== i && tj !== j, middle = middleOf(d);
  /** A turned weapon that changes sides turns around. */
  const on = (part: Block, to: Block): Block => {
    const n: Block = { ...part, x: to.x, y: to.y, w: to.w, h: to.h };
    return n.side && (part.x + part.w / 2 < middle) !== (to.x + to.w / 2 < middle) ? { ...n, side: n.side === 'left' ? 'right' : 'left' } : n;
  };
  const moves: [number, Block][] = [[j, on(a, b)], [i, on(b, a)]];
  if (both) moves.push([tj, on(d.blocks[ti], d.blocks[tj])], [ti, on(d.blocks[tj], d.blocks[ti])]);
  const bad = moves.map(([, n]) => n).find((n) => misfit(n));
  if (bad) return { why: tooSmall(bad) };
  const blocks = [...d.blocks];
  for (const [k, n] of moves) blocks[k] = canTurn(n) ? n : pointed(n, 'forward');
  return overlaps(blocks) ? { why: 'There is no room to swap these two.' } : { design: { ...d, blocks }, at: j };
}

/** What the player holds: a part from the list, or the one that stands on a field. */
export type Load = { symbol: SymbolId } | { from: number };
export const putOn = (d: ShipDesign, load: Load, i: number, fold: Fold): Result => ('symbol' in load ? place(d, i, load.symbol, fold) : trade(d, load.from, i, fold));
/** The parts that would stand somewhere new, to show where they land. */
export const landing = (d: ShipDesign, r: Result): Block[] => { if (!('design' in r)) return []; const old = new Set(d.blocks); return r.design.blocks.filter((b) => !old.has(b) && !isEmpty(b)); };
