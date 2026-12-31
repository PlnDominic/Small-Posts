import { describe, it, expect } from 'vitest';
import { createState, FIELD } from '../src/game/sim';
import { turned } from '../src/web/frames';

describe('changing ends', () => {
  it('swaps the ends without touching the match or the gutter side', () => {
    const s = createState('normal'), t = turned(s);
    expect(t.players[0]!.pos).toEqual({ x: s.players[0]!.pos.x, y: FIELD.h - s.players[0]!.pos.y });
    expect(t.players[0]!.face.y).toBe(-s.players[0]!.face.y);
    expect(turned(t).players[0]!.pos).toEqual(s.players[0]!.pos);
  });
});
