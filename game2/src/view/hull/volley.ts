/** Weapons that fire on a plain canvas, for ships outside a battle: a picture without targets, hits or energy. Reach and firing rates are the real ones. */
import type { TeamId } from '../../core/battle/types.ts';
import type { ShipStats } from '../../core/ship/stats.ts';
import type { Material } from '../../core/ship/weapons.ts';
import { TUNING } from '../../core/tuning.ts';
import { ARC, css, MATERIALS, SIDES } from '../palette.ts';

/** Where a ship is on the canvas: its centre of mass, which way it points, and pixels per square of its drawing. */
export type Gunner = { stats: ShipStats; x: number; y: number; angle: number; zoom: number; side?: TeamId };
type Shot = { x: number; y: number; vx: number; vy: number; accel: number; top: number; left: number; age: number; size: number; material: Material; look: 'shell' | 'web' | 'rocket'; /** Radius it bursts or opens with. */ burst: number };
type Flash = { x: number; y: number; r: number; age: number; life: number; colour: number; ring: boolean };

/** Seconds a beam and a flash can be seen. */
const BEAM = 0.13, FLASH = 0.16;
/** Shots fly this much slower than in battle. Ships are several times as large here, and at full speed nobody would see a shot. */
const SLOW = 0.36;
/** More at once is only mud. */
const MOST = 260;
const shade = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export class Volley {
  private shots: Shot[] = [];
  private flashes: Flash[] = [];
  /** Seconds until each weapon of a ship may fire again, how long its last beam still shows, and how large its bubble is. */
  private guns = new Map<string, { wait: number[]; beam: number[]; bend: number[]; bubble: number }>();

  clear() { this.shots = []; this.flashes = []; this.guns.clear(); }

  /** Moves everything on. `firing` says which ships hold their fire button. Gives back the weapons that just fired, for their sounds. */
  step(dt: number, ships: ReadonlyMap<string, Gunner>, firing: ReadonlySet<string>): { ship: string; mount: number }[] {
    const fired: { ship: string; mount: number }[] = [];
    for (const [key, s] of ships) {
      const { mounts } = s.stats, g = this.guns.get(key) ?? { wait: mounts.map(() => 0), beam: mounts.map(() => 0), bend: mounts.map(() => 0), bubble: 0 }, on = firing.has(key), px = s.zoom / TUNING.cell;
      this.guns.set(key, g);
      g.bubble = Math.max(0, Math.min(1, g.bubble + (on ? dt / 0.7 : -dt / 0.5)));
      mounts.forEach((m, i) => {
        g.wait[i] = Math.max(0, g.wait[i] - dt); g.beam[i] = Math.max(0, g.beam[i] - dt);
        const spec = m.spec;
        if (!on || g.wait[i] > 0 || spec.kind === 'field') return;
        const at = this.muzzle(s, m), look = MATERIALS[m.material], wide = (spec.spread * Math.PI) / 180;
        g.wait[i] = 1 / spec.rate; fired.push({ ship: key, mount: i });
        if (spec.kind === 'beam') { g.beam[i] = Math.max(BEAM, 1 / spec.rate + 0.03); g.bend[i] = (Math.random() - 0.5) * wide; }
        else for (let n = spec.kind === 'shell' ? spec.pellets : spec.volley ?? 1; n > 0 && this.shots.length < MOST; n--) {
          const way = at.way + (Math.random() - 0.5) * wide, rocket = spec.kind === 'rocket', top = spec.speed * SLOW * px * (rocket ? 1 : 1 - spec.uneven * Math.random()), quick = !rocket || !Number.isFinite(spec.accel), v = quick ? top : top * 0.2;
          this.shots.push({ x: at.x, y: at.y, vx: Math.sin(way) * v, vy: -Math.cos(way) * v, accel: quick ? 0 : spec.accel * SLOW * px, top, left: spec.range * px, age: 0, size: px * 0.15 * Math.min(1.5, Math.max(0.6, (spec.damage / 4) ** 0.3)), material: m.material, look: rocket ? 'rocket' : spec.cloud ? 'web' : 'shell', burst: rocket ? spec.blast * px * 0.5 : spec.cloud ? spec.cloud.radius * px * 0.6 : 0 });
        }
        if (this.flashes.length < MOST) this.flashes.push({ x: at.x, y: at.y, r: px * 0.55, age: 0, life: FLASH, colour: look.glow, ring: false });
      });
    }
    for (const o of this.shots) {
      const v = Math.hypot(o.vx, o.vy), now = Math.min(o.top, v + o.accel * dt), k = v ? now / v : 1;
      o.vx *= k; o.vy *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.left -= now * dt; o.age += dt;
      if (o.left <= 0 && o.burst) this.flashes.push({ x: o.x, y: o.y, r: o.burst, age: 0, life: o.look === 'web' ? 1.6 : 0.4, colour: MATERIALS[o.material].glow, ring: true });
    }
    this.shots = this.shots.filter((o) => o.left > 0);
    for (const f of this.flashes) f.age += dt;
    this.flashes = this.flashes.filter((f) => f.age < f.life);
    return fired;
  }

  private muzzle(s: Gunner, m: { x: number; y: number; angle: number }) {
    const px = s.zoom / TUNING.cell, c = Math.cos(s.angle), n = Math.sin(s.angle);
    return { x: s.x + (m.x * c - m.y * n) * px, y: s.y + (m.x * n + m.y * c) * px, way: s.angle + m.angle };
  }

  paint(g: CanvasRenderingContext2D, ships: ReadonlyMap<string, Gunner>) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const [key, s] of ships) {
      const guns = this.guns.get(key), px = s.zoom / TUNING.cell;
      if (guns) s.stats.mounts.forEach((m, i) => {
        const at = this.muzzle(s, m), spec = m.spec;
        if (spec.kind === 'field') { if (guns.bubble > 0) this.glow(g, at.x, at.y, spec.radius * px * 0.6 * guns.bubble, SIDES[s.side ?? 0].field, 0.35 * guns.bubble, true); return; }
        if (spec.kind !== 'beam' || guns.beam[i] <= 0) return;
        const way = at.way + guns.bend[i], far = spec.range * px, a = Math.min(1, guns.beam[i] / BEAM), thick = 1 + 2 * (spec.width ?? 0), line: [number, number][] = [[at.x, at.y]], parts = spec.jagged ? 9 : 1;
        for (let k = 1; k <= parts; k++) { const off = spec.jagged && k < parts ? (Math.random() - 0.5) * far * 0.13 : 0; line.push([at.x + (Math.sin(way) * far * k) / parts + Math.cos(way) * off, at.y - (Math.cos(way) * far * k) / parts + Math.sin(way) * off]); }
        const look = MATERIALS[m.material], end = line[line.length - 1];
        for (const [w, colour, strength] of [[9, spec.jagged ? ARC.soft : look.glow, 0.16], [3, look.glow, 0.4], [1.2, spec.jagged ? ARC.core : look.hot, 0.95]] as const) {
          // A beam that meets nothing fades away towards its end.
          const f = g.createLinearGradient(at.x, at.y, end[0], end[1]);
          f.addColorStop(0, shade(colour, strength * a)); f.addColorStop(0.65, shade(colour, strength * a * 0.8)); f.addColorStop(1, shade(colour, 0));
          g.strokeStyle = f; g.lineWidth = Math.max(0.8, w * 0.045 * px * thick); g.beginPath(); line.forEach(([x, y]) => g.lineTo(x, y)); g.stroke();
        }
      });
    }
    for (const o of this.shots) {
      const look = MATERIALS[o.material], v = Math.hypot(o.vx, o.vy) || 1, tail = Math.min(v * o.age, o.look === 'rocket' ? o.size * 14 : o.size * 9), bx = o.x - (o.vx / v) * tail, by = o.y - (o.vy / v) * tail;
      if (o.look === 'web') { this.glow(g, o.x, o.y, o.size * 5, look.glow, 0.7, false); continue; }
      const f = g.createLinearGradient(bx, by, o.x, o.y);
      f.addColorStop(0, shade(look.glow, 0)); f.addColorStop(1, shade(look.glow, 0.75));
      g.strokeStyle = f; g.lineWidth = o.size * 1.8; g.beginPath(); g.moveTo(bx, by); g.lineTo(o.x, o.y); g.stroke();
      this.glow(g, o.x, o.y, o.size * 4, look.glow, 0.55, false);
      g.fillStyle = css(look.hot); g.beginPath(); g.arc(o.x, o.y, o.size * 0.8, 0, Math.PI * 2); g.fill();
    }
    for (const f of this.flashes) { const k = f.age / f.life; this.glow(g, f.x, f.y, f.r * (f.ring ? 0.35 + 0.65 * Math.sqrt(k) : 1), f.colour, (1 - k) * (f.ring ? 0.6 : 0.8), f.ring); }
    g.restore();
  }
  private glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: number, a: number, ring: boolean) {
    if (r <= 0) return;
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    if (ring) { f.addColorStop(0, shade(colour, a * 0.25)); f.addColorStop(0.8, shade(colour, a * 0.4)); f.addColorStop(0.95, shade(colour, a)); } else { f.addColorStop(0, shade(0xffffff, a)); f.addColorStop(0.25, shade(colour, a * 0.7)); }
    f.addColorStop(1, shade(colour, 0));
    g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
}
