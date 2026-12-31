import { describe, it, expect } from 'vitest';
import { createState, invite, step, noControls, FIELD, type State } from '../src/game/sim';
import { pack, unpack, cleanControls, hold, used } from '../src/game/online';
import { rules } from '../src/game/rules';

const match = () => createState('normal', () => 0.5, { ...rules, halfTime: false });
const run = (s: State, seconds: number, mine = noControls(), theirs = noControls()) => { for (let i = 0; i < seconds * 60; i++) step(s, mine, 1 / 60, theirs); };

describe('playing a friend', () => {
  it('waits for the friend to kick off and lets them move their own player', () => {
    const s = match();
    s.kickoff = 1; invite(s);
    s.phase = 'ready'; s.timer = 3;
    step(s, noControls(), 1 / 60, { ...noControls(), pass: true });
    expect(s.phase).toBe('play');
    const i = s.friend!.active, before = { ...s.players[i]!.pos };
    expect(s.players[i]!.team).toBe(1);
    run(s, 0.5, noControls(), { ...noControls(), move: { x: 1, y: 0 } });
    expect(s.players[s.friend!.active]!.pos.x).toBeGreaterThan(before.x + 2);
  });
  it('lets the friend shoot the other way', () => {
    const s = match();
    invite(s); s.phase = 'play'; s.kickoff = 1;
    const i = s.friend!.active, p = s.players[i]!;
    p.pos = { x: FIELD.w / 2, y: FIELD.h - 40 }; p.face = { x: 0, y: 1 };
    for (const o of s.players) if (o.team === 0) o.pos = { x: 5, y: 40 }; // the back now stands in the middle: out of the way
    s.ball.owner = p; s.ball.pos = { x: p.pos.x, y: p.pos.y + 2 }; s.ball.lastTouch = 1;
    step(s, noControls(), 1 / 60, { ...noControls(), shoot: 0.8, move: { x: 0, y: 1 } });
    run(s, 0.3);
    expect(s.ball.vel.y).toBeGreaterThan(20);
  });
  it('shows the guest the same match turned round', () => {
    const host = match(); invite(host); run(host, 3, { ...noControls(), pass: true });
    host.score = [2, 1];
    const guest = match();
    expect(unpack(JSON.parse(JSON.stringify(pack(host, ['kick']))), guest)).toBe(true);
    const half = host.players.length / 2;
    expect(guest.score).toEqual([1, 2]);
    expect(guest.players[0]!.pos.x).toBeCloseTo(host.players[half]!.pos.x, 1);
    expect(guest.players[0]!.pos.y).toBeCloseTo(FIELD.h - host.players[half]!.pos.y, 1);
    expect(guest.players[guest.active]!.team).toBe(0);
    expect(guest.events).toEqual(['kick']);
  });
  it('refuses junk and tames controls', () => {
    const s = match();
    for (const bad of [null, {}, { p: [1], b: [], m: [], msg: '', e: [], w: null }]) expect(unpack(bad, s)).toBe(false);
    const c = cleanControls({ move: { x: 50, y: 0 }, shoot: 9, pass: 'yes', power: NaN });
    expect([c.move.x, c.shoot, c.pass, c.power]).toEqual([1, 1, false, 0]);
    expect(cleanControls(undefined).move).toEqual({ x: 0, y: 0 });
  });
  it('keeps a press until a step has used it', () => {
    const pressed = hold(noControls(), { ...noControls(), pass: true, power: 0.5 });
    const later = hold(pressed, { ...noControls(), move: { x: 1, y: 0 } });
    expect([later.pass, later.power, later.move.x]).toEqual([true, 0.5, 1]);
    expect(used(later).pass).toBe(false);
  });
});
