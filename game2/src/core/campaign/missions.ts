/** The campaign map: three sectors, one for each ship class. All of it is data; what it means is in progress.ts. */
import type { Skill } from '../battle/types.ts';
import type { EnemyId } from '../content/index.ts';
import type { Stock } from '../economy/materials.ts';
import type { ClassId } from '../ship/classes.ts';

export type SectorId = 'rim' | 'belt' | 'core';
export const SECTORS: Record<SectorId, { name: string; about: string; classId: ClassId }> = {
  rim: { name: 'The Rim', about: 'Small ships and scrap metal. Learn to fly here.', classId: 'scout' },
  belt: { name: 'The Belt', about: 'Frigates patrol the old mines.', classId: 'frigate' },
  core: { name: 'The Core', about: 'Cruisers, and the rarest materials.', classId: 'cruiser' },
};
export type Mission = {
  id: string; name: string; sector: SectorId; faction: 'order' | 'guard' | 'both'; about: string;
  /** Any one of these must be won first. */
  after: readonly string[];
  /** Who waits there the first time, and who else may turn up in later patrols. */
  enemies: EnemyId[]; patrol?: EnemyId[];
  skill: Skill;
  /** For the first win; later ones bring a share of it (REPEAT). */
  reward: Partial<Stock>;
  /** Fleet points gained by the first win. */
  command: number;
  unlocks?: ClassId;
  /** What the player may bring, besides the fleet points. */
  limit?: { ships?: number; points?: number; classes?: ClassId[] };
  /** Place on the map of its sector, in percent. */
  x: number; y: number;
};
/** What a new player has: enough for two scouts. */
export const START = { bank: { metal: 110 }, command: 2 };
export const FACTIONS = { order: 'Compass Order', guard: 'Ruler Guard', both: 'Both factions' } as const;

const ALL: readonly Mission[] = [
  { id: 'dot', name: 'First Dot', sector: 'rim', faction: 'order', after: [], x: 8, y: 52,
    about: 'One small, slow ship with a short bolt of lightning. Stay out of its reach and shoot.',
    enemies: ['dot'], patrol: ['nib'], skill: 'easy', reward: { metal: 18 }, command: 0 },
  { id: 'nib', name: 'Loose Nibs', sector: 'rim', faction: 'guard', after: ['dot'], x: 24, y: 26,
    about: 'Plain gunships that fly straight at you. Their guns are smaller than yours.',
    enemies: ['nib', 'nib', 'nib'], patrol: ['pencil'], skill: 'easy', reward: { metal: 16 }, command: 1 },
  { id: 'pencil', name: 'Pencil Run', sector: 'rim', faction: 'guard', after: ['dot'], x: 26, y: 76,
    about: 'Thin ships with rockets. The rockets fly straight, so keep moving sideways.',
    enemies: ['pencil', 'pencil'], patrol: ['nib'], skill: 'easy', reward: { metal: 13, isotopes: 3 }, command: 0 },
  { id: 'spark', name: 'Static', sector: 'rim', faction: 'order', after: ['nib', 'pencil'], x: 42, y: 50,
    about: 'Lightning that hardly ever misses up close. Fight it from far away.',
    enemies: ['spark', 'spark', 'spark', 'spark'], patrol: ['dot'], skill: 'normal', reward: { metal: 15, crystal: 3 }, command: 1 },
  { id: 'alone', name: 'One on Two', sector: 'rim', faction: 'guard', after: ['spark'], x: 58, y: 24,
    about: 'The gap is only wide enough for one of your ships.',
    enemies: ['nib', 'nib'], patrol: ['dot'], skill: 'easy', reward: { metal: 16, crystal: 4 }, command: 0, limit: { ships: 1 } },
  { id: 'speck', name: 'Speck Swarm', sector: 'rim', faction: 'order', after: ['spark'], x: 60, y: 78,
    about: 'Small missiles that follow you. Pulse cannons can shoot them down.',
    enemies: ['speck', 'speck', 'speck', 'speck'], patrol: ['spark'], skill: 'easy', reward: { metal: 14, isotopes: 4 }, command: 0 },
  { id: 'line', name: 'The Thin Line', sector: 'rim', faction: 'guard', after: ['alone', 'speck'], x: 76, y: 50,
    about: 'A patrol that guards the way out of the Rim. The Paper Planes with the yellow stripes have strong engines, so don’t try to outrun them.',
    enemies: ['paperPlane', 'paperPlane', 'pencil', 'pencil', 'nib'], patrol: ['nib'], skill: 'normal', reward: { metal: 18, crystal: 3, isotopes: 3 }, command: 1 },
  { id: 'gate1', name: 'Set Square', sector: 'rim', faction: 'guard', after: ['line'], x: 92, y: 50,
    about: 'A frigate, much tougher than anything out here, and two scouts. Bring a full fleet. Beat it to learn how to build frigates.',
    enemies: ['setSquare', 'pencil', 'pencil'], skill: 'hard', reward: { metal: 40, crystal: 6, isotopes: 6 }, command: 2, unlocks: 'frigate', limit: { classes: ['scout'] } },
  { id: 'arc', name: 'Arc Station', sector: 'belt', faction: 'order', after: ['gate1'], x: 8, y: 50,
    about: 'Two round ships that throw plasma webs. Webs hurt and slow you, so stay out of them.',
    enemies: ['compass', 'compass', 'speck', 'speck', 'speck'], patrol: ['speck'], skill: 'normal', reward: { metal: 26, crystal: 6 }, command: 0 },
  { id: 'stencil', name: 'Stencil Yard', sector: 'belt', faction: 'guard', after: ['arc'], x: 23, y: 24,
    about: 'Missile frigates. Shoot the missiles down or outrun them.',
    enemies: ['stencil', 'stencil'], patrol: ['pencil', 'nib'], skill: 'normal', reward: { metal: 26, isotopes: 6 }, command: 1 },
  { id: 'scouts', name: 'Old Friends', sector: 'belt', faction: 'order', after: ['arc'], x: 25, y: 77,
    about: 'The canyon is too narrow for frigates.',
    enemies: ['spark', 'spark', 'speck', 'speck', 'speck', 'dot'], patrol: ['dot'], skill: 'normal', reward: { metal: 22, crystal: 5, isotopes: 3 }, command: 0, limit: { classes: ['scout'], points: 5 } },
  { id: 'divider', name: 'The Divider', sector: 'belt', faction: 'order', after: ['stencil', 'scouts'], x: 41, y: 50,
    about: 'Their pulsars set your rockets off early. Bring something else as well.',
    enemies: ['divider', 'divider', 'spark'], patrol: ['compass'], skill: 'normal', reward: { metal: 27, crystal: 5, plasma: 3 }, command: 1 },
  { id: 'bracket', name: 'Bracket Wall', sector: 'belt', faction: 'guard', after: ['divider'], x: 57, y: 22,
    about: 'Slow frigates behind thick armour. They can’t follow you if you go round them. The Easels beside them are little more than a frame.',
    enemies: ['bracket', 'bracket', 'easel', 'easel', 'pencil', 'pencil'], patrol: ['nib', 'paperPlane'], skill: 'hard', reward: { metal: 32, isotopes: 5 }, command: 1 },
  { id: 'acid', name: 'Blue Fog', sector: 'belt', faction: 'order', after: ['divider'], x: 59, y: 79,
    about: 'Webs everywhere, and a pulsar in the middle. Shoot from far away.',
    enemies: ['compass', 'compass', 'divider', 'speck'], patrol: ['speck', 'dot'], skill: 'hard', reward: { metal: 28, crystal: 7, plasma: 3 }, command: 0 },
  { id: 'cross', name: 'The Crossing', sector: 'belt', faction: 'both', after: ['bracket', 'acid'], x: 75, y: 50,
    about: 'The Order and the Guard hold this one together. The black Stapler fires faster than any other frigate, but only forwards.',
    enemies: ['stapler', 'compass', 'setSquare', 'easel', 'easel'], patrol: ['divider', 'stencil'], skill: 'hard', reward: { metal: 34, crystal: 6, isotopes: 5, plasma: 2 }, command: 0 },
  { id: 'gate2', name: 'Protractor', sector: 'belt', faction: 'order', after: ['cross'], x: 92, y: 50,
    about: 'A cruiser with shields, laser beams and a plasma web. The beams are short, so keep away from its nose. Beat it to learn how to build cruisers.',
    enemies: ['protractor'], skill: 'hard', reward: { metal: 100, crystal: 14, isotopes: 8, plasma: 4 }, command: 4, unlocks: 'cruiser', limit: { classes: ['scout', 'frigate'], ships: 6 } },
  { id: 'trammel', name: 'Trammel Point', sector: 'core', faction: 'order', after: ['gate2'], x: 8, y: 50,
    about: 'The first guards of the Core. The Pantograph’s laser cannons need little energy, so it won’t stop firing. Hit it from behind.',
    enemies: ['pantograph', 'divider', 'divider', 'speck'], patrol: ['speck'], skill: 'hard', reward: { metal: 52, crystal: 9, plasma: 3 }, command: 1 },
  { id: 'tsquare', name: 'T Square', sector: 'core', faction: 'guard', after: ['trammel'], x: 24, y: 25,
    about: 'A cruiser with guns on both sides. Its nose is where it is weakest.',
    enemies: ['tSquare', 'bracket', 'setSquare'], patrol: ['bracket'], skill: 'normal', reward: { metal: 62, isotopes: 8 }, command: 2 },
  { id: 'wolves', name: 'Wolf Pack', sector: 'core', faction: 'guard', after: ['trammel'], x: 26, y: 76,
    about: 'The passage is closed to cruisers, and too tight for a large fleet.',
    enemies: ['stencil', 'stencil', 'bracket', 'setSquare'], patrol: ['pencil'], skill: 'hard', reward: { metal: 50, crystal: 9, isotopes: 6 }, command: 1, limit: { classes: ['scout', 'frigate'], points: 12 } },
  { id: 'deep', name: 'Deep Pulse', sector: 'core', faction: 'order', after: ['tsquare', 'wolves'], x: 42, y: 50,
    about: 'A cruiser wrapped in pulsar bubbles, with acid in between. Strike when the bubbles are down.',
    enemies: ['trammel', 'dot', 'dot'], patrol: ['speck'], skill: 'hard', reward: { metal: 62, crystal: 11, plasma: 5, antimatter: 1 }, command: 2, limit: { ships: 6 } },
  { id: 'duel', name: 'Single File', sector: 'core', faction: 'both', after: ['deep'], x: 58, y: 23,
    about: 'One ship each. Send your best. A Fountain Pen waits there, with deep tanks in its four arms that keep its lasers burning.',
    enemies: ['fountainPen'], patrol: ['protractor', 'trammel', 'tSquare'], skill: 'hard', reward: { metal: 62, crystal: 11, isotopes: 6, antimatter: 2 }, command: 1, limit: { ships: 1 } },
  { id: 'rulers', name: 'Ruler Works', sector: 'core', faction: 'guard', after: ['deep'], x: 60, y: 78,
    about: 'Where the heavy rockets are made. They fly straight and hit very hard.',
    enemies: ['longRuler', 'pencil', 'pencil'], patrol: ['tSquare'], skill: 'hard', reward: { metal: 75, isotopes: 11, antimatter: 3 }, command: 2 },
  { id: 'siege', name: 'The Last Line', sector: 'core', faction: 'both', after: ['duel', 'rulers'], x: 76, y: 50,
    about: 'All that both factions have left, except their flagships. The Inkblot is alive. Its armour grows back, so finish it before you turn to the others.',
    enemies: ['inkblot', 'divider', 'setSquare', 'spark'], patrol: ['protractor', 'tSquare', 'compass'], skill: 'hard', reward: { metal: 84, crystal: 13, isotopes: 8, plasma: 5, antimatter: 2 }, command: 3, limit: { ships: 6 } },
  { id: 'ruler', name: 'Long Ruler', sector: 'core', faction: 'both', after: ['siege'], x: 92, y: 50,
    about: 'The two flagships together. Win here and the map is yours.',
    enemies: ['longRuler', 'protractor', 'pencil'], patrol: ['trammel', 'tSquare'], skill: 'normal', reward: { metal: 200, crystal: 25, isotopes: 18, plasma: 12, antimatter: 8 }, command: 0, limit: { ships: 6 } },
];

/** Filled in by the build (vite.config.ts). `npm run build:demo` makes a campaign that ends with the Rim; quick battle keeps every ship. */
declare const __DEMO__: boolean | undefined;
export const DEMO: boolean = typeof __DEMO__ !== 'undefined' && __DEMO__;
/** The missions a demo has. `after` never points forwards, so any first sectors make a whole campaign. */
export const demoOf = (all: readonly Mission[]) => all.filter((m) => m.sector === 'rim');
export const MISSIONS: readonly Mission[] = DEMO ? demoOf(ALL) : ALL;
