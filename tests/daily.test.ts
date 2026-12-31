import { describe, it, expect } from 'vitest';
import { finish, streak, challenge } from '../src/game/daily';

describe('the daily challenge', () => {
  it('counts once a day, grows on the next day and breaks after a missed one', () => {
    let r = finish({ day: 0, streak: 0 }, 100, 3, 0);
    expect(r).toEqual({ day: 100, streak: 1 });
    expect(finish(r, 100, 3, 0)).toBe(r);
    r = finish(r, 101, 3, 0);
    expect(r.streak).toBe(2);
    expect(streak(r, 103)).toBe(0);
    expect(finish(r, 103, 3, 0).streak).toBe(1);
  });
  it('does not count a loss', () => {
    expect(challenge(100).text).toBe('Win a match');
    expect(finish({ day: 0, streak: 0 }, 100, 0, 1).streak).toBe(0);
  });
});
