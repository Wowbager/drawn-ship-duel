import { clamp, seededRandom } from '../geometry.ts';
import { wantsToFire } from './pilot/fire.ts';
import { press, rangeFor, strafe } from './pilot/moves.ts';
import { plan } from './pilot/plan.ts';
import { barrels, hasFields, share, shotCost, weight, type Mind } from './pilot/senses.ts';
import { station, TACTICS } from './pilot/tactics.ts';
import { pickTarget } from './pilot/target.ts';
import { detour } from './pilot/webs.ts';
import { idle, type BattleState, type Controls, type ShipState, type Skill } from './types.ts';

/**
 * What makes a pilot easier to beat: seconds between thoughts, no planning ahead, an unsteady hand (radians), and the share of the time it holds its fire.
 * Holding fire does most of the work: with the first three alone, easy pilots won just as often as hard ones.
 */
const SKILLS: Record<Skill, { wait: number; plans: boolean; shake: number; rest: number }> = {
  easy: { wait: 0.5, plans: false, shake: 0.35, rest: 0.5 },
  normal: { wait: 0.3, plans: true, shake: 0.1, rest: 0.3 },
  hard: { wait: 0.12, plans: true, shake: 0, rest: 0 },
};

/**
 * Flies one ship for the computer. It thinks ahead (plan.ts), and thinks a few times a second,
 * like a person would. It only sees what the state shows everyone, and has its own seeded randomness.
 */
export class Pilot {
  private wait = 0;
  /** Seconds until it starts or stops holding its fire. */
  private beat = 0;
  private resting = false;
  private last = idle();
  private readonly mind: Mind;
  private readonly skill: (typeof SKILLS)[Skill];
  constructor(state: BattleState, ship: number) {
    const level = state.setup.skill?.[state.ships[ship].team] ?? 'hard';
    this.skill = SKILLS[level];
    // Everyone passes on the same hand, but neighbours in a fleet go round opposite sides, so that they take an enemy between them.
    const place = state.ships.filter((s) => s.team === state.ships[ship].team).indexOf(state.ships[ship]);
    this.mind = { state, me: state.ships[ship], random: seededRandom(Math.imul(state.setup.seed + 1, 0x9e3779b1) + ship * 7919), refilling: false, hold: 0, orbit: place % 2 ? -1 : 1, keep: 0, target: -1, tactic: TACTICS[level] };
    this.mind.keep = 1 + this.mind.random() * 2;
    // Not everyone at once: that would be a hitch in the first moment of a large fight.
    this.wait = this.mind.random() * 0.12;
  }

  think(dt: number): Controls {
    const { state, me } = this.mind;
    if (!me.alive) return idle();
    this.wait -= dt; this.mind.hold -= dt; this.mind.keep -= dt;
    if (this.wait <= 0) {
      this.wait = this.skill.wait + this.mind.random() * 0.08;
      const foes = state.ships.filter((o) => o.alive && o.team !== me.team);
      this.last = foes.length ? this.decide(foes) : idle();
      if (this.skill.shake && this.last.course !== null) this.last.course += (this.mind.random() - 0.5) * 2 * this.skill.shake;
    }
    if (this.skill.rest && (this.beat -= dt) <= 0) {
      this.resting = !this.resting;
      this.beat = (this.resting ? this.skill.rest : 1 - this.skill.rest) * (1.4 + 1.2 * this.mind.random());
    }
    if (this.resting) return { ...this.last, fire: false, broadside: false };
    // A copy, so that nothing done to a ship's controls reaches back into the pilot.
    return { ...this.last };
  }

  private decide(foes: ShipState[]): Controls {
    const mind = this.mind, me = mind.me, st = me.stats, all = barrels(me), foe = pickTarget(mind, foes);
    // Wait for a useful amount of energy, but never for long: a ship with weak reactors would sit out the fight.
    // Too little for the dearest shot counts as empty, or cheap shots would keep the tanks from ever filling up.
    const empty = clamp(Math.max(0, ...all.map(shotCost)) / st.energy, 0.04, 0.3), enough = clamp((6 * Math.max(0, st.recharge)) / st.energy, empty + 0.1, 0.5);
    if (share(me) < empty) mind.refilling = true;
    else if (share(me) > enough) mind.refilling = false;

    // Bubbles only work up close, so whoever has them goes there.
    if (!all.length || hasFields(me)) return { ...detour(mind, press(mind, foe, station(mind, foe, 9))), fire: wantsToFire(mind, foes), broadside: !mind.refilling };
    // Only one side can point at an enemy.
    const power = (side: boolean) => all.reduce((n, m) => n + (m.side === side ? weight(m) * (side ? 0.5 : 1) : 0), 0), sideways = power(true) > power(false) * 0.6;
    const want = rangeFor(mind, foe, all.filter((m) => m.side === sideways)), post = mind.refilling ? null : station(mind, foe, want);
    if (!this.skill.plans && !sideways) return { ...detour(mind, strafe(mind, foe, post)), fire: wantsToFire(mind, foes), broadside: !mind.refilling };
    const flying = plan(mind, foe, foes, want, sideways ? null : strafe(mind, foe, post), post);
    return { ...flying, fire: wantsToFire(mind, foes), broadside: !mind.refilling };
  }
}
