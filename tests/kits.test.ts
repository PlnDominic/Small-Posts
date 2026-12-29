import { it, expect } from 'vitest';
import { KITS, rivals, clash, theirKit, apart } from '../src/web/kits';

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
