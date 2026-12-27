import { cellsOf, hasBarrel, type Block, type BlockType, type ShipDesign } from '../sim/design.ts';
import { penStrokes } from './pen.ts';

type RGB = [number, number, number];
export type Paint = { metal: RGB; trim: RGB };
/** Pictures of one ship, all on the same canvas size. `x` and `y` are where the canvas corner is, in paper squares; `scale` is pixels per square. */
export type Plating = { hull: HTMLCanvasElement; inside: HTMLCanvasElement; shield: HTMLCanvasElement; x: number; y: number; scale: number };

const ENGINES: BlockType[] = ['speedEngine', 'turnEngine', 'titanEngine'];
const LAUNCHERS: BlockType[] = ['rocket', 'missile', 'missiles', 'acid'];
const SHIELDING: BlockType[] = ['energyShield', 'shieldGenerator', 'reactiveArmour'];
/** Room around the hull for the shield's glow, in squares. */
const PAD = 4;
const CORE: RGB = [150, 225, 255], WARHEAD: RGB = [235, 120, 50];

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The same numbers always give the same result, so a ship looks the same in every fight. */
function hash(x: number, y: number, k: number): number {
  let h = Math.imul(((x * 374761393 + y * 668265263) ^ (k * 1274126177)) | 0, 1103515245);
  h ^= h >>> 13; h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, k: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v;
}

/** `read` keeps the pixels in normal memory: fetching them back from the graphics card takes most of a second. */
export function canvas(w: number, h: number, read = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: read })!];
}
function outline(g: CanvasRenderingContext2D, hull: number[][][]) {
  g.beginPath();
  for (const p of hull) { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
}

/** Pixels to the nearest pixel that starts at 0. */
function distances(D: Float32Array, W: number, H: number) {
  const r = Math.SQRT2;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - W] + 1, D[i - W - 1] + r, D[i - W + 1] + r); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + W] + 1, D[i + W + 1] + r, D[i + W - 1] + r); }
}

/** What one block does to the plate above it. u and v run from 0 to 1 across the block. */
type Spot = { z: number; tone: number; dark: number; colour?: RGB };
function detail(b: Block, x: number, y: number, trim: RGB, s: Spot) {
  const u = (x - b.x) / b.w, v = (y - b.y) / b.h, dx = x - b.x - b.w / 2, dy = y - b.y - b.h / 2, r = Math.hypot(dx, dy), half = Math.min(b.w, b.h) / 2;
  // A block the player hasn't learned yet is just a blank, dull cover.
  if (b.asleep) { s.tone *= 0.6; return; }
  if (b.type === 'reactor' || b.type === 'antimatter') {
    // A turbine with a glowing core.
    s.z += 0.75 * Math.sqrt(Math.max(0, 1 - (r / (half * 0.72)) ** 2));
    if (Math.abs(r - half * 0.74) < 0.06) s.dark = 0.6;
    if (r < half * 0.2) { s.colour = CORE; s.tone = 1.35; } else if (r < half * 0.7) { s.tone *= 0.72; if (Math.abs((((Math.atan2(dy, dx) * 8) / Math.PI + 16) % 2) - 1) < 0.12) s.dark = 0.4; }
  } else if (b.type === 'tank' || b.type === 'armouredTank') {
    for (const a of [0.3, 0.7]) { const w = Math.abs(u - a) * b.w, k = b.w * 0.16; if (w < k && v > 0.12 && v < 0.88) { s.z += 0.45 * Math.sqrt(1 - (w / k) ** 2); s.tone *= 1.06; } }
    if (Math.abs(v - 0.5) < 0.05) s.tone *= 0.8;
  } else if (b.type === 'armour' || SHIELDING.includes(b.type)) {
    const a = Math.abs(u - 0.5) + Math.abs(v - 0.5);
    s.z += 0.35 * smooth(0.42, 0.3, a);
    if (b.type !== 'armour' && r < half * 0.32) { s.colour = CORE; s.tone = 1.3; } else if (a < 0.4) s.colour = trim;
  } else if (b.type === 'turnEngine') {
    if (v > 0.3 && v < 0.75 && u > 0.12 && u < 0.88) s.dark = (u * b.w * 5) % 1 < 0.5 ? 0.6 : 0.15;
  } else if (ENGINES.includes(b.type)) {
    s.z += 0.4 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.4) ** 2)) * smooth(0, 0.2, v);
    if (v > 0.6) s.tone *= 0.6;
    if (v > 0.5 && (v * b.h * 4) % 1 < 0.16) s.dark = 0.45;
  } else if (LAUNCHERS.includes(b.type)) {
    s.tone *= 0.8;
    // One tube per square along the launcher.
    const n = Math.max(1, Math.round(b.h)), m = Math.max(1, Math.round(b.w)), q = Math.hypot((((u * m) % 1) - 0.5) * (b.w / m), (((v * n) % 1) - 0.5) * (b.h / n));
    if (q < 0.2) { s.colour = WARHEAD; s.tone = 1; s.z += 0.3 * (1 - q / 0.2); } else if (q < 0.33) s.dark = 0.55; else if (q < 0.4) s.z += 0.15;
  } else if (hasBarrel(b.type)) {
    const side = Math.abs(b.angle ?? 0) > 30, w = Math.abs((side ? v : u) - 0.5) * (side ? b.h : b.w), along = side ? (b.angle! > 0 ? u : 1 - u) : 1 - v;
    s.tone *= 0.62;
    if (w < 0.2) { s.z += 0.55 * Math.sqrt(1 - (w / 0.2) ** 2); s.tone *= 1.25; if (w < 0.08 && along > 0.93) s.dark = 0.9; } else if (w < 0.42 && along < 0.45) { s.z += 0.35; s.tone *= 1.1; }
  } else if (b.type === 'pulsar') {
    // Rings around an emitter: this is where the bubble comes from.
    s.tone *= 0.75; s.z += 0.22 * Math.cos((r / half) * 11) * smooth(half, half * 0.8, r);
    if (r < half * 0.24) { s.colour = trim; s.tone = 1.9; }
  } else {
    // Boosters: a small machine with a lamp.
    s.z += 0.25 * smooth(half, half * 0.7, Math.max(Math.abs(dx), Math.abs(dy)));
    if (Math.abs(dy) < half * 0.6 && (x * 5) % 1 < 0.35) s.dark = 0.35;
    if (r < half * 0.25) { s.colour = trim; s.tone = 1.6; s.dark = 0; }
  }
}

/** Builds armour plating over a drawing: the outline gives the shape, the blocks give the machinery. */
function build(d: ShipDesign, paint: Paint): Plating {
  const xs = d.hull.flat().map((p) => p[0]), ys = d.hull.flat().map((p) => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - top;
  const S = Math.min(20, 1000 / (Math.max(w, h) + 2 * PAD)), ox = left - PAD, oy = top - PAD, mid = left + w / 2;
  const W = Math.ceil((w + 2 * PAD) * S), H = Math.ceil((h + 2 * PAD) * S), N = W * H;
  const [hull, g] = canvas(W, H, true);
  g.setTransform(S, 0, 0, S, -ox * S, -oy * S);
  outline(g, d.hull); g.fill();
  const mask = g.getImageData(0, 0, W, H).data;
  const inner = new Float32Array(N), outer = new Float32Array(N), height = new Float32Array(N), colour = new Float32Array(N * 3), owner = new Int16Array(N).fill(-1);
  for (let i = 0; i < N; i++) { const solid = mask[i * 4 + 3] > 127; inner[i] = solid ? 1e4 : 0; outer[i] = solid ? 0 : 1e4; }
  distances(inner, W, H); distances(outer, W, H);
  d.blocks.forEach((b, k) => {
    for (const [i, j] of cellsOf(b))
      for (let y = Math.max(0, Math.round((j - oy) * S)); y < Math.min(H, (j + 1 - oy) * S); y++) for (let x = Math.max(0, Math.round((i - ox) * S)); x < Math.min(W, (i + 1 - ox) * S); x++) owner[y * W + x] = k;
  });

  const s: Spot = { z: 0, tone: 1, dark: 0 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!inner[i]) continue;
    // Plates and wear are the same left and right, like the ships themselves.
    const cx = x / S + ox, cy = y / S + oy, mx = Math.abs(cx - mid), edge = inner[i] / S, k = owner[i];
    s.z = 1.5 * Math.sqrt(1 - (1 - Math.min(1, edge / 2.6)) ** 2); s.tone = 1; s.dark = 0; s.colour = undefined;
    if (k >= 0) {
      const b = d.blocks[k], rim = Math.min(cx - b.x, b.x + b.w - cx, cy - b.y, b.y + b.h - cy);
      s.tone = 0.86 + 0.26 * hash(Math.round(Math.abs(b.x + b.w / 2 - mid) * 2), Math.round(b.y * 2), 1);
      s.z += 0.13 * smooth(0.02, 0.1, rim);
      if (rim < 0.05) s.dark = 0.55;
      detail(b, cx, cy, paint.trim, s);
    } else {
      const px = Math.floor(mx / 1.5), row = (cy + (px % 2) * 0.7) / 2.1, py = Math.floor(row);
      s.tone = 0.88 + 0.28 * hash(px, py, 3);
      if ((mx / 1.5) % 1 < 0.035 || row - py < 0.025) s.dark = 0.45;
      if (hash(px, py, 9) > 0.72) s.colour = paint.trim;
    }
    if (edge > 0.12 && edge < 0.42) { s.colour = paint.trim; s.tone = 1; }
    if (Math.abs(edge - 0.45) < 0.035) s.dark = Math.max(s.dark, 0.5);
    let tone = s.tone * (0.8 + 0.24 * noise(mx * 1.3, cy * 1.3, 5) + 0.16 * noise(mx * 5, cy * 5, 6));
    if (noise(mx * 7, cy * 7, 8) > 0.86) tone *= 0.82;
    tone *= 1 - s.dark;
    height[i] = s.dark > 0.3 ? s.z - 0.1 : s.z;
    const c = s.colour ?? paint.metal;
    for (let q = 0; q < 3; q++) colour[i * 3 + q] = c[q] * tone;
  }

  // Light from the front left.
  const lit = new ImageData(W, H), glow = new ImageData(W, H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, o = i * 4;
    // The shield hugs the hull: a bright skin just outside it, fading outwards, with a little light on the plates.
    const out = outer[i] / S, alpha = out > 0 ? Math.max(0.95 * Math.exp(-(((out - 0.75) / 0.34) ** 2)), 0.55 * Math.exp(-out / 1.1)) * smooth(PAD - 0.2, 2, out) : 0.4 * Math.exp(-inner[i] / S / 0.7) + 0.06;
    glow.data[o] = glow.data[o + 1] = glow.data[o + 2] = 255; glow.data[o + 3] = alpha * 255;
    if (!inner[i]) continue;
    let nx = -(height[i + 1] - height[i - 1]) * S * 0.375, ny = -(height[i + W] - height[i - W]) * S * 0.375;
    const l = Math.hypot(nx, ny, 1), nz = 1 / l;
    nx /= l; ny /= l;
    const light = 0.3 + 1.12 * Math.max(0, -0.5 * nx - 0.62 * ny + 0.6 * nz), shine = Math.max(0, -0.29 * nx - 0.36 * ny + 0.89 * nz) ** 24 * 42, ink = 0.12 + 0.88 * smooth(0, S / 10, inner[i]);
    for (let q = 0; q < 3; q++) lit.data[o + q] = (colour[i * 3 + q] * light + shine) * ink;
    lit.data[o + 3] = mask[o + 3];
  }
  g.putImageData(lit, 0, 0);
  const [shield, sg] = canvas(W, H);
  sg.putImageData(glow, 0, 0);
  return { hull, inside: cutaway(d, W, H, S, ox, oy), shield, x: ox, y: oy, scale: S };
}

const tile = (b: Block): [string, string] => b.asleep ? ['#262b33', '#5c6571'] : hasBarrel(b.type) || b.type === 'pulsar' ? ['#6b3630', '#ffb59c'] : ENGINES.includes(b.type) ? ['#6d6330', '#ffe58a']
  : b.type === 'reactor' || b.type === 'antimatter' ? ['#3c2f63', '#d9c2ff'] : b.type === 'tank' || b.type === 'armouredTank' ? ['#245a78', '#a5e4ff'] : ['#23603c', '#a8f0bd'];

/** The drawing itself, as coloured tiles with their symbols. It shows where plating is shot away. */
function cutaway(d: ShipDesign, W: number, H: number, S: number, ox: number, oy: number): HTMLCanvasElement {
  const [c, g] = canvas(W, H);
  g.setTransform(S, 0, 0, S, -ox * S, -oy * S);
  outline(g, d.hull); g.clip();
  g.fillStyle = '#0c1622'; g.fillRect(ox, oy, W, H);
  for (const b of d.blocks) { g.fillStyle = tile(b)[0]; for (const [i, j] of cellsOf(b)) g.fillRect(i, j, 1.01, 1.01); }
  g.lineCap = g.lineJoin = 'round';
  for (const s of penStrokes(d, 5)) {
    g.strokeStyle = s.symbolOf ? tile(s.symbolOf)[1] : '#0a1422'; g.lineWidth = s.symbolOf ? 0.17 : 0.12;
    g.beginPath(); s.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  return c;
}

const made = new Map<string, Plating>();
/** Plating takes a moment to work out, so the last few ships are kept. */
export function plating(d: ShipDesign, paint: Paint): Plating {
  const key = JSON.stringify([d.hull, d.blocks, paint]);
  const p = made.get(key) ?? build(d, paint);
  made.delete(key); made.set(key, p);
  if (made.size > 12) made.delete(made.keys().next().value!);
  return p;
}
