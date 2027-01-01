// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { bridge } from '../mobile/bridge';

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('what the game tells the phone app', () => {
  it('says when a match ends, offers the reminder once, and shares through the app', async () => {
    const sent: string[] = [];
    document.body.innerHTML = '<div data-screen="full" hidden></div>';
    localStorage.clear();
    Object.assign(window, { ReactNativeWebView: { postMessage: (m: string) => sent.push(m) } });
    vi.stubGlobal('navigator', {});
    new Function(bridge)();
    const full = document.querySelector<HTMLElement>('[data-screen="full"]')!;
    for (let i = 0; i < 3; i++) {
      full.hidden = false; await settle();
      full.hidden = true; await settle();
    }
    expect(sent).toEqual(['fulltime', 'fulltime-ask', 'fulltime']);
    await (navigator as Navigator).share({ text: 'Beat that', url: 'https://small-poles.vercel.app' });
    expect(sent.at(-1)).toBe('share:Beat that https://small-poles.vercel.app');
    vi.unstubAllGlobals();
  });
});
