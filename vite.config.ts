import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Only the host runs the match; the guest draws what arrives. So two phones can play if what is sent
// (online.ts) and what it points into (rules, kits) match, not every change to the game.
const match = createHash('sha256')
  .update(['src/game/online.ts', 'src/game/rules.ts', 'src/web/kits.ts']
    .map((f) => readFileSync(f, 'utf8').replace(/\r/g, '')).join())
  .digest('hex').slice(0, 12);

// `npm run build` is the normal web build (Vercel).
// `npm run build:single` makes one self-contained HTML file for quick sharing.
export default defineConfig(({ mode }) => ({
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16)), __MATCH__: JSON.stringify(match) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // the single file is the game alone; the web build also carries the skin and face test page
  build: mode === 'single' ? { outDir: 'dist-single', copyPublicDir: false } : {
    rolldownOptions: {
      input: ['index.html', 'skin.html'],
      // the engine and the players' shapes hardly ever change: in files of their own, a phone keeps
      // them and a new version of the game only fetches what is new
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'people', test: /(people|motion)-data/ }] } },
    },
  },
}));
