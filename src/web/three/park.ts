// The choice of park and time of day. The neighbourhood stays; the ground, the fence,
// the lamps and the light change with it.
import * as THREE from 'three';
import { FIELD } from '../../game/sim';
import { S, box, cyl, mat, paint } from './kit';
import { ground } from './textures';
import { pitchLines } from './street';

export const PARKS = [['sand', 'Community park'], ['clay', 'School park'], ['astro', 'Astro turf'], ['accra', 'Accra'], ['kumasi', 'Kumasi'], ['bibiani', 'Enchi'], ['village', 'Village'], ['market', 'Market']] as const;
export type Park = (typeof PARKS)[number][0];

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S;

export function parks(scene: THREE.Scene) {
  const floor = scene.getObjectByName('ground') as THREE.Mesh;
  const floors = new Map<Park, THREE.MeshStandardMaterial>([['sand', floor.material as THREE.MeshStandardMaterial]]);

  // a small-sided cage: posts, rails and netting round three sides, low enough to see the houses
  const cage = new THREE.Group();
  const net = paint(128, 128, (c) => {
    c.strokeStyle = 'rgba(225,235,240,.75)'; c.lineWidth = 3;
    for (let i = 0; i <= 128; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); }
  });
  const mesh = (length: number, x: number, z: number, turn: number) => {
    const map = net?.clone() ?? null;
    if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(length / 0.8, 3.4); map.needsUpdate = true; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(length, 3.4), new THREE.MeshBasicMaterial({ map, color: '#aab8c0', transparent: true, opacity: map ? 0.5 : 0, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, 1.7, z); m.rotation.y = turn; cage.add(m, box(turn ? 0.07 : length, 0.07, turn ? length : 0.07, '#2c3138', x, 3.4, z, false));
  };
  mesh(HZ * 2 + 1.6, -HX - 1.2, 0, Math.PI / 2);
  for (const z of [-HZ - 0.8, HZ + 0.8]) mesh(HX * 2 + 2.4, 0, z, 0);
  for (let z = -HZ - 0.8; z <= HZ + 0.9; z += (HZ * 2 + 1.6) / 8) cage.add(cyl(0.05, 0.05, 3.5, '#2c3138', -HX - 1.2, 1.75, z));

  // floodlights on poles, with a glow round each head after dark
  const lamps = new THREE.Group(), glows = new THREE.Group();
  const lens = new THREE.MeshStandardMaterial({ color: '#f4f7ff', emissive: '#e8f0ff', emissiveIntensity: 0 });
  const dot = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(225,236,255,.55)'); g.addColorStop(1, 'rgba(225,236,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const halo = new THREE.SpriteMaterial({ map: dot, transparent: true, opacity: dot ? 0.9 : 0, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const z of [-HZ * 0.66, 0, HZ * 0.66]) {
    const x = -HX - 1.6;
    lamps.add(cyl(0.08, 0.12, 5.6, '#3a4048', x, 2.8, z), box(0.3, 0.3, 1.1, '#20242a', x + 0.1, 5.6, z));
    for (const dz of [-0.3, 0.3]) {
      const head = box(0.08, 0.22, 0.34, '#f4f7ff', x + 0.28, 5.6, z + dz, false); head.material = lens; lamps.add(head);
      const glow = new THREE.Sprite(halo); glow.position.set(x + 0.45, 5.6, z + dz); glow.scale.setScalar(1.7); glows.add(glow);
    }
  }
  scene.add(cage, lamps, glows);

  const panes = mat('#1c252c'); // every house window shares this paint
  const plain = new Map<Park, THREE.MeshStandardMaterial>(); // the same ground with no pitch marked on it
  function apply(park: Park, night: boolean, unmarked = false) {
    const from = unmarked ? plain : floors;
    let m = from.get(park);
    if (!m) from.set(park, (m = ground(52, 72, HX + 1.2, unmarked ? [] : pitchLines(), 768, park)));
    if (park === 'astro') m.userData.lineDim.value = night ? .54 : 0;
    floor.material = m;
    cage.visible = park === 'astro';
    lamps.visible = park === 'astro' || night;
    glows.visible = night;
    lens.emissiveIntensity = night ? 2.4 : 0;
    panes.emissive.set(night ? '#ffb45e' : '#000000'); // somebody is home
    panes.emissiveIntensity = night ? 0.7 : 0;
  }
  apply('sand', false);
  return apply;
}
