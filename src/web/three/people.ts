// Original low-poly people: players, onlookers and the water seller.
import * as THREE from 'three';
import { ball3, box, capsule, cyl } from './kit';

export const SKINS = ['#6b3f24', '#7d4c2d', '#58331d', '#8a5a38'];

export interface Person {
  root: THREE.Group; body: THREE.Group;
  legs: [THREE.Group, THREE.Group]; arms: [THREE.Group, THREE.Group];
}

export function person(shirt: string, shorts: string, skin: string, shoes = '#f2efe8'): Person {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const limb = (x: number, y: number): THREE.Group => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); return g; };
  const legs: [THREE.Group, THREE.Group] = [limb(-0.14, 0.92), limb(0.14, 0.92)];
  for (const leg of legs) {
    leg.add(capsule(0.11, 0.26, shorts, 0, -0.2, 0), capsule(0.08, 0.34, skin, 0, -0.6, 0), box(0.16, 0.1, 0.3, shoes, 0, -0.87, 0.06));
  }
  const torso = capsule(0.23, 0.34, shirt, 0, 1.27, 0); torso.scale.z = 0.72;
  body.add(torso, box(0.38, 0.14, 0.26, shorts, 0, 0.95, 0), cyl(0.07, 0.08, 0.1, skin, 0, 1.68, 0));
  body.add(ball3(0.16, skin, 0, 1.84, 0), ball3(0.165, '#17100b', 0, 1.875, -0.025));
  const arms: [THREE.Group, THREE.Group] = [limb(-0.31, 1.5), limb(0.31, 1.5)];
  for (const arm of arms) arm.add(capsule(0.075, 0.14, shirt, 0, -0.1, 0), capsule(0.055, 0.34, skin, 0, -0.43, 0));
  return { root, body, legs, arms };
}

/** Running: legs and arms swing with distance covered. */
export function animate(p: Person, stride: number, amount: number) {
  const a = Math.sin(stride) * 0.9 * amount;
  p.legs[0].rotation.x = a; p.legs[1].rotation.x = -a;
  p.arms[0].rotation.x = -a * 0.8; p.arms[1].rotation.x = a * 0.8;
  p.body.position.y = Math.abs(Math.cos(stride)) * 0.07 * amount;
  p.body.rotation.x = 0.16 * amount;
}

export function cheer(p: Person, t: number, excited: boolean) {
  const jump = excited ? Math.abs(Math.sin(t * 8)) * 0.3 : 0;
  p.body.position.y = jump;
  p.arms[0].rotation.z = excited ? -2.6 : -0.08;
  p.arms[1].rotation.z = excited ? 2.6 : 0.08 + Math.max(0, Math.sin(t * 1.3)) * 0.5;
}
