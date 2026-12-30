// Removes crash reports and old match codes on the schedule the privacy page promises. Vercel runs it once a day (vercel.json).
// Calling it by hand only does the same early, so it holds no secret; once a day per instance is enough.
import { list, del } from '@vercel/blob';

const KEEP_DAYS = 90;
let ran = '';

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  if (ran === today) return new Response(null, { status: 204 });
  ran = today;
  // crash reports after 90 days; leftover match codes after one
  for (const [prefix, days] of [['crash/', KEEP_DAYS], ['rooms/', 1]]) {
    const old = Date.now() - days * 86_400_000;
    let cursor;
    do {
      const page = await list({ prefix, limit: 1000, cursor });
      const gone = page.blobs.filter((x) => new Date(x.uploadedAt).getTime() < old).map((x) => x.url);
      if (gone.length) await del(gone);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  return new Response(null, { status: 204 });
}
