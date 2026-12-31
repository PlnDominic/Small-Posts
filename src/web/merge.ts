// Deciding what a player keeps when the phone and their account differ. Pure.
export const PARTS = ['settings', 'squad', 'career', 'cup', 'league', 'practice'] as const;
export type Part = (typeof PARTS)[number];
export type Save = Partial<Record<Part, unknown>>;

/** JSON with its keys in order: the database hands objects back with theirs rearranged. */
export const stable = (v: unknown): string => JSON.stringify(v, (_, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x) ?? '';
export const same = (a: unknown, b: unknown) => stable(a) === stable(b);

type Daily = { day: number; streak: number } | undefined;
/** The streak met most recently, whichever phone it was met on. */
const later = (a: Daily, b: Daily) => (!b || (a && (a.day - b.day || a.streak - b.streak) >= 0) ? a : b);

const career = (v: unknown) => (v as { career?: { matches?: number; xp?: number } } | null | undefined)?.career;
const further = (a: unknown, b: unknown) => {
  const x = career(a), y = career(b);
  return (x?.matches ?? -1) - (y?.matches ?? -1) || (x?.xp ?? -1) - (y?.xp ?? -1);
};

/**
 * `synced` is what both sides last agreed on, or null on a phone new to this account.
 * A side that has not moved since then gives way to the one that has. When both have, or there is
 * nothing to compare with: the longer career and the better practice scores are kept; otherwise the
 * account wins on a new phone and the phone wins afterwards.
 */
export function merge(local: Save, cloud: Save, synced: Save | null): { next: Save; push: Part[]; changed: boolean } {
  const next: Save = {}, push: Part[] = [];
  let changed = false;
  for (const p of PARTS) {
    const l = local[p], c = cloud[p], s = synced?.[p];
    let out: unknown;
    if (c === undefined) out = l;
    else if (l === undefined) out = c;
    else if (p === 'practice') {
      const mine = l as Record<string, number>, theirs = c as Record<string, number>;
      out = Object.fromEntries([...new Set([...Object.keys(mine ?? {}), ...Object.keys(theirs)])].map((k) => [k, Math.max(mine?.[k] ?? 0, theirs[k] ?? 0)]));
    } else if (same(l, c)) out = l;
    else if (s !== undefined && same(l, s)) out = c;
    else if (s !== undefined && same(c, s)) out = l;
    else if (p === 'career') out = further(l, c) > 0 ? l : c;
    else out = synced ? l : c;
    if (p === 'settings' && l && c) {
      const daily = later((l as { daily?: Daily }).daily, (c as { daily?: Daily }).daily);
      if (daily) out = { ...(out as object), daily };
    }
    if (out === undefined) continue;
    next[p] = out;
    if (!same(out, l)) changed = true;
    if (c === undefined ? out !== null : !same(out, c)) push.push(p);
  }
  return { next, push, changed };
}
