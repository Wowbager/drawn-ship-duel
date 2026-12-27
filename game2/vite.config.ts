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

// Relative addresses, so the game can live in any folder of any server.
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    server: { proxy: { '/api': 'http://127.0.0.1:8600' } },
    ...(single && { publicDir: false as const, plugins: [oneFile()] }),
    build: {
      chunkSizeWarningLimit: 700,
      // The scanner page only makes sense with the server, so the single file goes without it.
      ...(!single && { rolldownOptions: { input: ['index.html', 'scan.html'] } }),
      ...(single && { outDir: 'dist/single', assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false as const, chunkSizeWarningLimit: 4000, rolldownOptions: { output: { codeSplitting: false } } }),
    },
  };
});
