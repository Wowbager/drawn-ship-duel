/** The player's ship on the map: which one it is, where it is, and how it comes and goes. */
import { SECTORS, type Mission, type SectorId } from '../../core/campaign/progress.ts';
import { clamp, type Vec } from '../../core/geometry.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import type { Mods } from '../../core/ship/modifiers.ts';
import { shipStats } from '../../core/ship/stats.ts';
import type { Part } from '../flight.ts';
import { extent } from '../pieces.ts';
import { pace, Voyage } from './voyage.ts';

type Ship = { design: ShipDesign; mods: Mods };
type Flier = { key: string; ship: Ship; voyage: Voyage; /** Not placed yet: how it will turn up. */ start: Start | null; /** The fight it is on its way to. */ goal: string };
/** From the side of the map, from a fight it was at before, or already there. */
type Start = { from: 'side'; back: boolean } | { from: 'mission'; id: string } | { from: 'here' };
/** What the map looks like at this moment. `mark` finds a fight on it. */
export type View = { w: number; h: number; t: number; calm: boolean; mark: (id: string) => Vec | null; /** The way through a sector runs down the page. */ upright: boolean; /** Where the way ends and the window about the fight begins, which would hide the ship: x, or y when upright. */ end: number; shown: (key: string) => boolean };

/** Where it was last, so that it flies on from there when the map is opened again. */
let last: { id: string; sector: SectorId } | null = null;
const place = (s: SectorId) => Object.keys(SECTORS).indexOf(s);

export class Scout {
  private now: Flier | null = null;
  private leaving: Flier[] = [];
  private count = 0; private t = 0;
  private at: Mission | null = null;
  private size = '';

  /** Sends the ship to a fight. Another ship than before comes from outside while the old one leaves. */
  send(ship: Ship | null, m: Mission) {
    const was = this.at, opened = !was, same = this.now && ship && this.now.ship.design === ship.design && JSON.stringify(this.now.ship.mods) === JSON.stringify(ship.mods);
    this.at = m;
    const before = was ?? last;
    last = { id: m.id, sector: m.sector };
    const elsewhere = !!before && before.sector !== m.sector, back = elsewhere && place(before.sector) > place(m.sector);
    if (elsewhere) this.leaving = [];
    if (!ship) { this.now = null; return; }
    if (same && !elsewhere) return;
    if (this.now && !this.now.start && !elsewhere) this.leaving = [this.now];
    const start: Start = !opened || !before || elsewhere ? { from: 'side', back } : before.id === m.id ? { from: 'here' } : { from: 'mission', id: before.id };
    this.now = { key: `scout ${++this.count}`, ship, voyage: new Voyage(), start, goal: m.id };
  }

  /** Where everybody is now. Call it once per picture. */
  parts(v: View): Part[] {
    const dt = clamp(v.t - this.t, 0, 0.1), r = Math.min(66, v.w * 0.12), span = Math.max(v.w, v.h), size = `${v.w} ${v.h}`, resized = size !== this.size;
    this.t = v.t; this.size = size;
    const f = this.now, c = this.at && v.mark(this.at.id);
    if (!f || !c) return [];
    const speed = (s: Ship) => pace(shipStats(s.design, s.mods).topSpeed, span), cruise = speed(f.ship);
    if (v.calm) { f.start = null; this.leaving = []; f.goal = this.at!.id; f.voyage.settle(c, r, v.t); return [part(f, v, 0.9)]; }
    if (f.start) this.begin(f, f.start, c, r, cruise, v);
    // Trails and ways from another window size lead nowhere.
    else if (resized) f.voyage.settle(c, r);
    else if (f.goal !== this.at!.id) f.voyage.flyTo(c, r);
    f.goal = this.at!.id;
    // A picture takes a moment to paint, and nobody should miss the start.
    if (v.shown(f.key)) f.voyage.step(dt, c, r, cruise);
    this.leaving = this.leaving.filter((o) => { if (!o.voyage.flying) o.voyage.leaveBy(v.upright ? { x: o.voyage.x, y: -90 } : { x: -90, y: o.voyage.y }); o.voyage.step(dt, c, r, speed(o.ship)); return o.voyage.flying; });
    return [...this.leaving.map((o) => part(o, v, 1)), part(f, v, f.voyage.flying ? 1 : 0.9)];
  }
  private begin(f: Flier, s: Start, c: Vec, r: number, cruise: number, v: View) {
    f.start = null;
    const old = s.from === 'mission' ? v.mark(s.id) : null;
    if (s.from === 'here') f.voyage.settle(c, r);
    else if (old) { f.voyage.settle(old, r); f.voyage.flyTo(c, r); }
    else {
      // Later sectors lie further along the way, so it comes in where the last one ended.
      const back = s.from === 'side' && s.back, out = 80;
      f.voyage.place(v.upright ? { x: v.w / 2, y: back ? v.end + out : -out } : { x: back ? v.end + out : -out, y: v.h / 2 }, c, cruise);
      f.voyage.flyTo(c, r);
    }
  }
}
function part(f: Flier, v: View, push: number): Part {
  const e = extent(f.ship.design);
  return { key: f.key, design: f.ship.design, coat: { mods: f.ship.mods }, x: f.voyage.x, y: f.voyage.y, angle: f.voyage.angle, zoom: Math.min(6, (v.w < 760 ? 32 : 44) / Math.max(e.w, e.h)), push };
}
