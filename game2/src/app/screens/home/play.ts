/** The ships of the start menu can be played with: press one and it fires its real weapons, for as long as it is held. One without weapons shows what its engines can do. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { shipStats } from '../../../core/ship/stats.ts';
import { fireSound } from '../../../sound/index.ts';
import { Volley, type Gunner } from '../../../view/hull/volley.ts';
import type { Part } from '../../flight.ts';
import { extent } from '../../pieces.ts';
import { isCalm } from '../../ui.ts';

/** A short press still fires this many seconds. */
const LEAST = 0.45;
/** How far a kick or a dash moves a ship, in squares of its drawing, and how fast it comes back. */
const KICK = 0.35, DASH = 5, BACK = 5;

const modsOf = (p: Part): Mods | undefined => p.coat?.mods;
const armed = (d: ShipDesign, mods?: Mods) => shipStats(d, mods).mounts.length > 0;

export class Play {
  private volley = new Volley();
  private parts: Part[] = [];
  /** How far each ship is off its place along its nose, in squares, and where that is heading. */
  private off = new Map<string, { now: number; to: number }>();
  private until = new Map<string, number>();
  private held: string | null = null; private over: string | null = null;
  private t = 0;
  private el: HTMLElement; private deck: () => HTMLElement; private stop = new AbortController();

  constructor(el: HTMLElement, deck: () => HTMLElement) {
    this.el = el; this.deck = deck;
    const o = { signal: this.stop.signal };
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) this.press(this.at(e)); }, o);
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.look(this.at(e)); }, o);
    el.addEventListener('pointerleave', () => this.look(null), o);
    for (const t of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(t, () => { this.held = null; }, o);
    // Holding a finger on a ship is firing, not asking for a menu.
    el.addEventListener('contextmenu', (e) => { if (this.at(e)) e.preventDefault(); }, o);
  }
  end() { this.stop.abort(); }
  /** Other ships are on show now. */
  clear() { this.volley.clear(); this.off.clear(); this.until.clear(); this.held = null; this.look(null); }

  /** The ship under the pointer, unless something to press or read lies over it. */
  private at(e: MouseEvent): Part | null {
    if (e.target instanceof Element && e.target.closest('button, a, input, .note, .can-copy, dialog')) return null;
    const b = this.deck().getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    return this.parts.findLast((p) => {
      const c = Math.cos(p.angle), s = Math.sin(p.angle), dx = x - p.x, dy = y - p.y, size = extent(p.design), room = 14;
      return Math.abs(dx * c + dy * s) < (size.w * p.zoom) / 2 + room && Math.abs(dy * c - dx * s) < (size.h * p.zoom) / 2 + room;
    }) ?? null;
  }
  private look(p: Part | null) { this.over = p?.key ?? null; this.el.style.cursor = p ? 'pointer' : ''; }
  private press(p: Part | null) {
    if (!p) return;
    this.held = p.key; this.until.set(p.key, this.t + LEAST);
    // Nothing moves for players who want it so, but the weapons can still be heard.
    if (isCalm()) for (const m of shipStats(p.design, modsOf(p)).mounts) fireSound(m.spec);
  }

  /** Puts the ships where a kick, a dash or the pointer over them has them. */
  move(parts: Part[], t: number): Part[] {
    const dt = Math.min(0.1, Math.max(0, t - this.t)); this.t = t;
    this.parts = parts.map((p) => {
      const o = this.off.get(p.key) ?? { now: 0, to: 0 }, busy = this.busy(p.key), free = !armed(p.design, modsOf(p));
      this.off.set(p.key, o);
      o.to = busy && free ? DASH : o.to * Math.exp(-BACK * dt); o.now += (o.to - o.now) * (1 - Math.exp(-(busy && free ? 4 : 14) * dt));
      const far = o.now * p.zoom;
      return { ...p, x: p.x + Math.sin(p.angle) * far, y: p.y - Math.cos(p.angle) * far, push: busy || this.over === p.key ? 1 : p.push };
    });
    return this.parts;
  }
  private busy(key: string) { return this.held === key || (this.until.get(key) ?? 0) > this.t; }

  /** Draws what they fire, over the ships. */
  draw(g: CanvasRenderingContext2D, dt: number) {
    const ships = new Map<string, Gunner>(), firing = new Set<string>();
    for (const p of this.parts) {
      const stats = shipStats(p.design, modsOf(p)), e = extent(p.design), c = Math.cos(p.angle), s = Math.sin(p.angle), dx = (stats.centre.x - e.x) * p.zoom, dy = (stats.centre.y - e.y) * p.zoom;
      ships.set(p.key, { stats, x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c, angle: p.angle, zoom: p.zoom });
      if (this.busy(p.key)) firing.add(p.key);
    }
    for (const f of this.volley.step(dt, ships, firing)) {
      const spec = ships.get(f.ship)!.stats.mounts[f.mount].spec, o = this.off.get(f.ship)!;
      fireSound(spec);
      // Whatever throws something heavy throws the ship back a little.
      if (spec.kind !== 'beam') o.to = Math.max(-1.2, o.to - KICK);
    }
    this.volley.paint(g, ships);
  }
}
