/**
 * What ships do together. A group can't catch an enemy that is faster by flying after it, all in one pack: it only has to turn.
 * So the slow ones spread out into a net around it, go to where it will be, and close in side by side, until it runs into one of them or into the edge.
 * Everyone works out the same net from what can be seen, so nobody has to give orders.
 */
import { clamp, type Vec } from '../../geometry.ts';
import { QUIET_LIMIT, secondsToDraw } from '../goals.ts';
import type { ShipState, Skill } from '../types.ts';
import { distance, type Mind } from './senses.ts';

/** `arc`: the widest angle between two neighbours, seen from the enemy. `lead`: seconds they think ahead of it. `together`: whether the first ones wait for the others. */
export type Tactic = { arc: number; lead: number; together: boolean };
/** Easy pilots only fan out a little. The better they are, the wider the net, and the earlier they cut an enemy off. */
export const TACTICS: Record<Skill, Tactic> = {
  easy: { arc: 0.3, lead: 0, together: false },
  normal: { arc: 0.7, lead: 0.8, together: false },
  hard: { arc: 1.1, lead: 1.5, together: true },
};
/** An enemy at least this much faster than a ship can't be caught by following it. */
const FASTER = 1.1;
/** An enemy that comes closer at more than this share of its top speed is met head-on: spreading out for it only turns guns away. */
const EAGER = 0.3;
const tooFast = (foe: ShipState, s: ShipState) => foe.stats.topSpeed > s.stats.topSpeed * FASTER;

/** How fast a foe comes closer by its own doing. */
const coming = (foe: ShipState, me: ShipState) => ((me.x - foe.x) * foe.vx + (me.y - foe.y) * foe.vy) / (distance(me, foe) || 1);

/** This ship's place in the net around `foe`, `want` away from it, or null when it should fly its own way: alone, quick enough, or already in the fight. */
export function station(mind: Mind, foe: ShipState, want: number): Vec | null {
  const { me, state, tactic } = mind, { w, h } = state.page;
  if (!tooFast(foe, me) || distance(me, foe) < want * 1.15 + 1) return null;
  if (coming(foe, me) > EAGER * foe.stats.topSpeed) return null;
  const net = state.ships.filter((s) => s.alive && s.team === me.team && tooFast(foe, s));
  if (net.length < 2) return null;
  const t = Math.min(tactic.lead, distance(me, foe) / Math.max(1, foe.stats.topSpeed)), edge = foe.stats.radius;
  const at = { x: clamp(foe.x + foe.vx * t, edge, w - edge), y: clamp(foe.y + foe.vy * t, edge, h - edge) };

  // Places go round in the order the ships are in already, so that nobody has to cross another's way. The widest gap between them stays open.
  const round = net.map((s) => ({ s, a: Math.atan2(s.y - at.y, s.x - at.x) })).sort((p, q) => p.a - q.a), n = round.length;
  let first = 0, widest = -1;
  round.forEach((p, i) => { const gap = i ? p.a - round[i - 1].a : p.a - round[n - 1].a + 2 * Math.PI; if (gap > widest) { widest = gap; first = i; } });
  const row = round.map((_, i) => { const p = round[(first + i) % n]; return { s: p.s, a: p.a + (first + i >= n ? 2 * Math.PI : 0) }; });
  const mid = row.reduce((sum, p) => sum + p.a, 0) / n, gap = Math.min(tactic.arc, (2 * Math.PI) / n), a = mid + (row.findIndex((p) => p.s === me) - (n - 1) / 2) * gap;

  // Alone in front, a ship would be picked off before the others arrive. When nothing happens for long, nobody waits.
  const patient = tactic.together && secondsToDraw(state) > QUIET_LIMIT * 0.7, far = row.reduce((sum, p) => sum + distance(p.s, at), 0) / n;
  const r = patient ? Math.max(want, Math.min(far * 0.75, want + 10)) : want, my = Math.min(me.stats.radius, h / 2);
  return { x: clamp(at.x + Math.cos(a) * r, my, w - my), y: clamp(at.y + Math.sin(a) * r, my, h - my) };
}
