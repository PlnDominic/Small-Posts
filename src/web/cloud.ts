// The player's account on Supabase, and keeping their progress there. The address and the
// publishable key are meant to be public: the database's row rules (supabase/schema.sql) are what
// keep each player to their own rows. The secret key never belongs in the game.
import type { SupabaseClient } from '@supabase/supabase-js';
import { merge, same, PARTS, type Part, type Save } from './merge';

export const SUPABASE_URL = 'https://nrveiadqpepdkngthkvy.supabase.co';
const KEY = 'sb_publishable_vWF8wUny7CjW7UgWoMybsA_-GuP5VB5';
export const SESSION = 'sb-nrveiadqpepdkngthkvy-auth-token';

export const connect = async (): Promise<SupabaseClient> => (await import('@supabase/supabase-js')).createClient(SUPABASE_URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

// ---- what the game keeps on the phone ----
const AT = {
  settings: 'small-poles-settings', lesson: 'small-poles-lesson', players: 'small-poles-squad-12-v4', team: 'small-poles-team',
  career: 'small-poles-career', cup: 'small-poles-cup', league: 'small-poles-league', practice: 'small-poles-practice', daily: 'small-poles-daily',
};
const OLDER = ['small-poles-squad-12-v3', 'small-poles-squad-12-v2', 'small-poles-squad-12'];
const DRILLS = ['free', 'shots', 'dribble', 'passes'];
export const MARK = 'small-poles-account';

const get = (key: string): unknown => { try { const x = localStorage.getItem(key); return x === null ? undefined : JSON.parse(x); } catch { return undefined; } };
const put = (key: string, v: unknown) => { try { if (v === undefined) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage is off */ } };
const drop = (key: string) => put(key, undefined);
const object = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : undefined);

export function readLocal(): Save {
  const out: Save = {};
  const settings = object(get(AT.settings)), lesson = get(AT.lesson) !== undefined;
  // the daily streak rides in the settings row, so the database needs no new column
  const daily = object(get(AT.daily));
  if (settings || lesson || daily) out.settings = { settings: settings ?? {}, lesson, ...(daily ? { daily } : {}) };
  const players = get(AT.players), team = get(AT.team);
  if (Array.isArray(players) || Array.isArray(team)) out.squad = { players: Array.isArray(players) ? players : [], team: Array.isArray(team) ? team : [0, 1, 2, 3, 4, 5] };
  const career = object(get(AT.career));
  if (object(career?.career)) out.career = { career: career!.career, look: object(career!.look) ?? {} };
  else if (career?.career === null) out.career = null; // started over: the old one must not come back
  for (const k of ['cup', 'league'] as const) { const v = get(AT[k]); if (v !== undefined) out[k] = v; }
  const practice = object(get(AT.practice));
  if (practice) out.practice = Object.fromEntries(Object.entries(practice).filter(([k, v]) => DRILLS.includes(k) && Number.isInteger(v)));
  return out;
}

export function writeLocal(save: Save) {
  const s = save.settings as { settings: object; lesson: boolean; daily?: object } | undefined;
  if (s) { put(AT.settings, s.settings); if (s.lesson) put(AT.lesson, 1); if (s.daily) put(AT.daily, s.daily); }
  const q = save.squad as { players: unknown[]; team: number[] } | undefined;
  if (q) { if (q.players.length) put(AT.players, q.players); put(AT.team, q.team); }
  if (save.career) put(AT.career, save.career); // never write nothing over the player they have designed
  for (const k of ['cup', 'league', 'practice'] as const) if (save[k] !== undefined) put(AT[k], save[k]);
}

/** Take this player's progress off the phone, once it is safe online or they have deleted it. */
export function clearLocal() { [...Object.values(AT), ...OLDER, MARK].forEach(drop); }

// ---- what the account keeps ----
const must = <T extends { error: unknown }>(r: T) => { if (r.error) throw r.error; return r; };

export async function fetchSave(db: SupabaseClient, user: string): Promise<Save> {
  const mine = (table: string) => db.from(table).select('*').eq('user_id', user);
  const [settings, squad, career, comps, bests] = (await Promise.all(['game_settings', 'squads', 'careers', 'competitions', 'practice_bests'].map(mine))).map((r) => must(r).data as Record<string, any>[]);
  const out: Save = {};
  if (settings![0]) {
    const { daily, ...rest } = settings![0].settings;
    out.settings = { settings: rest, lesson: settings![0].lesson_done, ...(daily ? { daily } : {}) };
  }
  if (squad![0]) out.squad = { players: squad![0].players, team: squad![0].team };
  const c = career![0];
  if (c) out.career = {
    career: { stage: c.stage, days: c.days, xp: c.xp, up: { speed: c.speed, strength: c.strength, shooting: c.shooting, control: c.control }, matches: c.matches, wins: c.wins, goals: c.goals },
    look: c.look,
  };
  for (const row of comps!) if (row.kind === 'cup' || row.kind === 'league') out[row.kind as 'cup' | 'league'] = row.state;
  if (bests!.length) out.practice = Object.fromEntries(bests!.map((b) => [b.drill, b.score]));
  return out;
}

export async function pushPart(db: SupabaseClient, user: string, part: Part, value: unknown) {
  const v = value as Record<string, any> | null;
  const save = async (table: string, row: object, onConflict = 'user_id') => must(await db.from(table).upsert(row, { onConflict }));
  if (part === 'cup' || part === 'league') {
    if (v === null) must(await db.from('competitions').delete().eq('user_id', user).eq('kind', part));
    else await save('competitions', { user_id: user, kind: part, state: v }, 'user_id,kind');
    return;
  }
  if (part === 'career' && value === null) { must(await db.from('careers').delete().eq('user_id', user)); return; }
  if (!v) return;
  if (part === 'settings') await save('game_settings', { user_id: user, settings: v.daily ? { ...v.settings, daily: v.daily } : v.settings, lesson_done: !!v.lesson });
  else if (part === 'squad') await save('squads', { user_id: user, players: v.players, team: v.team });
  else if (part === 'career') {
    const { stage, days, xp, up, matches, wins, goals } = v.career;
    await save('careers', { user_id: user, stage, days, xp, ...up, matches, wins, goals, look: v.look });
  } else {
    const rows = Object.entries(v).map(([drill, score]) => ({ user_id: user, drill, score }));
    if (rows.length) must(await db.from('practice_bests').upsert(rows, { onConflict: 'user_id,drill' }));
  }
}

interface Mark { id: string; synced: Save }
const mark = () => object(get(MARK)) as unknown as Mark | undefined;

/** Bring phone and account into line. True when the phone's copy changed and the game must reload. */
export async function pull(db: SupabaseClient, user: string, quiet: () => boolean): Promise<boolean | 'later'> {
  // someone else was signed in on this phone: their progress is not this player's
  // (and the game, which still holds it, must then reload)
  const swapped = !!mark() && mark()!.id !== user;
  if (swapped) clearLocal();
  const cloud = await fetchSave(db, user);
  if (!quiet()) return 'later';
  const { next, push, changed } = merge(readLocal(), cloud, mark()?.synced ?? null);
  for (const p of push) await pushPart(db, user, p, next[p]);
  if (changed) writeLocal(next);
  put(MARK, { id: user, synced: next });
  return changed || swapped;
}

/** Send up whatever changed on the phone since the last time. */
export async function push(db: SupabaseClient, user: string) {
  const at = mark();
  if (!at || at.id !== user) return;
  const local = readLocal();
  for (const p of PARTS) {
    if (local[p] === undefined || same(local[p], at.synced[p])) continue;
    await pushPart(db, user, p, local[p]);
    at.synced[p] = local[p];
    put(MARK, at);
  }
}
