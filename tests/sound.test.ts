import { describe, it, expect, vi } from 'vitest';
import { CROWD } from '../src/web/crowd-data';

describe('the crowd recordings', () => {
  it('are all MP3s with something in them', () => {
    for (const data of Object.values(CROWD)) {
      const bytes = atob(data);
      expect(bytes.length).toBeGreaterThan(5000);
      expect(bytes.startsWith('ID3') || bytes.charCodeAt(0) === 0xff).toBe(true);
    }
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
      resume = async () => {}; decodeAudioData = (_: ArrayBuffer, done: (b: object) => void) => done({ duration: 2 });
      createGain = node; createBiquadFilter = node; createOscillator = node; createBufferSource = node;
      createBuffer = (_: number, n: number) => { const d = new Float32Array(n); return { getChannelData: () => d }; };
    });
    const audio = await import('../src/web/audio');
    audio.unlockAudio(); await vi.dynamicImportSettled(); // the recordings are fetched at the first touch
    vi.advanceTimersByTime(2000);
    audio.ambience(true); expect(started).toBeGreaterThan(0);
    for (const e of ['kick', 'pass', 'tackle', 'post', 'net', 'goal', 'gutter', 'whistle', 'dark', 'over', 'foul', 'save', 'miss', 'head', 'volley', 'chip', 'skill'] as const) {
      const was = started; audio.play(e); expect(started).toBeGreaterThan(was);
    }
    audio.setVolume(0); const quiet = started; audio.play('goal'); audio.ambience(true); expect(started).toBe(quiet);
    vi.useRealTimers(); vi.unstubAllGlobals();
  });
});
