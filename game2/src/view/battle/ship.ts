/** One ship on screen. It never changes the ship itself, only reads it. */
import { Container, Geometry, Mesh, Texture, type Shader, type UniformGroup } from 'pixi.js';
import { STEP, type ShipState } from '../../core/battle/types.ts';
import { TUNING } from '../../core/tuning.ts';
import type { Vec } from '../../core/geometry.ts';
import type { WeaponLook } from '../effects/looks.ts';
import type { Stage } from '../effects/stage.ts';
import { light } from '../gpu/painter.ts';
import type { Exhaust } from '../hull/exhausts.ts';
import { hullPlan, renderHull } from '../hull/index.ts';
import { FAINT, wider } from '../hull/trail.ts';
import { rgb, SIDES } from '../palette.ts';
import { Damage } from './damage.ts';
import { drawingOf } from './drawing.ts';
import { Trail } from './trails.ts';
import { LIGHTS, SHIELD_HITS, shipShader, type ShipUniforms } from './ship-shader.ts';

const CELL = TUNING.cell;
/** Seconds for the plates to close over the drawing at the start. */
const LAUNCH = 1.5;
/** Pieces a wreck falls into, and seconds until they are gone. */
const PIECES = 7, WRECK = 6;

type Glow = { x: number; y: number; r: number; colour: number; strength: number; life: number; age: number };
type Flash = { x: number; y: number; size: number; look: WeaponLook; age: number };
type Piece = { mesh: Mesh<Geometry, Shader>; vx: number; vy: number; spin: number };

export class ShipLook {
  readonly root = new Container();
  readonly ship: ShipState;
  readonly damage: Damage;
  private body = new Container();
  private mesh: Mesh<Geometry, Shader>;
  private hull: Texture;
  private drawing: ReturnType<typeof drawingOf>;
  private group: UniformGroup;
  private uniforms: ShipUniforms;
  private exhausts: Exhaust[]; private trails: Trail[];
  /** How strong the engines are, 0 to 3. */
  private power: number;
  private box: [x: number, y: number, w: number, h: number];
  private pieces: Piece[] = [];
  private glows: Glow[] = [];
  /** Lights for this frame only. */
  private steady: Glow[] = [];
  private flashes: Flash[] = [];
  private hits: Vec[] = []; private hitPower: number[] = [];
  private age: number;
  private dead = 0;
  private thrust = 0;
  private shield = 0;
  private x = 0; private y = 0; private cos = 1; private sin = 0;
  private random: () => number;

  constructor(ship: ShipState, calm: boolean, random: () => number) {
    this.ship = ship; this.random = random; this.age = calm ? LAUNCH : 0;
    const { design, metal, mods } = ship.entrant, art = renderHull(design, { metal, mods, side: ship.team }), plan = hullPlan(design), c = ship.stats.centre;
    this.exhausts = art.exhausts; this.power = art.power;
    this.trails = this.exhausts.map(() => new Trail());
    // Its own texture on the shared canvas, so that leaving the battle frees it.
    this.hull = Texture.from(art.canvas, true);
    this.hull.source.autoGenerateMipmaps = true; this.hull.source.scaleMode = 'linear';
    this.drawing = drawingOf(design, plan, [art.x, art.y]);
    this.damage = new Damage(ship, plan, [art.x, art.y], random);
    const w = art.canvas.width / art.scale, h = art.canvas.height / art.scale;
    this.box = [art.x, art.y, w, h];
    const { shader, group, uniforms } = shipShader(ship.team, [art.x, art.y], this.hull.source, [w, h], this.drawing.source, this.drawing.span, this.damage.source, this.damage.span);
    this.group = group; this.uniforms = uniforms;
    this.mesh = new Mesh({ geometry: shape([art.x, art.y, art.x + w, art.y, art.x + w, art.y + h, art.x, art.y + h]), shader });
    this.body.addChild(this.mesh);
    this.body.scale.set(CELL); this.body.position.set(-c.x * CELL, -c.y * CELL);
    this.root.addChild(this.body);
    this.place(0);
  }

  /** Moves to where the ship is a part of a step later than it was worked out. */
  place(ahead: number) {
    const s = this.ship, t = s.alive ? ahead * STEP : 0, a = s.heading + s.spin * t;
    this.x = s.x + s.vx * t; this.y = s.y + s.vy * t; this.cos = Math.cos(a); this.sin = Math.sin(a);
    this.root.position.set(this.x, this.y); this.root.rotation = a;
  }
  /** A place around the ship's centre, as shown on screen now. */
  toWorld(x: number, y: number): Vec { return { x: this.x + x * this.cos - y * this.sin, y: this.y + x * this.sin + y * this.cos }; }
  get turned() { return Math.atan2(this.sin, this.cos); }

  /** Light on the plates for a moment. Repeated hits in one place refresh it instead of piling up. */
  flash(x: number, y: number, r: number, colour: number, strength: number, life: number) {
    const near = this.glows.find((g) => g.colour === colour && Math.hypot(g.x - x, g.y - y) < r * 0.35);
    if (near) { near.strength = Math.max(near.strength * (1 - near.age / near.life), strength); near.r = Math.max(near.r, r); near.age = 0; near.life = life; return; }
    if (this.glows.length < 40) this.glows.push({ x, y, r, colour, strength, life, age: 0 });
  }
  /** Light on the plates for as long as this is called every frame. */
  shine(x: number, y: number, r: number, colour: number, strength: number) { this.steady.push({ x, y, r, colour, strength, life: 1, age: 0 }); }
  /** Something leaves the hull here. */
  muzzle(x: number, y: number, look: WeaponLook) {
    this.flash(x, y, 1.8, look.glow, look.light, 0.28);
    const same = this.flashes.find((f) => f.x === x && f.y === y);
    if (same) same.age = 0; else this.flashes.push({ x, y, size: look.flash, look, age: 0 });
  }
  shieldHit(x: number, y: number, power: number) {
    const near = this.hits.findIndex((h) => Math.hypot(h.x - x, h.y - y) < 0.8), weak = this.hitPower.length < SHIELD_HITS ? this.hitPower.length : this.hitPower.indexOf(Math.min(...this.hitPower)), i = near < 0 ? weak : near;
    this.hits[i] = { x, y }; this.hitPower[i] = Math.max(this.hitPower[i] ?? 0, power);
  }

  private breakUp(calm: boolean) {
    const [bx, by, w, h] = this.box, c = this.ship.stats.centre, far = w + h, start = this.random() * 6;
    const cuts = Array.from({ length: PIECES }, (_, i) => start + ((i + this.random() * 0.6) / PIECES) * 6.283);
    cuts.forEach((a, i) => {
      const b = i + 1 < PIECES ? cuts[i + 1] : cuts[0] + 6.283, mid = (a + b) / 2, points = [c.x, c.y];
      for (let k = 0; k <= 4; k++) { const t = a + ((b - a) * k) / 4; points.push(Math.min(bx + w, Math.max(bx, c.x + Math.cos(t) * far)), Math.min(by + h, Math.max(by, c.y + Math.sin(t) * far))); }
      const mesh = new Mesh({ geometry: shape(points), shader: this.mesh.shader! }), reach = (this.ship.stats.radius / CELL) * 0.45, px = c.x + Math.cos(mid) * reach, py = c.y + Math.sin(mid) * reach, v = 1.5 + 3 * this.random();
      mesh.pivot.set(px, py); mesh.position.set(px, py);
      this.pieces.push({ mesh, vx: calm ? 0 : Math.cos(mid) * v, vy: calm ? 0 : Math.sin(mid) * v, spin: calm ? 0 : (this.random() - 0.5) * 0.9 });
      this.body.addChild(mesh);
    });
    this.mesh.visible = false;
  }

  draw(stage: Stage, dt: number) {
    const { calm, state } = stage, s = this.ship, u = this.uniforms, c = s.stats.centre;
    this.damage.send(dt);
    u.uEmber = calm ? 0.15 : Math.max(0.05, u.uEmber * Math.exp(-1.6 * dt));
    if (!s.alive) {
      if (!this.pieces.length) this.breakUp(calm);
      this.dead += dt;
      for (const p of this.pieces) { p.mesh.x += p.vx * dt; p.mesh.y += p.vy * dt; p.mesh.rotation += p.spin * dt; p.vx *= Math.exp(-0.25 * dt); p.vy *= Math.exp(-0.25 * dt); }
      u.uDead = Math.min(1, this.dead * 0.8); u.uEmber = Math.max(0, 1 - this.dead * 0.35);
      this.body.alpha = Math.min(1, Math.max(0, WRECK - this.dead));
      this.root.visible = this.dead < WRECK;
      this.flashes = [];
    }
    if (this.age < LAUNCH) this.age += dt;
    u.uLaunch = Math.min(1, this.age / LAUNCH) ** 1.2;

    // The strongest lights win when there are too many.
    this.glows = this.glows.filter((g) => (g.age += dt) < g.life * (calm ? 2 : 1));
    const now = [...this.steady, ...this.glows].map((g) => ({ g, k: g.strength * (g.age ? (1 - g.age / (g.life * (calm ? 2 : 1))) ** 1.3 : 1) * (calm ? 0.6 : 1) })).sort((p, q) => q.k - p.k).slice(0, LIGHTS);
    now.forEach(({ g, k }, i) => { u.uLight.set([g.x / CELL + c.x, g.y / CELL + c.y, g.r / CELL, k], i * 4); u.uLightColour.set(rgb(g.colour), i * 4); });
    u.uLights = now.length;
    this.steady.length = 0;

    const share = s.stats.shield > 0 ? s.shield / s.stats.shield : 0, wanted = s.alive && share > 0 && this.age >= LAUNCH ? 0.28 + 0.27 * share : 0;
    this.shield += (wanted - this.shield) * (1 - Math.exp(-6 * dt));
    u.uShield = this.shield < 0.01 ? 0 : this.shield + (calm ? 0 : 0.025 * Math.sin(state.time * 2.4 + s.index));
    for (let i = 0; i < SHIELD_HITS; i++) {
      this.hitPower[i] = (this.hitPower[i] ?? 0) * Math.exp((calm ? -3 : -6) * dt);
      const h = this.hits[i];
      u.uShieldHit.set([h ? h.x / CELL + c.x : 0, h ? h.y / CELL + c.y : 0, this.hitPower[i] * (calm ? 0.5 : 1), 0], i * 4);
    }
    this.group.update();
    if (s.alive) this.fire(stage, dt);
    this.engines(stage, dt);
    if (s.stats.regrow > 0 && s.alive) this.damage.mend(s.armour);
  }
  /** The bright point where a shot leaves. */
  private fire({ over, atlas, calm }: Stage, dt: number) {
    const life = calm ? 0.16 : 0.08;
    this.flashes = this.flashes.filter((f) => (f.age += dt) < life + dt);
    for (const f of this.flashes) {
      const p = this.toWorld(f.x, f.y), k = Math.max(0, 1 - f.age / life);
      over.spot(atlas.glow, p.x, p.y, f.size, light(f.look.glow, 0.75 * k)); over.spot(atlas.glow, p.x, p.y, f.size * 0.4, light(f.look.hot, 0.95 * k));
    }
  }
  /** The glow of the engines, half under the hull and half over it, and the trails behind them. */
  private engines({ under, over, atlas, calm, state }: Stage, dt: number) {
    const s = this.ship, on = s.alive && s.energy > 0 && this.age >= LAUNCH * 0.8, c = s.stats.centre, turn = on ? Math.min(1, Math.max(0, Math.abs(s.spin) * 1.5 - 0.2)) : 0, colour = SIDES[s.team].glow;
    this.thrust += ((on ? s.controls.thrust : 0) - this.thrust) * (1 - Math.exp(-9 * dt));
    this.exhausts.forEach((e, i) => {
      const p = this.toWorld((e.x - c.x) * CELL, (e.y - c.y) * CELL), wide = e.width * CELL * wider(this.power), idle = s.alive && !e.covered ? 0.12 : 0;
      const push = e.way ? (e.way > 0 === s.spin < 0 ? turn * 0.5 : 0) : idle + (1 - idle) * this.thrust;
      // Turning engines only puff; they would leave knots behind.
      if (!e.way) { this.trails[i].step(p, s.alive ? push : null, dt); this.trails[i].draw(under, atlas, wide, colour, e.covered); }
      if (push < 0.03 || !s.alive) return;
      // Covered engines have no nozzle to glow, only light under the tail.
      if (e.covered) { under.spot(atlas.glow, p.x, p.y, wide * (1.1 + 0.9 * push), light(colour, FAINT * push)); return; }
      const waver = calm ? 1 : 1 + 0.06 * Math.sin(state.time * 31 + i * 2.1) + 0.04 * Math.sin(state.time * 53 + i), hot = push * (1 + 0.3 * this.power);
      under.spot(atlas.glow, p.x, p.y, wide * (1.1 + 0.9 * hot) * waver, light(colour, Math.min(1, 0.5 + 0.4 * hot)));
      over.spot(atlas.glow, p.x, p.y, wide * 0.7 * waver, light(colour, Math.min(1, 0.35 + 0.4 * hot))); over.spot(atlas.glow, p.x, p.y, wide * 0.34 * waver, light(0xffffff, Math.min(1, 0.4 + 0.45 * hot)));
    });
  }
  /** Something came off: the edges of holes glow for a while. */
  ember() { this.uniforms.uEmber = 1; }

  destroy() {
    for (const p of this.pieces) { const g = p.mesh.geometry; p.mesh.destroy(); g.destroy(true); }
    const { geometry, shader } = this.mesh;
    this.root.destroy({ children: true });
    geometry.destroy(true); shader?.destroy();
    this.hull.destroy(true); this.drawing.source.destroy(); this.damage.destroy();
  }
}

/** A fan of triangles through these points, in paper squares. */
function shape(points: number[]): Geometry {
  const n = points.length / 2, order: number[] = [];
  for (let i = 1; i < n - 1; i++) order.push(0, i, i + 1);
  return new Geometry({ attributes: { aPosition: { buffer: new Float32Array(points), format: 'float32x2' } }, indexBuffer: new Uint32Array(order) });
}
