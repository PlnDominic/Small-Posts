import { describe, it, expect, vi } from 'vitest';

const kept = new Map<string, { body: string; uploadedAt: Date }>();
vi.mock('@vercel/blob', () => ({
  put: async (path: string, body: string) => { kept.set(path, { body, uploadedAt: new Date() }); },
  get: async (path: string) => { const b = kept.get(path); return b ? { stream: new Response(b.body).body } : null; },
  del: async (paths: string | string[]) => { for (const p of [paths].flat()) kept.delete(p); },
  list: async ({ prefix }: { prefix: string }) => ({ blobs: [...kept].filter(([p]) => p.startsWith(prefix)).map(([pathname, b]) => ({ pathname, uploadedAt: b.uploadedAt })) }),
}));
// @ts-expect-error: a plain server function, no types
const { GET, POST } = await import('../api/room.js');

const URL_ = 'https://x.vercel.app/api/room';
const wait = async (open: string) => (await (await POST(new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ offer: 'v=0 test', open }) }))).json()).code as string;
const find = (v: string) => GET(new Request(`${URL_}?want=match&v=${v}`));

describe('finding a player', () => {
  it('hands a waiting player to one person only, on the same version', async () => {
    const code = await wait('abc');
    expect((await find('other')).status).toBe(404);
    expect((await (await find('abc')).json()).code).toBe(code);
    expect((await find('abc')).status).toBe(404);
  });
  it('passes over someone who stopped waiting long ago', async () => {
    const code = await wait('old');
    kept.get(`rooms/waiting/old/${code}`)!.uploadedAt = new Date(Date.now() - 600_000);
    expect((await find('old')).status).toBe(404);
  });
});
