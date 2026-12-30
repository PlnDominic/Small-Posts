import { describe, it, expect, vi, beforeEach } from 'vitest';
const put = vi.fn(async () => ({}));
const del = vi.fn();
const list = vi.fn(async () => ({ blobs: [{ url: 'old', uploadedAt: '2000-01-01' }, { url: 'new', uploadedAt: new Date().toISOString() }], hasMore: false }));
vi.mock('@vercel/blob', () => ({ put, list, del }));
// @ts-expect-error: plain JavaScript function, run by Vercel
const { POST } = await import('../api/crash.js');

const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('https://game.example/api/crash', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': headers.ip ?? '1.1.1.1', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

describe('crash reports', () => {
  beforeEach(() => put.mockClear());
  it('keeps only the named fields, privately', async () => {
    expect((await call({ what: 'boom', where: 'x', name: 'Kofi' }, { ip: '2' })).status).toBe(204);
    const [path, saved, options] = put.mock.calls[0] as unknown as [string, string, { access: string }];
    expect(path).toMatch(/^crash\//);
    expect(options.access).toBe('private');
    expect(saved).not.toContain('Kofi');
    expect(saved).not.toContain('"2"');
  });
  it('turns away other sites, junk and oversized bodies', async () => {
    expect((await call({ what: 'x' }, { origin: 'https://evil.example', ip: '3' })).status).toBe(403);
    expect((await call('not json', { ip: '3' })).status).toBe(400);
    expect((await call({ what: 'x'.repeat(9000) }, { ip: '3' })).status).toBe(413);
    expect((await call({}, { ip: '3' })).status).toBe(400);
    expect(put).not.toHaveBeenCalled();
  });
  it('stops one address flooding it', async () => {
    const codes = [];
    for (let i = 0; i < 8; i++) codes.push((await call({ what: 'again' }, { ip: '4' })).status);
    expect(codes.filter((c) => c === 429).length).toBe(3);
  });
});

describe('the daily clean-up', () => {
  it('removes only reports past 90 days', async () => {
    // @ts-expect-error: plain JavaScript function, run by Vercel
    const { GET } = await import('../api/tidy.js');
    expect((await GET()).status).toBe(204);
    expect(del).toHaveBeenCalledWith(['old']);
  });
});
