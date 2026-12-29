/**
 * Pulsars, and any later weapon with a range around its ship. All ranges of one ship share one strong outline, every single range stays
 * visible inside it, and each layer adds the same step of tint, because each one deals its own damage. Different ships never merge.
 */
import { Container, UniformGroup, type Geometry, type Mesh, type Shader } from 'pixi.js';
import { isField } from '../../core/ship/stats.ts';
import { boxMesh, dropMesh, fitBox, MOST } from '../gpu/quad.ts';
import { rgb, SIDES } from '../palette.ts';
import type { Effect, Stage } from './stage.ts';

const FRAGMENT = `
in vec2 vWorld;
out vec4 result;
uniform vec4 uRing[${MOST}]; uniform int uCount; uniform vec3 uColour; uniform float uPixel; uniform float uInner; uniform float uStep;
float bell(float x, float w) { x /= w; return exp(-x * x); }
void main() {
  float outer = 1e6, layers = 0.0, rim = 0.0, thin = max(0.045, 0.75 * uPixel), thick = max(0.075, 1.1 * uPixel);
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uCount) break;
    vec4 c = uRing[i];
    float e = distance(vWorld, c.xy) - c.z;
    outer = min(outer, e);
    if (e < 0.0) { layers += c.w; rim = max(rim, 0.1 * smoothstep(-1.1, 0.0, e)); }
    rim = max(rim, uInner * bell(e, thin));
  }
  if (outer > 0.9) discard;
  float strong = 0.85 * bell(outer, thick), edge = strong + 0.2 * bell(outer, 0.28);
  float a = min(0.95, max(edge, outer < thin ? rim : 0.0) + layers * uStep);
  result = vec4(mix(uColour, vec3(1.0), 0.25 * strong) * a, a);
}`;
/** How strong a single range is next to the shared outline, which counts as 0.85. */
const INNER = 0.34;
/** From this many ranges on, the inner ones get fainter. */
const CROWD = 6;
const STEP = 0.035;

type Rings = { mesh: Mesh<Geometry, Shader>; group: UniformGroup; circles: Float32Array; box: Float32Array };
type Circle = { x: number; y: number; r: number; n: number };

/** More ranges than the shader can draw: those that nearly coincide become one that counts for several. */
function thinOut(list: Circle[], most: number): Circle[] {
  for (let near = 0.3; list.length > most; near *= 1.6) {
    const kept: Circle[] = [];
    for (const c of list) {
      const twin = kept.find((k) => Math.abs(k.r - c.r) < near && Math.hypot(k.x - c.x, k.y - c.y) < near);
      if (twin) twin.n += c.n; else kept.push({ ...c });
    }
    list = kept;
  }
  return list;
}

export class Ranges implements Effect {
  readonly layer = new Container();
  private rings = new Map<number, Rings>();

  private make(team: 0 | 1): Rings {
    const circles = new Float32Array(MOST * 4), box = new Float32Array(4);
    const group = new UniformGroup({
      uBox: { value: box, type: 'vec4<f32>' }, uRing: { value: circles, type: 'vec4<f32>', size: MOST }, uCount: { value: 0, type: 'i32' }, uColour: { value: new Float32Array(rgb(SIDES[team].field)), type: 'vec3<f32>' },
      uPixel: { value: 0.05, type: 'f32' }, uInner: { value: INNER, type: 'f32' }, uStep: { value: STEP, type: 'f32' },
    });
    const mesh = boxMesh('ranges', FRAGMENT, { box: group });
    this.layer.addChild(mesh);
    return { mesh, group, circles, box };
  }

  draw(stage: Stage) {
    for (const look of stage.ships) {
      const { ship } = look, open: Circle[] = [];
      let r = this.rings.get(ship.index);
      if (ship.alive) ship.stats.mounts.forEach((m, i) => {
        if (!isField(m) || !(ship.bubble[i] > 0.01)) return;
        const p = look.toWorld(m.x, m.y);
        open.push({ x: p.x, y: p.y, r: ship.bubble[i] * m.spec.radius, n: 1 });
        // The hull glows where each one sits.
        look.shine(m.x, m.y, 1.4, SIDES[ship.team].field, 0.75 * Math.min(1, ship.bubble[i] * 4));
      });
      if (!open.length) { if (r) r.mesh.visible = false; continue; }
      if (!r) this.rings.set(ship.index, (r = this.make(ship.team)));
      const list = thinOut(open, MOST), u = r.group.uniforms as Record<string, unknown>;
      list.forEach((c, i) => r.circles.set([c.x, c.y, c.r, c.n], i * 4));
      u.uCount = list.length; u.uPixel = stage.pixel;
      u.uInner = INNER * Math.min(1, (CROWD / open.length) ** 0.6); u.uStep = Math.min(STEP, 0.3 / open.length);
      fitBox(r.box, r.circles, list.length, 0.9);
      r.group.update();
      r.mesh.visible = true;
    }
  }
  /** Without ranges the shader throws every pixel away. */
  warm() { const r = this.make(0); r.box.set([0, 0, 1, 1]); return () => dropMesh(r.mesh); }
  clear() { for (const r of this.rings.values()) dropMesh(r.mesh); this.rings.clear(); }
}
