/**
 * Thinking ahead: tries out moves for the next second and a half and takes the one that deals the most damage for what it costs.
 * That is how fast ships get behind slow ones, stay at a distance where they are hard to hit, and how side guns stay on their target.
 * A pilot guesses that enemies keep their speed and turn to face it; it knows what everyone can see, and no more.
 */
import { angleDiff, clamp, type Vec } from '../../geometry.ts';
import type { ShipStats } from '../../ship/stats.ts';
import { QUIET_LIMIT, secondsToDraw } from '../goals.ts';
import { idle, type Controls, type ShipState } from '../types.ts';
import { carried } from '../weapons/barrel.ts';
import { damagePerSecond } from '../../ship/weapons.ts';
import { dodge, keepClear, offEdges } from './danger.ts';
import { crowding, tracks } from './friends.ts';
import { body, fly, type Body } from './glide.ts';
import { barrels, bubbleReach, facing, headingOf, isRocket, look, reachOf, share, usefulReach, type Mind } from './senses.ts';
import { blastOf, depth, stopsRockets, websAgainst, type Web } from './webs.ts';

export const PLAN = {
  /** Seconds between looks at an imagined move, how many of those, and how many a burn lasts before the ship turns to aim. */
  step: 0.12, steps: 12, burns: [2, 6],
  /** The nose of a circling ship lags behind; it aims this many seconds ahead of the enemy's direction. */
  lead: 0.3,
  /** Directions tried, and how many in a crowd, where there are many pilots and little time. */
  ways: 12, crowd: 8,
  /** How much a pilot minds being hit, compared with hitting. Below 1 is bold. */
  care: 0.8,
  /** Worth of coming closer to the range it wants, per unit, and of doing what dodging and keeping clear ask for. */
  near: 0.02, clear: 0.9,
  /** How much better a move must look than the usual way of flying, and how much of that is left against an enemy half as fast. */
  trust: 0.2, slow: 0.5,
  /** Side guns fight at this many times the range that would be usual, but within this share of their own reach. */
  side: 1.3, within: 0.7,
  /** How bad it is to touch a web for the whole time, and to be in the middle of it on top. A web hurts little but holds a ship in place, long after the look ahead ends. */
  web: 1.6, deep: 2,
  /** How bad it is to be on top of a friend for the whole time. */
  friends: 3,
};

/** Weapons that point the same way and work alike, together. */
type Battery = { angle: number; swing: number; range: number; speed: number; keeps: number; damage: number; spread: number; blast: number; homing: boolean; omni: boolean; /** How far the explosion of a rocket reaches, 0 for energy ones and other weapons, which webs don't stop. */ rocket: number };
const known = new WeakMap<ShipStats, Battery[]>();
function batteries(st: ShipStats): Battery[] {
  let all = known.get(st);
  if (all) return all;
  const by = new Map<string, Battery>();
  for (const m of st.mounts) {
    const key = `${m.part} ${Math.round(m.angle * 2)}`, had = by.get(key), damage = damagePerSecond(m.spec);
    if (had) { had.damage += damage; continue; }
    const s = m.spec, omni = s.kind === 'field';
    by.set(key, {
      angle: m.angle, swing: m.swing, damage, omni, range: s.kind === 'field' ? s.radius : reachOf(m as Parameters<typeof reachOf>[0]), speed: s.kind === 'field' || s.kind === 'beam' ? 0 : s.speed,
      keeps: s.kind === 'field' ? 1 : carried(s), spread: s.kind === 'field' ? 0 : (s.spread * Math.PI) / 180, blast: s.kind === 'rocket' ? s.blast * 0.6 : s.kind === 'shell' && s.cloud ? s.cloud.radius : 0, homing: isRocket(m) && !!m.spec.turn, rocket: s.kind === 'rocket' && s.body === 'physical' ? blastOf(s) : 0,
    });
  }
  known.set(st, all = [...by.values()]);
  return all;
}

/** Damage per second that `b` can expect to land from `me` on `foe`. */
function lands(b: Battery, me: Body, foe: Body, foeStats: ShipStats, webs: Web[]): number {
  let dx = foe.x - me.x, dy = foe.y - me.y;
  const far = Math.hypot(dx, dy), size = foeStats.radius * 0.7;
  if (b.omni) return far < b.range + foeStats.radius ? b.damage : 0;
  if (far > b.range + size) return 0;
  if (b.rocket && webs.length && stopsRockets(webs, me, foe, foeStats.radius, b.rocket)) return 0;
  const t = b.speed ? Math.min(1.5, far / b.speed) : 0;
  dx += (foe.vx - me.vx * b.keeps) * t; dy += (foe.vy - me.vy * b.keeps) * t;
  const off = Math.abs(angleDiff(me.heading + b.angle, Math.atan2(dx, -dy))), wide = Math.atan2(size, far), aimed = b.homing ? 0.7 : b.swing + wide * 0.6;
  if (off > aimed + 0.12) return 0;
  // A shot takes time to arrive, and a nimble ship is somewhere else by then.
  const slip = b.homing ? 0.15 * t : (0.5 * foeStats.accel * t * t) / (size + b.blast + 0.3), fan = b.homing || !b.spread ? 1 : Math.min(1, (2 * Math.atan2(size + b.blast, far)) / b.spread);
  return b.damage * fan / (1 + slip) * (off > aimed ? 0.4 : 1);
}
/** The heading that brings a battery to bear. */
function bring(b: Battery | null, me: Body, foe: Body): number {
  let dx = foe.x - me.x, dy = foe.y - me.y;
  // How fast the enemy's direction changes.
  const round = ((foe.vy - me.vy) * dx - (foe.vx - me.vx) * dy) / Math.max(4, dx * dx + dy * dy), ahead = clamp(round * PLAN.lead, -0.5, 0.5);
  if (!b) return headingOf(dx, dy) + ahead;
  const t = b.speed ? Math.min(1.5, Math.hypot(dx, dy) / b.speed) : 0;
  dx += (foe.vx - me.vx * b.keeps) * t; dy += (foe.vy - me.vy * b.keeps) * t;
  return headingOf(dx, dy) - b.angle + ahead;
}

/** An enemy with empty tanks can hardly shoot for a while. */
const tired = (o: ShipState) => 0.2 + 0.8 * clamp(share(o) / 0.25, 0, 1);

/** Burn in a direction, then aim. Without a burn it aims at once, with or without the engines on. */
type Move = { way: number | null; burn: number; thrust: number; gun: Battery | null };

/** `usual` is what the pilot would do without thinking ahead, `post` where the group wants it while the enemy is out of range. */
export function plan(mind: Mind, foe: ShipState, foes: ShipState[], want: number, usual: Controls | null, post: Vec | null = null): Controls {
  const { me, refilling, state } = mind, P = PLAN, st = me.stats, mine = batteries(st);
  // The longer nothing happens, the bolder everyone gets. Otherwise two careful sides circle out of reach until it is a draw.
  const bold = clamp((QUIET_LIMIT - secondsToDraw(state) - 4) / 16, 0, 1);
  // Side guns: wherever they fight, it has to be well within their reach, or the ship would circle out there for good.
  if (!usual) want = Math.max(Math.min(want * (P.side + (0.6 - P.side) * bold), usefulReach(barrels(me).filter((m) => m.side)) * P.within + foe.stats.radius * 0.7), st.radius + foe.stats.radius + 2);
  // The strongest battery to each side; more than three aren't worth aiming.
  const strongest = [...mine].filter((b) => !b.omni).sort((a, b) => b.damage - a.damage), guns: (Battery | null)[] = [];
  for (const b of strongest) if (guns.length < 3 && !guns.some((g) => g && Math.abs(angleDiff(g.angle, b.angle)) < 0.5)) guns.push(b);
  if (!guns.length) guns.push(null);
  const crowd = foes.length > 3, ways = crowd ? P.crowd : P.ways;
  const threats = foes.length > 2 ? [...foes].sort((a, b) => look(me, a).dist - look(me, b).dist).slice(0, 2) : foes, others = threats.includes(foe) ? threats : [foe, ...threats];

  // Where everyone else is going to be, once for all moves.
  const paths = others.map((o) => { const at = body(o), out: Body[] = []; for (let i = 0; i < P.steps; i++) { fly(at, o.stats, bring(batteries(o.stats)[0] ?? null, at, me), 0, P.step); out.push({ ...at }); } return out; });
  const main = others.indexOf(foe), life = me.armour + me.shield, theirs = foe.armour + foe.shield;
  const loaded = refilling ? 0.12 : 1, danger = others.map((o) => tired(o) * P.care * (1 - 0.85 * bold) / life);
  const friends = tracks(mind, P.steps, P.step), webs = websAgainst(state, me.team), ours = websAgainst(state, foe.team), mass = Math.sqrt(st.mass), held = 1 - 0.7 * bold;
  const duck = dodge(mind), clear = keepClear(mind, bubbleReach(me, foe) > 0 && want < bubbleReach(me, foe), refilling), edge = offEdges(mind), top = Math.max(0.1, st.topSpeed);
  // Against someone much slower the ship decides where and when they meet, so its own ideas count for more.
  const lead = clamp((st.topSpeed / Math.max(0.1, foe.stats.topSpeed) - 1.2) / 0.8, 0, 1), trust = P.trust * (1 - lead * (1 - P.slow));
  const shy = 1 - 0.7 * bold, wish: Vec = { x: duck.x + clear.x * shy + edge.x, y: duck.y + clear.y * shy + edge.y }, toFoe = headingOf(foe.x - me.x, foe.y - me.y);
  // Everything is measured against the most that could happen, so that one set of numbers fits all ships.
  const scale = 1 / Math.max(1e-6, mine.reduce((n, b) => n + b.damage, 0) / theirs + others.reduce((n, o) => n + batteries(o.stats).reduce((k, b) => k + b.damage, 0), 0) / life);

  let best = -Infinity, chosen: Move = { way: null, burn: 0, thrust: 1, gun: guns[0] };
  const normal: Move | null = usual && usual.course !== null ? { way: usual.course, burn: P.steps, thrust: usual.thrust, gun: null } : null;
  const consider = (m: Move, bonus = 0) => {
    const s = body(me);
    let score = bonus;
    for (let i = 0; i < P.steps; i++) {
      const burning = m.way !== null && i < m.burn;
      fly(s, st, burning ? m.way! : bring(m.gun, s, paths[main][i]), burning && m !== normal ? 1 : m.thrust, P.step);
      let stuck = 0;
      for (const w of webs) {
        const d = depth(w, s, st.radius, (i + 1) * P.step);
        if (!d) continue;
        const keep = 1 - Math.min(1, (w.slow * P.step) / mass);
        s.vx *= keep; s.vy *= keep; stuck += P.web + P.deep * d;
      }
      score -= stuck * held * (1 - (0.5 * i) / P.steps) / 2;
      if (friends.length) score -= crowding(friends, s, i) * P.friends * (1 - (0.5 * i) / P.steps) / 2;
      if (i % 2 === 0) continue;
      const weigh = 1 - (0.5 * i) / P.steps;
      let give = 0, take = 0;
      for (const b of mine) give += lands(b, s, paths[main][i], foe.stats, webs);
      others.forEach((o, k) => { for (const b of batteries(o.stats)) take += lands(b, paths[k][i], s, st, ours) * danger[k]; });
      score += weigh * (give * loaded / theirs - take) * scale;
    }
    score = bonus + (score - bonus) / (P.steps / 2);
    const end = paths[main][P.steps - 1], far = Math.hypot(end.x - s.x, end.y - s.y);
    score -= (post ? Math.hypot(post.x - s.x, post.y - s.y) : Math.abs(far - want)) * P.near * (1 + 3 * bold);
    score += ((s.vx - me.vx) * wish.x + (s.vy - me.vy) * wish.y) / (top * top) * P.clear;
    if (score > best) { best = score; chosen = m; }
  };
  // Getting closer from a fast, wide circle takes a long burn; short ones only bend it.
  const burns = look(me, foe).dist > want + 3 ? [P.burns[1], P.steps] : P.burns;
  if (normal) consider(normal, trust);
  for (const gun of guns) { for (const thrust of [0, 0.5, 1]) consider({ way: null, burn: 0, thrust, gun }); }
  for (let i = 0; i < ways; i++) for (const gun of guns.slice(0, 2)) for (const burn of burns) consider({ way: toFoe + (i * 2 * Math.PI) / ways, burn, thrust: 0, gun });

  if (usual && chosen === normal) return usual;
  const course = chosen.way ?? bring(chosen.gun, me, foe);
  return { ...idle(), course, thrust: facing(me, course, 0.8) ? (chosen.way !== null ? 1 : chosen.thrust) : 0 };
}
