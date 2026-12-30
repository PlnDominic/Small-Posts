import { it, expect } from 'vitest';
import { KITS, rivals, clash, theirKit, apart, cloth, PATTERNS } from '../src/web/kits';

it('always gives the other side a kit that cannot be taken for yours', () => {
  for (const mine of KITS) {
    expect(rivals(mine).length).toBeGreaterThanOrEqual(3);
    for (let pick = -1; pick < KITS.length; pick++)
      for (const surprise of [0, 0.3, 0.71, 0.999]) {
        const theirs = theirKit(mine, pick, surprise);
        expect(clash(mine, theirs)).toBe(false);
        expect(apart(mine.main, theirs.main)).toBeGreaterThanOrEqual(50);
      }
  }
});
it('keeps your pick for them when it is clear enough', () => expect(theirKit(KITS[0], 1, 0).name).toBe('Red'));
it('treats a kit as clashing with itself', () => expect(KITS.every((k) => clash(k, k))).toBe(true));
it('has no striped, hooped, sashed or banded shirt', () => {
  for (const bad of ['stripes', 'hoops', 'sash', 'band', 'panels']) expect(PATTERNS as readonly string[]).not.toContain(bad);
  expect(KITS.length).toBe(19);
  expect(new Set(KITS.map((k) => k.name)).size).toBe(19);
});

it('appends the reference kits without moving saved kit selections', () => {
  expect(KITS.slice(12).map(k => k.name)).toEqual(['Ivory', 'Cobalt', 'Pearl', 'Lagoon', 'Surge', 'Jade', 'Slate']);
  for (const kit of KITS.slice(15)) {
    expect(cloth(kit)).toContain(kit.main);
    expect(cloth(kit)).toContain(kit.second);
    expect(kit.socks).toBe('#fafbfc');
  }
  expect(cloth(KITS[17])).toContain('#f4f5f6');
});
