import { describe, it, expect, vi, afterEach } from 'vitest';
// @ts-expect-error: a plain server function, no types
import { GET } from '../api/turn.js';

const ask = (headers: Record<string, string> = {}) => GET(new Request('https://x.vercel.app/api/turn', { headers }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('helper servers for playing a friend', () => {
  it('gives only the public-address server when no relay key is set', async () => {
    const { iceServers } = await (await ask()).json();
    expect(iceServers).toEqual([{ urls: ['stun:stun.cloudflare.com:3478'] }]);
  });
  it('passes on a short-lived relay pass, and never the key', async () => {
    vi.stubEnv('TURN_KEY_ID', 'key'); vi.stubEnv('TURN_KEY_API_TOKEN', 'not-a-real-token');
    const relay = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ iceServers: relay }), { status: 201 })));
    const body = await (await ask({ 'sec-fetch-site': 'same-origin' })).text();
    expect(JSON.parse(body).iceServers).toEqual(relay);
    expect(body).not.toContain('not-a-real-token');
    expect((await ask({ 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  });
  it('says whether a relay can be had without giving the pass away', async () => {
    const check = async () => (await GET(new Request('https://x.vercel.app/api/turn?check', { headers: { 'sec-fetch-site': 'none' } }))).text();
    expect(JSON.parse(await check())).toEqual({ relay: false, why: 'no key is set' });
    vi.stubEnv('TURN_KEY_ID', 'key'); vi.stubEnv('TURN_KEY_API_TOKEN', 'not-a-real-token');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ iceServers: [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'secret-pass' }] }), { status: 201 })));
    const good = await check();
    expect(JSON.parse(good)).toEqual({ relay: true, why: 'ready' });
    expect(good).not.toContain('secret-pass');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 401 })));
    expect(JSON.parse(await check())).toEqual({ relay: false, why: 'Cloudflare answered 401' });
  });
});
