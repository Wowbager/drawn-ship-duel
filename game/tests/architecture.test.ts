import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const src = resolve(import.meta.dirname, '../src');
/** The table in docs/architecture.md. */
const MAY: Record<string, string[]> = { core: ['core'], paper: ['paper', 'core'], view: ['view', 'paper', 'core'], share: ['share', 'core'], app: ['app', 'view', 'paper', 'share', 'core'] };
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
