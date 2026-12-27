/** The hull painter. Needs a canvas only for the finished picture; everything before that is plain arithmetic. */
import type { ShipDesign } from '../../core/ship/design.ts';
import type { HullArt, RenderHull } from '../types.ts';
import { lookOf } from './looks.ts';
import { paintHull, powerOf } from './paint.ts';
import { onPaper, planHull, type HullPlan } from './plan.ts';
import { MARGIN } from './raster.ts';

/** Keeps the last few results, because a hull takes a moment to work out. */
function remember<T>(most: number) {
  const kept = new Map<string, T>();
  return (key: string, make: () => T): T => {
    const v = kept.get(key) ?? make();
    kept.delete(key); kept.set(key, v);
    if (kept.size > most) kept.delete(kept.keys().next().value!);
    return v;
  };
}
const plans = remember<HullPlan>(24), arts = remember<HullArt>(48);
const drawingKey = (d: ShipDesign) => JSON.stringify([d.hull, d.blocks]);

/** Pixels per square when nobody asks for a size: enough for the closest view in battle, less for giants, so that they stay quick to paint. */
export function usualScale(d: ShipDesign): number {
  const all = d.hull.flat(), size = (k: 0 | 1) => { const v = all.map((p) => p[k]); return Math.max(...v) - Math.min(...v) + 2 * MARGIN; };
  return Math.min(18, Math.max(8, Math.floor(Math.sqrt(600_000 / (size(0) * size(1))))));
}
/** Its outline and engines, in squares of the drawing. */
export const hullPlan = (d: ShipDesign) => onPaper(plans(drawingKey(d), () => planHull(d)));

/** The canvas is shared by everyone who asks for the same hull, so never draw on it. */
export const renderHull: RenderHull = (design, coat = {}, options = {}) => {
  const scale = Math.min(60, Math.max(2, options.scale ?? usualScale(design))), drawing = drawingKey(design), look = lookOf(design, coat);
  return arts(`${JSON.stringify(look)} ${scale} ${drawing}`, () => {
    const plan = plans(drawing, () => planHull(design)), p = paintHull(plan, look, scale / plan.by), canvas = document.createElement('canvas');
    canvas.width = p.W; canvas.height = p.H;
    canvas.getContext('2d')!.putImageData(new ImageData(p.data, p.W, p.H), 0, 0);
    return { canvas, scale: p.scale * plan.by, x: p.x / plan.by, y: p.y / plan.by, exhausts: onPaper(plan).exhausts, power: powerOf(look) };
  });
};
