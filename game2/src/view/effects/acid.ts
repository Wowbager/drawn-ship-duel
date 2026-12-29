/** Acid clouds. Those of one side that touch run together into one. They lie under the ships, with only a thin veil on top. */
import { BufferImageSource, Container, UniformGroup, type Geometry, type Mesh, type Shader } from 'pixi.js';
import { outsideOf } from './places.ts';
import type { CloudState, TeamId } from '../../core/battle/types.ts';
import { boxMesh, dropMesh, fitBox, MOST } from '../gpu/quad.ts';
import { light } from '../gpu/painter.ts';
import { hash } from '../hull/raster.ts';
import { MATERIALS, rgb, SIDES } from '../palette.ts';
import type { Effect, Stage } from './stage.ts';

const FRAGMENT = `
in vec2 vWorld;
out vec4 result;
uniform vec4 uCloud[${MOST}]; uniform int uCount; uniform vec3 uRim; uniform float uTime; uniform float uOver;
uniform sampler2D uNoise;
void main() {
  // d is 1 at the edge of the nearest cloud, whatever its size.
  float d = 9.0, fade = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uCount) break;
    vec4 c = uCloud[i];
    float e = distance(vWorld, c.xy) / c.z;
    d = min(d, e + (1.0 - c.w) * 0.25);
    fade = max(fade, c.w * smoothstep(1.25, 0.9, e));
  }
  if (d > 1.2) discard;
  vec2 p = vWorld / 24.0, drift = vec2(uTime * 0.010, -uTime * 0.007);
  float e = d + (texture(uNoise, p * 1.0 + drift).r - 0.5) * 0.12;
  vec2 warp = vec2(texture(uNoise, p * 0.5 + 0.31 - drift).r, texture(uNoise, p * 0.5 + 0.67 + drift).r) * 0.055;
  float w = smoothstep(0.28, 0.76, texture(uNoise, p * 0.6 + warp * 1.6 + 0.5).r);
  float a = smoothstep(1.02, 0.74, e) * (0.08 + 0.34 * w) + 0.12 * exp(-pow((e - 0.9) / 0.08, 2.0));
  float own = 0.13 * exp(-pow((e - 1.02) / 0.05, 2.0));
  float m = own / (own + a + 1e-6);
  vec3 col = mix(vec3(70.0 + 75.0 * w, 142.0 + 100.0 * w, 54.0 + 38.0 * w) / 255.0, uRim, m);
  a = max(a, own) * fade * uOver;
  result = vec4(col * a, a);
}`;
const NOISE = 256;
let noise: Uint8Array | null = null;
/** Soft random clouds that repeat without a seam. */
function cloudNoise(): Uint8Array {
  const out = new Uint8Array(NOISE * NOISE * 4), smooth = (t: number) => t * t * (3 - 2 * t);
  const layer = (x: number, y: number, n: number, k: number) => {
    const u = (x / NOISE) * n, v = (y / NOISE) * n, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j), at = (p: number, q: number) => hash(p % n, q % n, k);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) out.fill(255 * (0.5 * layer(x, y, 17, 4) + 0.3 * layer(x, y, 36, 5) + 0.2 * layer(x, y, 73, 6)), (y * NOISE + x) * 4, (y * NOISE + x) * 4 + 4);
  return out;
}

/** Groups of clouds that touch, directly or through others. */
function runTogether<T extends { x: number; y: number; radius: number }>(clouds: T[]): T[][] {
  const left = new Set(clouds), out: T[][] = [];
  for (const first of clouds) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (let i = 0; i < group.length; i++) for (const o of left) if (Math.hypot(o.x - group[i].x, o.y - group[i].y) < (o.radius + group[i].radius) * 1.1) { left.delete(o); group.push(o); }
    for (let i = 0; i < group.length; i += MOST) out.push(group.slice(i, i + MOST));
  }
  return out;
}

type Patch = { under: Mesh<Geometry, Shader>; over: Mesh<Geometry, Shader>; groups: UniformGroup[]; circles: Float32Array; box: Float32Array; rim: Float32Array };

export class Acid implements Effect {
  readonly under = new Container();
  readonly over = new Container();
  private patches: Patch[] = [];
  private noise = new BufferImageSource({ resource: (noise ??= cloudNoise()), width: NOISE, height: NOISE, addressMode: 'repeat', scaleMode: 'linear', alphaMode: 'no-premultiply-alpha' });
  private bite = 0;

  private make(): Patch {
    const circles = new Float32Array(MOST * 4), box = new Float32Array(4), rim = new Float32Array(3), groups: UniformGroup[] = [];
    const mesh = (over: number) => {
      const group = new UniformGroup({
        uBox: { value: box, type: 'vec4<f32>' }, uCloud: { value: circles, type: 'vec4<f32>', size: MOST }, uCount: { value: 0, type: 'i32' }, uRim: { value: rim, type: 'vec3<f32>' }, uTime: { value: 0, type: 'f32' }, uOver: { value: over, type: 'f32' },
      });
      groups.push(group);
      return boxMesh('acid', FRAGMENT, { box: group, uNoise: this.noise, uNoiseSampler: this.noise.style });
    };
    const p = { under: this.under.addChild(mesh(1)), over: this.over.addChild(mesh(0.22)), groups, circles, box, rim };
    this.patches.push(p);
    return p;
  }

  draw(stage: Stage, dt: number) {
    const { state, calm } = stage, acid = state.clouds.filter((c) => c.acid);
    let n = 0;
    for (const team of [0, 1] as TeamId[]) for (const group of runTogether(acid.filter((c) => c.team === team))) {
      const p = this.patches[n++] ?? this.make();
      p.rim.set(rgb(SIDES[team].cloud));
      group.forEach((c, i) => {
        // It bursts open within a fifth of a second.
        const at = stage.moved(c), age = c.seconds - c.left, open = calm ? 1 : 1 - (1 - Math.min(1, age * 5)) ** 2;
        p.circles.set([at.x, at.y, c.radius * Math.max(0.05, open), Math.min(1, c.left * 2, calm ? age * 5 : 1)], i * 4);
      });
      fitBox(p.box, p.circles, group.length, 0.8);
      for (const g of p.groups) { const u = g.uniforms as Record<string, unknown>; u.uCount = group.length; u.uTime = calm ? 0 : state.time; g.update(); }
      p.under.visible = p.over.visible = true;
    }
    for (let i = n; i < this.patches.length; i++) this.patches[i].under.visible = this.patches[i].over.visible = false;
    for (const c of acid) this.bubbles(c, stage);
    if ((this.bite += dt) > 0.12) { this.bite = 0; for (const c of acid) this.corrode(c, stage); }
  }

  /** A few glowing drops that rise and fade in place. */
  private bubbles(c: CloudState, stage: Stage) {
    const { over, atlas, calm, state } = stage, at = stage.moved(c), { glow } = MATERIALS.acid;
    for (let i = 0; i < 4; i++) {
      const life = calm ? 0.35 : (state.time * 0.7 + hash(c.id, i, 5)) % 1, turn = calm ? 0 : Math.floor(state.time * 0.7 + hash(c.id, i, 5)), a = hash(c.id + turn * 7, i, 1) * 6.283, d = Math.sqrt(hash(c.id + turn * 7, i, 2)) * 0.8 * c.radius;
      over.spot(atlas.glow, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 0.12 + 0.12 * hash(c.id, i, 3), light(glow, 0.55 * Math.sin(life * Math.PI) * Math.min(1, c.left * 2)));
    }
  }
  /** Spots of light and pitted metal on the ships it touches. */
  private corrode(c: CloudState, stage: Stage) {
    for (const look of stage.ships) {
      const { ship } = look;
      if (!ship.alive || ship.team === c.team || Math.hypot(ship.x - c.x, ship.y - c.y) > c.radius + ship.stats.radius) continue;
      for (let k = 0; k < 3; k++) {
        const a = stage.random() * 6.283, d = Math.sqrt(stage.random()) * c.radius * 0.9, p = ship.toLocal(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d);
        if (outsideOf(ship.stats.hull, p.x, p.y)) continue;
        look.flash(p.x, p.y, 0.25 + 0.45 * stage.random(), MATERIALS.acid.glow, 0.7, 0.7);
        if (ship.shield <= 0) look.damage.corrode(p.x, p.y, 0.3 + 0.35 * stage.random());
      }
    }
  }
  /** Without clouds the shader throws every pixel away. */
  warm() { const p = this.make(); this.patches.pop(); p.box.set([0, 0, 1, 1]); return () => { dropMesh(p.under); dropMesh(p.over); }; }
  clear() { for (const p of this.patches) { dropMesh(p.under); dropMesh(p.over); } this.patches = []; }
  destroy() { this.clear(); this.noise.destroy(); }
}
