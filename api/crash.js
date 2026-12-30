// Takes a crash report from the game and keeps it in the project's private Vercel Blob store.
// The store's token stays on the server (BLOB_READ_WRITE_TOKEN); nothing here is secret.
import { put, list, del } from '@vercel/blob';

const MOST = 4000; // bytes in one report
const KEEP_DAYS = 90;
const seen = new Map(); // per instance, forgotten when it sleeps: enough to stop one page flooding the store
let day = '', today = 0;

const limited = (who) => {
  const now = Date.now(), d = new Date(now).toISOString().slice(0, 10);
  if (d !== day) { day = d; today = 0; seen.clear(); }
  const hits = (seen.get(who) ?? []).filter((t) => now - t < 3_600_000);
  hits.push(now); seen.set(who, hits);
  return hits.length > 5 || ++today > 100;
};
const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 });
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return new Response(null, { status: 415 });
  const raw = await request.text();
  if (raw.length > MOST) return new Response(null, { status: 413 });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  if (!body || typeof body !== 'object' || !text(body.what, 300)) return new Response(null, { status: 400 });
  // the address is only used to count, in memory; it is never written down
  if (limited(request.headers.get('x-forwarded-for') ?? '')) return new Response(null, { status: 429 });
  const report = {
    at: new Date().toISOString(), what: text(body.what, 300), where: text(body.where, 1500),
    version: text(body.version, 40), screen: text(body.screen, 20), browser: text(body.browser, 250), setup: text(body.setup, 200),
  };
  await put(`crash/${report.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 1), { access: 'private', contentType: 'application/json', addRandomSuffix: true });
  if (Math.random() < 0.05) await tidy();
  return new Response(null, { status: 204 });
}

/** Reports older than the privacy page promises are removed. */
async function tidy() {
  const old = Date.now() - KEEP_DAYS * 86_400_000;
  const { blobs } = await list({ prefix: 'crash/', limit: 200 });
  const gone = blobs.filter((b) => new Date(b.uploadedAt).getTime() < old).map((b) => b.url);
  if (gone.length) await del(gone);
}
