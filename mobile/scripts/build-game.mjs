// Packs the web game into game.ts so the phone app carries it and plays without a connection.
// Run from mobile/ after changing anything in ../src: npm run game
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
execSync('npm run build:single', { cwd: root, stdio: 'inherit' });
const html = readFileSync(root + 'dist-single/index.html', 'utf8');
writeFileSync(new URL('../game.ts', import.meta.url),
  `// Made by scripts/build-game.mjs. Do not edit by hand.\nconst html: string = ${JSON.stringify(html)};\nexport default html;\n`);
console.log('game.ts written');
