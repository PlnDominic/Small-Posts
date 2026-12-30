import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

// Two phones can play if the match rules and what is sent between them are the same, so the app
// and the website are matched on those files, not on when each was built.
const match = createHash('sha256')
  .update([...readdirSync('src/game').sort().map((f) => `src/game/${f}`), 'src/web/kits.ts']
    .map((f) => readFileSync(f, 'utf8').replace(/\r/g, '')).join())
  .digest('hex').slice(0, 12);

// `npm run build` is the normal web build (Vercel).
// `npm run build:single` makes one self-contained HTML file for quick sharing.
export default defineConfig(({ mode }) => ({
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16)), __MATCH__: JSON.stringify(match) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // the single file is the game alone; the web build also carries the skin and face test page
  build: mode === 'single' ? { outDir: 'dist-single', copyPublicDir: false } : { rollupOptions: { input: ['index.html', 'skin.html'] } },
}));
