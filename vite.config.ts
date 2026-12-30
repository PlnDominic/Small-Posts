import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` is the normal web build (Vercel).
// `npm run build:single` makes one self-contained HTML file for quick sharing.
export default defineConfig(({ mode }) => ({
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // the single file is the game alone; the web build also carries the skin and face test page
  build: mode === 'single' ? { outDir: 'dist-single', copyPublicDir: false } : { rollupOptions: { input: ['index.html', 'skin.html'] } },
}));
