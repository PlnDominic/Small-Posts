import { describe, it, expect } from 'vitest';
import { moodOf, reaction, supports } from '../src/game/crowd';
import { createState, step, noControls, FIELD, type State } from '../src/game/sim';

describe('the crowd', () => {
  const s = createState('normal', () => 0.5);
  it('cheers one side and groans with the other after a goal', () => {
    const mood = moodOf({ ...s, events: ['goal'], kickoff: 1 })!;
    expect(mood).toEqual({ kind: 'goal', by: 0 });
    expect(reaction(mood, 0)).toBe('cheer');
    expect(reaction(mood, 1)).toBe('despair');
  });
  it('holds its head at a near miss and claps a save', () => {
    const mine = s.players.findIndex((p) => p.team === 0);
    const near = moodOf({ ...s, events: ['miss'], lastPlayer: mine })!;
    expect([reaction(near, 0), reaction(near, 1)]).toEqual(['despair', null]);
    const save = moodOf({ ...s, events: ['save'], lastPlayer: mine })!;
    expect([reaction(save, 0), reaction(save, 1)]).toEqual(['despair', 'cheer']);
    expect(moodOf({ ...s, events: ['kick'] })).toBeNull();
  });
  it('is mostly on your side', () => {
    expect([0, 1, 2, 3, 4, 5].map(supports).filter((t) => t === 0).length).toBe(4);
  });
  it('knows a hard shot that goes just wide', () => {
    const shoot = (x: number, speed: number): State => {
      const g = createState('normal', () => 0.5);
      g.phase = 'play'; g.kickoff = 0;
      for (const p of g.players) p.pos = { x: 4, y: FIELD.h / 2 };
      g.ball = { pos: { x, y: 16 }, vel: { x: 0, y: -speed }, owner: null, lastTouch: 0, z: 0, vz: 0, spin: 0 };
      for (let i = 0; i < 90 && !g.events.includes('miss'); i++) step(g, noControls(), 1 / 60);
      return g;
    };
    expect(shoot(FIELD.w / 2 + createState('normal').rules.goalHalf + 4, 60).events).toContain('miss');
    expect(shoot(FIELD.w - 3, 60).events).not.toContain('miss');
  });
});

it('cheers the player doing a skill even if the last passer was an opponent', () => {
  const s = createState();
  s.events = ['skill'];
  s.ball.owner = s.players.find(p => p.team === 1)!;
  s.lastPlayer = 0;
  const skill = moodOf(s)!;
  expect(reaction(skill, 1)).toBe('cheer');
  expect(reaction(skill, 0)).toBeNull();
  s.ball.owner = null;
  expect(moodOf(s)?.by).toBe(0);
});
