// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
// @ts-expect-error: the tests run in Node; the game itself has no Node types
import { readFileSync } from 'node:fs';
import { merge } from '../src/web/merge';
import { pull, push, readLocal, writeLocal, clearLocal, MARK } from '../src/web/cloud';
import { createAccount, explain, guest } from '../src/web/account';

/** A stand-in for Supabase's tables: rows by table, keyed by the player (and kind or drill). */
function fake() {
  const tables: Record<string, any[]> = { game_settings: [], squads: [], careers: [], competitions: [], practice_bests: [] };
  const where = (rows: any[], f: [string, unknown][]) => rows.filter((r) => f.every(([k, v]) => r[k] === v));
  const query = (table: string, kind: 'select' | 'delete', f: [string, unknown][] = []): any => ({
    eq: (k: string, v: unknown) => query(table, kind, [...f, [k, v]]),
    then: (done: (x: unknown) => void) => {
      if (kind === 'delete') { const gone = where(tables[table]!, f); tables[table] = tables[table]!.filter((r) => !gone.includes(r)); done({ error: null }); }
      else done({ error: null, data: structuredClone(where(tables[table]!, f)) });
    },
  });
  return {
    tables,
    from: (table: string) => ({
      select: () => query(table, 'select'),
      delete: () => query(table, 'delete'),
      upsert: async (rows: any, o: { onConflict: string }) => {
        for (const row of [rows].flat()) {
          const keys = o.onConflict.split(',');
          tables[table] = [...tables[table]!.filter((r) => !keys.every((k) => r[k] === row[k])), structuredClone(row)];
        }
        return { error: null };
      },
    }),
  };
}

const career = (matches: number) => ({ career: { stage: 1, days: [], xp: matches * 40, up: { speed: 1, strength: 0, shooting: 0, control: 0 }, matches, wins: 1, goals: 2 }, look: { name: 'Chale', number: 10 } });
const played = () => writeLocal({ settings: { settings: { level: 1 }, lesson: true }, career: career(3), cup: { rounds: [[-1, 0]], scores: [] }, practice: { shots: 5 } });

beforeEach(() => localStorage.clear());

describe('keeping progress', () => {
  it('carries a guest’s progress into a new account, and leaves the phone as it was', async () => {
    const db = fake(); played();
    const before = readLocal();
    expect(await pull(db as any, 'a', () => true)).toBe(false);
    expect(db.tables.careers![0]).toMatchObject({ user_id: 'a', matches: 3, speed: 1 });
    expect(db.tables.practice_bests).toEqual([{ user_id: 'a', drill: 'shots', score: 5 }]);
    clearLocal();
    expect(await pull(db as any, 'a', () => true)).toBe(true); // another phone gets it all back
    expect(readLocal()).toEqual(before);
  });
  it('sends only what changed, and removes a cup that was put away', async () => {
    const db = fake(); played();
    await pull(db as any, 'a', () => true);
    writeLocal({ cup: null, practice: { shots: 7 } });
    await push(db as any, 'a');
    expect(db.tables.competitions).toEqual([]);
    expect(db.tables.practice_bests![0].score).toBe(7);
  });
  it('never gives one player’s progress to the next on the same phone', async () => {
    const db = fake(); played();
    await pull(db as any, 'a', () => true);
    expect(await pull(db as any, 'b', () => true)).toBe(true);
    expect(db.tables.careers!.filter((r) => r.user_id === 'b')).toEqual([]);
    expect(localStorage.getItem('small-poles-career')).toBeNull();
  });
  it('waits while a match is on', async () => {
    const db = fake(); played();
    expect(await pull(db as any, 'a', () => false)).toBe('later');
    expect(localStorage.getItem(MARK)).toBeNull();
  });
  it('keeps the longer career, the better scores, and whichever side changed', () => {
    expect(merge({ career: career(2) }, { career: career(5) }, null).next.career).toEqual(career(5));
    expect(merge({ career: career(9) }, { career: career(5) }, null).push).toEqual(['career']);
    expect(merge({ practice: { shots: 3, passes: 9 } }, { practice: { shots: 8 } }, null).next.practice).toEqual({ shots: 8, passes: 9 });
    expect(merge({ settings: 1 }, { settings: 2 }, { settings: 1 }).next.settings).toBe(2);
    expect(merge({ settings: 2 }, { settings: 1 }, { settings: 1 }).push).toEqual(['settings']);
    expect(merge({ settings: { a: 1, b: 2 } }, { settings: { b: 2, a: 1 } }, null)).toMatchObject({ push: [], changed: false });
  });
});

describe('the account screen', () => {
  const auth = {
    onAuthStateChange: vi.fn(), signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
    signInWithPassword: vi.fn(async () => ({ error: { code: 'invalid_credentials' } })),
    resetPasswordForEmail: vi.fn(async () => ({ error: null })),
  };
  let on: string | null = 'home';
  const setUp = () => {
    document.body.innerHTML = readFileSync('index.html', 'utf8').split('<body>')[1]!.split('<script')[0]!;
    const menu = { open: vi.fn((s: string) => { on = s; }), go: vi.fn(), back: vi.fn(), on: () => on };
    return { menu, account: createAccount({ menu, quiet: () => true, connect: async () => ({ auth }) as any, reload: () => {} }) };
  };
  const type = (id: string, v: string) => ((document.getElementById(id) as HTMLInputElement).value = v);
  const text = (id: string) => document.getElementById(id)!.textContent;

  it('offers an account after the first match, and not again straight away', async () => {
    const { menu, account } = setUp();
    const match = () => { account.shown(null); account.shown('full'); account.shown('full'); on = 'home'; account.shown('home'); };
    on = 'home'; account.shown('home'); await new Promise((r) => setTimeout(r, 5));
    expect(menu.open).not.toHaveBeenCalled();
    match(); await new Promise((r) => setTimeout(r, 5));
    expect(menu.open).toHaveBeenCalledWith('account');
    expect(guest()).toEqual({ matches: 1, next: 6 });
    menu.open.mockClear(); match(); await new Promise((r) => setTimeout(r, 5));
    expect(menu.open).not.toHaveBeenCalled();
    expect(document.getElementById('auth-later')!.hidden).toBe(false);
  });
  it('signs up with a confirmation link back to the game, and refuses a short password', async () => {
    const { account } = setUp();
    type('auth-email', 'player@example.com'); type('auth-password', 'short');
    await account.submit();
    expect(auth.signUp).not.toHaveBeenCalled();
    type('auth-password', 'long enough 1');
    await account.submit();
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'player@example.com', password: 'long enough 1', options: { emailRedirectTo: `${location.origin}/` } });
    expect(text('auth-status')).toContain('Check your email');
    expect(text('account-title')).toBe('Log in');
    type('auth-password', 'wrong'); await account.submit();
    expect(text('auth-status')).toBe(explain({ code: 'invalid_credentials' }));
  });
});

describe('what a player is told when sign-up fails', () => {
  it('names the real fault instead of blaming the connection', () => {
    expect(explain({ status: 500, message: 'Error sending confirmation email' })).toMatch(/could not send the email/);
    expect(explain({ status: 500, message: 'Database error saving new user' })).toMatch(/could not save your account/);
    expect(explain({ status: 504, message: '{}' })).toMatch(/server had a problem/);
    expect(explain({ status: 0, message: 'Failed to fetch' })).toMatch(/Check your connection/);
    expect(explain({ status: 400, code: 'something_new' })).not.toMatch(/connection/);
  });
});
