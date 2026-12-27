/** The pen drawing under the plates, as a picture for the ship's shader: pen in red, squared paper in green, blocks in blue, and the distance to the hull's edge in alpha. */
import { BufferImageSource } from 'pixi.js';
import { cellsOf, type ShipDesign } from '../../core/ship/design.ts';
import { partInfo, partOf, type Group } from '../../core/ship/parts.ts';
import { blockPaths, hullPath } from '../../paper/index.ts';
import type { HullPlan } from '../hull/plan.ts';
import { resample } from '../hull/raster.ts';

/** Squares of distance that fit into the alpha channel, to either side of the edge. */
export const REACH = 4;
const SHADE: Record<Group, number> = { weapons: 1, power: 0.8, shield: 0.65, engines: 0.5, boosters: 0.4, storage: 0.3, armour: 0.15 };

export function drawingOf(d: ShipDesign, plan: HullPlan): { source: BufferImageSource; span: [number, number] } {
  const { hull } = plan, scale = Math.min(14, Math.max(7, Math.floor(Math.sqrt((500_000 * hull.scale * hull.scale) / (hull.W * hull.H))))), W = Math.ceil((hull.W / hull.scale) * scale), H = Math.ceil((hull.H / hull.scale) * scale);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
  const at = (x: number, y: number) => g.setTransform(scale, 0, 0, scale, (x - hull.x) * scale, (y - hull.y) * scale);
  at(0, 0);
  for (const b of d.blocks) { g.fillStyle = `rgb(0,0,${Math.round(255 * SHADE[partInfo(partOf(b)).group])})`; for (const [x, y] of cellsOf(b)) g.fillRect(x, y, 1, 1); }
  g.strokeStyle = '#0f0'; g.lineWidth = 0.07; g.beginPath();
  for (let x = Math.ceil(hull.x); x < hull.x + W / scale; x++) { g.moveTo(x, hull.y); g.lineTo(x, hull.y + H / scale); }
  for (let y = Math.ceil(hull.y); y < hull.y + H / scale; y++) { g.moveTo(hull.x, y); g.lineTo(hull.x + W / scale, y); }
  g.stroke();
  g.strokeStyle = '#f00';
  for (const b of d.blocks) {
    const p = blockPaths(b, `${b.x} ${b.y}`);
    at(b.x, b.y);
    g.lineWidth = 0.1; g.stroke(new Path2D(p.box)); g.lineWidth = 0.14; g.stroke(new Path2D(p.symbol)); g.lineWidth = 0.18; g.stroke(new Path2D(p.dots));
  }
  at(0, 0); g.lineWidth = 0.18;
  d.hull.forEach((o, i) => g.stroke(new Path2D(hullPath(o, String(i)))));
  const data = new Uint8Array(g.getImageData(0, 0, W, H).data.buffer), edge = resample(hull.edge, hull, { W, H, scale, x: hull.x, y: hull.y });
  for (let i = 0; i < edge.length; i++) data[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + edge[i] / (2 * REACH))));
  // Raw pixels: a canvas would multiply the colours by the alpha.
  return { source: new BufferImageSource({ resource: data, width: W, height: H, scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' }), span: [W / scale, H / scale] };
}
