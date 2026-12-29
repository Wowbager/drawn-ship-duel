/** Fights for the preview. All of them run on the real engine; most hold the ships in place so that one weapon can be judged at a time. */
import type { MetalId, TeamId } from '../../src/core/battle/types.ts';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import type { Mods } from '../../src/core/ship/modifiers.ts';
import { parseDesign, type Block, type ShipDesign } from '../../src/core/ship/design.ts';

export type Placed = { design: ShipDesign; team: TeamId; metal: MetalId; mods?: Mods; x: number; y: number; /** Degrees, 0 up, clockwise. */ turn: number; fire?: boolean };
export type Scene = { name: string; /** Held in place, or null for a real fight between computer pilots. */ page: { w: number; h: number } | null; ships: Placed[]; /** Fire is released every so many seconds, for `rest` seconds. */ release?: number; rest?: number };

const ready = (id: string) => CLASSIC_SHIPS.find((s) => s.id === id)!.design, raider = ready('raider'), fortress = ready('fortress'), charger = ready('charger');
/** A plain ship with tanks to spare and the given weapons on top. */
const armed = (name: string, weapons: Block[], w = 6): ShipDesign => parseDesign({
  version: 2, name, hull: [[[0, 0], [1, -1], [w - 1, -1], [w, 0], [w, 13], [0, 13]]],
  blocks: [...weapons, ...[0, 2, 4].flatMap((x) => [{ symbol: 'reactor', x, y: 5, w: 2, h: 2 }, { symbol: 'tank', x, y: 7, w: 2, h: 2 }, { symbol: 'tank', x, y: 9, w: 2, h: 2 }, { symbol: 'engine', x, y: 11, w: 2, h: 2 }])],
});
const B = (symbol: Block['symbol'], x: number, y: number, w: number, h: number): Block => ({ symbol, x, y, w, h });
const at = (design: ShipDesign, team: TeamId, x: number, y: number, turn: number, fire = true, metal: MetalId = team ? 'rust' : 'plain'): Placed => ({ design, team, metal, x, y, turn, fire });
/** A plain ship with its engines this far from the tail, or with sideways ones only. */
const tailed = (name: string, up: number): ShipDesign => parseDesign({ version: 2, name, hull: [[[0, 0], [1, -1], [5, -1], [6, 0], [6, 13], [0, 13]]],
  blocks: [B('cannon', 1, 0, 1, 2), B('cannon', 4, 0, 1, 2), B('reactor', 2, 2, 2, 2), B('tank', 2, 4, 2, 2), ...(up ? [B('engine', 1, 13 - up, 2, 2), B('engine', 3, 13 - up, 2, 2)] : [B('engine', 0, 9, 2, 1), B('engine', 4, 9, 2, 1)])] });
const page = { w: 30, h: 16 }, target = (y = 8) => at(charger, 1, 24, y, -90, false);
const pulsars = (id: string, d: ShipDesign, turn: number): Scene => ({ name: id, page, ships: [at(d, 1, 15, 8, turn)] });

export const SCENES: Record<string, Scene> = {
  cannon: { name: 'Cannons', page, ships: [at(armed('Long', [B('cannon', 1, 0, 1, 4), B('cannon', 4, 0, 1, 4)]), 0, 5, 4, 90), at(armed('Pulse', [B('cannon', 1, 0, 1, 2), B('cannon', 4, 0, 1, 1)]), 0, 14, 12, 90), target()] },
  shotgun: { name: 'Shotgun', page, ships: [at(armed('Narrow', [B('shotgun', 1, 0, 1, 3), B('shotgun', 4, 0, 1, 3)]), 0, 6, 8, 90), at(charger, 1, 21, 8, 0)] },
  laser: { name: 'Lasers', page, ships: [at(armed('Laser', [B('laser', 1, 0, 1, 3), B('laser', 4, 0, 1, 3)]), 0, 12, 4.5, 90), at(armed('Beam', [B('laser', 2, 0, 2, 2)]), 0, 13.5, 11, 90), target()] },
  lightning: { name: 'Lightning', page, ships: [at(armed('Bolt', [B('laser', 1, 0, 1, 1), B('laser', 4, 0, 1, 1)]), 0, 11, 8, 90), at(raider, 1, 17.5, 8, -90, false)] },
  rockets: { name: 'Rockets', page, ships: [at(armed('Heavy', [B('rocket', 1, 0, 1, 3), B('rocket', 4, 0, 1, 2)]), 0, 4, 4.5, 90), at(armed('Homing', [B('missile', 1, 0, 1, 2), B('missile', 3, 0, 2, 1)]), 0, 4, 12, 90), target()] },
  torpedo: { name: 'Torpedoes', page, ships: [at(armed('Proton', [B('torpedo', 1, 0, 1, 2), B('torpedo', 4, 0, 1, 4)]), 0, 4, 4.5, 90), at(armed('Quantum', [B('torpedo', 0, 0, 2, 3), B('torpedo', 4, 0, 2, 4)]), 0, 4, 12, 90), target()] },
  meeting: { name: 'Shots that meet', page, ships: [at(armed('Physical', [B('missile', 1, 0, 1, 2), B('rocket', 4, 0, 1, 2)]), 0, 4, 3, 90), at(armed('Physical', [B('missile', 1, 0, 1, 2), B('rocket', 4, 0, 1, 2)]), 1, 26, 3, -90),
    at(armed('Energy', [B('torpedo', 2, 0, 1, 2), B('cannon', 3, 0, 1, 2)]), 0, 4, 12, 90), at(armed('Energy', [B('torpedo', 2, 0, 1, 2), B('cannon', 3, 0, 1, 2)]), 1, 26, 12, -90)] },
  turned: { name: 'Turned', page, ships: [at(armed('Turned', [{ ...B('shotgun', 0, 0, 2, 3), side: 'left', slant: true }, { ...B('cannon', 4, 0, 2, 3), side: 'right' }, B('aimingUnit', 2, 0, 2, 3)]), 0, 5, 9, 90), at(raider, 1, 17, 3, -90, false), at(raider, 1, 24, 12, 0, false)] },
  acid: { name: 'Acid', page, ships: [at(armed('Acid', [B('area', 0, 0, 3, 2), B('area', 3, 0, 3, 2)]), 0, 5, 5, 90), at(fortress, 1, 22, 8, -90, false)] },
  web: { name: 'Plasma web', page, release: 3.2, ships: [at(armed('Web', [B('area', 1, 0, 1, 4), B('area', 4, 0, 1, 3)]), 1, 6, 8, 90), at(raider, 0, 21, 10, -90, false)] },
  four: pulsars('Four pulsars', fortress, 0), two: pulsars('Two pulsars', ENEMIES.compass.design, 0),
  many: pulsars('Twelve pulsars', armed('Many', Array.from({ length: 12 }, (_, i) => B('area', (i % 3) * 2, 13 + Math.floor(i / 3) * 2, 2, 2))), 90),
  opening: { name: 'Pulsars opening', page: { w: 46, h: 20 }, release: 7, rest: 3, ships: [at(fortress, 0, 14, 10, 0), at(ENEMIES.compass.design, 1, 34, 10, -90)] },
  shield: { name: 'Shields', page, ships: [at(armed('Long', [B('cannon', 1, 0, 1, 4), B('cannon', 4, 0, 1, 4)]), 0, 8, 6, 90), at(armed('Shielded', [B('energyShield', 0, 1, 3, 3), B('energyShield', 3, 1, 3, 3)]), 1, 21, 6.5, -90, false), at(raider, 1, 21, 12, -90, false)] },
  covered: { name: 'Covered engines', page: null, ships: [at(tailed('Open', 2), 0, 0, 0, 0), at(tailed('Covered', 6), 0, 0, 0, 0), at(tailed('Sideways', 0), 0, 0, 0, 0), at(charger, 1, 0, 0, 0)] },
  duel: { name: 'Duel', page: null, ships: [at(raider, 0, 0, 0, 0), at(fortress, 1, 0, 0, 0)] },
  modifiers: { name: 'Modifiers', page: null, ships: Object.entries(ENEMIES).filter(([, e]) => e.mods).map(([, e], i) => ({ ...at(e.design, (i % 2) as TeamId, 0, 0, 0, true, e.faction === 'order' ? 'dusk' : 'rust'), mods: e.mods })) },
  big: { name: 'Eight against eight', page: null, ships: ([0, 1] as TeamId[]).flatMap((team) => [charger, raider, fortress, ENEMIES.protractor.design, raider, fortress, ENEMIES.compass.design, raider].map((d) => at(d, team, 0, 0, 0))) },
};
export const HULLS: { name: string; design: ShipDesign; metal: MetalId; mods?: Mods }[] = [
  ...READY_SHIPS.map((s) => ({ name: s.design.name, design: s.design, metal: 'plain' as MetalId })), ...Object.entries(ENEMIES).map(([name, { design, mods }], i) => ({ name, design, mods, metal: (i % 2 ? 'dusk' : 'rust') as MetalId })),
];
