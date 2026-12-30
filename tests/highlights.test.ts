import { describe, expect, it } from 'vitest';
import { keepMoment, caption, KEPT, type Moment } from '../src/web/highlights';

const m = (kind: Moment<number>['kind'], who = 'Ama'): Moment<number> => ({ kind, who, clock: '0:10', frames: [] });

describe('highlights', () => {
  it('keeps goals when skills pile up', () => {
    let list: Moment<number>[] = [m('Goal', 'first')];
    for (let i = 0; i < KEPT + 3; i++) list = keepMoment(list, m('Skill'));
    expect(list).toHaveLength(KEPT);
    expect(list[0]!.who).toBe('first');
  });
  it('drops the oldest goal when all are goals', () => {
    let list: Moment<number>[] = [];
    for (let i = 0; i <= KEPT; i++) list = keepMoment(list, m('Goal', String(i)));
    expect(list[0]!.who).toBe('1');
  });
  it('names the moment', () => expect(caption(m('Tackle'))).toBe('TACKLE · Ama · 0:10'));
});
