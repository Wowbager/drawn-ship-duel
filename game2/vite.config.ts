import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** `--mode single` puts the whole game into one HTML file that opens without a server. Scripts and styles move into the page; icons and the manifest go. */
const oneFile = (): Plugin => ({
  name: 'one-file', enforce: 'post',
  generateBundle(_, bundle) {
    for (const page of Object.values(bundle)) {
      if (page.type !== 'asset' || !page.fileName.endsWith('.html')) continue;
      let html = String(page.source).replace(/\s*<link rel="(?:icon|apple-touch-icon|manifest|modulepreload)"[^>]*>/g, '');
      const take = (tag: RegExp, wrap: (body: string) => string) => {
        html = html.replace(tag, (_all, url: string) => {
          const name = url.replace(/^\.?\//, ''), file = bundle[name];
          delete bundle[name];
          // With one file there is nothing to load ahead, but Vite fills in its marks for that only after us.
          return wrap(file.type === 'chunk' ? file.code.replace(/\b__VITE_PRELOAD__\w*/g, 'void 0') : String(file.source));
        });
      };
      // The script goes to the end of the head as a module, so it still waits for the page.
      take(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (code) => `<script type="module">${code.replaceAll('</script', '<\\/script')}</script>`);
      take(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (css) => `<style>${css}</style>`);
      page.source = html;
    }
  },
});

/** The licence of every package that ends up in the game, as one text. */
const licences = (): Plugin => {
  const id = 'virtual:licences', folder = (name: string) => `${import.meta.dirname}/node_modules/${name}`;
  const info = (name: string) => JSON.parse(readFileSync(`${folder(name)}/package.json`, 'utf8')) as { version: string; license: string; dependencies?: Record<string, string> };
  const all = (names: string[], seen = new Set<string>()) => { for (const n of names) if (!n.startsWith('@types/') && !n.startsWith('@webgpu/types') && !seen.has(n)) { seen.add(n); all(Object.keys(info(n).dependencies ?? {}), seen); } return [...seen]; };
  // This one names its licence but doesn't bring the text.
  const missing: Record<string, string> = { 'qrcode-generator': 'Copyright (c) 2009 Kazuhiko Arase\n\nLicensed under the MIT license: http://www.opensource.org/licenses/mit-license.php\n\nThe word "QR Code" is registered trademark of DENSO WAVE INCORPORATED.' };
  return {
    name: 'licences', resolveId: (name) => (name === id ? `\0${id}` : undefined),
    load(name) {
      if (name !== `\0${id}`) return undefined;
      const own = JSON.parse(readFileSync(`${import.meta.dirname}/package.json`, 'utf8')) as { dependencies: Record<string, string> };
      const texts = all(Object.keys(own.dependencies)).map((n) => { const file = readdirSync(folder(n)).find((f) => /^licen[cs]e/i.test(f)), text = file ? readFileSync(`${folder(n)}/${file}`, 'utf8') : missing[n]; if (!text) throw new Error(`${n} has no licence text. Add it to vite.config.ts.`); return `${n} ${info(n).version}, ${info(n).license}\n\n${text.trim()}`; });
      texts.unshift(`Drawn ship duel, GPL-3.0-only\n\n${readFileSync(`${import.meta.dirname}/LICENSE`, 'utf8').trim()}`);
      return `export default ${JSON.stringify(texts.join(`\n\n${'-'.repeat(40)}\n\n`))};`;
    },
  };
};

// Relative addresses, so the game can live in any folder of any server.
export default defineConfig(({ mode }) => {
  const single = mode === 'single', demo = mode === 'demo';
  return {
    base: './',
    // __BUILD__ goes into bug reports, __SOURCE__ is the link to the source code (src/app/credits.ts).
    // The campaign of a demo ends with the first sector: src/core/campaign/missions.ts.
    define: { __SOURCE__: JSON.stringify((JSON.parse(readFileSync(`${import.meta.dirname}/package.json`, 'utf8')) as { repository?: string }).repository ?? ''), __DEMO__: JSON.stringify(demo), __BUILD__: JSON.stringify(`${(JSON.parse(readFileSync(`${import.meta.dirname}/package.json`, 'utf8')) as { version: string }).version}, built ${new Date().toISOString().slice(0, 16)}, ${mode}`) },
    server: { proxy: { '/api': 'http://127.0.0.1:8600' } },
    plugins: [licences(), ...(single ? [oneFile()] : [])],
    ...(single && { publicDir: false as const }),
    build: {
      chunkSizeWarningLimit: 700,
      // The scanner page only makes sense with the server, so the single file goes without it.
      ...(!single && { rolldownOptions: { input: ['index.html', 'scan.html'] } }),
      ...(single && { outDir: 'dist/single', assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false as const, chunkSizeWarningLimit: 4000, rolldownOptions: { output: { codeSplitting: false } } }),
    },
  };
});
