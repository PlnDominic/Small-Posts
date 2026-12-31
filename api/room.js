// Lets two phones find each other. The host leaves a connection offer under a short code, the friend
// leaves an answer, and after that the match runs straight between the two. Offers hold internet
// addresses, so they are stored privately, removed once used, and tidied away after a day.
import { put, get, del, list } from '@vercel/blob';
import { randomInt } from 'node:crypto';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// who is waiting for any opponent, apart by game version
const POOL = /^[\w.-]{0,40}$/, WAITING = 150_000;
const pool = (v) => `rooms/waiting/${v || 'any'}/`;
const CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const MOST = 12_000, FRESH = 10 * 60_000;
const seen = new Map(); // per instance, forgotten when it sleeps
let day = '', rooms = 0;

const limited = (key, most) => {
  const now = Date.now(), d = new Date(now).toISOString().slice(0, 10);
  if (d !== day) { day = d; rooms = 0; seen.clear(); }
  const hits = (seen.get(key) ?? []).filter((t) => now - t < 3_600_000);
  hits.push(now); seen.set(key, hits);
  return hits.length > most;
};
const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const path = (code, kind) => `rooms/${code}/${kind}.json`;
const sdp = (v) => typeof v === 'string' && v.startsWith('v=0') && v.length <= MOST;
async function read(code, kind) {
  const found = await get(path(code, kind), { access: 'private', useCache: false });
  if (!found) return null;
  const kept = await new Response(found.stream).json();
  return Date.now() - kept.at < FRESH ? kept.sdp : null;
}
const write = (code, kind, value) => put(path(code, kind), JSON.stringify({ at: Date.now(), sdp: value }), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false });

/** Hand out the longest-waiting code once, and clear away the ones nobody is behind any more. */
async function match(v, who) {
  if (!POOL.test(v)) return reply(400);
  if (limited(`match ${who}`, 40)) return reply(429);
  const { blobs } = await list({ prefix: pool(v), limit: 50 });
  for (const b of blobs.sort((a, c) => new Date(a.uploadedAt) - new Date(c.uploadedAt))) {
    const code = b.pathname.slice(pool(v).length);
    await del(b.pathname);
    if (CODE.test(code) && Date.now() - new Date(b.uploadedAt).getTime() < WAITING) return reply(200, { code });
  }
  return reply(404);
}

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (origin && URL.parse(origin)?.host !== new URL(request.url).host) return reply(403);
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return reply(415);
  const raw = await request.text();
  if (raw.length > MOST + 200) return reply(413);
  let body;
  try { body = JSON.parse(raw); } catch { return reply(400); }
  const who = request.headers.get('x-forwarded-for') ?? '';
  if (body && sdp(body.offer)) {
    if (limited(`new ${who}`, 10) || ++rooms > 100) return reply(429);
    const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    await write(code, 'offer', body.offer);
    if (typeof body.open === 'string' && POOL.test(body.open))
      await put(`${pool(body.open)}${code}`, '1', { access: 'private', contentType: 'text/plain', addRandomSuffix: false });
    return reply(200, { code });
  }
  if (body && CODE.test(body.code) && sdp(body.answer)) {
    if (limited(`join ${who}`, 20)) return reply(429);
    if (!(await read(body.code, 'offer'))) return reply(404);
    try { await write(body.code, 'answer', body.answer); } catch { return reply(409); } // someone else got there first
    return reply(204);
  }
  return reply(400);
}

export async function GET(request) {
  const q = new URL(request.url).searchParams, code = q.get('code') ?? '', want = q.get('want');
  const who = request.headers.get('x-forwarded-for') ?? '';
  if (want === 'match') return match(q.get('v') ?? '', who);
  if (!CODE.test(code) || (want !== 'offer' && want !== 'answer')) return reply(400);
  if (limited(`look ${who}`, 200)) return reply(429);
  const found = await read(code, want);
  if (!found) return reply(404);
  if (want === 'answer') await del([path(code, 'offer'), path(code, 'answer')]);
  return reply(200, { sdp: found });
}
