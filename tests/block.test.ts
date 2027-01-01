import { expect, test } from 'vitest';
import { block, isBlocked, playerId } from '../src/web/block';

test('a blocked player stays blocked, and each phone keeps one number', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  expect(playerId(store)).toBe(playerId(store));
  expect(isBlocked(store, 'a')).toBe(false);
  block(store, 'a');
  block(store, '');
  expect(isBlocked(store, 'a')).toBe(true);
  expect(isBlocked(store, '')).toBe(false);
});
