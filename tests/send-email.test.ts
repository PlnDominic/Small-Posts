import { describe, it, expect, vi, afterEach } from 'vitest';
// @ts-expect-error: the tests run in Node; the game itself has no Node types
import { createHmac } from 'node:crypto';

const sent: any[] = [];
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: async (m: any) => { sent.push(m); } }) } }));
// @ts-expect-error: a plain JavaScript function on the server
import { POST } from '../api/send-email.js';

const env = (globalThis as any).process.env;
const SECRET = 'v1,whsec_' + btoa('a-test-secret-of-some-length-1234');
const call = (body: object, secret = SECRET, at = Math.floor(Date.now() / 1000)) => {
  const raw = JSON.stringify(body);
  const sig = createHmac('sha256', (globalThis as any).Buffer.from(secret.replace('v1,whsec_', ''), 'base64')).update(`m1.${at}.${raw}`).digest('base64');
  return POST(new Request('https://x.test/api/send-email', { method: 'POST', body: raw, headers: { 'webhook-id': 'm1', 'webhook-timestamp': String(at), 'webhook-signature': `v1,${sig}` } }));
};
const signup = { user: { email: 'new@example.com' }, email_data: { email_action_type: 'signup', token_hash: 'abc', redirect_to: 'https://small-poles.vercel.app/' } };

afterEach(() => { sent.length = 0; delete env.SEND_EMAIL_HOOK_SECRET; delete env.GMAIL_USER; delete env.GMAIL_APP_PASSWORD; });
const setUp = () => { env.SEND_EMAIL_HOOK_SECRET = SECRET; env.GMAIL_USER = 'game@example.com'; env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop'; };

describe('account emails', () => {
  it('sends the confirmation link for a signed call', async () => {
    setUp();
    expect((await call(signup)).status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('new@example.com');
    expect(sent[0].text).toContain('https://nrveiadqpepdkngthkvy.supabase.co/auth/v1/verify?token=abc&type=signup&redirect_to=https%3A%2F%2Fsmall-poles.vercel.app%2F');
  });
  it('sends nothing for a forged or stale call, or before it is set up', async () => {
    expect((await call(signup)).status).toBe(500);
    setUp();
    expect((await call(signup, 'v1,whsec_' + btoa('someone-else-entirely-guessing-00'))).status).toBe(401);
    expect((await call(signup, SECRET, Math.floor(Date.now() / 1000) - 3600)).status).toBe(401);
    expect(sent).toHaveLength(0);
  });
});
