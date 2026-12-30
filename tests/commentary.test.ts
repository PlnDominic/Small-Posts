import { describe, it, expect } from 'vitest';
import { LINES, line, momentOf, type Lang, type Moment } from '../src/game/commentary';

const who = { name: 'Kofi', team: 'Blue', score: '2-1' };
describe('commentary', () => {
  it('has lines for every moment in both languages, with every blank filled', () => {
    expect(Object.keys(LINES.pidgin)).toEqual(Object.keys(LINES.english));
    for (const lang of ['pidgin', 'english'] as Lang[])
      for (const m of Object.keys(LINES[lang]) as Moment[]) {
        expect(LINES[lang][m].length).toBeGreaterThan(1);
        for (let i = 0; i < LINES[lang][m].length; i++) {
          const said = line(lang, m, who, i / LINES[lang][m].length);
          expect(said).not.toMatch(/[{}\u2013\u2014]/);
        }
      }
  });
  it('picks the moment from the step', () => {
    const players = [{ team: 0 }, { team: 1 }];
    const at = (events: string[], extra = {}) => momentOf({ events, phase: 'play', kickoff: 1, scorer: 0, players, ...extra }, 'play');
    expect(at(['goal', 'net'])).toBe('goal');
    expect(at(['goal'], { scorer: 1 })).toBe('own');
    expect(at(['whistle'], { phase: 'half' })).toBe('half');
    expect(at(['miss', 'gutter'])).toBe('gutter');
    expect(at(['kick'])).toBeNull();
  });
});
