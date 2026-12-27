import { Texture } from 'pixi.js';
import { canvas } from './plating.ts';
import { seededRandom } from '../sim/geometry.ts';

function radial(size: number, stops: [number, number][]): Texture {
  const [c, g] = canvas(size, size), k = size / 2, f = g.createRadialGradient(k, k, 0, k, k, k);
  for (const [at, alpha] of stops) f.addColorStop(at, `rgba(255,255,255,${alpha})`);
  g.fillStyle = f; g.fillRect(0, 0, size, size);
  return Texture.from(c);
}
/** Engine fire: bright at the top, narrowing to nothing. */
function flame(): Texture {
  const [c, g] = canvas(48, 128), f = g.createLinearGradient(0, 0, 0, 128);
  for (const [at, colour] of [[0, 'rgba(235,248,255,1)'], [0.2, 'rgba(120,200,255,.8)'], [0.55, 'rgba(60,120,255,.35)'], [1, 'rgba(40,80,255,0)']] as const) f.addColorStop(at, colour);
  g.fillStyle = f; g.beginPath(); g.moveTo(4, 0); g.quadraticCurveTo(12, 60, 24, 128); g.quadraticCurveTo(36, 60, 44, 0); g.fill();
  return Texture.from(c);
}
/** Stars that can be repeated in every direction without a seam. */
function stars(count: number, biggest: number, seed: number): Texture {
  const size = 1024, [c, g] = canvas(size, size), rnd = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    const x = rnd() * size, y = rnd() * size, r = 0.5 + rnd() ** 6 * biggest;
    g.globalAlpha = 0.25 + rnd() * 0.65; g.fillStyle = rnd() < 0.2 ? '#ffe6c8' : '#dcecff';
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); }
  }
  return Texture.from(c);
}
/** Teal on one side, plum on the other. */
function nebula(): Texture {
  const w = 640, h = 400, [c, g] = canvas(w, h, true), rnd = seededRandom(7), f = g.createLinearGradient(0, 0, w, h * 0.4);
  f.addColorStop(0, '#16343c'); f.addColorStop(0.5, '#1a2433'); f.addColorStop(1, '#341632');
  g.fillStyle = f; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w, y = rnd() * h, r = 50 + rnd() * 130, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, x < w * (0.3 + rnd() * 0.4) ? 'rgba(80,170,185,.11)' : 'rgba(165,70,150,.11)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Fine grain hides the steps between such dark colours.
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - 0.5) * 2.4; for (let k = 0; k < 3; k++) d.data[i + k] += n; }
  g.putImageData(d, 0, 0);
  return Texture.from(c);
}

/** Everything in the battle that isn't a ship. Made once. */
export const makeTextures = () => ({
  glow: radial(64, [[0, 1], [0.15, 0.85], [0.4, 0.28], [1, 0]]),
  ring: radial(128, [[0, 0], [0.7, 0.03], [0.88, 0.7], [0.93, 0.7], [1, 0]]),
  flame: flame(), nebula: nebula(), far: stars(700, 0.9, 3), near: stars(110, 2, 9),
});
export type Textures = ReturnType<typeof makeTextures>;
