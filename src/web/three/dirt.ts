// Dust picked up from the ground: how much each point of a body has, and what colour the place makes it.
// It builds up where a fall or a slide touched down, stays for the match and starts clean in the next.
import * as THREE from 'three';

/** Colour of the ground's dust, and how much of it sticks. Turf barely marks a shirt. */
const GROUND: Record<string, [string, number]> = {
  sand: ['#8f6a40', 1], clay: ['#8a3d1f', 1], astro: ['#33362c', 0.18], accra: ['#85613a', 1],
  kumasi: ['#8a4022', 1], bibiani: ['#7c381e', 1], village: ['#8c4524', 1], market: ['#7d5636', 1],
};
export const dust = { value: new THREE.Vector4(0, 0, 0, 0) };
export function setDust(place: string) {
  const [hex, much] = GROUND[place] ?? GROUND.sand!;
  const c = new THREE.Color(hex);
  dust.value.set(c.r, c.g, c.b, much);
}

/** Smooth lumps about a hand across, so marks come in patches and never in lines. */
function patch(x: number, y: number, z: number) {
  const at = (i: number, j: number, k: number) => { const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  const s = 11, X = x * s, Y = y * s, Z = z * s, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z);
  const e = (t: number) => t * t * (3 - 2 * t), u = e(X - i), v = e(Y - j), w = e(Z - k), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(at(i, j, k), at(i + 1, j, k), u), mix(at(i, j + 1, k), at(i + 1, j + 1, k), u), v),
    mix(mix(at(i, j, k + 1), at(i + 1, j, k + 1), u), mix(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w);
}

/**
 * Add one fall or slide to a body. `position` and `region` are the standing figure (region 0 skin,
 * 1 shirt, 2 shorts, 3 socks, 4 boots; hair and face stay clean). `side` is the hip that slid.
 */
export function soil(amount: Float32Array, position: ArrayLike<number>, region: ArrayLike<number>, how: 'fall' | 'slide', side: 1 | -1) {
  for (let i = 0; i < amount.length; i++) {
    const r = region[i]!, x = position[i * 3]!, y = position[i * 3 + 1]!, z = position[i * 3 + 2]!;
    if (r > 4 || y > 1.5) continue;
    const arm = Math.abs(x) > 0.27, front = z > 0, legs = y < 1.02;
    const touched = how === 'fall' // forwards: knees, front and forearms
      ? (arm ? 0.75 : y > 0.36 && y < 0.64 && front ? 1 : front ? (legs ? 0.7 : 0.8) : 0.15)
      // a slide: the seat, the back of the legs and the side they went down on
      : (arm ? (x * side > 0 ? 0.5 : 0) : legs ? (x * side > 0 ? 0.95 : front ? 0.3 : 0.7) : y < 1.25 && !front ? 0.55 : x * side > 0.09 ? 0.4 : 0);
    if (!touched) continue;
    const lump = patch(x + amount.length % 7, y, z);
    amount[i] = Math.min(1, amount[i]! + touched * (0.06 + Math.max(0, Math.min(1, (lump - 0.32) * 2.6))) * (r === 4 ? 0.3 : r === 0 ? 0.22 : 0.8));
  }
}
