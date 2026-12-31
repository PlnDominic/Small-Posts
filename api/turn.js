// Tells a phone which servers help it reach its friend. With a Cloudflare TURN key set on the
// project (environment only, never in the code), it also makes a short-lived pass for a relay, which
// carries the match when two mobile networks will not connect directly. Without one: STUN only.
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
const HOURS = 2;
const seen = new Map(); // per instance, forgotten when it sleeps
let day = '', today = 0;

const limited = (who) => {
  const now = Date.now(), d = new Date(now).toISOString().slice(0, 10);
  if (d !== day) { day = d; today = 0; seen.clear(); }
  const hits = (seen.get(who) ?? []).filter((t) => now - t < 3_600_000);
  hits.push(now); seen.set(who, hits);
  return hits.length > 20 || ++today > 500;
};
const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function GET(request) {
  const id = process.env.TURN_KEY_ID, token = process.env.TURN_KEY_API_TOKEN;
  if (!id || !token) return reply(200, { iceServers: STUN });
  const from = request.headers.get('sec-fetch-site');
  if (from && from !== 'same-origin') return reply(403);
  if (limited(request.headers.get('x-forwarded-for') ?? '')) return reply(200, { iceServers: STUN });
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: HOURS * 3600 }),
    });
    const made = res.ok ? await res.json() : null;
    return reply(200, { iceServers: Array.isArray(made?.iceServers) ? made.iceServers : STUN });
  } catch { return reply(200, { iceServers: STUN }); }
}
