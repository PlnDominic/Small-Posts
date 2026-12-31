import { expect, it, vi } from 'vitest';
import { report, watch } from '../src/web/report';

it('respects opt-out, removes link secrets and addresses, and caps duplicate and repeated reports', () => {
  const send = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', new URL('https://small-poles.vercel.app'));
  vi.stubGlobal('navigator', { userAgent: 'test' });
  vi.stubGlobal('innerHeight', 320);
  vi.stubGlobal('innerWidth', 640);
  vi.stubGlobal('addEventListener', vi.fn());
  try {
    let enabled = false;
    watch(() => enabled, () => 'sand');
    report('disabled');
    expect(send).not.toHaveBeenCalled();
    enabled = true;
    const error = 'player@example.org https://example.org/?code=private';
    report(error, 'at https://example.org/#access_token=private');
    report(error);
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(send.mock.calls)).not.toMatch(/private|player@/);
    for (const what of ['two', 'three', 'four']) report(what);
    expect(send).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
