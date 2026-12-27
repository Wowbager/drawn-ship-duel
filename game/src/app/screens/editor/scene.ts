/** Draws the ship being edited as SVG text, in paper squares. */
import { cellsOf, type Block, type ShipDesign } from '../../../core/ship/design.ts';
import type { Problem } from '../../../core/ship/problems.ts';
import { blockPaths, hullPath, type BlockPaths } from '../../../paper/index.ts';
import type { Session } from './session.ts';

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const cache = new Map<string, BlockPaths>();
/** Without its place in the wobble, so a block doesn't squirm while it is moved. */
const pathsOf = (b: Block) => { const key = `${b.symbol} ${b.w} ${b.h} ${b.side ?? ''}`; let p = cache.get(key); if (!p) cache.set(key, (p = blockPaths(b))); return p; };

export type Look = {
  finished: boolean;
  photo: { url: string; x: number; y: number; w: number; h: number } | null;
  problems: Problem[];
  /** Pixels per square, for things that keep their size on screen. */
  z: number;
  touch: boolean;
};
/** Squares between the corners of a block and its grips, so that a finger can tell them apart on a small block. */
export const gripGap = (z: number, touch: boolean) => (touch ? 15 : 7) / z;
export const gripsOf = (b: Block, gap: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => ({ i, j, x: i < 0 ? b.x - gap : b.x + b.w + gap, y: j < 0 ? b.y - gap : b.y + b.h + gap }));

const cells = (b: Block) => cellsOf(b).map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('');

export function drawScene(s: Session, look: Look): string {
  const d: ShipDesign = s.design, { z, finished } = look, picked = s.block, px = (v: number) => n(v / z), out: string[] = [];
  if (!finished) {
    if (look.photo) out.push(`<image href="${look.photo.url}" x="${n(look.photo.x)}" y="${n(look.photo.y)}" width="${n(look.photo.w)}" height="${n(look.photo.h)}" preserveAspectRatio="none" opacity=".5"/>`);
    const fade = s.tool === 'outline' ? ' opacity=".45"' : '';
    out.push(`<g${fade}>`);
    d.blocks.forEach((b, i) => { const p = pathsOf(b); out.push(`<g transform="translate(${b.x} ${b.y})"${i === picked ? ' class="picked"' : ''}><path d="${p.box}" stroke-width=".1"/><path d="${p.symbol}" stroke-width=".13"/><path d="${p.dots}" stroke-width=".17"/></g>`); });
    out.push('</g>');
    d.hull.forEach((o, i) => out.push(`<path class="hull" d="${s.tool === 'outline' ? straight(o) : hullPath(o, String(i))}" stroke-width=".18"/>`));
  } else if (s.tool === 'outline') d.hull.forEach((o) => out.push(`<path class="plan" d="${straight(o)}" stroke-width="${px(1.5)}"/>`));
  if (s.fold !== null) out.push(`<path class="fold" d="M${s.fold / 2} -500V500" stroke-width="${px(1.5)}" stroke-dasharray="${px(7)} ${px(6)}"/>`);
  if (s.tool === 'blocks') {
    for (const level of ['warning', 'error'] as const) for (const p of look.problems) if (p.level === level) for (const b of p.blocks) out.push(`<path class="${level}" d="${cells(b)}"/>`, sign(b, level, z));
    for (const b of s.ghosts) out.push(`<path class="ghost" d="${cells(b)}" stroke-width="${px(2)}"/>`);
    const b = picked === null ? null : d.blocks[picked];
    if (b) {
      out.push(`<rect class="frame" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" stroke-width="${px(3)}"/>`);
      for (const g of gripsOf(b, gripGap(z, look.touch))) out.push(`<path class="grip-line" d="M${n(g.x)} ${n(g.y)}L${g.i < 0 ? b.x : b.x + b.w} ${g.j < 0 ? b.y : b.y + b.h}" stroke-width="${px(2)}"/><circle class="grip" cx="${n(g.x)}" cy="${n(g.y)}" r="${px(look.touch ? 9 : 6)}" stroke-width="${px(2.5)}"/>`);
    }
  } else {
    const at = s.spot;
    d.hull.forEach((o, outline) => o.forEach(([x, y], point) => {
      const [bx, by] = o[(point + 1) % o.length], on = at?.outline === outline && at.point === point;
      if (Math.hypot(bx - x, by - y) * z > 46) { const cx = (x + bx) / 2, cy = (y + by) / 2, r = 5 / z; out.push(`<path class="more" d="M${n(cx - r)} ${n(cy)}H${n(cx + r)}M${n(cx)} ${n(cy - r)}V${n(cy + r)}" stroke-width="${px(2)}"/>`); }
      out.push(`<circle class="point${on ? ' on' : ''}" cx="${n(x)}" cy="${n(y)}" r="${px(on ? 9 : 6)}" stroke-width="${px(2.5)}"/>`);
    }));
  }
  return out.join('');
}
const straight = (o: readonly (readonly number[])[]) => `M${o.map((p) => p.join(' ')).join('L')}Z`;
/** An exclamation mark, so that colour is not the only sign. */
const sign = (b: Block, level: string, z: number) => { const r = Math.min(8 / z, 0.5), x = b.x + b.w, y = b.y; return `<g class="sign ${level}-sign"><circle cx="${x}" cy="${y}" r="${n(r)}"/><path d="M${x} ${n(y - r * 0.55)}V${n(y + r * 0.1)}M${x} ${n(y + r * 0.5)}v.01" stroke-width="${n(r * 0.28)}"/></g>`; };
