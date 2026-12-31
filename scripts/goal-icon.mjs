// Run with node scripts/goal-icon.mjs from the repo root. Requires Inkscape.
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { Vector3 } from 'three';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const { makeGoal } = await server.ssrLoadModule('/src/web/three/goal.ts');
const { GOAL } = await server.ssrLoadModule('/src/game/sim.ts');
const { S } = await server.ssrLoadModule('/src/web/three/kit.ts');
await server.close();
const goal = makeGoal();
goal.set(GOAL.half * S);
const [frame, net] = goal.group.children;

// Project the same sagging net, top bars and sloping braces as the pitch.
// Exaggerate the pipe thickness so the frame survives launcher downsampling.
function project({ x, y, z }) {
  const scale = 1 / (1 + z * .18);
  return [512 + x * 241 * scale, 512 + (GOAL.height * S / 2 - y) * 465 * scale - z * 5];
}
function line(a, b, color, width) {
  return `<path d="M${project(a)} L${project(b)}" stroke="${color}" stroke-width="${width}"/>`;
}
const positions = net.geometry.attributes.position;
const point = i => new Vector3().fromBufferAttribute(positions, i);
let art = '';
for (let i = 0; i < positions.count; i += 2) {
  art += line(point(i), point(i + 1), '#607984', 5);
}
const rods = frame.children.filter(o => o.geometry.type === 'CylinderGeometry');
for (const rod of rods.sort((a,b) => b.position.z - a.position.z)) {
  const offset = new Vector3(0, rod.geometry.parameters.height / 2, 0).applyQuaternion(rod.quaternion);
  const front = rod.position.z === 0;
  art += line(rod.position.clone().sub(offset), rod.position.clone().add(offset),
    front ? '#ffffff' : '#a4bbc4', front ? 36 : 15);
}

// Condensed capitals drawn on a 100 by 180 grid.
const letters = {
  S: 'M0 15Q0 0 15 0H85Q100 0 100 15V53H64V32H36V68L91 96Q100 100 100 112V165Q100 180 85 180H15Q0 180 0 165V126H36V148H64V115L9 86Q0 82 0 71Z',
  M: 'M0 180V0H38L56 78L74 0H112V180H80V85L63 145H49L32 85V180Z',
  A: 'M0 180L24 0H79L103 180H66L63 145H40L37 180ZM43 114H60L52 38Z',
  L: 'M0 0H37V147H91V180H0Z',
  P: 'M0 180V0H84Q100 0 100 16V99Q100 115 84 115H37V180ZM37 32V83H64V32Z',
  O: 'M0 17Q0 0 17 0H83Q100 0 100 17V163Q100 180 83 180H17Q0 180 0 163ZM37 33V147H63V33Z',
  E: 'M0 0H92V32H37V72H85V104H37V147H92V180H0Z',
};
for (const [word,y,fill] of [['SMALL',303,'white'],['POLES',522,'#aaff18']]) {
  let x = 0;
  const paths = [...word].map(ch => {
    const path = `<path transform="translate(${x} 0)" d="${letters[ch]}"/>`;
    x += ({M:112,A:103,L:91,E:92}[ch] ?? 100) + 10;
    return path;
  }).join('');
  const group = `transform="translate(529 ${y}) skewX(-9) scale(1.08 1.1) translate(${-(x-10)/2} 0)"`;
  art += `<g ${group} stroke="black" stroke-width="19">${paths}</g><g ${group} fill="${fill}" fill-rule="evenodd">${paths}</g>`;
}
for (const [name,size] of [['icon-512',512],['icon-192',192],['apple-touch-icon',180],['favicon',48],['icon-maskable',512],['Small-Poles-Icon',1024]]) {
  const pad = name === 'icon-maskable' ? 190 : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-${pad} -${pad} ${1024+2*pad} ${1024+2*pad}" stroke-linejoin="round" stroke-linecap="round"><rect x="-200" y="-200" width="1424" height="1424"/>${art}</svg>`;
  const path = size === 1024 ? name : 'public/' + name;
  execFileSync('inkscape', ['--pipe','-w',String(size),'--export-filename='+path+'.png','--export-png-color-mode=RGB_8'], {input:svg});
}
