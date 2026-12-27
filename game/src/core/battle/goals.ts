/** How each kind of fight is won. A new goal is a rule here and a kind in types.ts. */
import type { BattleState, Goal, TeamId } from './types.ts';
import type { World } from './world.ts';

export type Result = TeamId | -1 | null;
/** Asked after every step until it gives a winner. Anything it has to remember lives in the function `start` returns. */
type Rule<G extends Goal> = (goal: G) => (w: World) => Result;

const RULES: { [K in Goal['kind']]: Rule<Extract<Goal, { kind: K }>> } = {
  lastStanding: () => (w) => {
    const [a, b] = ([0, 1] as const).map((t) => w.ships.some((s) => s.alive && s.team === t));
    return a && b ? null : a ? 0 : b ? 1 : -1;
  },
};

/** Seconds without progress after which a fight is a draw, so no fight goes on forever. */
export const QUIET_LIMIT = 60;
/** Progress is a side's armour and shields together reaching a new low, by at least this much. Shields that grow back as fast as they are shot down are no progress. */
const REAL = 1;

/** The goal's own rule, and the draw that goes with every goal. */
export function referee(w: World, goal: Goal): { check: () => Result; readonly quietSince: number } {
  const rule = (RULES[goal.kind] as Rule<Goal>)(goal);
  const strength = () => { const sum = [0, 0]; for (const s of w.ships) sum[s.team] += s.armour + s.shield; return sum; };
  const low = strength();
  let since = w.time;
  return {
    get quietSince() { return since; },
    check: () => {
      strength().forEach((v, side) => { if (v <= low[side] - REAL) { low[side] = v; since = w.time; } });
      return rule(w) ?? (!w.setup.noDraw && w.time - since >= QUIET_LIMIT ? -1 : null);
    },
  };
}

/** Seconds until the fight is called a draw. Worth showing when it gets small. */
export const secondsToDraw = (state: BattleState): number => (state.setup.noDraw ? Infinity : Math.max(0, QUIET_LIMIT - (state.time - (state as World).quietSince)));
