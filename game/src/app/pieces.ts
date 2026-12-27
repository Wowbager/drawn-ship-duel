/** Parts of a page that several screens share. */
import type { MetalId } from '../core/battle/types.ts';
import { seededRandom } from '../core/geometry.ts';
import type { ShipDesign } from '../core/ship/design.ts';
import { renderHull } from '../view/hull/index.ts';
import type { HullArt } from '../view/types.ts';
import { h } from './ui.ts';

export const topBar = (title: string, ...more: (Node | string | null)[]) => h('header', { class: 'top' },
  h('a', { class: 'icon-button', href: '#/', 'aria-label': 'Home', html: '<svg viewBox="0 0 24 24" stroke-width="2.2" aria-hidden="true"><path d="M3.5 11.6 12 4l8.6 7.4M6 10v9.6l12 .2V10M10 19.6v-5.4h4v5.4"/></svg>' }),
  h('h1', null, title), more);

const made = new WeakMap<ShipDesign, Map<MetalId, HullArt>>();
/** Finished hulls are slow to paint, so each is painted once and used at any size. */
export function hull(d: ShipDesign, metal: MetalId): HullArt {
  const all = made.get(d) ?? new Map<MetalId, HullArt>();
  made.set(d, all);
  let art = all.get(metal);
  if (!art) all.set(metal, (art = renderHull(d, metal, { scale: 20 })));
  return art;
}

export type Fighter = { design: ShipDesign; metal: MetalId };
const extent = (d: ShipDesign) => { const p = d.hull.flat(), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { w: x1 - x0, h: y1 - y0, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; };

/** Two sides facing each other in space, on a canvas that fits its box. Call `show` again after any change. */
export function faceOff() {
  const canvas = h('canvas', { class: 'face-off', 'aria-hidden': true }), g = canvas.getContext('2d')!;
  let sides: [Fighter[], Fighter[]] = [[], []], waiting = 0;
  const paint = () => {
    waiting = 0;
    const W = canvas.clientWidth, H = canvas.clientHeight, dense = Math.min(2, devicePixelRatio);
    if (!W || !H) return;
    canvas.width = W * dense; canvas.height = H * dense;
    g.scale(dense, dense);
    const sky = g.createLinearGradient(0, 0, W, 0);
    sky.addColorStop(0, '#17343d'); sky.addColorStop(0.5, '#1c2236'); sky.addColorStop(1, '#35152f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const random = seededRandom(5);
    for (let i = 0; i < (W * H) / 1400; i++) { g.fillStyle = `rgba(255,255,255,${0.1 + random() * 0.5})`; const size = random() > 0.9 ? 2 : 1; g.fillRect(random() * W, random() * H, size, size); }
    // Everything at one scale, so that a big ship looks big. Up to four rows a side, the first ship in front.
    const place = (side: Fighter[]) => {
      const rows = side.length <= 2 ? Math.max(1, side.length) : side.length <= 6 ? 3 : 4, gap = 1.6;
      const columns = Array.from({ length: Math.ceil(side.length / rows) }, (_, c) => side.slice(c * rows, (c + 1) * rows));
      const deep = columns.map((c) => Math.max(...c.map((f) => extent(f.design).h))), tall = columns.map((c) => c.reduce((n, f) => n + extent(f.design).w + gap, gap));
      return { columns, deep, tall, gap, w: deep.reduce((n, d) => n + d + gap, gap), h: Math.max(1, ...tall) };
    };
    const plans = sides.map(place), scale = Math.min(11, H / Math.max(plans[0].h, plans[1].h), W / (2 * Math.max(plans[0].w, plans[1].w) + 6));
    plans.forEach((p, t) => {
      const dir = t ? 1 : -1;
      let out = W * 0.5 + dir * Math.max(3 * scale, (W / 2 - p.w * scale) * 0.42);
      p.columns.forEach((column, c) => {
        let y = H / 2 - (p.tall[c] * scale) / 2 + p.gap * scale;
        const middle = out + (dir * p.deep[c] * scale) / 2;
        for (const f of column) {
          const e = extent(f.design), art = hull(f.design, f.metal);
          g.save();
          g.translate(middle, y + (e.w * scale) / 2); g.rotate((-dir * Math.PI) / 2); g.scale(scale, scale);
          g.drawImage(art.canvas, art.x - e.x, art.y - e.y, art.canvas.width / art.scale, art.canvas.height / art.scale);
          g.restore();
          y += (e.w + p.gap) * scale;
        }
        out += dir * (p.deep[c] + p.gap) * scale;
      });
    });
  };
  const soon = () => { waiting ||= requestAnimationFrame(paint); };
  const watcher = new ResizeObserver(soon);
  watcher.observe(canvas);
  return { el: canvas, show(a: Fighter[], b: Fighter[]) { sides = [a, b]; soon(); }, stop() { watcher.disconnect(); cancelAnimationFrame(waiting); } };
}
