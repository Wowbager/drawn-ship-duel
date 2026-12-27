import 'pixi.js/unsafe-eval'; // lets PixiJS run on pages that forbid generated code
import { Application, Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { TUNING } from '../sim/tuning.ts';
import type { Rocket, Ship, World } from '../sim/world.ts';
import { insidePoly, type Vec } from '../sim/geometry.ts';
import { penStrokes } from './pen.ts';
import { canvas, plating, type Paint, type Plating } from './plating.ts';
import { makeTextures, type Textures } from './space.ts';

const CELL = TUNING.cell;
const FIRE = 0xff9640, HOT = 0xffd9a0, GREEN = 0x5aff8c, LASER = 0xff4646, BOLT = 0x7ab8ff, ACID = 0x6df06a, WEB = 0xff7a3c, FRAME = 0x6fd3ea, MARK = 0xffb03a;
/** The pen a side draws with, unless the ship has its own. In battle it becomes the colour of the paint. */
export const INKS = [0x1f3fa8, 0xb3202c];
const inkOf = (s: Ship) => s.design.ink ?? INKS[s.team];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Seconds for the plating to close over the drawing at the start. */
const LAUNCH = 1.5;

/** Metal, trim and light for each pen colour. */
type Livery = Paint & { light: number };
const LIVERY: Record<number, Livery> = {
  [INKS[0]]: { metal: [158, 166, 176], trim: [52, 92, 170], light: 0x6cc4ff },
  [INKS[1]]: { metal: [134, 118, 112], trim: [170, 40, 48], light: 0xff7a70 },
  0x7a2b8f: { metal: [116, 108, 146], trim: [122, 43, 143], light: 0xc98cff },
};
const BONE: Paint['metal'] = [186, 178, 160];
function liveryOf(s: Ship): Livery {
  const l = LIVERY[inkOf(s)] ?? LIVERY[INKS[s.team]];
  // Big ships on the blue side are bone-coloured, like Event Horizon's freighters.
  return inkOf(s) === INKS[0] && s.stats.cells > 350 ? { ...l, metal: BONE } : l;
}

type Beam = { from: Vec; to: Vec; hit: boolean; bolt: boolean; age: number };
type Spark = { s: Sprite; age: number; life: number; vx: number; vy: number; from: number; to: number; alpha: number };
type Chunk = { s: Sprite; vx: number; vy: number; spin: number };
type Nozzle = { s: Sprite; w: number; side: number };

const added = <T extends Container>(c: T): T => { c.blendMode = 'add'; return c; };
const smoothed = (c: HTMLCanvasElement): Texture => { const t = Texture.from(c, true); t.source.autoGenerateMipmaps = true; return t; };

class ShipView {
  root = new Container();
  private body = new Container();
  private armour: Sprite;
  private inside: Sprite;
  private shield: Sprite;
  private sketch = new Graphics();
  private reveal = new Graphics();
  private lamps = added(new Graphics());
  private skin: HTMLCanvasElement;
  private pen: CanvasRenderingContext2D;
  private plate: Plating;
  private own: Texture[] = [];
  private nozzles: Nozzle[] = [];
  private chunks: Chunk[] = [];
  private dead = 0;
  private flash = 0;
  private age = 0;
  private hurt = 0;
  private holes = 0;
  private thrust = 0;
  private box: { x: number; y: number; w: number; h: number };
  private ship: Ship;
  light: number;

  constructor(ship: Ship, tex: Textures) {
    this.ship = ship;
    const c = ship.stats.centre, look = liveryOf(ship), d = ship.design;
    this.light = look.light;
    const p = this.plate = plating(d, { metal: look.metal, trim: look.trim });
    // Every ship gets its own copy of the plating, because damage cuts holes in it.
    [this.skin, this.pen] = canvas(p.hull.width, p.hull.height);
    this.pen.drawImage(p.hull, 0, 0);
    const layer = (from: HTMLCanvasElement) => {
      const t = smoothed(from), s = new Sprite(t);
      this.own.push(t);
      s.position.set(p.x, p.y); s.scale.set(1 / p.scale);
      return s;
    };
    this.inside = layer(p.inside); this.armour = layer(this.skin); this.shield = added(layer(p.shield));
    this.shield.tint = this.light;
    this.shield.visible = false;

    const flames = added(new Container());
    const outlines = d.hull.map((q) => q.map(([x, y]) => ({ x, y }))), covered = (x: number, y: number) => outlines.some((q) => insidePoly(q, x, y));
    for (const b of d.blocks) {
      if (b.asleep) continue;
      if (b.type === 'speedEngine' || b.type === 'titanEngine') {
        // Fire comes out where the hull ends. Engines buried deep inside show none.
        const x = b.x + b.w / 2;
        let y = b.y + b.h - 0.6;
        while (covered(x, y) && y < b.y + b.h + 2) y += 0.1;
        if (covered(x, y)) continue;
        const s = new Sprite(tex.flame);
        s.anchor.set(0.5, 0); s.position.set(x, y - 0.25);
        flames.addChild(s); this.nozzles.push({ s, w: b.w, side: 0 });
      } else if (b.type === 'turnEngine') {
        const side = b.x + b.w / 2 > c.x ? 1 : -1;
        let x = side > 0 ? b.x + b.w - 0.4 : b.x + 0.4;
        const y = b.y + b.h / 2;
        while (covered(x, y) && Math.abs(x - b.x - b.w / 2) < b.w / 2 + 1.5) x += side * 0.1;
        if (covered(x, y)) continue;
        const s = new Sprite(tex.flame);
        s.anchor.set(0.5, 0); s.position.set(x - side * 0.1, y); s.rotation = (-side * Math.PI) / 2;
        flames.addChild(s); this.nozzles.push({ s, w: Math.min(1, b.h) * 0.7, side });
      }
    }

    const xs = d.hull.flat().map((q) => q[0]), ys = d.hull.flat().map((q) => q[1]);
    this.box = { x: Math.min(...xs) - 1, y: Math.min(...ys) - 1, w: Math.max(...xs) - Math.min(...xs) + 2, h: Math.max(...ys) - Math.min(...ys) + 2 };
    if (calm.matches) this.age = LAUNCH;
    else {
      for (const s of penStrokes(d, 5)) {
        s.points.forEach(([x, y], k) => (k ? this.sketch.lineTo(x, y) : this.sketch.moveTo(x, y)));
        this.sketch.stroke({ width: s.width * 1.3, color: this.light, alpha: s.faint ? 0.3 : 1, cap: 'round', join: 'round' });
      }
      added(this.sketch);
      this.armour.mask = this.reveal;
      this.inside.visible = false;
    }
    this.body.addChild(flames, this.inside, this.armour, this.reveal, this.lamps, this.sketch, this.shield);
    this.body.scale.set(CELL);
    this.body.position.set(-c.x * CELL, -c.y * CELL);
    this.root.addChild(this.body);
  }

  destroy() {
    this.armour.mask = null;
    this.root.destroy({ children: true });
    for (const t of this.own) t.destroy(true);
  }

  shieldHit() { this.flash = 1; }

  /** Shoots away plating near a hit, and returns where, in world units, when a piece comes off. */
  hit(local: Vec, damage: number): Vec | null {
    const { cells, armour, centre: c } = this.ship.stats, most = Math.min(36, Math.max(10, cells / 9));
    this.hurt += damage;
    if (this.hurt < armour / most || this.holes >= most) return null;
    this.hurt = 0; this.holes++;
    // Put the hole on the nearest block, wherever the blast was.
    const px = local.x / CELL + c.x, py = local.y / CELL + c.y;
    const near = this.ship.design.blocks.map((b) => ({ b, d: Math.hypot(b.x + b.w / 2 - px, b.y + b.h / 2 - py) + Math.random() * 4 }));
    const { b } = near.reduce((m, n) => (n.d < m.d ? n : m));
    const x = b.x + b.w * (0.1 + Math.random() * 0.8), y = b.y + b.h * (0.1 + Math.random() * 0.8), r = Math.min(1.7, 0.65 + cells / 500) * (0.7 + Math.random() * 0.5);
    const g = this.pen, S = this.plate.scale, jag = Array.from({ length: 11 }, (_, i) => { const t = (i / 11) * 6.283, q = r * (0.65 + Math.random() * 0.5); return [Math.cos(t) * q, Math.sin(t) * q]; });
    const shape = (k: number) => { g.beginPath(); jag.forEach(([u, v], i) => (i ? g.lineTo(u * k, v * k) : g.moveTo(u * k, v * k))); g.closePath(); };
    g.save(); g.setTransform(S, 0, 0, S, (x - this.plate.x) * S, (y - this.plate.y) * S);
    // Soot around it, a hot rim, then the hole. Only what is still plated gets sooty.
    g.globalCompositeOperation = 'source-atop';
    const soot = g.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2);
    soot.addColorStop(0, 'rgba(8,6,6,.8)'); soot.addColorStop(1, 'rgba(8,6,6,0)');
    g.fillStyle = soot; g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    shape(1.1); g.fillStyle = '#d9702c'; g.fill();
    g.globalCompositeOperation = 'destination-out'; shape(0.96); g.fill();
    g.restore();
    this.armour.texture.source.update();
    return this.ship.toWorld({ x: (x - c.x) * CELL, y: (y - c.y) * CELL });
  }

  /** Breaks what is left of the ship into drifting pieces. */
  private breakUp() {
    const p = this.plate, S = p.scale, c = this.ship.stats.centre, cx = (c.x - p.x) * S, cy = (c.y - p.y) * S, far = p.hull.width + p.hull.height, n = 7, turn = Math.random() * 6;
    const cuts = Array.from({ length: n }, (_, i) => turn + ((i + Math.random() * 0.6) / n) * 6.283);
    cuts.forEach((a, i) => {
      const b = i + 1 < n ? cuts[i + 1] : cuts[0] + 6.283, mid = (a + b) / 2, [part, g] = canvas(p.hull.width, p.hull.height);
      g.beginPath(); g.moveTo(cx, cy);
      for (let k = 0; k <= 4; k++) { const t = a + ((b - a) * k) / 4; g.lineTo(cx + Math.cos(t) * far, cy + Math.sin(t) * far); }
      g.clip(); g.drawImage(p.inside, 0, 0); g.drawImage(this.skin, 0, 0);
      const t = smoothed(part), s = new Sprite(t), reach = this.ship.stats.radius / CELL * 0.45, ax = cx + Math.cos(mid) * reach * S, ay = cy + Math.sin(mid) * reach * S;
      this.own.push(t);
      s.anchor.set(ax / part.width, ay / part.height); s.position.set(p.x + ax / S, p.y + ay / S); s.scale.set(1 / S);
      const v = 1.5 + Math.random() * 3;
      this.chunks.push({ s, vx: Math.cos(mid) * v, vy: Math.sin(mid) * v, spin: (Math.random() - 0.5) * 0.9 });
      this.body.addChild(s);
    });
    for (const s of [this.inside, this.armour, this.shield, this.lamps, this.sketch]) s.visible = false;
    for (const f of this.nozzles) f.s.visible = false;
  }

  update(time: number, dt: number) {
    const s = this.ship;
    this.root.position.set(s.x, s.y);
    this.root.rotation = s.heading;

    if (!s.alive) {
      if (!this.dead) this.breakUp();
      this.dead += dt;
      for (const c of this.chunks) {
        c.s.x += c.vx * dt; c.s.y += c.vy * dt; c.s.rotation += c.spin * dt;
        const k = Math.max(0.35, 1 - this.dead * 0.5);
        c.s.tint = (Math.round(255 * k) << 16) | (Math.round(235 * k) << 8) | Math.round(225 * k);
        c.s.alpha = Math.max(0, Math.min(1, 7 - this.dead));
      }
      return;
    }

    const built = this.age >= LAUNCH;
    if (this.age < LAUNCH) {
      this.age += dt;
      const t = Math.min(1, this.age / LAUNCH), k = Math.min(1, Math.max(0, t * 1.7 - 0.35)), b = this.box;
      this.reveal.clear().rect(b.x, b.y, b.w, b.h * k).fill(0xffffff);
      this.sketch.alpha = Math.min(1, (1 - t) * 2.5);
      if (t >= 1) { this.armour.mask = null; this.reveal.visible = this.sketch.visible = false; this.inside.visible = true; }
    }

    // A soft light on the tanks shows how full they are.
    this.lamps.clear();
    const share = s.energy / s.stats.energy;
    if (built) {
      for (const b of s.design.blocks) if ((b.type === 'tank' || b.type === 'armouredTank') && !b.asleep) {
        const h = (b.h - 0.7) * share;
        this.lamps.rect(b.x + b.w / 2 - 0.08, b.y + b.h - 0.35 - h, 0.16, h);
      }
      this.lamps.fill({ color: 0x8fe6ff, alpha: 0.75 });
    }

    this.flash *= Math.exp(-5 * dt);
    this.shield.visible = built && s.shield > 0;
    this.shield.alpha = Math.min(1, 0.42 + 0.3 * (s.shield / (s.stats.shield || 1)) + 0.6 * this.flash + (calm.matches ? 0 : 0.04 * Math.sin(time * 3)));

    const push = s.energy > 0 ? s.controls.thrust : 0;
    this.thrust += (push - this.thrust) * (1 - Math.exp(-10 * dt));
    for (const { s: f, w, side } of this.nozzles) {
      const on = side ? Number(s.energy > 0 && Math.abs(s.spin) > 0.25 && side > 0 === s.spin < 0) * 0.55 : 0.12 + this.thrust;
      const len = w ** 0.7 * 3.6 * on * (calm.matches ? 1 : 0.85 + Math.random() * 0.3);
      f.visible = on > 0; f.scale.set((w * 0.95) / 48, len / 128);
    }
  }
}

export class Renderer {
  app = new Application();
  private tex!: Textures;
  private world!: World;
  private sky!: Sprite;
  private far!: TilingSprite;
  private near!: TilingSprite;
  private scene = new Container();
  private edge = new Graphics();
  private fields = added(new Graphics());
  private shots = added(new Graphics());
  private solids = new Graphics();
  private effects = added(new Container());
  private arrow = new Graphics();
  private ships: ShipView[] = [];
  private sparks: Spark[] = [];
  private spare: Sprite[] = [];
  private beams: Beam[] = [];
  private trails = new Map<Rocket, number[]>();
  private cam = { x: 0, y: 0, zoom: 14 };
  private shake = 0;
  private time = 0;
  /** Screen space covered by the bars at the sides and the names at the top. */
  sideInset = 60;
  topInset = 0;
  /** Nobody is flying. */
  watching = true;
  /** The ship the player flies, as its place in the world's list. */
  pilot = 0;

  async start(host: HTMLElement) {
    await this.app.init({ resizeTo: host, background: 0x0a1420, antialias: true, resolution: Math.min(devicePixelRatio, 2), autoDensity: true });
    host.append(this.app.canvas);
    this.tex = makeTextures();
    this.sky = new Sprite(this.tex.nebula);
    this.far = new TilingSprite({ texture: this.tex.far, width: 1, height: 1 });
    this.near = new TilingSprite({ texture: this.tex.near, width: 1, height: 1 });
    this.app.stage.addChild(this.sky, this.far, this.near, this.scene, this.arrow);
  }

  load(world: World) {
    this.world = world;
    this.scene.removeChildren();
    for (const s of this.ships) s.destroy();
    for (const p of this.sparks) this.retire(p.s);
    this.sparks = []; this.beams = []; this.trails.clear(); this.shake = 0;
    this.ships = world.ships.map((s) => new ShipView(s, this.tex));
    this.drawEdge();
    this.scene.addChild(this.edge, this.fields, ...this.ships.map((s) => s.root), this.solids, this.shots, this.effects);
    this.aim(1);
  }

  /** The battle zone: ships bounce off this line. */
  private drawEdge() {
    const { w, h } = this.world.page, far = 400, k = 5;
    this.edge.clear();
    for (const [x, y, a, b] of [[-far, -far, w + 2 * far, far], [-far, h, w + 2 * far, far], [-far, 0, far, h], [w, 0, far, h]]) this.edge.rect(x, y, a, b);
    this.edge.fill({ color: 0x03060c, alpha: 0.5 });
    this.edge.rect(0, 0, w, h).stroke({ width: 0.12, color: FRAME, alpha: 0.35 });
    for (const [x, y, a, b] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) this.edge.moveTo(x + a * k, y).lineTo(x, y).lineTo(x, y + b * k);
    this.edge.stroke({ width: 0.4, color: FRAME, alpha: 0.8, cap: 'round' });
  }

  /** When watching, every ship stays in view. A player's own ship never leaves it, and the view stops zooming out before things get tiny. */
  private aim(ease: number) {
    const width = this.app.screen.width - 2 * this.sideInset, usable = this.app.screen.height - this.topInset;
    const me = this.world.ships[this.pilot], alive = this.world.ships.filter((s) => s.alive);
    const seen = alive.length ? alive : [me];
    const fit = (size: number, at: (s: Ship) => number) => {
      const edge = (s: Ship) => s.stats.radius + 4.5;
      const low = Math.min(...seen.map((s) => at(s) - edge(s))), high = Math.max(...seen.map((s) => at(s) + edge(s)));
      return { mid: (low + high) / 2, zoom: size / (high - low) };
    };
    const x = fit(width, (s) => s.x), y = fit(usable, (s) => s.y);
    const zoom = Math.max(Math.min(30, x.zoom, y.zoom), this.watching ? 0 : 9);
    const near = (from: number, to: number, size: number) => {
      if (this.watching || !me.alive) return to;
      const reach = Math.max(0, size / zoom / 2 - me.stats.radius - 4);
      return from + Math.max(-reach, Math.min(reach, to - from));
    };
    this.cam.x += (near(me.x, x.mid, width) - this.cam.x) * ease;
    this.cam.y += (near(me.y, y.mid, usable) - this.cam.y) * ease;
    this.cam.zoom += (zoom - this.cam.zoom) * ease;
  }

  private retire(s: Sprite) { s.visible = false; this.spare.push(s); }

  /** A light that grows or shrinks from one size to another (in world units) while it fades. */
  private light(texture: Texture, x: number, y: number, color: number, life: number, from: number, to: number, alpha = 1, vx = 0, vy = 0) {
    if (this.sparks.length > 420) return;
    const s = this.spare.pop() ?? this.effects.addChild(new Sprite());
    s.texture = texture; s.anchor.set(0.5); s.tint = color; s.position.set(x, y); s.visible = true; s.alpha = alpha; s.width = s.height = from;
    this.sparks.push({ s, age: 0, life, vx, vy, from, to, alpha });
  }
  private spray(x: number, y: number, n: number, speed: number, color: number, life: number, size = 0.5) {
    for (let i = 0; i < n; i++) {
      const t = Math.random() * 6.283, v = speed * (0.3 + Math.random() * 0.7);
      this.light(this.tex.glow, x, y, color, life * (0.5 + Math.random() * 0.7), size, 0.1, 1, Math.cos(t) * v, Math.sin(t) * v);
    }
  }

  /** Call after every simulation step, so no event is missed. */
  collect() {
    const { glow, ring } = this.tex;
    for (const e of this.world.events) {
      if (e.kind === 'hit') {
        const at = this.ships[e.ship].hit(e.local, e.damage);
        if (at) { this.light(glow, at.x, at.y, FIRE, 0.45, 2.4, 0.6); this.spray(at.x, at.y, 6, 7, HOT, 0.6, 0.45); }
      } else if (e.kind === 'shieldHit') {
        this.ships[e.ship].shieldHit();
        // Steady damage comes every step, so only some of it flares up. Clouds and bubbles touch no single point.
        if (Math.random() < 0.35 && this.world.ships[e.ship].hullDistance(e.x, e.y, 1) < 0.5) this.light(glow, e.x, e.y, this.ships[e.ship].light, 0.3, 1.2, 3);
      } else if (e.kind === 'beam') this.beams.push({ from: e.from, to: e.to, hit: e.hit, bolt: e.bolt, age: 0 });
      else if (e.kind === 'spark') {
        // A broadside lands dozens of pellets a second, so only some leave a mark.
        if (Math.random() < 0.4) { this.light(glow, e.x, e.y, GREEN, 0.18, 1.2, 0.5); this.spray(e.x, e.y, 2, 6, GREEN, 0.3, 0.35); }
      } else if (e.kind === 'blast') {
        this.shake = Math.min(0.35, this.shake + 0.08);
        this.light(glow, e.x, e.y, FIRE, 0.4, e.radius * 1.1, e.radius * 1.7);
        this.light(glow, e.x, e.y, 0xffffff, 0.14, e.radius * 0.7, e.radius * 0.3);
        this.light(ring, e.x, e.y, FIRE, 0.22, e.radius * 0.5, e.radius * 2, 0.3);
        this.spray(e.x, e.y, 6, e.radius * 4, HOT, 0.45, 0.4);
      } else if (e.kind === 'shot') this.light(glow, e.x, e.y, HOT, 0.1, 1, 0.5, 0.7);
      else if (e.kind === 'destroyed') {
        const s = this.world.ships[e.ship], r = s.stats.radius;
        this.shake = 0.8;
        this.light(glow, s.x, s.y, 0xffffff, 0.35, r * 2, r * 4);
        this.light(ring, s.x, s.y, HOT, 0.9, r, r * 6, 0.8);
        for (let i = 0; i < 12; i++) this.light(glow, s.x + (Math.random() - 0.5) * r * 1.6, s.y + (Math.random() - 0.5) * r * 1.6, FIRE, 0.5 + Math.random(), 1 + r * Math.random(), r * 0.3);
        this.spray(s.x, s.y, 40, 14, HOT, 1.3, 0.6);
      }
    }
  }

  /** A line of light: a wide soft stroke, then brighter and narrower ones. `path` draws it once. */
  private beamOf(g: Graphics, width: number, color: number, alpha: number, path: (g: Graphics) => void) {
    for (const [w, a] of [[4, 0.13], [2, 0.35], [1, 0.9]]) { path(g); g.stroke({ width: width * w, color, alpha: alpha * a, cap: 'round', join: 'round' }); }
    path(g); g.stroke({ width: width * 0.45, color: 0xffffff, alpha: alpha * 0.8, cap: 'round', join: 'round' });
  }

  draw(dt: number) {
    this.time += dt;
    this.aim(1 - Math.exp(-3.5 * dt));
    this.shake *= Math.exp(-7 * dt);
    const { width, height } = this.app.screen, j = calm.matches ? 0 : this.shake, z = this.cam.zoom, cx = this.cam.x, cy = this.cam.y;
    this.scene.scale.set(z);
    this.scene.position.set(width / 2 - (cx + (Math.random() - 0.5) * j) * z, this.topInset + (height - this.topInset) / 2 - (cy + (Math.random() - 0.5) * j) * z);

    // The sky moves less than the ships do, so it looks far away.
    const { w: pw, h: ph } = this.world.page;
    this.sky.width = width * 1.16; this.sky.height = height * 1.16;
    this.sky.position.set(-width * 0.08 * (0.5 + cx / pw), -height * 0.08 * (0.5 + cy / ph));
    for (const [t, k] of [[this.far, 1.2], [this.near, 3.2]] as const) { t.width = width; t.height = height; t.tilePosition.set(-cx * k, -cy * k); }

    this.drawFields(dt);
    this.drawShots(dt);
    this.drawMarks(width, height, z);

    this.sparks = this.sparks.filter((p) => {
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) { this.retire(p.s); return false; }
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      p.s.alpha = p.alpha * (1 - t * t); p.s.width = p.s.height = p.from + (p.to - p.from) * Math.sqrt(t);
      return true;
    });
    for (const s of this.ships) s.update(this.time, dt);
    this.app.render();
  }

  /** Pulsar bubbles, acid and webs. Only a pulsar makes a round bubble; energy shields follow the hull. */
  private drawFields(dt: number) {
    const g = this.fields.clear();
    this.world.ships.forEach((s, n) => {
      if (!s.alive) return;
      const color = this.ships[n].light;
      s.stats.pulsars.forEach((m, i) => {
        const r = s.bubble[i] * m.spec.radius, p = s.toWorld(m);
        if (r < 0.05) return;
        g.circle(p.x, p.y, r).fill({ color, alpha: 0.05 });
        g.circle(p.x, p.y, r).stroke({ width: 0.7, color, alpha: 0.1 });
        const spin = calm.matches ? 0 : this.time * 0.9 + i;
        for (let k = 0; k < 9; k++) { const t = spin + (k / 9) * 6.283; g.moveTo(p.x + Math.cos(t) * r, p.y + Math.sin(t) * r).arc(p.x, p.y, r, t, t + 0.45); }
        g.stroke({ width: 0.13, color, alpha: 0.65, cap: 'round' });
        // Arcs jump from the emitter to the rim.
        if (!calm.matches) {
          const t = Math.random() * 6.283;
          g.moveTo(p.x, p.y);
          for (let k = 1; k <= 5; k++) { const a = t + (Math.random() - 0.5) * 0.3, q = (r * k) / 5; g.lineTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); }
          g.stroke({ width: 0.08, color, alpha: 0.45, join: 'round' });
        }
      });
    });
    for (const c of this.world.clouds) {
      const fade = Math.min(1, c.left * 2), R = c.radius * Math.min(1, (c.seconds - c.left) * 5);
      if (c.acid) {
        g.circle(c.x, c.y, R).fill({ color: ACID, alpha: 0.13 * fade });
        for (let k = 0; k < 7; k++) { const t = k * 0.9 + c.left * (k % 2 ? 0.7 : -0.5); g.circle(c.x + Math.cos(t) * R * 0.55, c.y + Math.sin(t) * R * 0.55, R * (0.28 + 0.06 * Math.sin(c.left * 4 + k))); }
        g.fill({ color: ACID, alpha: 0.13 * fade });
        g.circle(c.x, c.y, R).stroke({ width: 0.1, color: ACID, alpha: 0.5 * fade });
        if (Math.random() < dt * 14) this.light(this.tex.glow, c.x + (Math.random() - 0.5) * R * 1.4, c.y + (Math.random() - 0.5) * R * 1.4, ACID, 0.6, 0.3, 1.2, 0.7 * fade);
      } else {
        g.circle(c.x, c.y, R).fill({ color: WEB, alpha: 0.07 * fade });
        for (const [w, a] of [[0.4, 0.14], [0.1, 0.8]]) {
          for (let k = 0; k < 8; k++) g.moveTo(c.x, c.y).lineTo(c.x + Math.cos(k * 0.785) * R, c.y + Math.sin(k * 0.785) * R);
          for (const q of [0.35, 0.7, 1]) g.poly(Array.from({ length: 8 }, (_, k) => [c.x + Math.cos(k * 0.785) * R * q, c.y + Math.sin(k * 0.785) * R * q]).flat());
          g.stroke({ width: w, color: WEB, alpha: a * fade, cap: 'round' });
        }
      }
    }
  }

  private drawShots(dt: number) {
    const g = this.shots.clear(), body = this.solids.clear();
    const flying = new Set(this.world.rockets);
    for (const r of this.trails.keys()) if (!flying.has(r)) this.trails.delete(r);
    for (const r of this.world.rockets) {
      const s = Math.sin(r.heading), c = -Math.cos(r.heading), len = r.spec.blast > 4 ? 0.75 : r.spec.volley ? 0.3 : 0.5, bx = r.x - s * len, by = r.y - c * len;
      let t = this.trails.get(r);
      if (!t) this.trails.set(r, t = []);
      if (dt > 0) t.push(bx, by);
      if (t.length > 36) t.splice(0, t.length - 36);
      const steps = 9, n = t.length / 2;
      // Smoke, brighter towards the rocket.
      for (let k = 0; k < steps; k++) {
        const from = Math.floor(((n - 1) * k) / steps), to = Math.floor(((n - 1) * (k + 1)) / steps);
        if (to <= from) continue;
        g.moveTo(t[from * 2], t[from * 2 + 1]);
        for (let i = from + 1; i <= to; i++) g.lineTo(t[i * 2], t[i * 2 + 1]);
        g.stroke({ width: len * 0.45, color: k > 6 ? HOT : 0x9db4d8, alpha: 0.03 + k * 0.045, cap: 'butt', join: 'round' });
      }
      g.circle(bx, by, len * 0.5).fill({ color: FIRE, alpha: 0.4 }).circle(bx, by, len * 0.3).fill({ color: HOT, alpha: 0.9 });
      body.moveTo(bx, by).lineTo(r.x + s * len * 0.5, r.y + c * len * 0.5).stroke({ width: len * 0.42, color: 0xc9d0da, cap: 'round' });
      body.moveTo(r.x + s * len * 0.35, r.y + c * len * 0.35).lineTo(r.x + s * len * 0.55, r.y + c * len * 0.55).stroke({ width: len * 0.42, color: r.team ? 0xff5a4c : 0x5aa0ff, cap: 'round' });
    }

    // Strokes are batched by kind: a fight can have hundreds of pellets in the air.
    for (const pellet of [true, false]) {
      const some = this.world.bullets.filter((b) => b.pellet === pellet && !b.cloud);
      if (some.length) this.beamOf(g, pellet ? 0.13 : 0.2, GREEN, 1, (q) => {
        for (const b of some) { const v = Math.hypot(b.vx, b.vy) || 1, len = pellet ? 0.6 : 1.1; q.moveTo(b.x - (b.vx / v) * len, b.y - (b.vy / v) * len).lineTo(b.x, b.y); }
      });
    }
    // An unopened web is a ball of plasma.
    for (const b of this.world.bullets) if (b.cloud) g.circle(b.x, b.y, 1).fill({ color: WEB, alpha: 0.25 }).circle(b.x, b.y, 0.55).fill({ color: WEB, alpha: 0.8 }).circle(b.x, b.y, 0.25).fill({ color: 0xffffff, alpha: 0.9 });

    this.beams = this.beams.filter((b) => (b.age += dt) < 0.12);
    for (const b of this.beams) {
      const dx = b.to.x - b.from.x, dy = b.to.y - b.from.y, fade = 1 - b.age / 0.16;
      if (b.bolt) {
        const n = 6, bend = Array.from({ length: n + 1 }, (_, k) => (k && k < n ? (Math.random() - 0.5) * 0.3 : 0));
        this.beamOf(g, 0.11, BOLT, fade, (q) => bend.forEach((o, k) => { const x = b.from.x + (dx * k) / n - dy * o, y = b.from.y + (dy * k) / n + dx * o; if (k) q.lineTo(x, y); else q.moveTo(x, y); }));
      } else this.beamOf(g, 0.17, LASER, fade, (q) => { q.moveTo(b.from.x, b.from.y).lineTo(b.to.x, b.to.y); });
      if (b.hit) g.circle(b.to.x, b.to.y, 0.8).fill({ color: b.bolt ? BOLT : LASER, alpha: 0.3 * fade }).circle(b.to.x, b.to.y, 0.3).fill({ color: 0xffffff, alpha: 0.8 * fade });
    }
  }

  /** Screen-space pointers: your own ship in a fleet, and every enemy out of view. */
  private drawMarks(width: number, height: number, z: number) {
    const g = this.arrow.clear(), midY = this.topInset + (height - this.topInset) / 2, mine = this.world.ships[this.pilot];
    if (!this.watching && mine.alive && this.world.ships.filter((s) => s.team === 0).length > 1) {
      const x = width / 2 + (mine.x - this.cam.x) * z, y = midY + (mine.y - this.cam.y - mine.stats.radius) * z - 16;
      g.poly([x - 10, y - 9, x, y - 4, x + 10, y - 9, x, y + 6]).fill(MARK).stroke({ width: 1.5, color: 0x2a1600 });
    }
    this.world.ships.forEach((foe, n) => {
      const fx = (foe.x - this.cam.x) * z, fy = (foe.y - this.cam.y) * z, halfW = width / 2 - this.sideInset - 16, halfH = (height - this.topInset) / 2 - 26;
      const over = Math.max(Math.abs(fx) / halfW, Math.abs(fy) / halfH);
      if (!foe.team || !foe.alive || over <= 1.05) return;
      const x = width / 2 + fx / over, y = midY + fy / over, t = Math.atan2(fy, fx);
      const p = (r: number, turn: number) => [x + Math.cos(t + turn) * r, y + Math.sin(t + turn) * r];
      g.poly([...p(17, 0), ...p(15, 2.4), ...p(6, Math.PI), ...p(15, -2.4)]).fill(this.ships[n].light).stroke({ width: 1.5, color: 0x0a1420 });
    });
  }
}
