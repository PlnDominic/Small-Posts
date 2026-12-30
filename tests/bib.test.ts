import { describe, it, expect } from 'vitest';
import { person } from '../src/web/three/people';
import { clean, defaults } from '../src/web/three/look';
import { BIBS } from '../src/web/kits';
import type * as THREE from 'three';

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
  it('is kept with a player and checked when read back', () => {
    expect(defaults(0).bib).toBe(0);
    expect(clean({ bib: 3 }, 0).bib).toBe(3);
    expect(clean({ bib: 99 }, 0).bib).toBe(0);
  });
});
