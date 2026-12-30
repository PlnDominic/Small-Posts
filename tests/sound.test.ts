import { describe, it, expect, vi } from 'vitest';
import { shout, claps, SHOUTS } from '../src/web/crowd-sound';

let seed = 1;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('the touchline voices', () => {
  it('makes every shout audible and never clipping', () => {
    for (const s of Object.values(SHOUTS)) {
      const x = shout(s, 8000, rand);
      expect(x.length).toBe(s.dur * 8000);
      const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), rms = Math.sqrt(x.reduce((t, v) => t + v * v, 0) / x.length);
      expect(peak).toBeLessThanOrEqual(0.91);
      expect(rms).toBeGreaterThan(0.05);
    }
  });
  it('makes claps', () => {
    const x = claps(1, 40, 8000, rand);
    expect(x.some((v) => Math.abs(v) > 0.05)).toBe(true);
    expect(x.every((v) => Math.abs(v) < 1.5)).toBe(true);
  });
});

describe('match sound', () => {
  it('plays every event and keeps the touchline going', async () => {
    vi.useFakeTimers();
    let started = 0;
    const node = (): any => new Proxy({ connect: (to: any) => to, start: () => started++, stop: () => {}, gain: param(), frequency: param(), Q: param(), playbackRate: param() }, {});
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    vi.stubGlobal('AudioContext', class {
      currentTime = 0; sampleRate = 8000; destination = node();
      resume = async () => {}; decodeAudioData = () => {};
      createGain = node; createBiquadFilter = node; createOscillator = node; createBufferSource = node;
      createBuffer = (_: number, n: number) => { const d = new Float32Array(n); return { getChannelData: () => d }; };
    });
    const audio = await import('../src/web/audio');
    audio.unlockAudio(); vi.advanceTimersByTime(2000); // the voices are made a little at a time
    audio.ambience(true); expect(started).toBeGreaterThan(0);
    for (const e of ['kick', 'pass', 'tackle', 'post', 'net', 'goal', 'gutter', 'whistle', 'dark', 'over', 'foul', 'save', 'miss', 'head', 'volley', 'chip', 'skill'] as const) {
      const was = started; audio.play(e); expect(started).toBeGreaterThan(was);
    }
    audio.setVolume(0); const quiet = started; audio.play('goal'); audio.ambience(true); expect(started).toBe(quiet);
    vi.useRealTimers(); vi.unstubAllGlobals();
  });
});
