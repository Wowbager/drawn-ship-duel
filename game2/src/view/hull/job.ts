/** One hull from drawing to finished pixels, without touching the page, so that it runs in the background as well (worker.ts). */
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Exhaust } from './exhausts.ts';
import type { Look } from './looks.ts';
import type { Outline } from './outline.ts';
import { paintHull, powerOf } from './paint.ts';
import { onPaper, planHull, type HullPlan } from './plan.ts';

/** Keeps the last few results, because a hull takes a moment to work out. */
export class Kept<T> {
  private readonly all = new Map<string, T>(); private readonly most: number;
  constructor(most: number) { this.most = most; }
  get(key: string): T | undefined { const v = this.all.get(key); if (v !== undefined) { this.all.delete(key); this.all.set(key, v); } return v; }
  put(key: string, v: T): T { this.all.delete(key); this.all.set(key, v); if (this.all.size > this.most) this.all.delete(this.all.keys().next().value!); return v; }
}

/** The outline with everything mounted on it, and the engines, in squares of the drawing. The battle needs it beside the picture. */
export type PaperPlan = { hull: Outline; exhausts: Exhaust[] };
export type HullJob = { design: ShipDesign; look: Look; /** Pixels per paper square. */ scale: number; paper: boolean };
export type HullPicture = {
  W: number; H: number; data: Uint8ClampedArray<ArrayBuffer>; scale: number; x: number; y: number; exhausts: Exhaust[]; power: number;
  /** The part with something on it, in pixels: left, top, right, bottom. */
  box: readonly [number, number, number, number]; paper?: PaperPlan;
};

export const drawingKey = (d: ShipDesign) => JSON.stringify([d.hull, d.blocks]);
const plans = new Kept<HullPlan>(24);
export const planOf = (d: ShipDesign): HullPlan => { const key = drawingKey(d); return plans.get(key) ?? plans.put(key, planHull(d)); };

function boxOf(data: Uint8ClampedArray, W: number, H: number): HullPicture['box'] {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (data[i] > 40) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
  return [x0, y0, x1, y1];
}
export function doJob({ design, look, scale, paper }: HullJob): HullPicture {
  const plan = planOf(design), p = paintHull(plan, look, scale / plan.by), flat = onPaper(plan);
  return { W: p.W, H: p.H, data: p.data, scale: p.scale * plan.by, x: p.x / plan.by, y: p.y / plan.by, exhausts: flat.exhausts, power: powerOf(look), box: boxOf(p.data, p.W, p.H), ...(paper && { paper: flat }) };
}
