import { clamp, type Vec } from '../geometry.ts';
import { TUNING } from '../tuning.ts';
import { isField, shipStats, type ShipStats } from '../ship/stats.ts';
import { idle, type Entrant, type ShipState, type TeamId } from './types.ts';
import type { Shell } from './weapons/shell.ts';

/** World units between two points of a rim. */
const RIM = 0.45;

/** A ship in a fight. The fields below `controls` that aren't in ShipState are the engine's own. */
export class Ship implements ShipState {
  readonly index: number; readonly team: TeamId; readonly entrant: Entrant; readonly stats: ShipStats;
  x = 0; y = 0; vx = 0; vy = 0; heading = 0; spin = 0;
  armour: number; energy: number; shield: number;
  pause = 0;
  controls = idle();
  sideRest = false;
  /** Between these two amounts of energy the side guns keep doing what they did. */
  private readonly sideEnergy: { rest: number; resume: number };
  swung: number[]; bubble: number[];

  /** Seconds until shields may start growing again. */
  shieldPause = 0;
  /** Per mount: seconds until it can fire again, seconds its bubble has left, and the unopened web it holds. */
  cooldown: number[]; lasting: number[]; webs: (Shell | null)[];
  /** Points along the hull, close enough together that no other ship slips between them. */
  readonly rim: Vec[];
  private readonly edges: Float64Array[];
  private cos = 1; private sin = 0; private turned = 0;

  constructor(entrant: Entrant, team: TeamId, index: number) {
    this.entrant = entrant; this.team = team; this.index = index;
    const st = this.stats = shipStats(entrant.design, entrant.mods), n = st.mounts.length;
    this.armour = st.armour; this.energy = st.energy; this.shield = st.shield;
    this.swung = Array<number>(n).fill(0); this.bubble = Array<number>(n).fill(0); this.lasting = Array<number>(n).fill(0); this.webs = Array<null>(n).fill(null);
    // Beside front weapons the side guns leave something in the tanks. Alone, they only stop when the next shot is too dear.
    const side = st.mounts.filter((m) => m.side), dearest = Math.max(0, ...side.map((m) => m.spec.cost * ((m.spec.kind === 'rocket' && m.spec.volley) || 1)));
    const rest = Math.max(dearest, side.length < n ? TUNING.sideGuns.rest * st.energy : 0);
    this.sideEnergy = { rest, resume: Math.min(st.energy, Math.max(rest * 1.2, TUNING.sideGuns.resume * st.energy)) };
    // A small stagger, so a salvo ripples along the ship.
    const nth = { rocket: 0, shell: 0, beam: 0, field: 0 };
    this.cooldown = st.mounts.map((m) => (isField(m) ? 0 : m.spec.kind === 'rocket' ? (nth.rocket++ % 10) * 0.04 : (nth.shell++ % 5) * 0.03));
    this.rim = st.hull.flatMap((p) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / RIM)); return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })); }));
    this.edges = st.hull.map((p) => Float64Array.from(p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [a.x, a.y, b.x, b.y]; })));
  }
  get alive() { return this.armour > 0; }

  private turn() {
    if (this.heading !== this.turned) { this.turned = this.heading; this.cos = Math.cos(this.heading); this.sin = Math.sin(this.heading); }
  }
  toWorld(p: Vec): Vec {
    this.turn();
    return { x: this.x + p.x * this.cos - p.y * this.sin, y: this.y + p.x * this.sin + p.y * this.cos };
  }
  toLocal(x: number, y: number): Vec {
    this.turn();
    const dx = x - this.x, dy = y - this.y;
    return { x: dx * this.cos + dy * this.sin, y: -dx * this.sin + dy * this.cos };
  }

  /** Distance from a world point to the hull; 0 when touching. Only exact when it is less than `care`. */
  hullDistance(x: number, y: number, care = 8): number {
    const far = Math.hypot(x - this.x, y - this.y) - this.stats.radius;
    return far > care ? far : this.nearest(this.toLocal(x, y)).distance;
  }
  /** The point of the hull closest to a local point, which is that point itself when it is inside. */
  nearest(p: Vec): { distance: number; at: Vec } {
    let best = Infinity, bx = p.x, by = p.y;
    for (const e of this.edges) {
      let inside = false;
      for (let i = 0; i < e.length; i += 4) {
        const ax = e[i], ay = e[i + 1], dx = e[i + 2] - ax, dy = e[i + 3] - ay;
        if (ay > p.y !== e[i + 3] > p.y && p.x < (dx * (p.y - ay)) / dy + ax) inside = !inside;
        const t = clamp(((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const qx = ax + t * dx, qy = ay + t * dy, d = (qx - p.x) ** 2 + (qy - p.y) ** 2;
        if (d < best) { best = d; bx = qx; by = qy; }
      }
      if (inside) return { distance: 0, at: p };
    }
    return { distance: Math.sqrt(best), at: { x: bx, y: by } };
  }

  /** For a local point inside the hull: how deep it is, and the closest way out. Null outside. */
  depth(p: Vec): { depth: number; out: Vec } | null {
    let found: { depth: number; out: Vec } | null = null;
    for (const e of this.edges) {
      let inside = false, best = Infinity, ox = 0, oy = 0;
      for (let i = 0; i < e.length; i += 4) {
        const ax = e[i], ay = e[i + 1], dx = e[i + 2] - ax, dy = e[i + 3] - ay;
        if (ay > p.y !== e[i + 3] > p.y && p.x < (dx * (p.y - ay)) / dy + ax) inside = !inside;
        const t = clamp(((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const qx = ax + t * dx - p.x, qy = ay + t * dy - p.y, d = qx * qx + qy * qy;
        if (d < best) { best = d; ox = qx; oy = qy; }
      }
      if (inside && (!found || best > found.depth ** 2)) { const d = Math.sqrt(best); found = { depth: d, out: { x: ox / (d || 1), y: oy / (d || 1) } }; }
    }
    return found;
  }

  /** Using energy, even a little, stops recharging for a moment. */
  spend(amount: number): boolean {
    if (this.energy < amount) return false;
    this.energy -= amount;
    this.pause = TUNING.rechargePause;
    return true;
  }
  /** Everything that comes back by itself: energy, shields, and the armour of a living hull. */
  recharge(dt: number) {
    const st = this.stats;
    if (st.regrow && this.alive) this.armour = Math.min(st.armour, this.armour + st.regrow * dt);
    // Waiting only makes sense for tanks that refill.
    this.sideRest = st.recharge > 0 && this.energy < (this.sideRest ? this.sideEnergy.resume : this.sideEnergy.rest);
    if (this.pause > 0) this.pause -= dt;
    else this.energy = clamp(this.energy + st.recharge * dt, 0, st.energy);
    if (this.shieldPause > 0) this.shieldPause -= dt;
    else this.shield = Math.min(st.shield, this.shield + st.shieldGrowth * dt);
  }
}
