import { describe, expect, it, vi } from 'vitest';

// a stand-in for the browser's sound: it only counts what is started
let started = 0, stopped = 0;
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
const node = () => ({ type: '', gain: param(), frequency: param(), Q: param(), playbackRate: param(), buffer: null, connect(next: unknown) { return next; }, disconnect() { stopped++; }, start() { started++; }, stop() {}, context: ctx });
const ctx = { currentTime: 0, sampleRate: 8000, createOscillator: () => node(), createGain: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node(), createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }) };
vi.mock('../src/web/audio', () => ({ output: () => ({ ctx, master: node() }) }));

const { music, intro, footsteps, groundOf } = await import('../src/web/music');

describe('sound made for the game', () => {
  it('the menu tune starts once and stops when told', () => {
    vi.useFakeTimers();
    music(true); const first = started; expect(first).toBeGreaterThan(0);
    music(true); expect(started).toBe(first);
    for (let t = 0.09; t < 40; t += 0.09) { ctx.currentTime = t; vi.advanceTimersByTime(90); }
    expect(started).toBeGreaterThan(first + 300); // round the whole loop and on
    music(false); expect(stopped).toBe(1); vi.advanceTimersByTime(1000);
    const after = started; vi.advanceTimersByTime(2000);
    expect(started).toBe(after); expect(stopped).toBe(1);
    vi.useRealTimers();
  });

  it('the opening tune plays once, and the menu songs wait for it to finish', () => {
    vi.useFakeTimers();
    ctx.currentTime = 100; const before = started;
    intro('open'); const tune = started; expect(tune).toBeGreaterThan(before + 30);
    music(true); expect(started).toBe(tune);
    ctx.currentTime = 120; music(true); expect(started).toBeGreaterThan(tune);
    music(false);
    vi.useRealTimers();
  });

  it('feet are heard as they run, and each ground has its own', () => {
    const p = { step: 0, vel: { x: 20, y: 0 }, down: 0, lunge: 0, pos: { x: 0, y: 0 } };
    footsteps([p], 0, p.pos, 'sand'); const before = started;
    p.step = 3.7; footsteps([p], 0, p.pos, 'sand');
    expect(started).toBeGreaterThan(before);
    const quiet = started; p.vel = { x: 0, y: 0 }; p.step = 7.4; footsteps([p], 0, p.pos, 'sand');
    expect(started).toBe(quiet);
    expect([groundOf('astro', true), groundOf('sand', false), groundOf('kumasi', false), groundOf('market', false), groundOf('clay', true)]).toEqual(['astro', 'sand', 'clay', 'gravel', 'wet']);
  });
});
