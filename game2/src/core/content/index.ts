/** The ships that come with the game. Their drawings are the JSON files in the folders beside this one. */
import { parseDesign, type ShipDesign } from '../ship/design.ts';
import type { ModId, Mods } from '../ship/modifiers.ts';
import bulldog from './classic/bulldog.json' with { type: 'json' };
import charger from './classic/charger.json' with { type: 'json' };
import fortress from './classic/fortress.json' with { type: 'json' };
import lantern from './classic/lantern.json' with { type: 'json' };
import raider from './classic/raider.json' with { type: 'json' };
import sparrow from './classic/sparrow.json' with { type: 'json' };
import bracket from './enemies/bracket.json' with { type: 'json' };
import compass from './enemies/compass.json' with { type: 'json' };
import divider from './enemies/divider.json' with { type: 'json' };
import dot from './enemies/dot.json' with { type: 'json' };
import easel from './enemies/easel.json' with { type: 'json' };
import fountainPen from './enemies/fountainPen.json' with { type: 'json' };
import inkblot from './enemies/inkblot.json' with { type: 'json' };
import longRuler from './enemies/longRuler.json' with { type: 'json' };
import nib from './enemies/nib.json' with { type: 'json' };
import pantograph from './enemies/pantograph.json' with { type: 'json' };
import paperPlane from './enemies/paperPlane.json' with { type: 'json' };
import pencil from './enemies/pencil.json' with { type: 'json' };
import protractor from './enemies/protractor.json' with { type: 'json' };
import setSquare from './enemies/setSquare.json' with { type: 'json' };
import spark from './enemies/spark.json' with { type: 'json' };
import speck from './enemies/speck.json' with { type: 'json' };
import stapler from './enemies/stapler.json' with { type: 'json' };
import stencil from './enemies/stencil.json' with { type: 'json' };
import trammel from './enemies/trammel.json' with { type: 'json' };
import tSquare from './enemies/tSquare.json' with { type: 'json' };
import badger from './ready/badger.json' with { type: 'json' };
import beetle from './ready/beetle.json' with { type: 'json' };
import firefly from './ready/firefly.json' with { type: 'json' };
import heron from './ready/heron.json' with { type: 'json' };
import hornbill from './ready/hornbill.json' with { type: 'json' };
import mantis from './ready/mantis.json' with { type: 'json' };
import stingray from './ready/stingray.json' with { type: 'json' };
import walrus from './ready/walrus.json' with { type: 'json' };
import wasp from './ready/wasp.json' with { type: 'json' };

/** `role` is a few words, `tip` one or two sentences on how to fly it. */
export type ReadyShip = { id: string; role: string; tip: string; design: ShipDesign };
const ready = (id: string, role: string, tip: string, drawing: unknown): ReadyShip => ({ id, role, tip, design: parseDesign(drawing) });

/** Plans every player has, three for each class. They leave empty fields and points, because the player is meant to finish them. Two of the scouts need only metal. */
export const READY_SHIPS: ReadyShip[] = [
  ready('wasp', 'Quick little gunship', 'Circle the enemy and keep your nose on it. Pulse cannons also shoot rockets down.', wasp),
  ready('beetle', 'Small and tough', 'Keep your nose on the enemy and don’t worry about a few hits. Two tanks in its empty fields let it fire for longer.', beetle),
  ready('firefly', 'Very fast, with a rocket', 'Rockets fly straight, so aim with the whole ship. Fire, fly off to refill, and come back.', firefly),
  ready('mantis', 'Missiles and pulse cannons', 'Let the missiles go from far away, then finish with the cannons.', mantis),
  ready('stingray', 'Shielded laser ship', 'Lasers never miss what they point at, but you have to be close. Fill the wings with tanks to fire for longer.', stingray),
  ready('badger', 'Armoured, with rockets', 'Rockets fly straight, so aim with the whole ship. The cannon in the middle shoots enemy rockets down.', badger),
  ready('hornbill', 'Heavy gunship', 'Keep your nose on the enemy. Its small cannons shoot rockets down.', hornbill),
  ready('walrus', 'Slow and very tough, with shotguns', 'Get close and turn your side to the enemy. The shotguns fire by themselves and empty the tanks quickly.', walrus),
  ready('heron', 'Shields and strong laser beams', 'Go in close with full tanks, burn, and leave before the shields are gone.', heron),
];
/** The first ships of the game, made before there were classes. For quick battles only: some are too large for every class. */
export const CLASSIC_SHIPS: ReadyShip[] = [
  ready('raider', 'Fast rocket ship', 'Aim with the whole ship, fire, then fly off to refill.', raider),
  ready('fortress', 'Slow, with pulsar bubbles', 'Get close and hold fire. The bubbles also stop rockets.', fortress),
  ready('charger', 'Heavy gunship', 'Charge in, then turn your side to the enemy. The side guns fire by themselves.', charger),
  ready('sparrow', 'Small, homing missiles', 'Bring several. Point roughly at an enemy; the missiles find it.', sparrow),
  ready('bulldog', 'Tough little gunship', 'Go straight at the enemy with the front cannons, then pass close so a side gun can fire.', bulldog),
  ready('lantern', 'Shielded laser ship with a plasma web', 'Hold fire to send the web out, let go to open it, then finish the slowed enemy with lasers.', lantern),
];

/** The Compass Order draws with compasses, the Ruler Guard with rulers. */
export type Faction = 'order' | 'guard';
export type Enemy = { design: ShipDesign; faction: Faction; mods?: Mods };
const enemy = (faction: Faction) => (drawing: unknown, id?: ModId): Enemy => ({ design: parseDesign(drawing), faction, ...(id && { mods: { id } }) }), order = enemy('order'), guard = enemy('guard');
export const ENEMIES = {
  dot: order(dot), spark: order(spark), speck: order(speck), nib: guard(nib), pencil: guard(pencil),
  compass: order(compass), divider: order(divider), setSquare: guard(setSquare), stencil: guard(stencil), bracket: guard(bracket),
  protractor: order(protractor), trammel: order(trammel), longRuler: guard(longRuler), tSquare: guard(tSquare),
  // One for each modifier. Their shape earns all three levels of it, so they show what it is for.
  paperPlane: guard(paperPlane, 'engine'), easel: guard(easel, 'light'),
  stapler: guard(stapler, 'reload'), pantograph: order(pantograph, 'thrift'),
  fountainPen: order(fountainPen, 'storage'), inkblot: order(inkblot, 'regen'),
};
export type EnemyId = keyof typeof ENEMIES;
