// When something in the game breaks, say what broke, so it can be fixed. No name, no account,
// nothing about the person: see public/privacy.html. Off if they switch it off in Settings.
let allowed = () => true;
let setup = () => '';
const sent = new Set<string>();

declare const __VERSION__: string;

/** Only the real site has somewhere to send to; copies of the game keep quiet. */
const home = () => location.protocol === 'https:' && location.hostname.endsWith('.vercel.app');

// Redirects can contain reset links or session fragments, including in error messages.
const redact = (s: string) => s.replace(/[#?][^\s)]*/g, '').replace(/[^\s@]+@[^\s@]+/g, '[email]');

export function report(what: string, where = '') {
  if (!home() || !allowed() || sent.size >= 3 || sent.has(what)) return;
  sent.add(what);
  const body = JSON.stringify({
    what: redact(what).slice(0, 300), where: redact(where).slice(0, 1500), version: typeof __VERSION__ === 'string' ? __VERSION__ : '',
    screen: `${innerWidth}x${innerHeight}`, browser: navigator.userAgent.slice(0, 250), setup: setup().slice(0, 200),
  });
  void fetch('/api/crash', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

/** A player's own report: sent even with crash reports off, and never dropped as a repeat. */
export function tell(what: string, where: string) {
  if (!home()) return;
  const body = JSON.stringify({ what: what.slice(0, 300), where, version: typeof __VERSION__ === 'string' ? __VERSION__ : '' });
  void fetch('/api/crash', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

export function watch(may: () => boolean, about: () => string) {
  allowed = may; setup = about;
  addEventListener('error', (e) => report(String(e.message || 'error'), e.error?.stack ?? `${e.filename}:${e.lineno}`));
  addEventListener('unhandledrejection', (e) => report(String(e.reason?.message ?? e.reason), String(e.reason?.stack ?? '')));
}
