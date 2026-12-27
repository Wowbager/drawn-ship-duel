/** The ships that come with the game. Their drawings are the JSON files beside this one. */
import { parseDesign, type ShipDesign } from '../ship/design.ts';
import bulldog from './bulldog.json' with { type: 'json' };
import charger from './charger.json' with { type: 'json' };
import compass from './compass.json' with { type: 'json' };
import dot from './dot.json' with { type: 'json' };
import fortress from './fortress.json' with { type: 'json' };
import lantern from './lantern.json' with { type: 'json' };
import longRuler from './longRuler.json' with { type: 'json' };
import pencil from './pencil.json' with { type: 'json' };
import protractor from './protractor.json' with { type: 'json' };
import raider from './raider.json' with { type: 'json' };
import setSquare from './setSquare.json' with { type: 'json' };
import sparrow from './sparrow.json' with { type: 'json' };

/** `role` is a few words, `tip` one or two sentences on how to fly it. */
export type ReadyShip = { id: string; role: string; tip: string; design: ShipDesign };
const ready = (id: string, role: string, tip: string, drawing: unknown): ReadyShip => ({ id, role, tip, design: parseDesign(drawing) });

export const READY_SHIPS: ReadyShip[] = [
  ready('raider', 'Fast rocket ship', 'Aim with the whole ship, fire, then fly off to refill.', raider),
  ready('fortress', 'Slow, with pulsar bubbles', 'Get close and hold fire. The bubbles also stop rockets.', fortress),
  ready('charger', 'Heavy gunship', 'Charge in, then turn your side to the enemy. The side guns fire by themselves.', charger),
  ready('sparrow', 'Small and cheap, homing missiles', 'Bring several. Point roughly at an enemy; the missiles find it.', sparrow),
  ready('bulldog', 'Tough little gunship', 'Go straight at the enemy with the front cannons, then pass close so a side gun can fire.', bulldog),
  ready('lantern', 'Shielded laser ship with a plasma web', 'Hold fire to send the web out, let go to open it, then finish the slowed enemy with lasers.', lantern),
];

export const ENEMIES = {
  dot: parseDesign(dot), compass: parseDesign(compass), protractor: parseDesign(protractor),
  pencil: parseDesign(pencil), setSquare: parseDesign(setSquare), longRuler: parseDesign(longRuler),
};
export type EnemyId = keyof typeof ENEMIES;
