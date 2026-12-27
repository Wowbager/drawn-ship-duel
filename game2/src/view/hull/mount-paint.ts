/** Paints the pieces of the mounts into the picture, before the hull is laid over them. */
import { lumps, shine } from './marks.ts';
import { within, type Piece } from './mounts.ts';
import type { Outline } from './outline.ts';
import { fraction, metalWear, smooth, wearAt } from './raster.ts';
import { lightOn, mix, type RGB } from './surfaces.ts';

const YELLOW: RGB = [244, 196, 48], COPPER: RGB = [198, 126, 74], VIOLET: RGB = [104, 72, 152], GLASS: RGB = [40, 38, 46], OLIVE: RGB = [92, 122, 58], BONE: RGB = [186, 184, 152];

/** `lamp` is the light of the ship's engines, `power` how strong they are. */
export function paintMounts(data: Uint8ClampedArray, hull: Outline, pieces: readonly Piece[], mid: number, by: number, lamp: RGB, power: number) {
  if (!pieces.length) return;
  const { W, H, scale } = hull, N = W * H, edge = new Float32Array(N).fill(-1), height = new Float32Array(N), colour = new Float32Array(N * 3), glow = new Float32Array(N * 3), gloss = new Float32Array(N), { wear, scratch } = metalWear(), s = { glow: [0, 0, 0] as [number, number, number] };
  const px = (v: number, from: number) => Math.round((v - from) * scale), soft = 0.7 / scale;
  pieces.forEach((p, n) => {
    const r = Math.max(p.ra, p.rb) + 0.1, x0 = Math.max(1, px(Math.min(p.a[0], p.b[0]) - r, hull.x)), x1 = Math.min(W - 2, px(Math.max(p.a[0], p.b[0]) + r, hull.x)), y0 = Math.max(1, px(Math.min(p.a[1], p.b[1]) - r, hull.y)), y1 = Math.min(H - 2, px(Math.max(p.a[1], p.b[1]) + r, hull.y)), long = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const o = j * W + i, x = i / scale + hull.x, y = j / scale + hull.y, { deep, t, off, r: wide } = within(p, x, y), side = Math.abs(i - W / 2) / scale;
      if (deep > edge[o]) edge[o] = deep;
      if (deep < -soft || (deep < 0 && edge[o] > soft)) continue;
      const u = Math.min(1, off / wide), dome = Math.sqrt(1 - u * u), a = t * long, ring = p.rings && fraction((long > 0.1 ? a : off) / p.rings + 0.08) < 0.16;
      let c = p.colour, tone = 0.84 + 0.12 * dome, z = p.round ? wide * 0.9 * dome : 0.22 * smooth(0, 0.16, deep), shiny = 1, worn = 0.4; s.glow[0] = s.glow[1] = s.glow[2] = 0;
      switch (p.finish) {
        case 'dark': tone = 0.8; break;
        case 'hazard': c = fraction(a / (0.62 * by) + u * 0.18) < 0.5 ? YELLOW : [34, 32, 28]; worn = 0.7; break;
        case 'copper': c = COPPER; shiny = 1.8; if (fraction(a / (0.3 * by)) < 0.18) tone *= 0.6; break;
        case 'violet': c = VIOLET; shiny = 2.4; worn = 0; shine(s, [186, 112, 255], 0.42 * smooth(0.75, 0.1, u)); break;
        case 'glass': { c = GLASS; shiny = 4; worn = 0; const crack = Math.abs(fraction(a / (0.55 * by) + 0.5 * u + 0.2) - 0.5); if (crack < 0.07) shine(s, [255, 214, 190], 0.8 * (1 - crack / 0.07)); break; }
        case 'bone': { const q = lumps(side * 2.6, y * 2.6, 181); c = mix(OLIVE, BONE, 0.15 + 0.5 * q + 0.25 * dome); z += 0.45 * q; shiny = 0.5; worn = 0.1; break; }
        // The mouth of an engine glows at its rim.
        case 'hot': if (t < 0.3) shine(s, power > 1 ? [255, 170, 80] : lamp, (0.25 + 0.12 * power) * (1 - t / 0.3) * dome); break;
      }
      if (!p.round && p.finish === 'metal' && deep > 0.17 * by && deep < 0.22 * by) { tone *= 0.6; z -= 0.05; }
      if (ring) { tone *= 0.55; z -= 0.06; }
      const w = wearAt(side, y), k = tone * (1 - worn * wear[w]) * (worn > 0.3 && scratch[w] ? 0.84 : 1) * (0.42 + 0.58 * smooth(0, 0.13 * Math.sqrt(by), deep));
      // The hull lies above it and throws a shadow.
      const shade = 0.4 + 0.6 * smooth(-0.05, 0.4 * by, -hull.edge[o]);
      height[o] = z + 0.02 * n / pieces.length; gloss[o] = shiny * shade; for (let q = 0; q < 3; q++) { colour[o * 3 + q] = c[q] * k * shade; glow[o * 3 + q] = s.glow[q]; }
    }
  });
  for (let j = 1; j < H - 1; j++) for (let i = j * W + 1, end = i + W - 2; i < end; i++) {
    const a = Math.min(1, 0.5 + edge[i] * scale); if (a <= 0) continue;
    // Outside a piece there is no height to compare with.
    const h = height[i], slope = (n: number, m: number) => ((edge[n] > 0 ? height[n] : h) - (edge[m] > 0 ? height[m] : h)) * scale * 0.4, { light, shine: sh } = lightOn(slope(i - 1, i + 1), slope(i - W, i + W), gloss[i]), o = i * 4;
    for (let q = 0; q < 3; q++) { const v = colour[i * 3 + q] * light + sh + glow[i * 3 + q]; data[o + q] = data[o + 3] ? v * a + data[o + q] * (1 - a) : v; }
    data[o + 3] = Math.max(255 * a, data[o + 3]);
  }
}
