/**
 * Writes printed sheets as pages, to look at them and to make the pictures that server/tests/test_sheet.py reads.
 *
 *     node tools/sheet.ts out-folder
 *     chrome --headless --window-size=1260,1782 --screenshot=../server/tests/drawings/sheet.png out-folder/sheet.html
 *
 * sheet: a new player. sheet-list: a list of a new player. sheet-full: everything found, the fullest there is.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { listsFor } from '../src/core/economy/ideas.ts';
import { MATERIALS, stock } from '../src/core/economy/materials.ts';
import type { Means } from '../src/core/economy/yard.ts';

// Node knows no styles.
registerHooks({ load: (url, c, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, c)) });
const { drawables } = await import('../src/app/screens/draw/means.ts'), { sheetKey } = await import('../src/app/screens/draw/sheet-key.ts'), { sheetSvg } = await import('../src/app/screens/draw/sheet.ts');

const out = process.argv[2] ?? 'dist/sheets', font = `data:font/woff2;base64,${readFileSync(new URL('../node_modules/@fontsource/vt323/files/vt323-latin-400-normal.woff2', import.meta.url)).toString('base64')}`;
const fresh: Means = { bank: stock({ metal: 110 }), found: ['metal'], classes: ['scout'] }, rich: Means = { bank: stock(Object.fromEntries(MATERIALS.map((m) => [m, 900]))), found: MATERIALS, classes: ['scout', 'frigate', 'cruiser'] };
const list = listsFor('scout', fresh)[0], parts = (m: Means | null) => drawables(m).now.flatMap(([, l]) => l);
mkdirSync(out, { recursive: true });
for (const [name, key] of [['sheet', sheetKey(parts(fresh), fresh)], ['sheet-list', sheetKey(parts(fresh), fresh, { name: list.sheet.name, pieces: list.pieces })], ['sheet-full', sheetKey(parts(rich), rich)]] as const)
  writeFileSync(`${out}/${name}.html`, `<!DOCTYPE html><style>body{margin:0}svg{display:block;width:1260px;height:1782px}</style>${sheetSvg(key, font)}`);
