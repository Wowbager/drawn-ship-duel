import { TUNING, type CloudSpec, type RocketSpec } from './tuning.ts';
import { shipStats, type Barrel, type ShipDesign, type ShipStats } from './design.ts';
import { angleDiff, clamp, distToPoly, rayHit, seededRandom, type Vec } from './geometry.ts';

export type Controls = {
  /** Heading to turn towards, or null to use `turn`. 0 is up the page, clockwise, radians. */
  course: number | null;
  turn: number;
  thrust: number;
  /** Rockets, bubbles and guns that point forward. */
  fire: boolean;
  /** Lets side guns shoot whenever an enemy is in front of them. */
  broadside: boolean;
};
export const idle = (): Controls => ({ course: null, turn: 0, thrust: 0, fire: false, broadside: false });

export type Rocket = {
  team: number; x: number; y: number; vx: number; vy: number; heading: number;
  hp: number; life: number; spec: RocketSpec;
};
export type Bullet = { team: number; x: number; y: number; vx: number; vy: number; life: number; damage: number; pellet: boolean; /** Opens into this cloud when it ends. */ cloud?: CloudSpec; /** The launcher that holds it closed. */ from?: { ship: Ship; gun: number } };
/** Acid or a plasma web: hurts and slows every enemy that touches it. */
export type Cloud = CloudSpec & { team: number; x: number; y: number; vx: number; vy: number; left: number };
export type GameEvent =
  | { kind: 'shot'; x: number; y: number; team: number }
  | { kind: 'blast'; x: number; y: number; radius: number }
  | { kind: 'beam'; from: Vec; to: Vec; hit: boolean; bolt: boolean }
  | { kind: 'spark'; x: number; y: number }
  | { kind: 'hit'; ship: number; local: Vec; damage: number }
  | { kind: 'shieldHit'; ship: number; x: number; y: number }
  | { kind: 'destroyed'; ship: number };

export class Ship {
  design: ShipDesign; stats: ShipStats; team: number;
  /** Position in the world's list of ships. */
  index: number;
  x = 0; y = 0; vx = 0; vy = 0; heading = 0; spin = 0;
  armour: number; energy: number; shield: number;
  /** Seconds until energy and shields may start growing again. */
  pause = 0;
  shieldPause = 0;
  cooldown: number[];
  gunCooldown: number[];
  /** How far each barrel has swung from straight, in radians. */
  rocketAim: number[];
  gunAim: number[];
  /** The unopened web of each plasma web launcher. */
  webs: (Bullet | null)[];
  /** Size of each pulsar bubble, 0 to 1. */
  bubble: number[];
  controls = idle();

  constructor(design: ShipDesign, team: number, index: number) {
    this.design = design; this.team = team; this.index = index;
    this.stats = shipStats(design);
    this.armour = this.stats.armour; this.energy = this.stats.energy; this.shield = this.stats.shield;
    // A small stagger, so a salvo ripples along the ship.
    this.cooldown = this.stats.rockets.map((_, i) => i * 0.04);
    this.gunCooldown = this.stats.guns.map((_, i) => (i % 5) * 0.03);
    this.rocketAim = this.stats.rockets.map(() => 0);
    this.gunAim = this.stats.guns.map(() => 0);
    this.webs = this.stats.guns.map(() => null);
    this.bubble = this.stats.pulsars.map(() => 0);
  }
  get alive() { return this.armour > 0; }
  get bubblePower() { return Math.max(0, ...this.bubble); }

  toWorld(p: Vec): Vec {
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    return { x: this.x + p.x * c - p.y * s, y: this.y + p.x * s + p.y * c };
  }
  toLocal(x: number, y: number): Vec {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = x - this.x, dy = y - this.y;
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }
  /** Distance from a world point to the hull; 0 when touching. Only exact when it is less than `care`. */
  hullDistance(x: number, y: number, care = 8): number {
    const far = Math.hypot(x - this.x, y - this.y) - this.stats.radius;
    if (far > care) return far;
    const p = this.toLocal(x, y);
    return Math.min(...this.stats.hull.map((h) => distToPoly(h, p.x, p.y)));
  }
  /** Using energy, even a little, stops recharging for a moment. */
  spend(amount: number): boolean {
    if (this.energy < amount) return false;
    this.energy -= amount;
    this.pause = TUNING.rechargePause;
    return true;
  }
}

export type Teams = [ShipDesign[], ShipDesign[]];
/** A duel between ordinary ships fits on the normal page; anything bigger gets the big one. */
export const pageFor = (teams: Teams) =>
  teams.flat().length > 2 || teams.flat().some((d) => shipStats(d).radius > 4) ? TUNING.bigPage : TUNING.page;

export class World {
  ships: Ship[];
  rockets: Rocket[] = [];
  bullets: Bullet[] = [];
  clouds: Cloud[] = [];
  /** What happened in the last step, for drawing effects. */
  events: GameEvent[] = [];
  time = 0;
  random: () => number;
  page: { w: number; h: number };

  constructor(teams: Teams, seed = 1, page = pageFor(teams)) {
    this.random = seededRandom(seed);
    this.page = page;
    this.ships = [];
    const { w, h } = page;
    teams.forEach((designs, team) => designs.forEach((d, i) => {
      const s = new Ship(d, team, this.ships.length), dir = team ? 1 : -1;
      // Up to three abreast, later ones in rows behind.
      const row = Math.floor(i / 3), abreast = Math.min(3, designs.length - row * 3);
      s.x = w / 2 + dir * (Math.max(22, w * 0.22) + row * 14);
      s.y = h / 2 + ((i % 3) - (abreast - 1) / 2) * 18 + (this.random() - 0.5) * (designs.length > 1 ? 8 : 20);
      s.heading = (-dir * Math.PI) / 2;
      this.ships.push(s);
    }));
  }

  foes(s: Ship) { return this.ships.filter((o) => o.alive && o.team !== s.team); }

  /** The winning team, -1 for a draw, or null while the fight goes on. */
  get winner(): number | null {
    const [a, b] = [0, 1].map((t) => this.ships.some((s) => s.alive && s.team === t));
    if (a && b) return null;
    return a ? 0 : b ? 1 : -1;
  }

  step(dt: number) {
    this.events = [];
    this.time += dt;
    for (const s of this.ships) if (s.alive) { this.fly(s, dt); this.useWeapons(s, dt); this.recharge(s, dt); }
    this.moveBullets(dt);
    this.moveRockets(dt);
    this.smother(dt);
    this.pulse(dt);
    for (let i = 0; i < this.ships.length; i++) for (let k = i + 1; k < this.ships.length; k++) this.collide(this.ships[i], this.ships[k]);
    for (const s of this.ships) this.stayOnPage(s);
  }

  private fly(s: Ship, dt: number) {
    const c = s.controls, st = s.stats, powered = s.energy > 0;
    let wanted = clamp(c.turn, -1, 1) * st.topTurn;
    if (c.course !== null) {
      // Turn as fast as possible while still being able to stop on the heading.
      const off = angleDiff(s.heading, c.course);
      wanted = Math.sign(off) * Math.min(st.topTurn, Math.sqrt(1.6 * st.turnAccel * Math.abs(off)));
    }
    if (powered) s.spin += clamp(wanted - s.spin, -st.turnAccel * dt, st.turnAccel * dt);
    s.heading += s.spin * dt;

    // Ships coast freely; engines give less the closer the ship is to its top speed.
    const push = powered ? clamp(c.thrust, 0, 1) * st.accel : 0;
    const k = Math.hypot(s.vx, s.vy) / Math.max(st.topSpeed, 0.1) ** 2; // a drawn ship may have no engines
    s.vx += push * (Math.sin(s.heading) - s.vx * k) * dt;
    s.vy += push * (-Math.cos(s.heading) - s.vy * k) * dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
  }

  /** Swings a barrel towards the best enemy within its reach, leading moving ones. Returns the enemy's presence. */
  private aim(s: Ship, g: Barrel<{ range: number; speed: number; spread: number }>, swung: number, dt: number): [swung: number, target: boolean] {
    const p = s.toWorld(g);
    let best = Infinity, wanted = 0;
    for (const o of this.ships) {
      if (!o.alive || o.team === s.team) continue;
      let dx = o.x - p.x, dy = o.y - p.y;
      const d = Math.hypot(dx, dy), r = o.stats.radius * 0.7;
      if (d > g.spec.range + r || d > best) continue;
      if (g.spec.speed) { const t = d / g.spec.speed; dx += (o.vx - s.vx) * t; dy += (o.vy - s.vy) * t; }
      const off = angleDiff(s.heading + g.angle, Math.atan2(dx, -dy));
      if (Math.abs(off) > g.swing + Math.atan2(r, d)) continue;
      best = d; wanted = clamp(off, -g.swing, g.swing);
    }
    const most = ((TUNING.aim.turn * Math.PI) / 180) * dt;
    return [swung + clamp(wanted - swung, -most, most), best < Infinity];
  }

  private useWeapons(s: Ship, dt: number) {
    const wants = (g: { side: boolean }, target: boolean) => (g.side ? s.controls.broadside && target : s.controls.fire);
    s.stats.rockets.forEach((m, i) => {
      s.cooldown[i] -= dt;
      const [swung, target] = this.aim(s, m, s.rocketAim[i], dt), volley = m.spec.volley ?? 1;
      s.rocketAim[i] = swung;
      if (!wants(m, target) || s.cooldown[i] > 0 || !s.spend(m.spec.cost * volley)) return;
      s.cooldown[i] = 1 / m.spec.rate;
      const p = s.toWorld(m), v = m.spec.speed * 0.1;
      for (let k = 0; k < volley; k++) {
        const heading = s.heading + m.angle + swung + ((this.random() - 0.5) * m.spec.spread * Math.PI) / 180;
        this.rockets.push({
          team: s.team, ...p, heading, vx: s.vx + Math.sin(heading) * v, vy: s.vy - Math.cos(heading) * v,
          hp: m.spec.hp, life: m.spec.range / m.spec.speed, spec: m.spec,
        });
      }
      this.events.push({ kind: 'shot', ...p, team: s.team });
    });
    s.bubble.forEach((size, i) => {
      const starting = size <= 0;
      const spec = s.stats.pulsars[i].spec;
      const on = s.controls.fire && s.spend(spec.cost * (starting ? 1 : dt));
      s.bubble[i] = clamp(size + ((on ? 1 : -1) * dt) / spec.growSeconds, 0, 1);
    });
    s.stats.guns.forEach((g, i) => {
      s.gunCooldown[i] -= dt;
      const [swung, target] = this.aim(s, g, s.gunAim[i], dt), on = wants(g, target), web = s.webs[i];
      s.gunAim[i] = swung;
      // Letting go opens a web early. A side launcher lets its web fly.
      if (web) { if (!on && !g.side) web.life = 0; s.gunCooldown[i] = 1 / g.spec.rate; return; }
      if (s.gunCooldown[i] > 0 || !on || !s.spend(g.spec.cost)) return;
      // A steady beam keeps exact time between its slices.
      s.gunCooldown[i] = (g.spec.steady ? Math.max(s.gunCooldown[i], -dt) : 0) + 1 / g.spec.rate;
      const p = s.toWorld(g), aim = s.heading + g.angle + swung;
      if (!g.spec.speed) { this.beam(s, p, aim + ((this.random() - 0.5) * g.spec.spread * Math.PI) / 180, g.spec.range, g.spec.damage, !!g.spec.bolt); return; }
      for (let k = 0; k < g.spec.pellets; k++) {
        const heading = aim + ((this.random() - 0.5) * g.spec.spread * Math.PI) / 180;
        const v = g.spec.speed * (1 + (this.random() - 0.5) * g.spec.uneven);
        const b: Bullet = {
          team: s.team, ...p, vx: s.vx + Math.sin(heading) * v, vy: s.vy - Math.cos(heading) * v,
          life: g.spec.range / g.spec.speed, damage: g.spec.damage, pellet: g.spec.pellets > 1,
        };
        if (g.spec.cloud) { b.cloud = g.spec.cloud; b.from = { ship: s, gun: i }; s.webs[i] = b; }
        this.bullets.push(b);
      }
      this.events.push({ kind: 'shot', ...p, team: s.team });
    });
  }

  /** A laser stops at the first enemy ship or rocket. */
  private beam(s: Ship, from: Vec, heading: number, range: number, damage: number, bolt: boolean) {
    const dx = Math.sin(heading), dy = -Math.cos(heading);
    const end = { x: from.x + dx * range, y: from.y + dy * range };
    let reach = 1, ship: Ship | null = null, rocket: Rocket | null = null;
    for (const o of this.ships) {
      if (!o.alive || o.team === s.team || Math.hypot(o.x - from.x, o.y - from.y) > range + o.stats.radius) continue;
      const a = o.toLocal(from.x, from.y), b = o.toLocal(end.x, end.y);
      for (const h of o.stats.hull) { const t = rayHit(h, a, b); if (t !== null && t < reach) { reach = t; ship = o; } }
    }
    for (const r of this.rockets) {
      if (r.team === s.team) continue;
      const along = (r.x - from.x) * dx + (r.y - from.y) * dy, aside = Math.abs((r.x - from.x) * dy - (r.y - from.y) * dx);
      if (along > 0 && along < reach * range && aside < 0.4) { reach = along / range; rocket = r; ship = null; }
    }
    const to = { x: from.x + dx * range * reach, y: from.y + dy * range * reach };
    this.events.push({ kind: 'beam', from, to, hit: reach < 1, bolt });
    if (rocket) rocket.hp -= damage; else if (ship) this.damage(ship, damage, to.x, to.y);
  }

  private recharge(s: Ship, dt: number) {
    if (s.pause > 0) s.pause -= dt;
    else s.energy = clamp(s.energy + s.stats.recharge * dt, 0, s.stats.energy);
    if (s.shieldPause > 0) s.shieldPause -= dt;
    else s.shield = Math.min(s.stats.shield, s.shield + s.stats.shieldGrowth * dt);
  }

  private moveBullets(dt: number) {
    this.bullets = this.bullets.filter((b) => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const gone = b.x < 0 || b.y < 0 || b.x > this.page.w || b.y > this.page.h;
      const rocket = !gone && b.life > 0 && this.rockets.find((r) => r.team !== b.team && Math.abs(r.x - b.x) < 0.45 && Math.abs(r.y - b.y) < 0.45);
      const ship = !gone && b.life > 0 && this.ships.find((s) => s.alive && s.team !== b.team && s.hullDistance(b.x, b.y, 0.15) <= 0.15);
      if (!gone && b.life > 0 && !rocket && !ship) return true;
      if (b.from) b.from.ship.webs[b.from.gun] = null;
      if (b.cloud && !gone) this.open(b.cloud, b.team, b.x, b.y);
      if (rocket || ship) this.events.push({ kind: 'spark', x: b.x, y: b.y });
      if (rocket) rocket.hp -= b.damage; else if (ship) this.damage(ship, b.damage, b.x, b.y);
      return false;
    });
  }

  private open(cloud: CloudSpec, team: number, x: number, y: number) {
    this.clouds.push({ ...cloud, team, x, y, vx: 0, vy: 0, left: cloud.seconds });
  }

  /** Acid and webs work on every enemy they touch, for as long as they last. */
  private smother(dt: number) {
    this.clouds = this.clouds.filter((c) => {
      for (const s of this.ships) {
        if (!s.alive || s.team === c.team || s.hullDistance(c.x, c.y) > c.radius) continue;
        // Heavy ships push through a web more easily.
        const keep = 1 - clamp((c.slow * dt) / Math.sqrt(s.stats.mass), 0, 1);
        s.vx *= keep; s.vy *= keep;
        this.damage(s, c.damage * dt, c.x, c.y, c.acid);
      }
      return (c.left -= dt) > 0;
    });
  }

  /** A guided rocket goes for the nearest enemy roughly ahead, or failing that the one it has to turn least for. */
  private steer(r: Rocket, dt: number) {
    let best = Infinity, off = 0;
    for (const s of this.ships) {
      if (!s.alive || s.team === r.team) continue;
      const dx = s.x - r.x, dy = s.y - r.y, d = Math.hypot(dx, dy) - s.stats.radius, turn = angleDiff(r.heading, Math.atan2(dx, -dy));
      if (d > r.spec.range * 1.3) continue;
      const rank = Math.abs(turn) < Math.PI / 6 ? d : 1000 + Math.abs(turn);
      if (rank < best) { best = rank; off = turn; }
    }
    const most = ((r.spec.turn! * Math.PI) / 180) * dt;
    r.heading += clamp(off, -most, most);
  }

  private moveRockets(dt: number) {
    const keep: Rocket[] = [];
    for (const r of this.rockets) {
      if (r.spec.turn) this.steer(r, dt);
      const dx = Math.sin(r.heading) * r.spec.speed - r.vx, dy = -Math.cos(r.heading) * r.spec.speed - r.vy;
      const gap = Math.hypot(dx, dy), gain = Math.min(1, (r.spec.accel * dt) / (gap || 1));
      r.vx += dx * gain; r.vy += dy * gain;
      r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt;

      const foes = this.ships.filter((s) => s.alive && s.team !== r.team);
      for (const foe of foes) for (const [i, m] of foe.stats.pulsars.entries()) {
        if (foe.bubble[i] <= 0) continue;
        const p = foe.toWorld(m);
        if (Math.hypot(p.x - r.x, p.y - r.y) < foe.bubble[i] * m.spec.radius) r.hp -= m.spec.damage * dt;
      }
      if (r.x < 0 || r.y < 0 || r.x > this.page.w || r.y > this.page.h) continue;
      const gaps = foes.map((f) => f.hullDistance(r.x, r.y));
      // Hitting, running out of range and being shot down all set the rocket off.
      if (Math.min(Infinity, ...gaps) > 0.15 && r.life > 0 && r.hp > 0) { keep.push(r); continue; }

      if (r.spec.cloud) { this.open(r.spec.cloud, r.team, r.x, r.y); continue; }
      this.events.push({ kind: 'blast', x: r.x, y: r.y, radius: r.spec.blast });
      foes.forEach((foe, i) => {
        const strength = 1 - Math.max(0, gaps[i] - 0.15) / r.spec.blast;
        if (strength <= 0) return;
        this.damage(foe, r.spec.damage * strength, r.x, r.y);
        const push = (0.12 * r.spec.damage * strength) / foe.stats.mass, v = Math.hypot(r.vx, r.vy) || 1;
        foe.vx += (r.vx / v) * push; foe.vy += (r.vy / v) * push;
      });
    }
    this.rockets = keep;
  }

  private pulse(dt: number) {
    for (const s of this.ships) if (s.alive) s.stats.pulsars.forEach((m, i) => {
      if (s.bubble[i] <= 0) return;
      const p = s.toWorld(m), r = s.bubble[i] * m.spec.radius;
      for (const foe of this.foes(s)) if (foe.hullDistance(p.x, p.y) < r) this.damage(foe, m.spec.damage * dt, p.x, p.y);
    });
  }

  /** Energy shields take damage first; armour takes what is left. Shields stop acid almost for free. */
  private damage(s: Ship, amount: number, x: number, y: number, acid = false) {
    if (!s.alive) return;
    if (s.stats.shield > 0) s.shieldPause = TUNING.shieldPause;
    if (s.shield > 0) {
      const share = acid ? TUNING.acidOnShield : 1, soaked = Math.min(s.shield, amount * share);
      s.shield -= soaked; amount -= soaked / share;
      if (amount < 1e-9) amount = 0;
      this.events.push({ kind: 'shieldHit', ship: s.index, x, y });
    }
    if (amount <= 0) return;
    s.armour = Math.max(0, s.armour - amount);
    this.events.push({ kind: 'hit', ship: s.index, local: s.toLocal(x, y), damage: amount });
    if (!s.alive) this.events.push({ kind: 'destroyed', ship: s.index });
  }

  /** Ships push each other apart where their blocks overlap. */
  private collide(a: Ship, b: Ship) {
    if (!a.alive || !b.alive || Math.hypot(a.x - b.x, a.y - b.y) > a.stats.radius + b.stats.radius) return;
    let deepest = 0, nx = 0, ny = 0;
    const circles = (s: Ship) => s.design.blocks.map((k) => ({
      ...s.toWorld({ x: (k.x + k.w / 2 - s.stats.centre.x) * TUNING.cell, y: (k.y + k.h / 2 - s.stats.centre.y) * TUNING.cell }),
      r: (Math.max(k.w, k.h) / 2) * TUNING.cell,
    }));
    const other = circles(b);
    for (const p of circles(a)) for (const q of other) {
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 0.001, depth = p.r + q.r - d;
      if (depth > deepest) { deepest = depth; nx = (q.x - p.x) / d; ny = (q.y - p.y) / d; }
    }
    if (!deepest) return;
    const total = a.stats.mass + b.stats.mass, fa = b.stats.mass / total, fb = a.stats.mass / total;
    a.x -= nx * deepest * fa; a.y -= ny * deepest * fa;
    b.x += nx * deepest * fb; b.y += ny * deepest * fb;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    a.vx -= nx * closing * 1.3 * fa; a.vy -= ny * closing * 1.3 * fa;
    b.vx += nx * closing * 1.3 * fb; b.vy += ny * closing * 1.3 * fb;
  }

  private stayOnPage(s: Ship) {
    const m = s.stats.radius, { w, h } = this.page;
    if (s.x < m || s.x > w - m) { s.x = clamp(s.x, m, w - m); s.vx *= -0.4; }
    if (s.y < m || s.y > h - m) { s.y = clamp(s.y, m, h - m); s.vy *= -0.4; }
  }
}
