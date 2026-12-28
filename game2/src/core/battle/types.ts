/**
 * What the battle shows to everything outside it. The engine (world.ts) implements these; the view and the screens only read them.
 * World units; angles in radians, 0 up the page, clockwise.
 */
import type { Vec } from '../geometry.ts';
import type { Mods } from '../ship/modifiers.ts';
import type { PartId } from '../ship/parts.ts';
import type { ShipDesign } from '../ship/design.ts';
import type { ShipStats } from '../ship/stats.ts';
import type { CloudSpec, Material, ProjectileBody, RocketSpec } from '../ship/weapons.ts';

/** What a hull is made of. Plain: whatever suits its type. The others belong to enemy factions. */
export type MetalId = 'plain' | 'rust' | 'dusk';
export type TeamId = 0 | 1;
/** One ship going into a fight. */
export type Entrant = { design: ShipDesign; metal: MetalId; /** Modifiers the player chose for it. */ mods?: Mods };
/** How well the computer flies. Hard is as well as it can. */
export type Skill = 'easy' | 'normal' | 'hard';
export type Teams = [Entrant[], Entrant[]];

/** How a fight is won. Later objectives (capture, unload) become new kinds here, each with its own rule in the engine. */
export type Goal = { kind: 'lastStanding' };
export type BattleSetup = { teams: Teams; goal: Goal; seed: number; page?: { w: number; h: number }; /** Never a draw for lack of progress, for lessons. */ noDraw?: true; /** How well the computer flies each side; hard when left out. */ skill?: [Skill, Skill] };

export type Controls = {
  /** Heading to turn towards, or null to use `turn` (-1 to 1). */
  course: number | null; turn: number;
  /** 0 to 1. */
  thrust: number;
  /** Everything that points forward, and fields. */
  fire: boolean;
  /** Lets sideways weapons fire at whatever is in front of them. */
  broadside: boolean;
};

export interface ShipState extends Vec {
  readonly index: number; readonly team: TeamId; readonly entrant: Entrant; readonly stats: ShipStats;
  vx: number; vy: number; heading: number; spin: number;
  armour: number; energy: number; shield: number;
  /** Seconds until recharging may start again. */
  pause: number;
  controls: Controls;
  /** Side guns are holding their fire so that the tanks can refill. */
  readonly sideRest: boolean;
  /** Per mount, in the order of stats.mounts: how far it has swung from straight, and for fields the bubble size from 0 to 1. */
  swung: number[]; bubble: number[];
  readonly alive: boolean;
  toWorld(p: Vec): Vec;
  toLocal(x: number, y: number): Vec;
}
/** Everything that flies. `id` stays the same for as long as the thing exists. */
export type ProjectileState = Vec & { id: number; team: TeamId; part: PartId; /** Decides what it collides with, see weapons/projectiles.ts. */ body: ProjectileBody; vx: number; vy: number; life: number };
export type RocketState = ProjectileState & { heading: number; hp: number; spec: RocketSpec };
export type ShellState = ProjectileState & { damage: number; /** An unopened web. */ web: boolean; /** What it opens into. */ cloud?: CloudSpec };
export type CloudState = Vec & CloudSpec & { id: number; team: TeamId; vx: number; vy: number; left: number };

/** What did the damage: a weapon, or running into another ship. */
export type HurtBy = Material | 'impact';

/** What happened in the last step. Ships are given by index, places in world units. */
export type BattleEvent =
  | { kind: 'fired'; ship: number; mount: number; x: number; y: number; /** Direction it left in. */ heading: number }
  | { kind: 'beam'; ship: number; mount: number; from: Vec; to: Vec; /** The ship it stopped at, if it was a ship. */ target: number | null; hit: boolean }
  | { kind: 'blast'; x: number; y: number; radius: number; team: TeamId; /** A physical one burns, an energy one is a shockwave. */ body: ProjectileBody }
  | { kind: 'opened'; cloud: number; x: number; y: number }
  | { kind: 'impact'; x: number; y: number; /** Null when it hit a projectile. */ ship: number | null; part: PartId }
  | { kind: 'hurt'; ship: number; /** Around the ship's centre, before turning. */ local: Vec; damage: number; material: HurtBy }
  | { kind: 'shieldHit'; ship: number; x: number; y: number; damage: number }
  | { kind: 'crash'; /** Two enemies that just touched. */ ships: [number, number]; x: number; y: number; /** How fast they met. */ speed: number; /** What each of them took, 0 for a harmless bump. */ damage: number }
  | { kind: 'destroyed'; ship: number };

export interface BattleState {
  readonly page: { w: number; h: number };
  readonly setup: BattleSetup;
  time: number;
  ships: ShipState[]; rockets: RocketState[]; shells: ShellState[]; clouds: CloudState[];
  events: BattleEvent[];
  /** When the fight last made progress, see goals.ts. */
  readonly quietSince: number;
  /** The winning team, -1 for a draw, null while the fight goes on. */
  readonly winner: TeamId | -1 | null;
  /** Always call with the same dt (STEP), so that a seed gives the same fight. */
  step(dt: number): void;
}
/** The engine always runs at this rate, whatever the screen does. */
export const STEP = 1 / 60;
export const idle = (): Controls => ({ course: null, turn: 0, thrust: 0, fire: false, broadside: false });
