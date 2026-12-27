/** Decides what part of the battlefield is on screen. Calm: it glides, and zooms in more slowly than out. */
import type { ShipState } from '../../core/battle/types.ts';
import { clamp } from '../../core/geometry.ts';

export type Insets = { left: number; right: number; top: number; bottom: number };
type Seen = Pick<ShipState, 'x' | 'y' | 'vx' | 'vy' | 'alive' | 'team'> & { stats: { radius: number } };

/** World units kept free around each ship. */
const ROOM = 4.5;
const CLOSEST = 30;
/** Seconds a destroyed ship stays in view, so that its end can be seen. */
const LINGER = 2.2;
/** How far the view may look past the edge of the battlefield. */
const BEYOND = 5;

export class Camera {
  x = 0; y = 0; zoom = 14;
  /** Size of the battlefield. */
  page = { w: Infinity, h: Infinity };
  /** Where the camera's place lies on screen, in CSS pixels. */
  midX = 0; midY = 0;
  /** Seconds since each ship was destroyed. */
  private gone: number[] = [];

  /** The place and zoom to go to. `width` and `height` are the free part of the screen. */
  goal(ships: readonly Seen[], pilot: number | null, width: number, height: number): { x: number; y: number; zoom: number } {
    const me = pilot === null ? undefined : ships[pilot], flying = me?.alive ? me : undefined, alive = ships.filter((s, i) => s.alive || this.gone[i] < LINGER), all = alive.length ? alive : [...ships];
    // Never so far out that ships become specks. A phone stays closer, since everything on it is smaller, and arrows point to whoever is out of view.
    const small = Math.min(width, height), least = !flying ? 0 : small < 480 ? clamp(small / 34, 7.5, 11.5) : 9;
    const fit = (list: readonly Seen[]) => {
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const s of list) { const e = s.stats.radius + ROOM; l = Math.min(l, s.x - e); r = Math.max(r, s.x + e); t = Math.min(t, s.y - e); b = Math.max(b, s.y + e); }
      return { x: (l + r) / 2, y: (t + b) / 2, zoom: Math.min(CLOSEST, width / (r - l), height / (b - t)) };
    };
    // Empty space outside the battlefield is wasted room.
    const inside = (v: number, half: number, size: number) => (size + 2 * BEYOND > 2 * half ? clamp(v, half - BEYOND, size + BEYOND - half) : v);
    if (!flying) { const v = fit(all); return { ...v, x: inside(v.x, width / v.zoom / 2, this.page.w), y: inside(v.y, height / v.zoom / 2, this.page.h) }; }
    // A pilot sees as many ships as fit, nearest first, and always at least the nearest enemy's side of things.
    const far = (s: Seen) => Math.hypot(s.x - flying.x, s.y - flying.y) - (s.team !== flying.team ? 12 : 0), others = all.filter((s) => s !== flying).sort((p, q) => far(p) - far(q)), seen = [flying];
    let view = fit(seen);
    for (const s of others) { const v = fit([...seen, s]); if (v.zoom < least && seen.length > 1) break; seen.push(s); view = v; }
    const zoom = Math.max(view.zoom, least), hold = (mine: number, to: number, size: number, field: number) => { const half = size / zoom / 2, reach = Math.max(0, half - flying.stats.radius - 4); return mine + clamp(inside(to, half, field) - mine, -reach, reach); };
    return { x: hold(flying.x, view.x, width, this.page.w), y: hold(flying.y, view.y, height, this.page.h), zoom };
  }

  update(ships: readonly Seen[], pilot: number | null, screen: { width: number; height: number }, i: Insets, dt: number, jump = false) {
    if (jump) this.gone = ships.map((s) => (s.alive ? 0 : LINGER));
    ships.forEach((s, i) => { this.gone[i] = s.alive ? 0 : (this.gone[i] ?? LINGER) + dt; });
    const width = Math.max(60, screen.width - i.left - i.right), height = Math.max(60, screen.height - i.top - i.bottom), to = this.goal(ships, pilot, width, height);
    this.midX = i.left + width / 2; this.midY = i.top + height / 2;
    const ease = (speed: number) => (jump ? 1 : 1 - Math.exp(-speed * dt));
    this.x += (to.x - this.x) * ease(3.2); this.y += (to.y - this.y) * ease(3.2);
    this.zoom *= (to.zoom / this.zoom) ** ease(to.zoom < this.zoom ? 3 : 1.3);
    // Whatever the easing does, a pilot's own ship stays on screen.
    const me = pilot === null ? undefined : ships[pilot];
    if (me?.alive) {
      const rx = Math.max(0, width / this.zoom / 2 - me.stats.radius), ry = Math.max(0, height / this.zoom / 2 - me.stats.radius);
      this.x = clamp(this.x, me.x - rx, me.x + rx); this.y = clamp(this.y, me.y - ry, me.y + ry);
    }
  }
  toScreen(x: number, y: number) { return { x: this.midX + (x - this.x) * this.zoom, y: this.midY + (y - this.y) * this.zoom }; }
}
