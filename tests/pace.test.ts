import { describe, expect, it } from 'vitest';
import { pacer, tooSoon, EVEN } from '../src/web/three/pace';

/** How many pictures a second get drawn on a screen that refreshes this often. */
function drawn(hz: number) {
  let last = 0, n = 0;
  for (let i = 1; i <= hz; i++) { const now = (i * 1000) / hz; if (!tooSoon(now - last)) { n++; last = now; } }
  return n;
}
const steps = (took: number, frames: number) => { const p = pacer(); let n = 0; for (let i = 0; i < frames; i++) if (p.tick(took)) n++; return n; };

describe('pace', () => {
  it('never holds a screen below 60 pictures a second', () => {
    expect(drawn(60)).toBe(60);
    expect(drawn(90)).toBe(90);
    expect(drawn(120)).toBe(60);
    expect(drawn(144)).toBe(72);
  });
  it('leaves a phone that keeps up alone', () => { expect(steps(1 / 60, 600)).toBe(0); });
  it('steps a slow phone down, even a very slow one', () => {
    expect(steps(1 / 30, 90)).toBe(1);
    expect(steps(1 / 3, 90)).toBe(1);
  });
  it('ignores time spent out of sight', () => { expect(steps(5, 600)).toBe(0); });
});

it('holds an even 30 on a screen that shows 60 or 120, once asked', () => {
  for (const hz of [60, 120]) {
    let last = 0, n = 0;
    for (let i = 1; i <= hz; i++) { const now = (i * 1000) / hz; if (!tooSoon(now - last, EVEN)) { n++; last = now; } }
    expect(n).toBeGreaterThanOrEqual(29);
    expect(n).toBeLessThanOrEqual(31);
  }
});
