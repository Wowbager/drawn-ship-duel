/** The fight itself. It only keeps the order of things; how anything works is in the files beside it. */
import { seededRandom } from '../geometry.ts';
import { TUNING } from '../tuning.ts';
import { Collisions } from './collisions.ts';
import { fly, stayOnPage } from './flight.ts';
import { referee, type Result } from './goals.ts';
import { Ship } from './ship.ts';
import type { BattleEvent, BattleSetup, BattleState, RocketState, TeamId } from './types.ts';
import { BEHAVIOURS, useWeapon } from './weapons/index.ts';
import { smother, type Cloud } from './weapons/clouds.ts';
import { meet } from './weapons/projectiles.ts';
import type { Shell } from './weapons/shell.ts';

export class World implements BattleState {
  readonly setup: BattleSetup; readonly page: { w: number; h: number };
  time = 0;
  ships: Ship[]; rockets: RocketState[] = []; shells: Shell[] = []; clouds: Cloud[] = [];
  events: BattleEvent[] = [];
  winner: Result;

  readonly random: () => number;
  private ids = 0;
  private readonly collisions = new Collisions();
  private readonly referee: ReturnType<typeof referee>;

  constructor(setup: BattleSetup) {
    this.setup = setup;
    this.random = seededRandom(setup.seed);
    let index = 0;
    this.ships = setup.teams.flatMap((side, team) => side.map((e) => new Ship(e, team as TeamId, index++)));
    // A duel between ordinary ships fits on the small page.
    const small = this.ships.length <= 2 && this.ships.every((s) => s.stats.radius <= 4);
    this.page = { ...(setup.page ?? (small ? TUNING.page : TUNING.bigPage)) };
    this.lineUp();
    this.referee = referee(this, setup.goal);
    this.winner = this.referee.check();
  }
  /** When the fight last made progress, see goals.ts. */
  get quietSince() { return this.referee.quietSince; }
  newId() { return ++this.ids; }

  /** Teams face each other, up to three abreast, later ones in rows behind. */
  private lineUp() {
    const { w, h } = this.page;
    for (const team of [0, 1] as const) {
      const side = this.ships.filter((s) => s.team === team), dir = team ? 1 : -1;
      side.forEach((s, i) => {
        const row = Math.floor(i / 3), abreast = Math.min(3, side.length - row * 3);
        s.x = w / 2 + dir * (Math.max(22, w * 0.22) + row * 14);
        s.y = h / 2 + ((i % 3) - (abreast - 1) / 2) * 18 + (this.random() - 0.5) * (side.length > 1 ? 8 : 20);
        s.heading = (-dir * Math.PI) / 2;
        stayOnPage(s, this.page);
      });
    }
  }

  step(dt: number) {
    this.events = [];
    this.time += dt;
    for (const s of this.ships) if (s.alive) {
      fly(s, dt);
      for (let i = 0; i < s.stats.mounts.length; i++) useWeapon(this, s, i, dt);
      s.recharge(dt);
    }
    meet(this, dt);
    for (const b of Object.values(BEHAVIOURS)) b.step?.(this, dt);
    smother(this, dt);
    this.collisions.step(this);
    for (const s of this.ships) stayOnPage(s, this.page);
    // The first result stands, whatever is still in the air.
    this.winner ??= this.referee.check();
  }
}

export const createBattle = (setup: BattleSetup): BattleState => new World(setup);
