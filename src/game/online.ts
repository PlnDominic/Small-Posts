// Playing a friend: one phone runs the match and sends what moves; the other sends its controls
// back and draws the same match turned round, so both players see themselves as the home side.
// Pure. Everything arriving from the other phone is checked before it is used.
import { noControls, type Controls, type GameEvent, type State } from './sim';
import { FIELD } from './sim';
import { rules as defaultRules, difficulty, type Rules, type Difficulty } from './rules';

const r = (n: number) => Math.round(n * 100) / 100;
const PHASES = ['ready', 'play', 'goal', 'gutter', 'goalkick', 'foul', 'half', 'over'] as const;
const EVENTS: readonly string[] = ['kick', 'pass', 'tackle', 'post', 'net', 'goal', 'gutter', 'whistle', 'dark', 'over', 'foul', 'save', 'miss', 'head', 'volley', 'chip', 'skill'];
const PER = 18;

export interface Snapshot { p: number[]; b: number[]; m: number[]; msg: string; e: string[]; w: number[] | null }

export function pack(s: State, events: GameEvent[]): Snapshot {
  return {
    p: s.players.flatMap((p) => [p.pos.x, p.pos.y, p.vel.x, p.vel.y, p.face.x, p.face.y, p.step, p.lunge, p.cooldown, p.stun, p.down, p.stumble, +p.slide, p.rise, p.energy, p.act, p.actT, p.shield].map(r)),
    b: [s.ball.pos.x, s.ball.pos.y, s.ball.vel.x, s.ball.vel.y, s.ball.z, s.ball.vz, s.ball.spin].map(r).concat(s.ball.owner ? s.players.indexOf(s.ball.owner) : -1, s.ball.lastTouch),
    m: [s.friend?.active ?? 0, s.score[0], s.score[1], r(s.time), PHASES.indexOf(s.phase), r(s.timer), s.kickoff, +s.suddenDeath, s.lastPlayer, s.scorer, +s.penalty],
    msg: s.message, e: events,
    w: s.swing ? [s.swing.p, r(s.swing.dir.x), r(s.swing.dir.y), r(s.swing.speed), r(s.swing.lift), r(s.swing.spin), r(s.swing.t)] : null,
  };
}

const numbers = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((x) => Number.isFinite(x));

/** Put the host's snapshot into the guest's state, mirrored along the pitch with the sides swapped. */
export function unpack(raw: unknown, s: State): boolean {
  const d = raw as Snapshot, n = s.players.length, half = n / 2;
  if (!d || !numbers(d.p, n * PER) || !numbers(d.b, 9) || !numbers(d.m, 11) || typeof d.msg !== 'string' || !Array.isArray(d.e)) return false;
  if (d.w !== null && !numbers(d.w, 7)) return false;
  const other = (i: number) => (Number.isInteger(i) && i >= 0 && i < n ? (i + half) % n : 0);
  const y = (v: number) => FIELD.h - v;
  for (let i = 0; i < n; i++) {
    const [px, py, vx, vy, fx, fy, step, lunge, cooldown, stun, down, stumble, slide, rise, energy, act, actT, shield] = d.p.slice(i * PER, (i + 1) * PER) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
    Object.assign(s.players[other(i)]!, { pos: { x: px, y: y(py) }, vel: { x: vx, y: -vy }, face: { x: fx, y: -fy }, step, lunge, cooldown, stun, down, stumble, slide: !!slide, rise, energy, act, actT, shield });
  }
  const [bx, by, bvx, bvy, z, vz, spin, owner, last] = d.b as [number, number, number, number, number, number, number, number, number];
  Object.assign(s.ball, { pos: { x: bx, y: y(by) }, vel: { x: bvx, y: -bvy }, z, vz, spin: -spin, owner: owner < 0 ? null : s.players[other(owner)], lastTouch: last ? 0 : 1 });
  const [active, mine, theirs, time, phase, timer, kickoff, sudden, lastPlayer, scorer, penalty] = d.m as [number, number, number, number, number, number, number, number, number, number, number];
  s.active = other(active);
  s.score = [theirs, mine];
  s.time = time; s.phase = PHASES[phase] ?? 'play'; s.timer = timer; s.kickoff = kickoff ? 0 : 1; s.suddenDeath = !!sudden;
  s.lastPlayer = other(lastPlayer); s.scorer = other(scorer); s.penalty = !!penalty;
  s.message = d.msg.slice(0, 80).replace(/Yours|Theirs|Your |Their /g, (w) => ({ Yours: 'Theirs', Theirs: 'Yours', 'Your ': 'Their ', 'Their ': 'Your ' })[w]!);
  s.events = d.e.filter((e) => EVENTS.includes(e)) as GameEvent[];
  s.swing = d.w ? { p: other(d.w[0]!), dir: { x: d.w[1]!, y: -d.w[2]! }, speed: d.w[3]!, lift: d.w[4]!, spin: -d.w[5]!, t: d.w[6]!, sound: 'kick' } : null;
  return true;
}

/** The guest's controls as the host may use them: nothing out of range gets through. */
export function cleanControls(raw: unknown): Controls {
  const c = (raw ?? {}) as Partial<Controls>, out = noControls();
  const x = Number(c.move?.x) || 0, y = Number(c.move?.y) || 0, long = Math.max(1, Math.hypot(x, y));
  const power = (v: unknown) => Math.max(0, Math.min(1, Number(v) || 0));
  out.move = { x: x / long, y: y / long };
  out.shoot = typeof c.shoot === 'number' ? power(c.shoot) : null;
  out.pass = c.pass === true; out.through = c.through === true; out.tackle = c.tackle === true; out.swap = c.swap === true;
  out.press = c.press === true; out.shield = c.shield === true; out.help = c.help === true; out.run = c.run === true;
  if (c.style === 'finesse' || c.style === 'low' || c.style === 'power') out.style = c.style;
  out.sprint = c.sprint === true; out.chip = c.chip === true; out.skill = c.skill === true; out.loft = c.loft === true; out.power = power(c.power);
  return out;
}

/** A press lasts one step: keep it until a step has used it, while the stick follows the latest word. */
export function hold(held: Controls, next: Controls): Controls {
  return {
    ...next,
    shoot: next.shoot ?? held.shoot, pass: next.pass || held.pass, through: next.through || held.through,
    tackle: next.tackle || held.tackle, swap: next.swap || held.swap,
    chip: next.shoot !== null ? next.chip : held.chip, skill: next.skill || held.skill,
    run: next.run || held.run, style: next.shoot !== null ? next.style : held.style,
    loft: next.loft || (held.pass || held.through ? held.loft : false), power: next.pass || next.through ? next.power : held.power,
  };
}
export const used = (c: Controls): Controls => ({ ...c, shoot: null, pass: false, through: false, tackle: false, swap: false, chip: false, skill: false, run: false, style: undefined });

export interface Setup {
  v: string; rules: Rules; level: Difficulty; kits: [number, number]; names: [string[], string[]];
  park: string; weather: string; night: boolean; seed: number;
  /** The host's random player number, so they can be blocked. */
  from?: string;
}

/** The host's match as the guest may use it, or null. Kits and names come back with the sides swapped. */
export function readSetup(raw: unknown): Setup | null {
  const x = raw as Setup;
  if (!x || typeof x !== 'object' || !x.rules || !Array.isArray(x.kits) || !Array.isArray(x.names)) return null;
  // only known rules, only of the known kind, and only sensible sizes
  const out = { ...defaultRules } as Record<string, unknown>;
  for (const [k, v] of Object.entries(defaultRules)) {
    const got = (x.rules as unknown as Record<string, unknown>)[k];
    if (typeof got === typeof v && (typeof got === 'boolean' || (typeof got === 'number' && got >= 0 && got <= 3600))) out[k] = got;
  }
  const rules = out as unknown as Rules;
  if (!Number.isInteger(rules.teamSize) || rules.teamSize < 1 || rules.teamSize > 5) return null;
  rules.away = undefined; rules.halfTime = false;
  if (![0, 1, 2, 3, 4, 5].includes(rules.poles)) rules.poles = 0;
  if (![0, 1, 2, 3].includes(rules.pitch)) rules.pitch = 1;
  const names = x.names.map((t) => (Array.isArray(t) ? t.slice(0, 8).map((n) => String(n).slice(0, 14)) : []));
  if (names.length !== 2 || !x.kits.every((k) => Number.isInteger(k) && k >= 0 && k < 100) || x.kits.length !== 2) return null;
  return {
    v: String(x.v), from: typeof x.from === 'string' ? x.from.slice(0, 40) : '', rules, level: Object.hasOwn(difficulty, x.level) ? x.level : 'normal',
    kits: [x.kits[1], x.kits[0]], names: [names[1]!, names[0]!],
    park: String(x.park), weather: String(x.weather), night: x.night === true, seed: Math.abs(Math.floor(Number(x.seed) || 1)) % 1_000_000,
  };
}
