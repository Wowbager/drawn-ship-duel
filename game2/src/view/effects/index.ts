/** All effects of the battle, in drawing order. A new family of weapons is a file here and a line below; a new weapon of an existing family needs only its entry in looks.ts, and often not even that. */
import type { Container } from 'pixi.js';
import type { BattleEvent } from '../../core/battle/types.ts';
import { Acid } from './acid.ts';
import { Beams } from './beams.ts';
import { Crashes } from './crashes.ts';
import { Ranges } from './ranges.ts';
import { Rockets } from './rockets.ts';
import { Shots } from './shots.ts';
import type { Effect, Stage } from './stage.ts';
import { Torpedoes } from './torpedoes.ts';
import { Webs } from './webs.ts';
import { Wrecks } from './wrecks.ts';

export class Effects {
  private acid = new Acid();
  private ranges = new Ranges();
  private all: Effect[] = [this.acid, this.ranges, new Webs(), new Rockets(), new Torpedoes(), new Shots(), new Beams(), new Crashes(), new Wrecks()];
  /** Shaded areas that go beneath the ships, and the veil that goes on top. */
  readonly below: Container[] = [this.acid.under, this.ranges.layer];
  readonly above: Container[] = [this.acid.over];

  on(e: BattleEvent, stage: Stage) { for (const f of this.all) f.on?.(e, stage); }
  step(stage: Stage) { for (const f of this.all) f.step?.(stage); }
  draw(stage: Stage, dt: number) { for (const f of this.all) f.draw(stage, dt); }
  /** See `Effect.warm`. */
  warm() { const away = this.all.map((f) => f.warm?.()); return () => { for (const f of away) f?.(); }; }
  clear() { for (const f of this.all) f.clear(); }
  destroy() { for (const f of this.all) { f.clear(); f.destroy?.(); } }
}
