/** Whom to go for. */
import type { ShipState } from '../types.ts';
import { distance, type Mind } from './senses.ts';

/** Close ones first, but a ship that is nearly finished is worth going a little further for, and a fleet that agrees on that shoots together. */
export function pickTarget(mind: Mind, foes: ShipState[]): ShipState {
  const { me } = mind;
  const effort = (f: ShipState) => {
    const left = (f.armour + f.shield) / (f.stats.armour + f.stats.shield);
    // Staying with the same one saves turning back and forth between two.
    return distance(me, f) * (0.55 + 0.45 * left) - (f.index === mind.target ? 4 : 0);
  };
  const best = foes.reduce((a, b) => (effort(b) < effort(a) ? b : a));
  mind.target = best.index;
  return best;
}
