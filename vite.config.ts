import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Self-contained HTML files: easy to share, and the game opens without a server. The scanner page is built with --mode scanner.
export default defineConfig(({ mode }) => ({
  base: './', plugins: [viteSingleFile()],
  build: { chunkSizeWarningLimit: 2000, ...(mode === 'scanner' && { emptyOutDir: false, rolldownOptions: { input: 'scan.html' } }) },
}));
