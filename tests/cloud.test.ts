// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';
import { readLocal, writeLocal, clearLocal, push, MARK } from '../src/web/cloud';
import { merge } from '../src/web/merge';

beforeEach(() => localStorage.clear());
const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const career = { stage: 1, days: [], xp: 40, up: {}, matches: 3, wins: 2, goals: 5 };

it('carries the daily streak, keeping the one met most recently', () => {
  set('small-poles-daily', { day: 100, streak: 4 });
  const local = readLocal();
  expect((local.settings as { daily: unknown }).daily).toEqual({ day: 100, streak: 4 });
  const cloud = { settings: { settings: { music: 1 }, lesson: true, daily: { day: 99, streak: 9 } } };
  const { next } = merge(local, cloud, null);
  expect(next.settings).toEqual({ settings: { music: 1 }, lesson: true, daily: { day: 100, streak: 4 } });
  localStorage.clear(); writeLocal(next);
  expect(JSON.parse(localStorage.getItem('small-poles-daily')!)).toEqual({ day: 100, streak: 4 });
  clearLocal(); expect(localStorage.getItem('small-poles-daily')).toBe(null);
});

it('does not bring back a career that was started over', async () => {
  const old = { career, look: {} };
  set('small-poles-career', { career: null, look: { name: 'Kudom' } });
  const local = readLocal();
  expect(local.career).toBe(null);
  const merged = merge(local, { career: old }, { career: old });
  expect(merged.next.career).toBe(null);
  expect(merged.push).toContain('career');
  writeLocal(merged.next);
  expect(JSON.parse(localStorage.getItem('small-poles-career')!).look).toEqual({ name: 'Kudom' });
  // and the next save takes it off the account
  set(MARK, { id: 'u', synced: { career: old } });
  const gone: string[] = [];
  const db = { from: (t: string) => ({ delete: () => ({ eq: async () => { gone.push(t); return { error: null }; } }), upsert: async () => ({ error: null }) }) };
  await push(db as never, 'u');
  expect(gone).toEqual(['careers']);
});

it('gives a new phone the account career even when this phone has only designed a player', () => {
  set('small-poles-career', { career: null, look: {} });
  const { next } = merge(readLocal(), { career: { career, look: {} } }, null);
  expect(next.career).toEqual({ career, look: {} });
});
