// Used once: turned the first demo's typed ships and enemies into src/core/content/*.json. Kept as a record of where they came from.
//   node tools/from-demo.ts <folder of the demo>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { parseDesign, type ShipDesign } from '../src/core/ship/design.ts';

const demo = resolve(process.argv[2] ?? '..'), out = new URL('../src/core/content/', import.meta.url);
const NAMES: Record<string, string> = { ship1: 'Raider', ship2: 'Fortress', ship3: 'Charger' };
const write = (id: string, d: ShipDesign) => {
  const rows = d.blocks.map((b) => `    ${JSON.stringify(b)}`).join(',\n'), hull = d.hull.map((o) => `    ${JSON.stringify(o)}`).join(',\n');
  writeFileSync(new URL(`${id}.json`, out), `{\n  "version": 1,\n  "name": ${JSON.stringify(d.name)},\n  "hull": [\n${hull}\n  ],\n  "blocks": [\n${rows}\n  ]\n}\n`);
};
for (const [id, name] of Object.entries(NAMES)) write(id.replace(/ship\d/, name.toLowerCase()), { ...parseDesign(JSON.parse(readFileSync(`${demo}/src/ships/${id}.json`, 'utf8'))), name });
const { ENEMIES } = await import(pathToFileURL(`${demo}/src/campaign/enemies.ts`).href) as { ENEMIES: Record<string, unknown> };
for (const [id, d] of Object.entries(ENEMIES)) write(id, parseDesign(d));
