/** The first flight, one small thing at a time. Watches what the player does and says what to try next. */
import type { BattleState, ShipState } from '../../../core/battle/types.ts';

export const LESSONS = ['turn', 'push', 'fire', 'empty', 'refill', 'fight'] as const;
export type LessonId = (typeof LESSONS)[number];

const WORDS: Record<Exclude<LessonId, 'fight'>, [keys: string, touch: string]> = {
  turn: ['This is your ship. Turn it with the left and right arrow keys.', 'This is your ship. Drag your thumb up or down, and it turns that way.'],
  push: ['Good. Now hold the up arrow to push.', 'Good. Now drag further to push.'],
  fire: ['You keep gliding, like on ice. Now hold space to fire.', 'You keep gliding, like on ice. Now hold Fire to shoot.'],
  empty: ['Firing uses energy, the lowest bar on the left. Keep going until it is empty.', 'Firing uses energy, the lowest bar on the left. Keep going until it is empty.'],
  refill: ['Empty. Let go of space, and wait for it to fill up again.', 'Empty. Let go of Fire, and wait for it to fill up again.'],
};
/** Seconds. */
const READ = 2.5;
const share = (s: ShipState) => s.energy / s.stats.energy;

export class Lesson {
  at: LessonId;
  private turned = 0; private flown = 0; private shots = 0; private since = 0; private began = 0;
  private heading: number | null = null; private hint = ''; private hintUntil = 0; private armour = Infinity;

  constructor(at: LessonId = 'turn') { this.at = at; }
  /** The other ship waits until the last lesson. */
  get waiting() { return this.at !== 'fight'; }

  /** Call after every step. Gives the words to show. */
  follow(state: BattleState, me: ShipState, touch: boolean): string {
    const foe = state.ships.find((s) => s.team !== me.team && s.alive), t = state.time;
    if (this.heading !== null) { const d = me.heading - this.heading; this.turned += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }
    this.heading = me.heading;
    const dt = this.since ? t - this.since : 0;
    this.since = t;
    if (me.controls.thrust > 0) this.flown += Math.hypot(me.vx, me.vy) * dt;
    this.shots += state.events.filter((e) => e.kind === 'fired' && e.ship === me.index).length;
    // Every sentence stays long enough to be read, however quick the player is.
    if (t - this.began < READ) { /* wait */ } else if (this.at === 'turn' && this.turned > 0.5) this.next();
    else if (this.at === 'push' && this.flown > 7) this.next();
    else if (this.at === 'fire' && this.shots >= 4) this.next();
    else if (this.at === 'empty' && share(me) < 0.12) this.next();
    else if (this.at === 'refill' && share(me) > 0.5) this.next();
    return this.at === 'fight' ? this.coach(me, foe, t) : WORDS[this.at][Number(touch)];
  }
  private next() { this.began = this.since; this.at = LESSONS[LESSONS.indexOf(this.at) + 1]; }

  /** Hints stay for a few seconds, so that they can be read. */
  private coach(me: ShipState, foe: ShipState | undefined, t: number): string {
    const hurt = me.armour < this.armour - 0.5;
    this.armour = Math.min(this.armour, me.armour);
    if (t < this.hintUntil && !(hurt && !this.hint.startsWith('That'))) return this.hint;
    // Read from the ships themselves, so that the hints stay true when a ship is redrawn.
    const far = foe ? Math.hypot(foe.x - me.x, foe.y - me.y) : 0, reach = Math.max(0, ...me.stats.mounts.map((m) => (m.spec.kind === 'field' ? 0 : m.spec.range)));
    const fields = !!foe?.stats.mounts.some((m) => m.spec.kind === 'field');
    const say = !foe ? 'Got it.'
      : !this.hint ? 'Someone is coming. Aim your nose at the other ship and fire.'
      : hurt ? (fields ? 'That hurts. Its bubble only reaches a little way, so back off.' : 'That hurts. Keep moving, and don’t fly straight at it.')
      : share(me) < 0.12 ? 'Out of energy. Fly away until the energy bar has filled up.'
      : reach && far > reach * 1.2 ? 'Get closer. Your shots don’t reach that far.'
      : fields && foe.bubble.some((b) => b > 0.2) ? 'Its bubble hurts up close. Shoot from outside it.'
      : 'Aim your nose at the other ship and fire.';
    if (say !== this.hint) { this.hint = say; this.hintUntil = t + 3.5; }
    return this.hint;
  }
}
