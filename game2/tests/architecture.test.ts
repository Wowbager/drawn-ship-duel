import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const src = resolve(import.meta.dirname, '../src');
/** The table in docs/architecture.md. */
const MAY: Record<string, string[]> = { core: ['core'], paper: ['paper', 'core'], view: ['view', 'paper', 'core'], share: ['share', 'core'], sound: ['sound', 'core'], app: ['app', 'sound', 'view', 'paper', 'share', 'core'] };
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => resolve(src, f));
const layer = (file: string) => relative(src, file).split(/[\\/]/)[0];

test('layers only import what they may', () => {
  for (const file of files) {
    const from = layer(file);
    if (!(from in MAY)) continue;
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      if (path.startsWith('.')) assert.ok(MAY[from].includes(layer(resolve(dirname(file), path))), `${relative(src, file)} may not import ${path}`);
      else if (path.startsWith('pixi.js')) assert.ok(from === 'view' && !relative(src, file).includes('hull'), `${relative(src, file)} may not use PixiJS`);
      else assert.notEqual(from, 'core', `${relative(src, file)} may not import ${path}`);
    }
  }
});
test('the rules never touch the browser or real randomness', () => {
  for (const file of files.filter((f) => layer(f) === 'core')) assert.doesNotMatch(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /\b(document|window|localStorage|Math\.random|Date\.now|performance)\b/, relative(src, file));
});
/** The quick battle and the campaign never lean on each other. Home, guide, receive and the editor may use both. */
const CAMPAIGN = ['core/campaign', 'core/economy', 'app/campaign', 'app/screens/campaign', 'app/screens/ready', 'app/screens/shipyard', 'app/screens/storage'];
const QUICK = ['app/quick', 'app/screens/quick', 'app/screens/hangar'];
const within = (file: string, folders: string[]) => folders.some((f) => !relative(resolve(src, f), file).startsWith('..'));
test('quick battle and campaign stay apart', () => {
  const apart: [string[], string[]][] = [[QUICK, CAMPAIGN], [['app/campaign', 'app/screens/campaign', 'app/screens/ready', 'app/screens/shipyard', 'app/screens/storage'], ['app/quick', 'app/screens/quick', 'app/screens/hangar']]];
  for (const [from, never] of apart) for (const file of files.filter((f) => within(f, from))) {
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      if (path.startsWith('.')) assert.ok(!within(resolve(dirname(file), path), never), `${relative(src, file)} may not import ${path}`);
    }
  }
});
test('the scanner page is a page of its own: nothing it loads can start the game', () => {
  const seen = new Set<string>(), open = [resolve(src, 'app/scanner/main.ts')];
  for (let file = open.pop(); file; file = open.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)(?! type)[^;]*?['"](\.[^'"]+\.ts)['"]/gm)) open.push(resolve(dirname(file), path));
  }
  assert.ok(seen.size > 20);
  for (const file of seen) {
    assert.ok(!within(file, ['app/campaign', 'app/quick', 'app/router.ts', 'app/address.ts', 'view/battle']), relative(src, file));
    assert.ok(!within(file, ['app/screens']) || within(file, ['app/screens/draw']), relative(src, file));
  }
});
