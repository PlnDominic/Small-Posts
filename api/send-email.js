// Sends the account emails (confirm your address, reset your password) through Gmail. Supabase calls
// this as its "Send Email" hook and signs each call; anything unsigned is refused, so it cannot be
// used to send mail from outside. Needs GMAIL_USER, GMAIL_APP_PASSWORD and SEND_EMAIL_HOOK_SECRET,
// set on the project (environment only, never in the code).
import { createHmac, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';

const SUPABASE_URL = 'https://nrveiadqpepdkngthkvy.supabase.co'; // public, the same as in the game
const MOST = 20_000, FRESH = 300; // bytes in one call, and how many seconds old it may be

const MAILS = {
  signup: ['Confirm your Small Poles account', 'Tap to confirm your email, then log in and play.', 'Confirm my email'],
  recovery: ['Reset your Small Poles password', 'Tap to choose a new password.', 'Choose a new password'],
  magiclink: ['Your Small Poles log in link', 'Tap to log in.', 'Log in'],
  invite: ['You are invited to Small Poles', 'Tap to accept the invitation.', 'Accept'],
  email: ['Your Small Poles log in link', 'Tap to log in.', 'Log in'],
  email_change: ['Confirm your new Small Poles email', 'Tap to confirm this change of email address.', 'Confirm'],
};

export function genuine(secret, headers, raw, now = Date.now() / 1000) {
  const id = headers.get('webhook-id'), at = headers.get('webhook-timestamp'), given = headers.get('webhook-signature');
  if (!id || !at || !given || !(Math.abs(now - Number(at)) <= FRESH)) return false;
  const key = Buffer.from(secret.trim().replace(/^v1,/, '').replace(/^whsec_/, ''), 'base64');
  if (!key.length) return false;
  const good = createHmac('sha256', key).update(`${id}.${at}.${raw}`).digest();
  return given.split(' ').some((part) => {
    const sent = Buffer.from(part.replace(/^v1,/, ''), 'base64');
    return sent.length === good.length && timingSafeEqual(sent, good);
  });
}

/** The messages one call asks for: who each goes to, and what it says. */
export function letters({ user, email_data: data }) {
  const kind = data.email_action_type;
  const link = (hash) => `${SUPABASE_URL}/auth/v1/verify?${new URLSearchParams({ token: hash, type: kind, redirect_to: data.redirect_to || data.site_url })}`;
  if (kind === 'reauthentication') return [{ to: user.email, subject: 'Your Small Poles code', text: `Your code is ${data.token}` }];
  const mail = MAILS[kind];
  if (!mail) return [];
  const [subject, line, button] = mail;
  const letter = (to, hash) => ({
    to, subject,
    text: `${line}\n\n${link(hash)}\n\nIf you did not ask for this, ignore this email.`,
    html: `<p>${line}</p><p><a href="${link(hash).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${button}</a></p><p>If you did not ask for this, ignore this email.</p>`,
  });
  // a change of address may ask both the old inbox and the new one
  if (kind === 'email_change' && data.token_hash_new) return [letter(user.email, data.token_hash_new), letter(user.new_email, data.token_hash)];
  return [letter(kind === 'email_change' ? user.new_email || user.email : user.email, data.token_hash)];
}

// the message is what Supabase passes back to the game, which reads "Error sending ... email"
const fail = (status, why) => new Response(JSON.stringify({ error: { http_code: status, message: `Error sending the email: ${why}` } }), { status, headers: { 'content-type': 'application/json' } });

export async function POST(request) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET;
  const from = process.env.GMAIL_USER?.trim(), pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!secret) return fail(500, 'not set up');
  const raw = await request.text();
  if (raw.length > MOST) return fail(413, 'too large');
  if (!genuine(secret, request.headers, raw)) return fail(401, 'not signed');
  if (!from || !pass) return fail(500, 'not set up');
  let out;
  try { out = letters(JSON.parse(raw)); } catch { return fail(400, 'not understood'); }
  if (!out.length || out.some((m) => typeof m.to !== 'string' || !m.to)) return fail(400, 'not understood');
  try {
    // Supabase waits five seconds for a hook, so give up before it does
    const post = nodemailer.createTransport({ service: 'gmail', auth: { user: from, pass }, connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 4000 });
    for (const m of out) await post.sendMail({ from: { name: 'Small Poles', address: from }, ...m });
  } catch (e) {
    console.error('send-email failed', e?.code, e?.responseCode); // the reason, never the address or password
    return fail(500, e?.code === 'EAUTH' ? 'Gmail refused the sign in' : 'Gmail did not take it');
  }
  return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
}
