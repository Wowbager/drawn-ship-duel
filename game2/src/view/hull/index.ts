/** The hull painter. Needs a canvas only for the finished picture; everything before that is plain arithmetic (job.ts). */
import type { ShipDesign } from '../../core/ship/design.ts';
import type { HullArt, RenderHull } from '../types.ts';
import { doJob, drawingKey, Kept, planOf, type HullJob, type HullPicture, type PaperPlan } from './job.ts';
import { lookOf, type Coat } from './looks.ts';
import { order } from './painters.ts';
import { onPaper } from './plan.ts';
import { MARGIN } from './raster.ts';

const papers = new Kept<PaperPlan>(32), arts = new Kept<HullArt>(48), coming = new Map<string, Promise<HullArt>>();

/** Pixels per square when nobody asks for a size: enough for the closest view in battle, less for giants, so that they stay quick to paint. */
function usualScale(d: ShipDesign): number {
  const all = d.hull.flat(), size = (k: 0 | 1) => { const v = all.map((p) => p[k]); return Math.max(...v) - Math.min(...v) + 2 * MARGIN; };
  return Math.min(18, Math.max(8, Math.floor(Math.sqrt(600_000 / (size(0) * size(1))))));
}
/** Its outline and engines, in squares of the drawing. */
export const hullPlan = (d: ShipDesign): PaperPlan => { const key = drawingKey(d); return papers.get(key) ?? papers.put(key, onPaper(planOf(d))); };

function jobFor(design: ShipDesign, coat: Coat, scale?: number): { key: string; job: HullJob } {
  const job = { design, look: lookOf(design, coat), scale: Math.min(60, Math.max(2, scale ?? usualScale(design))), paper: false };
  return { key: `${JSON.stringify(job.look)} ${job.scale} ${drawingKey(design)}`, job };
}
function toArt({ data, W, H, scale, x, y, exhausts, power, box }: HullPicture): HullArt {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  canvas.getContext('2d')!.putImageData(new ImageData(data, W, H), 0, 0);
  return { canvas, scale, x, y, exhausts, power, box };
}

/** At once, which holds everything up unless it was asked for before. The canvas is shared by everyone who asks for the same hull, so never draw on it. */
export const renderHull: RenderHull = (design, coat = {}, options = {}) => {
  const { key, job } = jobFor(design, coat, options.scale);
  return arts.get(key) ?? arts.put(key, toArt(doJob(job)));
};
/** The same picture, painted in the background. With `battle` it goes first, and `hullPlan` is there at once afterwards. */
export function askHull(design: ShipDesign, coat: Coat = {}, { scale, battle = false }: { scale?: number; battle?: boolean } = {}): Promise<HullArt> {
  const { key, job } = jobFor(design, coat, scale), drawing = drawingKey(design), ready = arts.get(key);
  if (ready && (!battle || papers.get(drawing))) return Promise.resolve(ready);
  const name = `${battle} ${key}`;
  let soon = coming.get(name);
  if (!soon) {
    soon = order({ ...job, paper: battle }, battle).then((p) => { if (p.paper) papers.put(drawing, p.paper); return arts.get(key) ?? arts.put(key, toArt(p)); }).finally(() => coming.delete(name));
    coming.set(name, soon);
  }
  return soon;
}
