import { describe, it, expect } from 'vitest';
import { person, pose } from '../src/web/three/people';
import { clean, defaults } from '../src/web/three/look';
import { BIBS } from '../src/web/kits';
import * as THREE from 'three';

const worn = (bib: string) => {
  const found: THREE.SkinnedMesh[] = [];
  person({ shirt: '#1155cc', shorts: '#222222', skin: '#553322', bib }).root.traverse((o) => { if (o.userData.bib) found.push(o as THREE.SkinnedMesh); });
  return found;
};

describe('bibs', () => {
  it('goes over the shirt only when asked for', () => {
    expect(worn('')).toHaveLength(0);
    const [over] = worn(BIBS[1].color);
    expect(over!.geometry.index!.count).toBeGreaterThan(300);
  });
  it('keeps the bib on the shirt as the waist folds and the arms move', () => {
    const p = person({ shirt: '#1155cc', shorts: '#222222', skin: '#553322', number: 7, bib: BIBS[9].color });
    const shirt = p.root.children[0] as THREE.SkinnedMesh;
    const over = shirt.children.find(child => child.userData.bib) as THREE.SkinnedMesh;
    expect(over.skeleton).toBe(shirt.skeleton);
    expect(over.morphTargetInfluences).toBe(shirt.morphTargetInfluences);
    expect(over.geometry.morphAttributes.position).toHaveLength(2);
    const rest = over.geometry.getAttribute('rest');
    const positions = shirt.geometry.getAttribute('position');
    const key = (a: typeof rest, i: number) => [a.getX(i), a.getY(i), a.getZ(i)].join(',');
    const points = new Map<string, number>();
    for (let i = 0; i < positions.count; i++) if (p.root.userData.region[i] === 1) points.set(key(positions, i), i);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const movement of [{ speed: 6, stride: 2.5 }, { kick: .6 }, { cheer: true }]) {
      pose(p, movement);
      p.root.updateMatrixWorld(true);
      let gap = 0;
      for (let i = 0; i < rest.count; i++) {
        const source = points.get(key(rest, i))!;
        over.getVertexPosition(i, a);
        shirt.getVertexPosition(source, b);
        gap = Math.max(gap, a.distanceTo(b));
      }
      expect(gap).toBeLessThan(.011);
    }
  });
  it('keeps orange in its original slot and saves turquoise and black for individual players', () => {
    for (const [slot, name] of [[1, 'Orange'], [10, 'Turquoise'], [11, 'Black']] as const) {
      expect(BIBS[clean({ bib: slot }, 0).bib].name).toBe(name);
    }
  });
  it('is kept with a player and checked when read back', () => {
    expect(defaults(0).bib).toBe(0);
    expect(clean({ bib: 3 }, 0).bib).toBe(3);
    expect(clean({ bib: 99 }, 0).bib).toBe(0);
  });
});
