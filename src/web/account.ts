// Sign up, log in, and the account screen. The first match is played as a guest; after it an account
// is needed to carry on. Without a connection nobody can sign up, so then the game stays open.
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { connect, pull, push, clearLocal, SESSION, MARK } from './cloud';

export const FREE = 1; // matches before an account is needed
const GUEST = 'small-poles-guest', NOTE = 'small-poles-note', WAIT = 60_000;
/** Set while a sign-up is waiting for its email, so the way to ask for it again survives a reload. */
const UNCONFIRMED = 'small-poles-unconfirmed';
const HELP = 'Nothing after a few minutes? Write to support@ecstasytechnologies.com.';
type Mode = 'signup' | 'login' | 'forgot' | 'reset' | 'in';

export interface Host {
  menu: { open: (s: 'account') => void; go: (s: 'home' | null) => void; back: () => void; on: () => string | null };
  /** Nothing is being played, so the game may be reloaded with the account's progress. */
  quiet: () => boolean;
  connect?: () => Promise<SupabaseClient>;
  reload?: () => void;
}

/** Accounts work on the website, and in the phone app, which shows the game at the website's address. */
export const accountsHere = () => (location.protocol === 'https:' && location.hostname.endsWith('.vercel.app')) || location.hostname === 'localhost';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* storage is off */ } };

export const guest = (): { matches: number } => {
  try { const g = JSON.parse(read(GUEST) ?? ''); if (Number.isInteger(g.matches)) return g; } catch { /* first visit */ }
  return { matches: 0 };
};

export function explain(e: unknown): string {
  const x = (e ?? {}) as { code?: string; status?: number; message?: string };
  if (x.code === 'invalid_credentials') return 'The email or password is wrong.';
  if (x.code === 'email_not_confirmed') return 'Confirm your email first: tap the link we sent you.';
  if (x.status === 429 || /rate_limit/.test(x.code ?? '')) return 'Too many tries. Wait a while, then try again.';
  if (x.code === 'email_address_not_authorized') return 'We cannot send email to that address yet. Try again another day.';
  if (x.code === 'weak_password') return 'Choose a stronger password: at least 8 characters.';
  if (x.code === 'same_password') return 'That is your old password. Choose a new one.';
  if (x.code === 'signup_disabled') return 'New sign ups are switched off just now.';
  if (x.code === 'email_address_invalid') return 'That email address was not accepted. Check it and try again.';
  if (x.code === 'user_already_exists') return 'That email already has an account. Log in instead.';
  // a server fault comes with a status of 500 or more and its reason only in the message
  if (/error sending .*(email|mail)/i.test(x.message ?? '')) return 'We could not send the email. The fault is on our side, not your connection. Try again later.';
  if (/database error/i.test(x.message ?? '')) return 'Our server could not save your account. The fault is on our side. Try again later.';
  if ((x.status ?? 0) >= 500) return 'Our server had a problem or took too long. Try again in a while.';
  if (x.status === 0) return 'We could not reach the server. Check your connection and try again.';
  return 'That did not work. Try again.';
}

export function createAccount(host: Host) {
  const open = host.connect ?? connect, reload = host.reload ?? (() => location.reload());
  let db: SupabaseClient | null = null, user: User | null = null, mode: Mode = 'signup';
  let loading: Promise<SupabaseClient> | null = null, busy = false, syncing: Promise<void> = Promise.resolve();
  let pending = false, counted = false, broken = false, sureOut = false, sureDelete = false, sent = 0;
  /** A guest who has had their free match, and could sign up right now. */
  const locked = () => accountsHere() && !user && !read(SESSION) && !broken && navigator.onLine !== false && guest().matches >= FREE;
  const back = () => document.querySelector<HTMLElement>('[data-screen="account"] [data-back]')!;

  const say = (text: string) => ($('auth-status').textContent = text);
  const saved = (text: string) => ($('account-sync').textContent = text);

  function show(next: Mode, message = '') {
    mode = next; sureOut = sureDelete = false;
    const form = next !== 'in';
    $('auth-form').hidden = !form; $('account-in').hidden = form;
    $('account-title').textContent = { signup: 'Sign up', login: 'Log in', forgot: 'Forgot password', reset: 'New password', in: 'Your account' }[next];
    $('account-lead').textContent = {
      signup: locked() ? 'Enjoying it? Make a free account to keep playing. Your career, squad and scores come with you.' : 'A free account keeps your career, squad and scores on any phone.',
      login: locked() ? 'Log in to keep playing.' : 'Welcome back.', forgot: 'We will email you a link to set a new one.', reset: 'Choose a new password.', in: user?.email ?? '',
    }[next];
    $('auth-email-row').hidden = next === 'reset'; $<HTMLInputElement>('auth-email').required = next !== 'reset';
    const password = $<HTMLInputElement>('auth-password');
    $('auth-password-row').hidden = next === 'forgot'; password.required = next !== 'forgot';
    password.autocomplete = next === 'login' ? 'current-password' : 'new-password';
    password.minLength = next === 'login' ? 0 : 8; password.value = '';
    $('auth-go').textContent = { signup: 'Sign up', login: 'Log in', forgot: 'Send the link', reset: 'Save password', in: '' }[next];
    $('auth-switch').textContent = next === 'signup' ? 'I have an account: log in' : 'New here: sign up';
    $('auth-switch').hidden = next === 'reset';
    $('auth-forgot').hidden = next !== 'login';
    $('auth-resend').hidden = !(read(UNCONFIRMED) && (next === 'login' || next === 'signup'));
    $('auth-why').hidden = next !== 'signup';
    back().hidden = locked();
    $('account-signout').textContent = 'Sign out'; $('account-delete').textContent = 'Delete my account';
    say(message);
  }

  /** One sync at a time, so two never write over each other. */
  const after = (work: () => Promise<void>) => (syncing = syncing.then(work).catch(() => { saved('Not saved online yet. Your progress is still on this phone.'); }));

  function sync() {
    if (!db || !user) return syncing;
    return after(async () => {
      const got = await pull(db!, user!.id, host.quiet);
      pending = got === 'later';
      if (got === true) { write(NOTE, 'Signed in. Here is your saved progress.'); reload(); }
      else if (got === false) saved('Your progress is saved online.');
    });
  }
  const send = () => (db && user && !pending ? after(async () => { await push(db!, user!.id); saved('Your progress is saved online.'); }) : syncing);

  function signedIn(next: User | null) {
    const was = user?.id;
    user = next;
    if (next) { try { localStorage.removeItem(UNCONFIRMED); } catch { /* storage is off */ } }
    $('account-note').textContent = next?.email ?? 'Sign up or log in';
    back().hidden = locked();
    if (next && was !== next.id) { pending = true; if (mode !== 'reset') { show('in'); void sync(); } }
    if (!next && mode === 'in') show('login');
  }

  function start(): Promise<SupabaseClient> {
    return (loading ??= open().then((client) => {
      db = client;
      client.auth.onAuthStateChange((event, session) => setTimeout(() => {
        if (event === 'PASSWORD_RECOVERY') { user = session?.user ?? null; show('reset'); host.menu.go('home'); host.menu.open('account'); return; }
        signedIn(session?.user ?? null);
      }));
      return client;
    }).catch((e) => { loading = null; throw e; }));
  }

  async function submit() {
    if (busy) return;
    const email = $<HTMLInputElement>('auth-email').value.trim().slice(0, 254), password = $<HTMLInputElement>('auth-password').value;
    if (mode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('Type your email address.');
    if (mode !== 'forgot' && (mode === 'login' ? !password : password.length < 8)) return say(mode === 'login' ? 'Type your password.' : 'Use at least 8 characters.');
    // one email a minute from this phone; the server has its own limits too
    if ((mode === 'forgot' || mode === 'signup') && Date.now() - sent < WAIT) return say('Wait a minute before asking for another email.');
    busy = true; say('One moment...');
    try {
      const { auth } = await start(), back = `${location.origin}/`;
      if (mode === 'signup') {
        const { error, data } = await auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error) throw error;
        sent = Date.now();
        if (!data.session) {
          write(UNCONFIRMED, '1');
          show('login', 'Check your email and tap the link to confirm, then log in here. Look in spam too. Wrong address? Tap "New here" and sign up again.');
        }
      } else if (mode === 'login') {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) throw error;
        say('');
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back });
        if (error) throw error;
        sent = Date.now();
        show('login', `If that address has an account, a reset link is on its way. Look in spam too. ${HELP}`);
      } else if (mode === 'reset') {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        show('in', 'Your new password is saved.');
        pending = true; void sync();
      }
    } catch (e) {
      if ((e as { code?: string }).code === 'email_not_confirmed') { write(UNCONFIRMED, '1'); $('auth-resend').hidden = false; }
      say(explain(e));
    } finally { busy = false; }
  }

  /** The confirmation email did not arrive, or its link ran out: send another. */
  async function resend() {
    if (busy) return;
    const email = $<HTMLInputElement>('auth-email').value.trim().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('Type your email address, then ask again.');
    if (Date.now() - sent < WAIT) return say('Wait a minute before asking for another email.');
    busy = true; say('One moment...');
    try {
      const { error } = await (await start()).auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${location.origin}/` } });
      if (error) throw error;
      sent = Date.now();
      say(`If ${email} still needs confirming, a new link is on its way. Look in spam too. ${HELP}`);
    } catch (e) { say(explain(e)); } finally { busy = false; }
  }

  async function signOut() {
    if (!db || !user || busy) return;
    busy = true; say('Saving your progress...');
    let kept = false;
    try { await syncing; await push(db, user.id); kept = !!read(MARK); } catch { /* handled below */ }
    if (!kept && !sureOut) { sureOut = true; busy = false; $('account-signout').textContent = 'Sign out anyway'; return say('Your latest progress is not saved online. It will stay on this phone.'); }
    await db.auth.signOut({ scope: 'local' }).catch(() => {});
    if (kept) clearLocal(); // it is safe online, and the next player on this phone starts fresh
    write(NOTE, 'You are signed out.');
    reload();
  }

  async function remove() {
    if (!db || !user || busy) return;
    if (!sureDelete) { sureDelete = true; $('account-delete').textContent = 'Yes, delete everything'; return say('This erases your account and progress, online and on this phone. It cannot be undone.'); }
    busy = true; say('Deleting...');
    await syncing;
    const { error } = await db.rpc('delete_my_account');
    if (error) { busy = false; return say('Your account could not be deleted just now. Try again later.'); }
    await db.auth.signOut({ scope: 'local' }).catch(() => {});
    clearLocal(); try { localStorage.removeItem(GUEST); } catch { /* storage is off */ }
    write(NOTE, 'Your account is deleted.');
    reload();
  }

  /** Put the sign-up screen up. It has no way out but an account, or losing the connection. */
  function gate() {
    if (!locked()) return;
    show(mode === 'in' ? 'login' : mode); // someone who was signed in is offered the log in
    if (host.menu.on() !== 'account') host.menu.open('account');
    void start().catch(() => { broken = true; back().hidden = false; say('No connection just now. You can keep playing.'); });
  }

  /** Called whenever a screen opens or closes (none: the match is on). */
  function shown(screen: string | null) {
    if (!accountsHere()) return;
    if (screen === null) { counted = false; return; }
    if (screen === 'full') { if (!counted) { counted = true; write(GUEST, JSON.stringify({ matches: guest().matches + 1 })); } return; }
    // anywhere else in the menus, a guest who has had their match is asked to sign up
    if (screen && screen !== 'account') setTimeout(() => { if (host.menu.on() === screen) gate(); });
    if (screen !== 'home') return;
    if (!pending) void send(); else if (mode !== 'reset') void sync();
  }

  show('signup');
  if (accountsHere()) {
    $('account-open').hidden = false;
    $('account-open').addEventListener('click', () => {
      show(user ? 'in' : mode === 'login' ? 'login' : 'signup'); host.menu.open('account');
      void start().catch(() => say('No connection just now. You can keep playing.'));
    });
    $('auth-form').addEventListener('submit', (e) => { e.preventDefault(); void submit(); });
    $('auth-switch').addEventListener('click', () => show(mode === 'signup' ? 'login' : 'signup'));
    $('auth-forgot').addEventListener('click', () => show('forgot'));
    $('auth-resend').addEventListener('click', () => void resend());
    // the full-time buttons would start another match: they wait for an account too
    document.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest?.('[data-screen="full"] button');
      if (!button || button.classList.contains('clips') || !locked()) return;
      e.stopImmediatePropagation(); e.preventDefault();
      gate();
    }, true);
    addEventListener('online', () => { broken = false; const on = host.menu.on(); if (on && on !== 'account') gate(); }); // never over a match
    $('account-signout').addEventListener('click', () => void signOut());
    $('account-delete').addEventListener('click', () => void remove());
    setInterval(() => void send(), 15_000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void send(); });
    // already signed in, or back from a link in an email
    const link = new URLSearchParams(location.hash.slice(1));
    const failed = link.get('error_description');
    // a password link: ask for the new one first, before anything else reacts to being signed in
    const recovering = link.get('type') === 'recovery' && !!link.get('access_token');
    if (recovering) { show('reset'); setTimeout(() => host.menu.open('account')); }
    if (read(SESSION) || link.get('access_token') || failed) void start().catch(() => {});
    if (failed) { window.history.replaceState(null, '', location.pathname); if (!read(SESSION)) write(UNCONFIRMED, '1'); }
    const note = read(NOTE);
    try { localStorage.removeItem(NOTE); } catch { /* storage is off */ }
    if (note || failed) setTimeout(() => {
      show(read(SESSION) ? 'in' : 'login', failed ? 'That email link has expired or was already used. Log in, or ask for a new one.' : note!);
      host.menu.open('account');
    });
    // the menu is already up by now, so a reload would otherwise slip past sign up
    setTimeout(() => { if (host.menu.on() === 'home') gate(); });
  }
  return { shown, submit };
}
