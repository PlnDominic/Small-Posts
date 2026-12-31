// Pure game simulation: no DOM, no canvas, no audio. The React Native
// version later can import this folder unchanged.
import { rules as defaultRules, TIMED, difficulty, type Difficulty, type Rules, place } from './rules';
import { Vec, v, add, sub, mul, len, dist, norm, rotate, clamp } from './vec';
import { think } from './ai';
import { squads, boost } from './squad';
import type { Arena } from './street';

/** Pitch sizes, smallest first. `rules.pitch` picks one; more players a side want a bigger one. */
export const PITCHES = [{ w: 64, h: 126 }, { w: 76, h: 150 }, { w: 90, h: 178 }, { w: 102, h: 202 }] as const;
export const pitchFor = (teamSize: number) => (teamSize <= 2 ? 0 : teamSize === 3 ? 1 : teamSize === 4 ? 2 : 3);
/** The pitch in play. One match at a time: `createState` sets it from the rules. */
export const FIELD: { w: number; h: number } = { ...PITCHES[1] };
// The goal is a small pipe frame with a net. In pitch units (0.3 m): posts `half` either side of the
// middle, a crossbar at `height`, short bars running `top` back and legs sloping out to `depth`.
export const GOAL = { half: 5.6, inset: 12, postR: 0.3, height: 5, top: 1.3, depth: 3.8 };
const SEEN_R = 0.45; // the ball as it is drawn, for the bar and the net
const FRAME_R = 0.6; // and as the pipes feel it
export const PLAYER_R = 3.2;
// One pitch unit is 30 cm. Player collision radii include room to tackle.
const BOOT_LEAD = 1.04;
function atBoot(p: Player, lead = BOOT_LEAD) {
  return v(p.pos.x + p.face.x * lead - p.face.y * .34,
    p.pos.y + p.face.y * lead + p.face.x * .34);
}
export const BALL_R = 1.6;
const RUN = 23; // units per second, about a hard run on foot
const CARRY = 0.82;
const SPRINT = 1.25;
const ACCEL = 100, BRAKE = 140; // units per second each second: a runner takes a moment to get going and to stop
const TURN = 11; // radians per second
const GRAVITY = 32.7; // 9.8 m/s2 in pitch units
const HEAD = 6.5; // a ball higher than this is out of reach

export type Team = 0 | 1; // 0 = you (attacks up), 1 = them (attacks down)
export const goalY = (team: Team) => (team === 0 ? FIELD.h - GOAL.inset : GOAL.inset); // the goal a team defends
export const posts = (half: number = GOAL.half): Vec[] => ([0, 1] as Team[]).flatMap((t) => [v(FIELD.w / 2 - half, goalY(t)), v(FIELD.w / 2 + half, goalY(t))]);
const KERB = 34; // a ball rolling slower than this comes back off the kerb, not into the gutter

export interface Player {
  team: Team; slot: number;
  who: number; // which of the squad is playing here (a substitute keeps the position)
  pos: Vec; vel: Vec; face: Vec;
  cooldown: number; // cannot take the ball
  lunge: number; stun: number; think: number; aiMove: Vec; step: number;
  energy: number; // 1 fresh .. 0 spent
  react: number; // keeper: how long a shot has been coming
  down: number; // seconds left on the ground
  stumble: number; // seconds left off balance
  touch: number; // seconds until they can next touch a dribbled ball
  slide: boolean; // the tackle under way is a slide, not a standing poke
  rise: number; // seconds still getting back into stride after a tackle
  act: Act; actT: number; // the special move under way, and the seconds left of it
  wait: number; // seconds before another skill move
  shield: number; // 1 while they hold the ball behind their body
  guard: number; // computer players: seconds left of shielding
  open: number; // seconds beaten by a nutmeg: the ball goes through
  heavy: number; push: number; // a heavy first touch: seconds left of it, and how far the ball runs
  hold?: boolean; // the ball is up in their hand (the street games)
  swing?: number; // 0..1 through a kick at a thrown ball, in stay for you
}
// none, header, volley, cut, flick over, stepover, body feint, nutmeg, drag-back, cushioned touch, hard first touch, shoulder barge
export type Act = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export const ACT_SECONDS = [1, 0.55, 0.45, 0.35, 0.4, 0.45, 0.4, 0.3, 0.45, 0.25, 0.35, 0.35] as const;
export const HEAVY = 0.35;
// z and vz are height; spin bends the path, in radians per second
export interface Ball { pos: Vec; vel: Vec; owner: Player | null; lastTouch: Team; z: number; vz: number; spin: number; chip?: boolean }
// the leg is swinging: the ball goes when the boot reaches it
export interface Swing { p: number; dir: Vec; speed: number; lift: number; spin: number; t: number; sound: 'kick' | 'pass'; chip?: boolean }
const WINDUP = 0.09;
export interface Controls { move: Vec; shoot: number | null; pass: boolean; through?: boolean; press?: boolean; sprint?: boolean; loft?: boolean; power?: number; tackle: boolean; swap: boolean; chip?: boolean; skill?: boolean; style?: Style; shield?: boolean; run?: boolean; help?: boolean }
/** How a shot is struck, besides the ordinary way. */
export type Style = 'finesse' | 'low' | 'power';
export const noControls = (): Controls => ({ move: v(), shoot: null, pass: false, tackle: false, swap: false });

export type GameEvent =
  | 'kick' | 'pass' | 'tackle' | 'post' | 'net' | 'goal' | 'gutter' | 'whistle' | 'dark' | 'over' | 'foul' | 'save' | 'miss' | 'head' | 'volley' | 'chip' | 'skill';
export type Phase = 'ready' | 'play' | 'goal' | 'gutter' | 'goalkick' | 'foul' | 'half' | 'over';

export interface State {
  /** Set for the street games, which are not played on the match pitch. */
  arena?: Arena;
  rules: Rules; level: Difficulty;
  players: Player[]; ball: Ball; active: number; // index of the player you control
  score: [number, number]; time: number; phase: Phase; timer: number; kickoff: Team;
  suddenDeath: boolean; message: string;
  events: GameEvent[]; rand: () => number; swapLock: number; wantTackle: number; first?: 'pass' | 'shot'; // presses kept a moment
  wantStrike?: number; strikePass?: boolean; // a header or volley asked for, waiting for the ball
  penalty: boolean; // the free kick being set up is a penalty
  swing: Swing | null;
  runs: [number, number]; // seconds left of the attacking runs each side has called
  help: [boolean, boolean]; // each side is asking for a second player to press
  /** Assisted play: who a person's pass is meant for, and how long they go on looking for it. */
  expect: { p: number; t: number } | null;
  lastPlayer: number; scorer: number; taker: number | null; // taker: who you picked for a set piece
  half: 1 | 2; started: Team; // which half, and who kicked off the first
  /** Set when a friend plays the other side: their player, and the same held-over presses as yours. */
  friend: { active: number; swapLock: number; wantTackle: number; wantStrike?: number; strikePass?: boolean; first?: 'pass' | 'shot' } | null;
  changes: { team: Team; slot: number; who: number }[]; // substitutions waiting for play to stop
}

export function createState(level: Difficulty = 'normal', rand: () => number = Math.random, rules: Rules = defaultRules): State {
  Object.assign(FIELD, PITCHES[rules.pitch] ?? PITCHES[1]);
  const players: Player[] = [];
  for (const team of [0, 1] as Team[])
    for (let slot = 0; slot < (team === 1 ? rules.away ?? rules.teamSize : rules.teamSize); slot++)
      players.push({ team, slot, who: slot, pos: v(), vel: v(), face: v(0, team === 0 ? -1 : 1), cooldown: 0, lunge: 0, stun: 0, think: 0, aiMove: v(), step: 0, energy: 1, react: 0, down: 0, stumble: 0, touch: 0, slide: false, rise: 0, act: 0, actT: 0, wait: 0, shield: 0, guard: 0, open: 0, heavy: 0, push: 0 });
  const s: State = {
    rules, level, players, ball: { pos: v(), vel: v(), owner: null, lastTouch: 0, z: 0, vz: 0, spin: 0 }, active: 0,
    penalty: false, swing: null, expect: null, runs: [0, 0], help: [false, false], score: [0, 0], time: rules.matchSeconds, phase: 'ready', timer: 1.6, kickoff: 0, suddenDeath: false,
    message: rules.goalsToWin === 1 ? 'Golden goal! First goal wins' : rules.goalsToWin >= TIMED ? 'Small poles! Most goals on time wins' : 'Small poles! First to ' + rules.goalsToWin,
    events: [], rand, swapLock: 0, wantTackle: 0, lastPlayer: 0, scorer: 0, taker: null, half: 1, started: 0, changes: [], friend: null,
  };
  setKickoff(s, 0);
  return s;
}


export function setKickoff(s: State, team: Team) {
  s.kickoff = team;
  for (const p of s.players) {
    const n = s.rules.teamSize;
    const own = goalY(p.team);
    const dir = p.team === 0 ? -1 : 1;
    const taker = p.team === team && p.slot === 0;
    const at = place(p.team === 1 ? s.rules.away ?? n : n, p.team === 0 ? s.rules.formation : 0, p.slot);
    const x = taker ? FIELD.w / 2 : FIELD.w * at.across;
    const depth = taker ? FIELD.h / 2 - GOAL.inset - BOOT_LEAD : 16 + at.depth * 34;
    // the depths were set out on the middle pitch: keep them in proportion on the others
    p.pos = v(x, own + dir * (taker ? depth : depth * (FIELD.h - GOAL.inset * 2) / (PITCHES[1].h - GOAL.inset * 2)));
    p.vel = v(); p.face = v(0, dir); p.cooldown = 0; p.lunge = 0; p.stun = 0; p.down = 0; p.stumble = 0; p.touch = 0; p.rise = 0; p.act = 0; p.actT = 0; p.wait = 0; p.shield = 0; p.guard = 0; p.open = 0; p.heavy = 0;
  }
  s.runs = [0, 0];
  s.swing = null; s.wantTackle = 0; s.expect = null;
  s.ball = { pos: v(FIELD.w / 2, FIELD.h / 2), vel: v(), owner: null, lastTouch: team, z: 0, vz: 0, spin: 0 };
  s.active = team === 0 ? 0 : 1 % s.rules.teamSize;
  if (s.friend) Object.assign(s.friend, { active: at(s, 1, team === 1 ? 0 : 1 % s.rules.teamSize), swapLock: 0, wantTackle: 0 });
}
const at = (s: State, team: Team, slot: number) => s.players.findIndex((p) => p.team === team && p.slot === slot);

/** Let a second person play the other side. Call once, on a new match. */
export function invite(s: State) { s.friend = { active: 0, swapLock: 0, wantTackle: 0 }; setKickoff(s, s.kickoff); }
/** True when a person, not the computer, plays this side. */
export const human = (s: State, team: Team) => team === 0 || !!s.friend;
/** This side is a person's, and they asked for help with it. */
const helped = (s: State, team: Team) => s.rules.assist && human(s, team);
/** How near the closest opponent comes to the straight line from one spot to another. */
function lane(s: State, team: Team, a: Vec, b: Vec) {
  const way = sub(b, a), long = len(way) ** 2 || 1;
  let room = 40;
  for (const o of s.players) if (o.team !== team) {
    const k = clamp(((o.pos.x - a.x) * way.x + (o.pos.y - a.y) * way.y) / long, 0.03, 1);
    room = Math.min(room, dist(o.pos, add(a, mul(way, k))));
  }
  return room;
}
/** The pass you meant: the man you point near, and among those the one with a clear road to him. */
function mateFor(s: State, from: Player, aim: Vec): Player | null {
  let best: Player | null = null, score = -Infinity;
  const pointed = len(aim) > 0.1 ? norm(aim) : null, forward = from.team === 0 ? -1 : 1;
  for (const p of s.players) {
    if (p.team !== from.team || p === from) continue;
    const to = sub(p.pos, from.pos), far = len(to), d = norm(to);
    const align = pointed ? d.x * pointed.x + d.y * pointed.y : 0;
    const sc = (pointed ? align * 120 : (to.y * forward) * 0.5) + Math.min(14, lane(s, from.team, from.pos, p.pos)) * 3 - far * 0.25 - (p.down > 0 ? 100 : 0);
    if (sc > score) { best = p; score = sc; }
  }
  return best;
}
/** Where a ball struck at `speed` along the sand meets someone running on: found by trying again. */
function meet(from: Vec, p: Player, speed: number) {
  let spot = p.pos;
  for (let i = 0; i < 3; i++) {
    const t = -Math.log(Math.max(0.2, 1 - (dist(from, spot) * 0.85) / speed)) / 0.85;
    spot = add(p.pos, mul(p.vel, Math.min(t, 1) * 0.6));
  }
  return v(clamp(spot.x, 6, FIELD.w - 6), clamp(spot.y, 6, FIELD.h - 6));
}
/** Passed for you: aimed to meet him, weighted to arrive at a pace he can take, lifted if a leg is in the road. */
function assistedPass(s: State, from: Player, to: Player, loft: boolean) {
  const origin = s.ball.pos, rough = clamp(dist(origin, to.pos) * 0.85 + 30, 36, 78);
  const spot = meet(origin, to, rough), far = dist(origin, spot);
  const over = loft || lane(s, from.team, from.pos, spot) < 5.5;
  const before = !!s.swing;
  kick(s, from, sub(spot, origin), over ? clamp(far / 1.15, 14, 70) : clamp(far * 0.85 + 30, 36, 78), over ? 21 : 0, 0, 'pass');
  if (over && !before && s.swing) (s.swing as Swing).chip = true; // it clears the legs on the way up
  s.expect = { p: s.players.indexOf(to), t: 2.2 };
  follow(s, to, 1.6);
}
/** The computer's difficulty only touches the computer's side. */
const computer = (s: State, team: Team) => team === 1 && !s.friend;

export function nearest(s: State, team: Team, to: Vec, skip?: Player): Player {
  let best: Player | null = null;
  for (const p of s.players)
    if (p.team === team && p !== skip && (!best || dist(p.pos, to) < dist(best.pos, to))) best = p;
  return best ?? s.players[0];
}

export const ratings = (p: Player) => squads[p.team][p.who % squads[p.team].length];

/** Who is sitting out, and could come on. */
export const bench = (s: State, team: Team) => squads[team].map((_, i) => i)
  .filter((i) => !s.players.some((p) => p.team === team && p.who === i) && !s.changes.some((c) => c.team === team && c.who === i));
const stopped = (s: State) => s.phase !== 'play';

/** Bring a man off the bench. It happens at once if play has stopped, otherwise at the next stop. */
export function substitute(s: State, team: Team, slot: number, who: number): boolean {
  const out = s.players.find((p) => p.team === team && p.slot === slot);
  s.changes = s.changes.filter((c) => !(c.team === team && c.slot === slot));
  if (!out || out.who === who) return false;
  if (!bench(s, team).includes(who)) return false;
  s.changes.push({ team, slot, who });
  if (stopped(s)) makeChanges(s);
  return true;
}

function makeChanges(s: State) {
  for (const c of s.changes) {
    const p = s.players.find((q) => q.team === c.team && q.slot === c.slot);
    if (p) { p.who = c.who; p.energy = 1; p.down = p.stumble = p.rise = p.lunge = p.stun = 0; }
  }
  s.changes = [];
}

/** After the break: the other side kicks off, and everyone has had a rest. Same ends, so you still go left to right. */
export function secondHalf(s: State) {
  if (s.phase !== 'half') return;
  makeChanges(s);
  s.half = 2;
  for (const p of s.players) p.energy = Math.min(1, p.energy + 0.35);
  setKickoff(s, (1 - s.started) as Team);
  s.phase = 'ready'; s.timer = 1.6; s.message = 'Second half!';
}

/** The other side freshens up at the break: its most tired man off, the best legs on the bench on. */
function theirChange(s: State) {
  const off = s.players.filter((p) => p.team === 1 && p.slot !== 0).sort((a, b) => a.energy - b.energy)[0];
  const on = bench(s, 1).sort((a, b) => squads[1][b]!.stamina - squads[1][a]!.stamina)[0];
  if (off && on !== undefined && off.energy < 0.8) substitute(s, 1, off.slot, on);
}
export const isKeeper = (s: State, p: Player) => s.rules.keeper && s.rules.teamSize > 1 && p.slot === s.rules.teamSize - 1;
/** A small random miss: the worse the rating, the wider. */
const stray = (s: State, dir: Vec, rating: number) => rotate(dir, (s.rand() - 0.5) * ((99 - rating) / 99) * 0.16);

/** Put the ball at a player's feet. */
export function give(s: State, p: Player) {
  s.swing = null; p.heavy = 0; s.ball.owner = p; s.ball.lastTouch = p.team; p.touch = 0;
  s.ball.pos = atBoot(p); s.ball.vel = v(); s.ball.z = s.ball.vz = s.ball.spin = 0; s.ball.chip = false;
}

/** Start a kick. The ball leaves when the boot gets there, a moment later. */
export function kick(s: State, p: Player, dir: Vec, speed: number, lift = 0, spin = 0, sound: Swing['sound'] = 'kick', windup = WINDUP) {
  if (s.ball.owner !== p || s.swing) return;
  const d = norm(dir);
  p.face = d;
  s.swing = { p: s.players.indexOf(p), dir: d, speed, lift, spin, t: windup, sound };
}

function followThrough(s: State, dt: number) {
  const w = s.swing;
  if (!w) return;
  const p = s.players[w.p];
  if (s.ball.owner !== p || p.down > 0 || p.stun > 0) { s.swing = null; return; } // tackled first
  if ((w.t -= dt) > 0) return;
  s.swing = null;
  s.lastPlayer = w.p;
  const ahead = sub(s.ball.pos, p.pos);
  s.ball.owner = null;
  if (ahead.x * w.dir.x + ahead.y * w.dir.y < .5 || len(ahead) > 1.9) s.ball.pos = add(p.pos, mul(w.dir, BOOT_LEAD));
  s.ball.vel = mul(w.dir, w.speed);
  s.ball.vz = w.lift; s.ball.spin = w.spin; s.ball.z = 0;
  s.ball.lastTouch = p.team;
  s.ball.chip = !!w.chip;
  p.cooldown = 0.35;
  s.events.push(w.sound);
  if (w.chip && w.sound === 'kick') s.events.push('chip');
}

/** How long Shoot or Pass is held to reach full power, and from where up a pass is lofted. */
export const CHARGE_MS = 600, LOFT_AT = 0.8, TAP = 0.25;
/** How much harder than a tap a held pass is struck: nothing for a quick tap, up to 45% more. */
const drive = (power: number) => 1 + 0.45 * clamp((power - TAP) / (1 - TAP), 0, 1);

export function passTo(s: State, from: Player, aim: Vec, loft = false, power = 0) {
  if (helped(s, from.team)) {
    const to = mateFor(s, from, aim);
    if (to) return assistedPass(s, from, to, loft);
  }
  let best: Player | null = null, bestScore = -Infinity;
  for (const p of s.players) {
    if (p.team !== from.team || p === from) continue;
    const to = sub(p.pos, from.pos);
    const align = len(aim) > 0.1 ? norm(to).x * norm(aim).x + norm(to).y * norm(aim).y : 0;
    const score = align * 100 - len(to) * 0.3;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  if (!best) { // one against one: knock it ahead and run
    kick(s, from, len(aim) > 0.1 ? aim : from.face, 34 * drive(power), 0, 0, 'pass');
    return;
  }
  const lead = add(best.pos, mul(best.vel, 0.25));
  const far = dist(lead, from.pos), skill = ratings(from).pass;
  // lofted: up and over whoever is in the way; on the floor: faster and flatter
  if (loft) kick(s, from, stray(s, sub(lead, from.pos), skill), clamp(far * 0.95 + 6, 22, 70) * (1 + 0.6 * Math.max(0, power - LOFT_AT)), 15, 0, 'pass');
  else kick(s, from, stray(s, sub(lead, from.pos), skill), clamp(far * 1.5 + 22, 36, 80) * drive(power), far > 45 ? 9 : 0, 0, 'pass');
  follow(s, best, 0.6);
}

/** A person's control goes with their pass. */
function follow(s: State, to: Player, lock: number) {
  if (to.team === 0) { s.active = s.players.indexOf(to); s.swapLock = lock; }
  else if (s.friend) { s.friend.active = s.players.indexOf(to); s.friend.swapLock = lock; }
}

/** Through ball: into the space ahead of the best-placed teammate, for them to run onto. */
export function throughTo(s: State, from: Player, aim: Vec, loft = false, power = 0) {
  const ahead = from.team === 0 ? -1 : 1;
  let best: Player | null = null, bestScore = -Infinity;
  for (const p of s.players) {
    if (p.team !== from.team || p === from) continue;
    const to = sub(p.pos, from.pos);
    const align = len(aim) > 0.1 ? norm(to).x * norm(aim).x + norm(to).y * norm(aim).y : 0;
    const score = align * 80 + to.y * ahead;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  if (!best) return passTo(s, from, aim, loft, power);
  const spot = v(clamp(best.pos.x, 8, FIELD.w - 8), clamp(best.pos.y + ahead * 18, 8, FIELD.h - 8));
  if (helped(s, from.team)) {
    const far = dist(spot, s.ball.pos);
    kick(s, from, sub(spot, s.ball.pos), loft ? clamp(far * 0.9 + 6, 22, 70) : clamp(far * 0.85 + 22, 34, 72), loft ? 14 : 0, 0, 'pass');
    s.expect = { p: s.players.indexOf(best), t: 2.4 };
    return follow(s, best, 1.6);
  }
  kick(s, from, stray(s, sub(spot, from.pos), ratings(from).pass), clamp(dist(spot, from.pos) * (loft ? 0.9 : 1.1) + (loft ? 6 : 18), loft ? 22 : 34, 76) * (loft ? 1 + 0.6 * Math.max(0, power - LOFT_AT) : drive(power)), loft ? 14 : 0, 0, 'pass');
  follow(s, best, 0.8);
}

/** A soft lift over the man in front, dropping back under the bar near the line. */
export function chip(s: State, p: Player, aim: Vec, power = 0.5) {
  const target = v(FIELD.w / 2, goalY((1 - p.team) as Team));
  const toGoal = norm(sub(target, p.pos));
  let dir = len(aim) > 0.1 ? norm(aim) : p.face;
  const lined = dir.x * toGoal.x + dir.y * toGoal.y, atGoal = lined > 0.75 && dist(p.pos, target) < 62;
  if (atGoal) dir = toGoal;
  const far = atGoal ? dist(p.pos, target) : 22 + clamp(power, 0, 1) * 26;
  const before = !!s.swing;
  kick(s, p, stray(s, dir, ratings(p).shot), clamp(far * 0.98, 16, 62), 21, 0, 'kick');
  if (!before && s.swing) (s.swing as Swing).chip = true;
}

const HIGH_HEAD = 10, LOW_VOLLEY = 1.2, HEAD_FROM = 5.2, STRIKE = 8;
/** What this player could do to a ball in the air right now. */
export function aerial(s: State, p: Player, range = STRIKE): 'head' | 'volley' | null {
  const b = s.ball;
  if (b.owner || b.z < LOW_VOLLEY || b.z > HIGH_HEAD || dist(p.pos, b.pos) > range) return null;
  if (p.cooldown > 0 || busy(p) || p.actT > 0) return null;
  if (b.chip && b.vz > 0 && p.team !== b.lastTouch) return null; // still going up over them
  return b.z >= HEAD_FROM ? 'head' : 'volley';
}

/** Meet it first time: at goal when that is where you point (or point nowhere), else to where you point. */
export function strike(s: State, p: Player, aim: Vec, pass: boolean): boolean {
  const kind = aerial(s, p);
  if (!kind) return false;
  const who = ratings(p), target = v(FIELD.w / 2, goalY((1 - p.team) as Team));
  const toGoal = norm(sub(target, p.pos));
  let dir = len(aim) > 0.1 ? norm(aim) : toGoal;
  if (!pass && dir.x * toGoal.x + dir.y * toGoal.y > 0.6) dir = toGoal;
  let speed = kind === 'head' ? 50 * boost(who.shot, 0.15) : 70 * boost(who.shot, 0.2);
  let vz = kind === 'head' ? -3 : 3;
  if (pass) {
    let best: Player | null = null, score = -Infinity;
    for (const q of s.players) {
      if (q.team !== p.team || q === p) continue;
      const to = sub(q.pos, p.pos), sc = (norm(to).x * dir.x + norm(to).y * dir.y) * 100 - len(to) * 0.3;
      if (sc > score) { best = q; score = sc; }
    }
    if (best) { dir = norm(sub(best.pos, p.pos)); speed = clamp(dist(best.pos, p.pos) * 1.2 + 14, 24, 52); vz = 4; follow(s, best, 0.6); }
  }
  dir = rotate(stray(s, dir, kind === 'head' ? who.shot - 8 : who.shot - 14), 0);
  const b = s.ball;
  p.face = dir; p.act = kind === 'head' ? 1 : 2; p.actT = ACT_SECONDS[p.act]; p.cooldown = 0.4;
  b.pos = add(p.pos, mul(dir, PLAYER_R * 0.8)); b.vel = mul(dir, speed); b.vz = vz; b.spin = 0; b.chip = false;
  b.lastTouch = p.team; s.lastPlayer = s.players.indexOf(p); s.swing = null;
  s.events.push(pass ? 'pass' : 'kick', kind);
  return true;
}

/** A defender near enough may buy it and lose their balance. */
function fool(s: State, p: Player, reach: number, chance: number, secs = 0.55) {
  for (const o of s.players) if (o.team !== p.team && o.down <= 0 && dist(o.pos, p.pos) < reach
    && s.rand() < chance * boost(ratings(p).control, 0.8) / boost(ratings(o).tackle, 0.8)) { stagger(o, secs); o.stun = Math.max(o.stun, 0.18); }
}
/** Knocked off balance: the strong find their feet sooner. */
function stagger(p: Player, secs: number) { p.stumble = secs / boost(ratings(p).strength, 0.8); }

/**
 * One gesture, many moves, by where the stick points against the way you face:
 * ahead at a player close by puts it through their legs, further off lifts it over them;
 * ahead and to one side is a step-over, square is a body feint, back is a drag-back.
 * No stick is a step-over on the spot.
 */
export function skill(s: State, p: Player, aim: Vec): boolean {
  if (s.ball.owner !== p || s.swing || p.wait > 0 || busy(p)) return false;
  const f = p.face, still = len(aim) <= 0.25, a = still ? { ...f } : norm(aim);
  const ahead = a.x * f.x + a.y * f.y;
  const front = (most: number) => s.players.filter((o) => o.team !== p.team && o.down <= 0).map((o) => ({ o, to: sub(o.pos, p.pos) }))
    .filter(({ to }) => { const d = len(to); return d < most && (to.x * a.x + to.y * a.y) / (d || 1) > 0.7; })
    .sort((x, y) => len(x.to) - len(y.to))[0];
  const b = s.ball;
  const act = (n: Act, rest = 1.4) => { p.act = n; p.actT = ACT_SECONDS[n]; p.wait = rest; p.heavy = 0; };
  const carry = (lead: number, pace: number) => { p.touch = 0.16; b.pos = atBoot(p, lead); b.vel = mul(a, pace); };
  const close = !still && ahead > 0.8 ? front(10) : undefined, far = !still && ahead > 0.8 && !close ? front(18) : undefined;
  if (close) { // nutmeg: through their legs, and round them
    const through = norm(close.to);
    act(7); p.face = through; p.cooldown = 0.16; p.vel = mul(through, RUN * 1.15);
    b.owner = null; b.pos = atBoot(p); b.vel = mul(through, 40); b.vz = 0; b.z = 0; b.chip = false;
    b.lastTouch = p.team; s.lastPlayer = s.players.indexOf(p);
    // the better your control against their tackling, the more often their legs stay open
    if (s.rand() < 0.75 * boost(ratings(p).control, 0.8) / boost(ratings(close.o).tackle, 0.8)) { close.o.open = 0.6; stagger(close.o, 0.6); }
  } else if (far) {
    act(4); p.face = a; p.cooldown = 0.28; p.vel = mul(a, RUN * 1.1);
    b.owner = null; b.pos = atBoot(p); b.vel = mul(a, 27); b.vz = 17; b.z = 0.1; b.chip = true;
    b.lastTouch = p.team; s.lastPlayer = s.players.indexOf(p);
  } else if (still) { // step-over on the spot
    act(5, 1.1); p.vel = mul(p.vel, 0.4); fool(s, p, 11, 0.5, 0.5);
  } else if (ahead < -0.35) { // drag-back: under the sole and away the other way
    act(8); p.face = a; p.vel = mul(a, RUN * 0.55); carry(0.6, RUN * 0.5); fool(s, p, 10, 0.55, 0.45);
  } else if (ahead > 0.8) { // nobody in the way: push it on and go
    act(3); p.face = a; p.vel = mul(a, RUN * 1.2); carry(1.8, RUN * 1.3);
  } else if (ahead > 0.35) {
    act(5); p.face = a; p.vel = mul(a, RUN * 1.15); carry(1.6, RUN * 1.25); fool(s, p, 11, 0.6);
  } else { // drop the shoulder one way, go the other
    act(6); p.face = a; p.vel = mul(a, RUN * 1.2); carry(1.6, RUN * 1.25); fool(s, p, 11, 0.6);
  }
  s.events.push('skill');
  return true;
}

/** Shot aimed where you point, nudged toward the posts when you are close to lined up. */
export function shoot(s: State, p: Player, aim: Vec, power: number, style?: Style) {
  const target = v(FIELD.w / 2, goalY((1 - p.team) as Team));
  const toGoal = norm(sub(target, p.pos));
  // no stick held: go for goal if facing that half, else the way you face
  let dir = len(aim) > 0.1 ? norm(aim) : p.face.x * toGoal.x + p.face.y * toGoal.y > 0 ? toGoal : p.face;
  const lined = dir.x * toGoal.x + dir.y * toGoal.y;
  let spin = 0;
  // shot for you: anywhere near goal and not pointing away, it goes for a spot inside the posts
  const range = dist(p.pos, target);
  if (helped(s, p.team) && range < 80 && (len(aim) <= 0.1 || lined > -0.1)) {
    // the side of the goal you lean to, or else the side away from whoever stands in the way
    const lean = len(aim) > 0.1 ? aim.x - toGoal.x * len(aim) : 0;
    const block = s.players.filter((o) => o.team !== p.team && dist(o.pos, target) < 22).sort((a, b) => dist(a.pos, target) - dist(b.pos, target))[0];
    const side = Math.abs(lean) > 0.18 ? Math.sign(lean) : block ? (block.pos.x > target.x ? -1 : 1) : p.pos.x > target.x ? -1 : 1;
    const spot = v(target.x + side * s.rules.goalHalf * 0.5, target.y);
    const hit = clamp(power, 0, 1), skill = ratings(p).shot, at = s.ball.pos;
    const pace = clamp(dist(at, spot) * 0.9 + 46, 60, 105) * boost(skill, 0.15) * (1 + hit * 0.1);
    const off = (s.rand() - 0.5) * ((99 - skill) / 99) * 0.05;
    strikeBall(s, p, rotate(sub(spot, at), off), pace, 2 + hit * 4, 0, style, dist(at, spot), side, airOf(hit));
    return;
  }
  if (lined > 0.9) dir = norm(add(mul(dir, 0.35), mul(toGoal, 0.65)));
  // a finesse shot: aim a little outside the posts and the ball curls back toward them
  else if (lined > 0.65) spin = Math.sign(dir.x * toGoal.y - dir.y * toGoal.x) * Math.acos(lined) * 1.1;
  const hit = clamp(power, 0, 1);
  const skill = ratings(p).shot;
  // more power, more height
  strikeBall(s, p, stray(s, dir, skill), (52 + hit * 50) * boost(skill, 0.2), 3 + hit * hit * 15, spin, style, dist(p.pos, target), Math.sign(dir.x) || 1, airOf(hit));
}

/**
 * The upward speed that brings a shot to the line at `high`, under the bar, whatever the distance.
 * Capped, so that from very close it rises as far as it can in the time.
 */
function loftFor(far: number, pace: number, high: number) {
  const d = clamp(far, 8, 110), t = -Math.log(1 - Math.min(0.9, (0.25 * d) / pace)) / 0.25;
  return clamp((high + 0.5 * GRAVITY * t * t) / t, 9, 22);
}
/** How far Shoot was held past a tap, 0 to 1. */
const airOf = (hit: number) => clamp((hit - TAP) / (1 - TAP), 0, 1);

/** The three special strikes, on top of the ordinary one. `side` is which side of the goal it is going. */
function strikeBall(s: State, p: Player, dir: Vec, pace: number, lift: number, spin: number, style: Style | undefined, far: number, side: number, air = 0) {
  // holding Shoot lifts the ball off the ground, higher the longer: waist to chest, with the bar at 5
  const raise = air > 0 && style !== 'low' && style !== 'finesse';
  if (raise) lift = loftFor(far, style === 'power' ? pace * 1.2 : pace, 2 + air);
  if (style === 'low') return kick(s, p, dir, pace * 1.12, 0, spin * 0.5); // driven along the sand
  if (style === 'power') // a longer swing: much harder, and easier to drag wide
    return kick(s, p, rotate(dir, (s.rand() - 0.5) * 0.09), pace * 1.2, raise ? lift : lift * 0.6 + 4, 0, 'kick', WINDUP * 2);
  if (style === 'finesse') { // slower and placed: it starts outside the post and curls back
    const slow = pace * 0.84, t = far / (slow * 0.75), turned = (1 - Math.exp(-1.6 * t)) / 1.6;
    // which way round is "outside": away from the middle of the goal as this player sees it
    const bend = 0.2 * (p.team === 0 ? -side : side);
    return kick(s, p, rotate(dir, bend), slow, lift * 0.7, -2 * bend / Math.max(0.15, turned));
  }
  kick(s, p, dir, pace, lift, spin);
}

const POKE = PLAYER_R + BALL_R + 3.2; // near enough to get a foot in without going to ground
const busy = (p: Player) => p.lunge > 0 || p.stun > 0 || p.rise > 0 || p.down > 0;

/** A foot in when the ball is close, a slide from further out, turned toward the ball if it is roughly ahead. */
export function tackle(s: State, p: Player) {
  if (busy(p)) return;
  const carrier = s.ball.owner;
  if (carrier && carrier.team !== p.team && alongside(p, carrier)) return barge(s, p, carrier);
  const to = sub(add(s.ball.pos, mul(s.ball.vel, 0.12)), p.pos), far = len(to);
  const ahead = far > 0.1 ? (to.x * p.face.x + to.y * p.face.y) / far : 1;
  // within a boot's reach you turn and poke, even at a ball just behind: never a slide away from it
  p.slide = far > POKE;
  // with help on, a slide is aimed at any ball near enough to reach
  if (far > 0.1 && (!p.slide || (helped(s, p.team) && far < 30) || (far < 22 && ahead > 0.2))) p.face = norm(to);
  p.lunge = p.slide ? 0.26 : 0.14;
}

/** Shoulder to shoulder, both going the same way. */
function alongside(p: Player, o: Player) {
  const to = sub(o.pos, p.pos), d = len(to);
  if (d > PLAYER_R * 2 + 1.6 || d < 0.1 || len(o.vel) < RUN * 0.4 || len(p.vel) < RUN * 0.4) return false;
  return Math.abs((to.x * o.face.x + to.y * o.face.y) / d) < 0.55 && p.face.x * o.face.x + p.face.y * o.face.y > 0.6;
}
/** A fair shoulder charge: strength against strength, and the loser is put off balance. */
function barge(s: State, p: Player, on: Player) {
  p.act = 11; p.actT = ACT_SECONDS[11];
  const mine = ratings(p).strength ** 2, theirs = ratings(on).strength ** 2 * (on.shield ? 2 : 1);
  const push = norm(sub(on.pos, p.pos));
  if (s.rand() < mine / (mine + theirs)) {
    stagger(on, 0.6); on.cooldown = 0.6; on.vel = add(on.vel, mul(push, 14)); s.swing = null;
    s.ball.owner = null; s.ball.vel = add(mul(p.face, RUN * 1.05), mul(push, -4)); s.ball.lastTouch = p.team; s.lastPlayer = s.players.indexOf(p); p.cooldown = 0.06;
  } else { stagger(p, 0.5); p.vel = add(p.vel, mul(push, -14)); p.cooldown = 0.3; }
  s.events.push('tackle');
}

function movePlayer(s: State, p: Player, move: Vec, speed: number, dt: number) {
  const who = ratings(p);
  if (p.stun > 0) { p.stun -= dt; move = v(); }
  if (p.down > 0) { p.down -= dt; move = v(); }
  if (p.stumble > 0) { p.stumble -= dt; move = mul(move, 0.45); }
  if (p.rise > 0) { p.rise -= dt; move = mul(move, p.slide ? 0.35 : 0.7); }
  if (p.wait > 0) p.wait -= dt;
  if (p.open > 0) p.open -= dt;
  if (p.heavy > 0) p.heavy -= dt;
  if (p.guard > 0) p.guard -= dt;
  if (p.actT > 0) { if ((p.actT -= dt) <= 0) { p.act = 0; p.actT = 0; } else if (p.act === 1 || p.act === 2) move = mul(move, 0.3); }
  if (p.shield && s.ball.owner !== p) p.shield = 0;
  if (p.shield) move = mul(move, 0.45);
  // hard running uses up energy, easy running and standing give it back
  const pace = len(p.vel);
  p.energy = clamp(p.energy + dt * (pace > RUN * 1.02 ? -0.09 / boost(who.stamina, 1) : p.shield ? -0.02 : pace > 8 ? 0.02 : 0.09), 0, 1);
  speed *= boost(who.pace, 0.18) * (0.82 + 0.18 * Math.min(1, p.energy * 2.5));
  const m = len(move) > 1 ? norm(move) : move;
  let want = mul(m, speed * (s.ball.owner === p ? CARRY : 1));
  if (s.ball.owner === p) { // turning away from the ball: check the run a little and bring it round
    const off = sub(s.ball.pos, p.pos);
    if (len(off) > PLAYER_R && len(want) > 1 && (off.x * want.x + off.y * want.y) / (len(off) * len(want)) < 0.2) want = mul(want, 0.72);
  }
  // momentum: velocity moves toward what the stick asks for, it does not jump there
  const change = sub(want, p.vel), most = (len(want) < len(p.vel) ? BRAKE : ACCEL * boost(who.accel, 0.5)) * dt;
  let vel = len(change) > most ? add(p.vel, mul(norm(change), most)) : want;
  if (p.lunge > 0) {
    p.lunge -= dt;
    vel = mul(p.face, RUN * (p.slide ? 1.85 : 1.1));
    if (p.lunge <= 0) p.rise = p.slide ? 0.3 : 0.12;
  }
  p.vel = vel;
  p.pos = add(p.pos, mul(vel, dt));
  // nobody turns their back on the play: close defenders jockey, anyone strolling or standing watches the ball
  const owner = s.ball.owner, mine = p === s.players[s.active] || (!!s.friend && p === s.players[s.friend.active]), pacing = len(vel);
  const watching = owner !== p && (mine ? len(m) <= 0.15 : (owner && owner.team !== p.team && dist(p.pos, s.ball.pos) < 24 && pacing < RUN * 0.75) || pacing < RUN * 0.4);
  if (p.shield && p.down <= 0) { // turn their back on the nearest opponent, so the ball is on the far side
    let near: Player | null = null;
    for (const o of s.players) if (o.team !== p.team && dist(o.pos, p.pos) < 18 && (!near || dist(o.pos, p.pos) < dist(near.pos, p.pos))) near = o;
    if (near) p.face = turnTo(p.face, norm(sub(p.pos, near.pos)), TURN * 0.8 * dt);
    else if (len(m) > 0.15) p.face = turnTo(p.face, norm(m), TURN * dt);
  } else if (p.lunge <= 0 && p.down <= 0) {
    // a sharp turn is quick from a standstill and a wider arc at full pelt
    const agility = TURN * clamp(1.45 - (pacing / RUN) * 0.6, 0.65, 1.45) * dt;
    if (watching) { if (dist(p.pos, s.ball.pos) > 1) p.face = turnTo(p.face, norm(sub(s.ball.pos, p.pos)), agility * 0.6); }
    else if (len(m) > 0.15) p.face = turnTo(p.face, norm(m), agility);
  }
  p.step += len(vel) * dt;
  p.pos.x = clamp(p.pos.x, PLAYER_R, FIELD.w - PLAYER_R);
  p.pos.y = clamp(p.pos.y, PLAYER_R, FIELD.h - PLAYER_R);
}

/** Swing `from` toward `to`, by at most `most` radians. */
function turnTo(from: Vec, to: Vec, most: number): Vec {
  const gap = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
  return rotate(from, clamp(gap, -most, most));
}

/** No keeper: push a defender out of the ring around their own goal mouth. */
function keepOutOfOwnGoal(s: State, p: Player) {
  const c = v(FIELD.w / 2, goalY(p.team));
  const d = dist(p.pos, c);
  const carrying = s.ball.owner === p;
  if (s.rules.noKeeper && !isKeeper(s, p) && !carrying && d < s.rules.noKeeperRadius && p.lunge <= 0)
    p.pos = add(c, mul(d > 0.01 ? norm(sub(p.pos, c)) : v(0, p.team === 0 ? -1 : 1), s.rules.noKeeperRadius));
}

function collide(s: State) {
  const ps = s.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const d = dist(ps[i].pos, ps[j].pos);
      if (d < PLAYER_R * 2 && d > 0.001) {
        const apart = mul(norm(sub(ps[j].pos, ps[i].pos)), PLAYER_R * 2 - d);
        // the stronger man holds his ground
        const a = ratings(ps[i]).strength * (ps[i].shield ? 1.7 : 1), share = a / (a + ratings(ps[j]).strength * (ps[j].shield ? 1.7 : 1));
        ps[i].pos = sub(ps[i].pos, mul(apart, 1 - share));
        ps[j].pos = add(ps[j].pos, mul(apart, share));
        // running into someone hard knocks the weaker one off balance
        if (len(sub(ps[i].vel, ps[j].vel)) > 34) {
          const weaker = share < 0.5 ? ps[i] : ps[j];
          if (weaker.down <= 0 && weaker.stumble <= 0) { stagger(weaker, 0.5); weaker.vel = add(weaker.vel, mul(norm(apart), weaker === ps[j] ? 9 : -9)); }
        }
      }
    }
    for (const t of [0, 1] as Team[]) keepOffFrame(ps[i], t, s.rules.goalHalf);
  }
}

function bounceOff(ball: Ball, centre: Vec, radius: number, keep: number, size = BALL_R): boolean {
  const d = dist(ball.pos, centre), min = radius + size;
  if (d >= min || d < 0.001) return false;
  const n = norm(sub(ball.pos, centre));
  ball.pos = add(centre, mul(n, min));
  const into = ball.vel.x * n.x + ball.vel.y * n.y;
  if (into < 0) ball.vel = mul(sub(ball.vel, mul(n, 2 * into)), keep);
  return true;
}

/** Which way is back, out of the pitch, at the goal `t` defends. */
const behind = (t: Team) => (t === 0 ? 1 : -1);
/** How high the net is, `d` back from the goal line. */
export const roofAt = (d: number) => (d <= GOAL.top ? GOAL.height : (GOAL.height * (GOAL.depth - d)) / (GOAL.depth - GOAL.top));

/** Nobody walks through the frame or the net, or stands in the goal. */
function keepOffFrame(p: Player, t: Team, half: number) {
  const back = behind(t), d = (p.pos.y - goalY(t)) * back, u = p.pos.x - FIELD.w / 2;
  const wide = half + 2, front = -1, rear = GOAL.depth + 2;
  if (Math.abs(u) >= wide || d <= front || d >= rear) return;
  const out = [d - front, rear - d, wide - Math.abs(u)], least = Math.min(...out);
  if (least === out[2]) p.pos.x = FIELD.w / 2 + Math.sign(u || 1) * wide;
  else p.pos.y = goalY(t) + back * (least === out[0] ? front : rear);
}

/** How high each kind of pole stands. Only the netted pipe goal has a bar and a net; the rest are two markers. */
export const POLE_TOP = [GOAL.height, GOAL.height, 1.5, 1.2, 1.6, 1.4];
const bare = (s: State) => s.rules.poles > 0;

/** A shot that meets an upright or the bar comes back off it. */
function woodwork(s: State, before: Vec, beforeZ: number, t: Team) {
  const b = s.ball, half = s.rules.goalHalf, line = goalY(t), back = behind(t);
  const height = b.z + SEEN_R;
  if (height < (POLE_TOP[s.rules.poles] ?? GOAL.height) + FRAME_R) for (const x of [FIELD.w / 2 - half, FIELD.w / 2 + half]) {
    const post = v(x, line), path = sub(b.pos, before), along = len(path) ** 2;
    // the nearest the ball came to the post on its way, so a hard shot cannot slip past between steps
    const k = along ? clamp(((post.x - before.x) * path.x + (post.y - before.y) * path.y) / along, 0, 1) : 1;
    const at = add(before, mul(path, k));
    if (dist(at, post) >= GOAL.postR + FRAME_R) continue;
    b.pos = at;
    if (bounceOff(b, post, GOAL.postR, 0.7, FRAME_R) && len(b.vel) > 8) s.events.push('post');
    return;
  }
  if (bare(s)) return; // no bar to hit
  const d0 = (before.y - line) * back, d1 = (b.pos.y - line) * back;
  if ((d0 < 0) === (d1 < 0)) return;
  const k = d0 / (d0 - d1), x = before.x + (b.pos.x - before.x) * k, z = beforeZ + (b.z - beforeZ) * k + SEEN_R;
  if (Math.abs(x - FIELD.w / 2) > half + GOAL.postR || Math.abs(z - GOAL.height) > GOAL.postR + SEEN_R) return;
  b.pos = v(x, line + back * (d0 < 0 ? -FRAME_R : FRAME_R));
  b.vel.y *= -0.55;
  // off the underside it dips; off the top it skips up and over
  b.vz = z < GOAL.height ? -Math.abs(b.vz) * 0.5 - 4 : Math.abs(b.vz) * 0.4 + 6;
  b.owner = null;
  s.events.push('post');
}

/** A ball that did not come in through the mouth stays outside the net. */
function outsideNet(s: State, before: Vec, beforeZ: number, t: Team) {
  const b = s.ball, half = s.rules.goalHalf, line = goalY(t), back = behind(t), c = FIELD.w / 2;
  const d = (b.pos.y - line) * back, u = b.pos.x - c;
  if (bare(s) || d <= 0 || d >= GOAL.depth || Math.abs(u) >= half || b.z + SEEN_R >= roofAt(d)) return;
  const u0 = before.x - c, d0 = (before.y - line) * back, hard = len(b.vel) > 10;
  if (Math.abs(u0) >= half) { b.pos.x = c + Math.sign(u0) * (half + 0.1); b.vel.x *= -0.35; }
  else if (beforeZ + SEEN_R >= roofAt(d0) - 0.3) { // lands on the net and rolls off the back
    b.z = roofAt(d) - SEEN_R + 0.05; b.vz = Math.abs(b.vz) * 0.25 + 1; b.vel = v(b.vel.x * 0.7, back * Math.max(7, Math.abs(b.vel.y) * 0.4));
  } else if (d0 >= GOAL.depth - 1.5) { b.pos.y = line + back * (GOAL.depth + 0.1); b.vel.y *= -0.35; }
  else { b.pos.y = line - back * 0.1; b.vel.y *= -0.35; }
  if (hard) s.events.push('net');
}

/** After a goal the ball carries on into the net, and stays there. */
function netted(s: State, dt: number) {
  const b = s.ball; // the side that conceded kicks off, so it is their goal
  const half = s.rules.goalHalf, line = goalY(s.kickoff), back = behind(s.kickoff), c = FIELD.w / 2;
  b.pos = add(b.pos, mul(b.vel, dt));
  b.vz -= GRAVITY * dt; b.z += b.vz * dt;
  if (b.z <= 0) { b.z = 0; b.vz = b.vz < -5 ? -b.vz * 0.4 : 0; b.vel = mul(b.vel, 0.8); }
  b.vel = mul(b.vel, Math.exp(-2 * dt));
  if (bare(s)) { // nothing to catch it: it runs on until it dies, short of the end wall
    const past = (b.pos.y - line) * back;
    if (past > GOAL.inset - 2) { b.pos.y = line + back * (GOAL.inset - 2); b.vel.y *= -0.3; }
    return;
  }
  let touched = 0;
  const side = half - SEEN_R - 0.2;
  if (Math.abs(b.pos.x - c) > side) { touched = Math.abs(b.vel.x); b.pos.x = c + Math.sign(b.pos.x - c) * side; b.vel.x *= -0.15; }
  const top = GOAL.height - SEEN_R - GOAL.postR;
  if (b.z > top) { b.z = top; b.vz = Math.min(0, b.vz); }
  const reach = GOAL.depth - ((GOAL.depth - GOAL.top) * (b.z + SEEN_R)) / GOAL.height - SEEN_R;
  let d = (b.pos.y - line) * back;
  if (d > reach) { touched = Math.max(touched, Math.abs(b.vel.y)); d = reach; b.vel.y *= -0.15; }
  if (d < 0.3) { d = 0.3; b.vel.y = back * Math.abs(b.vel.y) * 0.3; }
  b.pos.y = line + back * d;
  if (touched > 8) s.events.push('net');
}

const GOAL_KICK = 14; // how far in front of the goal it is taken from
function goalKick(s: State, team: Team) {
  s.ball.owner = null; s.ball.vel = v(); s.ball.z = s.ball.vz = s.ball.spin = 0;
  s.ball.pos = v(FIELD.w / 2, goalY(team) + (team === 0 ? -1 : 1) * GOAL_KICK);
  s.phase = 'goalkick'; s.timer = team === 0 ? 2 : 1.2; s.kickoff = team; s.taker = null;
  s.message = team === 0 ? 'Goal kick! Yours' : 'Goal kick! Theirs';
  s.events.push('whistle');
}

/** True when the ball went through the mouth of the goal from the front: between the posts, under the bar. */
export function crossedGoal(before: Vec, after: Vec, defending: Team, half: number = GOAL.half, z = 0): boolean {
  const y = goalY(defending);
  const forward = defending === 1 ? before.y >= y && after.y < y : before.y <= y && after.y > y;
  if (!forward) return false;
  const t = (y - before.y) / (after.y - before.y);
  const x = before.x + (after.x - before.x) * t;
  return Math.abs(x - FIELD.w / 2) < half && z + SEEN_R < GOAL.height - GOAL.postR;
}

function scoreGoal(s: State, scorer: Team) {
  s.score[scorer]++;
  s.scorer = s.lastPlayer;
  s.events.push('goal');
  s.phase = 'goal';
  s.timer = 2.2;
  s.message = scorer === 0 ? 'GOAL! Chale!' : 'Ei! Dem score';
  s.kickoff = (1 - scorer) as Team;
}

/** Roll the ball off the boot and catch it on the next stride. */
function dribble(s: State, o: Player, dt: number) {
  const b = s.ball;
  if (dist(o.pos, b.pos) > PLAYER_R + BALL_R + 9) {
    b.owner = null;
    o.cooldown = .1;
    return;
  }
  const pace = len(o.vel), sprint = pace > RUN * 1.02;
  const interval = sprint ? .26 : .22;
  const moving = pace > 3 && !s.swing;
  o.touch = moving ? o.touch - dt : 0;
  if (moving && o.touch <= 0) o.touch += interval;
  const phase = clamp(1 - o.touch / interval, 0, 1);
  const control = helped(s, o.team) ? 1 : ratings(o).control / 99;
  const reach = (sprint ? .68 : .45) + .1 * (1 - control);
  const lead = BOOT_LEAD + (moving ? reach * Math.sin(Math.PI * phase) : 0) + (o.heavy > 0 ? o.push * Math.sin(Math.PI * (1 - o.heavy / HEAVY)) : 0);
  const target = atBoot(o, lead);
  // Bound the roll speed on a sharp turn or the first step after a pass.
  const delta = sub(target, b.pos);
  b.vel = mul(delta, Math.min(1 / Math.max(dt, .001), (pace + 9) / Math.max(.001, len(delta))));
  b.pos = target;
  // running along the kerb is not a gutter ball
  b.pos = v(clamp(b.pos.x, BALL_R, FIELD.w - BALL_R), clamp(b.pos.y, BALL_R, FIELD.h - BALL_R));
  b.z = b.vz = b.spin = 0;
  b.lastTouch = o.team;
  s.lastPlayer = s.players.indexOf(o);
}

function moveBall(s: State, dt: number) {
  const b = s.ball;
  const before = { ...b.pos }, beforeZ = b.z;
  if (b.owner) {
    dribble(s, b.owner, dt);
  } else {
    if (b.spin) { b.vel = rotate(b.vel, b.spin * dt); b.spin *= Math.exp(-1.6 * dt); }
    b.pos = add(b.pos, mul(b.vel, dt));
    const air = b.z > 0 || b.vz > 0;
    b.vel = mul(b.vel, Math.exp((air ? -0.25 : -0.85) * dt));
    if (air) {
      b.vz -= GRAVITY * dt; b.z += b.vz * dt;
      if (b.z <= 0) { // bounce on the sand, losing pace
        b.z = 0; b.chip = false; b.vz = b.vz < -5 ? -b.vz * 0.55 : 0; b.vel = mul(b.vel, 0.85);
      }
    }
    if (len(b.vel) < 1.5 && !air) b.vel = v();
  }

  for (const t of [0, 1] as Team[]) woodwork(s, before, beforeZ, t);
  for (const t of [0, 1] as Team[])
    if (crossedGoal(before, b.pos, t, s.rules.goalHalf, b.z)) {
      // a dribbled ball goes in with the pace it had
      b.owner = null; scoreGoal(s, (1 - t) as Team); s.events.push('net'); return;
    }

  // a hard shot that crosses the line just outside the goal: the touchline will say so
  for (const t of [0, 1] as Team[]) {
    const line = goalY(t), out = t === 1 ? before.y >= line && b.pos.y < line : before.y <= line && b.pos.y > line;
    if (out && !b.owner && b.lastTouch !== t && len(b.vel) > 20 && Math.abs(b.pos.x - FIELD.w / 2) < s.rules.goalHalf + 12) s.events.push('miss');
  }

  // over the line but not through the mouth: if the side attacking that end put it there, goal kick
  if (s.rules.goalKick) for (const t of [0, 1] as Team[]) {
    const line = goalY(t), out = t === 1 ? before.y >= line && b.pos.y < line : before.y <= line && b.pos.y > line;
    if (out && b.lastTouch !== t) return goalKick(s, t);
  }
  for (const t of [0, 1] as Team[]) outsideNet(s, before, beforeZ, t);

  // Left side is the gutter, the other three sides are compound walls.
  if (b.pos.x < BALL_R) {
    if (s.rules.gutter && b.vel.x < -KERB) {
      const to = (1 - b.lastTouch) as Team;
      b.owner = null; b.vel = v(); b.pos = v(-3, clamp(b.pos.y, 6, FIELD.h - 6));
      s.phase = 'gutter'; s.timer = to === 0 ? 1.8 : 1; s.kickoff = to;
      s.message = to === 0 ? 'Gutter ball! Yours' : 'Gutter ball! Theirs';
      s.events.push('gutter');
      return;
    }
    b.pos.x = BALL_R; b.vel.x = Math.abs(b.vel.x) * 0.7;
  }
  if (b.pos.x > FIELD.w - BALL_R) { b.pos.x = FIELD.w - BALL_R; b.vel.x = -Math.abs(b.vel.x) * 0.7; }
  if (b.pos.y < BALL_R) { b.pos.y = BALL_R; b.vel.y = Math.abs(b.vel.y) * 0.7; }
  if (b.pos.y > FIELD.h - BALL_R) { b.pos.y = FIELD.h - BALL_R; b.vel.y = -Math.abs(b.vel.y) * 0.7; }
}

function contest(s: State, dt: number, blue: Controls, red: Controls) {
  const b = s.ball;
  const lvl = difficulty[s.level];
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    if (p === b.owner || b.z > HEAD || (b.chip && b.z > 2.5) || (p.open > 0 && !b.owner)) continue; // a chip clears a leg, and a nutmeg goes through them
    const who = ratings(p), keeper = isKeeper(s, p) && dist(p.pos, v(FIELD.w / 2, goalY(p.team))) < s.rules.noKeeperRadius + 4;
    const gap = dist(p.pos, b.pos), loose = !b.owner, pace = len(b.vel);
    const prey = b.owner && b.owner.team !== p.team ? b.owner : null;
    // the leg is out in front: it reaches further than a foot under you, but not behind
    const toward = gap > 0.1 ? ((b.pos.x - p.pos.x) * p.face.x + (b.pos.y - p.pos.y) * p.face.y) / gap : 1;
    const pressing = i === s.active ? blue.press : i === s.friend?.active ? red.press : p === helper(s, p.team);
    // A standing challenge needs a clear angle to the exposed ball.
    const challenge = pressing && prey && !busy(p) && toward > .5 && gap < dist(p.pos, prey.pos);
    const leg = p.lunge > 0 && toward > -0.25 ? 2.4 : 0;
    const ballFirst = leg > 0 && prey !== null && gap <= PLAYER_R + BALL_R + leg && gap < dist(p.pos, prey.pos) - 0.5;
    if (prey && !ballFirst && p.lunge > 0 && dist(p.pos, prey.pos) < PLAYER_R * 2 + 0.8) {
      const to = norm(sub(prey.pos, p.pos)); // going the same way he faces: that is from behind
      if (s.rules.fouls && to.x * prey.face.x + to.y * prey.face.y > 0.6) return foul(s, p, prey);
    }
    if (p.cooldown > 0 || p.stun > 0 || p.down > 0) {
      // not ready to play it, but the ball can still strike him and come off
      if (loose && i !== s.lastPlayer && pace > 20 && bounceOff(b, p.pos, PLAYER_R * 0.7, 0.45)) b.lastTouch = p.team;
      continue;
    }
    // The computer side sticks a leg out at fast shots; how far depends on the level.
    const waiting = loose && s.expect?.p === i; // a helped pass sticks to the man it was meant for
    const reach = PLAYER_R + BALL_R + (waiting ? 3 : leg ? leg : keeper ? 1.4 : loose && computer(s, p.team) && pace > 40 && !s.expect ? lvl.block : !loose && computer(s, p.team) ? 1.8 : 0.6);
    if (gap > (challenge ? Math.max(reach, PLAYER_R * 2) : reach)) continue;
    if (loose) {
      // a helped pass is past whoever stood right by the passer before they can react
      if (s.expect && s.expect.t > 1.9 && s.players[s.expect.p]!.team !== p.team) continue;
      if (keeper && pace > 40) {
        s.events.push('save');
        // held if their hands are good enough for it, otherwise parried wide
        if (pace < 45 + who.keeping * 0.55) { b.owner = p; b.pos = atBoot(p); b.lastTouch = p.team; }
        else { b.vel = rotate(mul(b.vel, -0.4), (s.rand() - 0.5) * 1.6); b.lastTouch = p.team; p.cooldown = 0.35; }
        continue;
      }
      // first touch: a ball too hot for this player's control comes off them (not when they are helped)
      if (!helped(s, p.team) && pace > 52 + who.control * 0.38) { b.vel = mul(b.vel, -0.25); b.lastTouch = p.team; p.cooldown = 0.2; continue; }
      firstTouch(s, p, i === s.active ? blue.move : i === s.friend?.active ? red.move : null);
      s.expect = null;
    } else if (b.owner!.team !== p.team) {
      const carrier = b.owner!, shielded = helped(s, carrier.team);
      if (shielded && s.swing) continue; // a helped kick gets away
      // a body between you and the ball: going through it rarely works
      const blocked = !!carrier.shield && dist(p.pos, carrier.pos) < dist(p.pos, b.pos);
      if (p.lunge > 0) {
        if (!leg) continue;
        if (shielded && s.rand() < 0.5) { p.cooldown = 0.5; continue; } // ridden
        if (blocked && s.rand() < 0.8 * boost(ratings(carrier).strength, 0.6)) { p.cooldown = 0.6; stagger(p, 0.4); continue; }
        // the foot gets to the ball: it comes away from them, for the tackler to run on to
        if (p.slide && dist(p.pos, carrier.pos) < PLAYER_R * 2 + 1.5) carrier.down = 0.9; else carrier.stumble = 0.35;
        carrier.cooldown = 0.85; carrier.stun = 0.25;
        // knocked to the side of them it is already on, not back into their legs
        const side = p.face.x * (b.pos.y - carrier.pos.y) - p.face.y * (b.pos.x - carrier.pos.x) < 0 ? -1 : 1;
        b.owner = null; b.vel = rotate(mul(p.face, p.slide ? 24 : 13), side * (p.slide ? 0.3 : 0.75) + (s.rand() - 0.5) * 0.3); b.z = b.vz = b.spin = 0;
        b.lastTouch = p.team; s.lastPlayer = i; p.cooldown = 0.08; s.swing = null;
        s.events.push('tackle');
        continue;
      }
      // On foot it depends who the ball is nearer: a long touch is there to be taken.
      const nearer = gap < dist(carrier.pos, b.pos) + 0.3;
      const odds = dt * (challenge ? 12 : nearer ? 13 : 2.5) * (computer(s, p.team) ? lvl.tackle : 1) * (shielded ? 0.25 : 1) * (blocked ? 0.15 : carrier.shield ? 0.5 : 1) * boost(who.tackle, 0.8) / boost(ratings(carrier).control, 0.6);
      if (s.rand() < odds) {
        carrier.cooldown = 0.6; carrier.stun = 0.25; stagger(carrier, 0.35);
        b.owner = p; p.heavy = 0; b.pos = atBoot(p); b.lastTouch = p.team; p.touch = 0; s.swing = null;
        s.events.push('tackle');
      }
    }
  }
}

/**
 * Taking a ball under control. A soft one is cushioned dead; a hard one comes off the boot and
 * runs on a little, further for weaker control. A person holding the stick takes it that way.
 */
function firstTouch(s: State, p: Player, stick: Vec | null) {
  const b = s.ball, pace = len(b.vel), control = ratings(p).control / 99;
  const way = stick && len(stick) > 0.25 ? norm(stick) : null, from = pace > 4 ? norm(mul(b.vel, -1)) : p.face;
  // turn with the stick, or else open up to the ball it came from
  if (way) p.face = turnTo(p.face, way, 2.2); else if (pace > 12) p.face = turnTo(p.face, from, 1.6);
  // a ball across or behind them is harder to kill than one played into their stride
  const awkward = 1 + 0.35 * (1 - (from.x * p.face.x + from.y * p.face.y));
  const hard = clamp(((pace - 28) / 55) * awkward, 0, 1);
  if (p.actT <= 0 && pace > 10) { p.act = hard > 0.2 ? 10 : 9; p.actT = ACT_SECONDS[p.act]; }
  p.push = 3.2 * hard * (1 - 0.7 * control) * (helped(s, p.team) ? 0.35 : 1);
  p.heavy = p.push > 0.2 ? HEAVY : 0;
  b.owner = p; b.pos = atBoot(p); b.lastTouch = p.team; p.touch = 0;
}

/** The team-mate sent to press beside you: the nearest one to the ball that nobody is steering. */
export function helper(s: State, team: Team): Player | null {
  const owner = s.ball.owner;
  if (!s.help[team] || !owner || owner.team === team) return null;
  const mine = s.players[team === 0 ? s.active : s.friend?.active ?? -1];
  let best: Player | null = null;
  for (const p of s.players) if (p.team === team && p !== mine && !isKeeper(s, p) && (!best || dist(p.pos, s.ball.pos) < dist(best.pos, s.ball.pos))) best = p;
  return best;
}

/** Street rule: lunge through someone's back and it is their free kick. */
function foul(s: State, by: Player, on: Player) {
  by.lunge = 0; by.stun = 0.6; on.down = 1.1;
  s.ball.owner = null; s.ball.vel = v(); s.ball.z = s.ball.vz = s.ball.spin = 0;
  const post = v(FIELD.w / 2, goalY(by.team));
  s.penalty = s.rules.penalty > 0 && dist(on.pos, post) < s.rules.penalty * 2;
  s.ball.pos = s.penalty ? v(post.x, post.y + (by.team === 0 ? -1 : 1) * s.rules.penalty) : { ...on.pos };
  s.phase = 'foul'; s.timer = on.team === 0 ? 2 : 1.2; s.kickoff = on.team; s.taker = null;
  s.message = (on.team === 0 ? 'Foul! Your ' : 'Foul! Their ') + (s.penalty ? 'penalty' : 'free kick');
  s.events.push('foul');
}

function updateActive(s: State, c: Controls, dt: number, team: Team = 0) {
  const who = team === 0 ? s : s.friend!;
  who.swapLock -= dt;
  if (s.swing) return; // mid-kick: the choice of who you control is already made
  const owner = s.ball.owner;
  if (owner?.team === team) { who.active = s.players.indexOf(owner); return; }
  const current = s.players[who.active];
  if (c.swap && !aerial(s, current, 16) && !(helped(s, team) && incoming(s, current))) { who.active = s.players.indexOf(nearest(s, team, s.ball.pos, current)); who.swapLock = 1.2; return; }
  if (who.swapLock > 0) return;
  const best = nearest(s, team, s.ball.pos);
  if (!isKeeper(s, best) && dist(current.pos, s.ball.pos) - dist(best.pos, s.ball.pos) > (s.rules.assist ? 7 : 14)) { who.active = s.players.indexOf(best); who.swapLock = 0.5; }
}

/** `other` is the friend's controls, when there is one. */
export function step(s: State, c: Controls, dt: number, other: Controls = noControls()) {
  s.events = [];
  if (s.phase === 'over' || s.phase === 'half') return;
  if (s.changes.length && stopped(s)) makeChanges(s);
  if (s.phase === 'ready') {
    s.timer -= dt;
    if (human(s, s.kickoff) && pressed(s.kickoff === 0 ? c : other)) s.timer = Math.min(s.timer, 0);
    if (s.timer <= 0) {
      s.phase = 'play'; s.message = '';
      const taker = s.players.find((p) => p.team === s.kickoff && p.slot === ((s.kickoff === 0 ? s.taker : null) ?? 0))!;
      if (taker.slot !== 0) { const front = s.players.find((p) => p.team === s.kickoff && p.slot === 0)!; [front.pos, taker.pos] = [taker.pos, front.pos]; }
      give(s, taker); s.taker = null;
      s.events.push('whistle');
    }
    return;
  }
  if (s.phase === 'goal') {
    s.timer -= dt;
    netted(s, dt);
    if (s.timer > 0) return;
    if (s.suddenDeath || s.score.some((n) => n >= s.rules.goalsToWin)) return finish(s);
    setKickoff(s, s.kickoff);
    s.phase = 'ready'; s.timer = human(s, s.kickoff) ? 3 : 1; s.message = 'Centre!';
    return;
  }
  // your own restart starts as soon as you press something
  if ((s.phase === 'foul' || s.phase === 'gutter' || s.phase === 'goalkick') && human(s, s.kickoff) && pressed(s.kickoff === 0 ? c : other)) s.timer = 0;
  if (s.phase === 'goalkick') {
    s.timer -= dt;
    if (s.timer > 0) return;
    const spot = { ...s.ball.pos }, forward = s.kickoff === 0 ? -1 : 1;
    const back = s.players.find((p) => p.team === s.kickoff && p.slot === s.rules.teamSize - 1)!;
    const taker = (s.kickoff === 0 && s.taker !== null ? s.players[s.taker] : null) ?? back;
    s.taker = null;
    for (const p of s.players) p.down = p.stumble = p.rise = p.lunge = 0;
    // the other side drops off until the kick is taken
    for (const p of s.players) if (p.team !== s.kickoff && (p.pos.y - spot.y) * forward < 30) { p.pos = v(clamp(p.pos.x, 8, FIELD.w - 8), spot.y + forward * (30 + p.slot * 4)); p.vel = v(); }
    taker.pos = v(spot.x, spot.y - forward * BOOT_LEAD); taker.vel = v(); taker.face = v(0, forward); taker.cooldown = 0; taker.stun = 0;
    give(s, taker);
    s.phase = 'play'; s.message = '';
    return;
  }
  if (s.phase === 'foul') {
    s.timer -= dt;
    if (s.timer > 0) return;
    const spot = { ...s.ball.pos };
    const taker = (s.kickoff === 0 && s.taker !== null ? s.players[s.taker] : null) ?? nearest(s, s.kickoff, spot);
    s.taker = null;
    // ten paces
    for (const p of s.players) p.down = p.stumble = p.rise = p.lunge = 0;
    for (const p of s.players) if (p.team !== s.kickoff && dist(p.pos, spot) < 16) p.pos = add(spot, mul(norm(sub(p.pos, spot)), 16));
    const forward = s.kickoff === 0 ? -1 : 1;
    if (s.penalty) for (const p of s.players) if (p !== taker && !isKeeper(s, p)) // everyone waits behind the kicker
      p.pos = v(clamp(p.pos.x, 8, FIELD.w - 8), spot.y - forward * (10 + p.slot * 4));
    s.penalty = false;
    taker.pos = spot; taker.vel = v(); taker.face = v(0, forward); taker.cooldown = 0; taker.stun = 0;
    give(s, taker);
    s.phase = 'play'; s.message = ''; s.events.push('whistle');
    return;
  }
  if (s.phase === 'gutter') {
    s.timer -= dt;
    if (s.timer > 0) return;
    const y = clamp(s.ball.pos.y, 8, FIELD.h - 8);
    const taker = (s.kickoff === 0 && s.taker !== null ? s.players[s.taker] : null) ?? nearest(s, s.kickoff, v(0, y));
    s.taker = null;
    for (const p of s.players) if (p !== taker && dist(p.pos, v(8, y)) < 16) p.pos = add(v(8, y), mul(norm(sub(p.pos, v(8, y))), 16));
    taker.pos = v(PLAYER_R, y); taker.vel = v(); taker.face = v(1, 0); taker.cooldown = 0; taker.stun = 0;
    give(s, taker);
    s.phase = 'play'; s.message = '';
    return;
  }

  // play
  if (!s.suddenDeath) {
    s.time = Math.max(0, s.time - dt);
    if (s.rules.halfTime && s.half === 1 && s.time > 0 && s.time <= s.rules.matchSeconds / 2) {
      s.phase = 'half'; s.message = 'Half time'; s.swing = null; s.events.push('whistle');
      theirChange(s);
      return;
    }
    if (s.time === 0) {
      if (s.score[0] !== s.score[1]) return finish(s);
      s.suddenDeath = true; s.events.push('dark');
      s.phase = 'ready'; s.timer = 2; s.message = 'Time up, still level. Next goal wins!';
      setKickoff(s, s.rand() < 0.5 ? 0 : 1);
      return;
    }
  }

  if (s.expect && (s.expect.t -= dt) <= 0) s.expect = null;
  updateActive(s, c, dt);
  if (s.friend) updateActive(s, other, dt, 1);
  const me = s.players[s.active], them = s.friend ? s.players[s.friend.active] : null;
  s.help = [!!c.help, !!(s.friend && other.help)];
  for (const [team, held] of [[0, c], [1, other]] as const) {
    s.runs[team] = Math.max(0, s.runs[team] - dt);
    if (held.run && human(s, team) && s.ball.owner?.team === team) s.runs[team] = 3.5;
  }
  const lvl = difficulty[s.level];
  for (const p of s.players) {
    p.cooldown -= dt;
    if (p === me) drive1(s, p, c, s, dt);
    else if (p === them) drive1(s, p, other, s.friend!, dt);
    else {
      p.think -= dt;
      // a ball in the air is gone before the next think: computer players meet it here
      if (aerial(s, p) && s.ball.lastTouch !== undefined && s.rand() < dt * (computer(s, p.team) ? 3 + 4 * lvl.tackle : 4)) {
        const goal = v(FIELD.w / 2, goalY((1 - p.team) as Team)), inRange = dist(p.pos, goal) < 58;
        if (inRange || s.ball.lastTouch !== p.team) strike(s, p, norm(sub(goal, p.pos)), !inRange);
      }
      if (p.think <= 0 && s.swing?.p !== s.players.indexOf(p)) { p.think = computer(s, p.team) ? lvl.think : 0.25; think(s, p); }
      p.shield = p.guard > 0 && s.ball.owner === p ? 1 : 0;
      let move = p.aiMove, pace = computer(s, p.team) ? lvl.speed : 0.9;
      if (p === helper(s, p.team)) { move = norm(sub(add(s.ball.pos, mul(s.ball.vel, 0.15)), p.pos)); pace = 1.12; }
      else if (s.runs[p.team] > 0 && s.ball.owner?.team === p.team && s.ball.owner !== p) pace = 1.18;
      movePlayer(s, p, move, RUN * pace, dt);
    }
  }
  collide(s);
  for (const p of s.players) keepOutOfOwnGoal(s, p);
  followThrough(s, dt);
  moveBall(s, dt);
  if ((s.phase as Phase) !== 'play') return;
  contest(s, dt, c, other);
}

/** A pass is on its way to this player and nobody has it yet. */
const incoming = (s: State, p: Player) => !s.ball.owner && !!s.expect && s.players[s.expect.p] === p;
/** How hard a first-time shot is struck. */
const FIRST_TIME = 0.5;
/** Presses kept a moment for a player a person is steering. */
type Held = { wantTackle: number; wantStrike?: number; strikePass?: boolean; first?: 'pass' | 'shot' };

const pressed = (c: Controls) => c.pass || c.through || c.shoot !== null || c.tackle || c.swap || !!c.skill || !!c.run;

/** One step of a player a person is steering. */
function drive1(s: State, p: Player, c: Controls, held: Held, dt: number) {
  const carrier = s.ball.owner;
  const pressing = c.press && carrier && carrier.team !== p.team && !busy(p);
  let move = c.move;
  if (pressing) {
    const gap = dist(p.pos, s.ball.pos);
    const lead = clamp((gap - PLAYER_R * 2) / RUN, 0, .22);
    let target = add(s.ball.pos, mul(carrier.vel, lead));
    // When the carrier shields the ball, approach around the nearer shoulder.
    if (gap < PLAYER_R * 3 && gap >= dist(p.pos, carrier.pos)) {
      const side = v(-carrier.face.y, carrier.face.x);
      const offset = sub(p.pos, carrier.pos);
      const sign = offset.x * side.x + offset.y * side.y < 0 ? -1 : 1;
      target = add(target, mul(side, sign * PLAYER_R * 2));
    }
    move = norm(sub(target, p.pos));
  }
  const soon = add(s.ball.pos, mul(s.ball.vel, 0.2));
  if (len(move) < 0.1 && !s.ball.owner && len(s.ball.vel) > 4 && dist(p.pos, soon) < 30) move = norm(sub(soon, p.pos));
  // running close by a loose ball, they take it in rather than go past it
  const near = dist(p.pos, soon);
  if (!s.ball.owner && s.ball.z < HEAD && len(move) >= 0.1 && near < 11 && near > 0.1) {
    const to = norm(sub(soon, p.pos));
    if (to.x * move.x + to.y * move.y > -0.2 * len(move)) move = mul(norm(add(mul(norm(move), 0.4), mul(to, 0.6))), Math.min(1, len(move)));
  }
  const due = s.expect && s.players[s.expect.p] === p && !s.ball.owner;
  if (due && s.ball.z < HEAD) {
    // where on its road the ball passes nearest him: go and stand there
    const way = norm(s.ball.vel), k = clamp((p.pos.x - s.ball.pos.x) * way.x + (p.pos.y - s.ball.pos.y) * way.y, 0, len(s.ball.vel) * 0.8);
    const spot = add(s.ball.pos, mul(way, k)), to = sub(spot, p.pos);
    const go = len(to) > 1 ? mul(norm(to), Math.min(1, len(to) / 4)) : v();
    move = len(c.move) > 0.1 ? add(mul(go, 0.8), mul(norm(c.move), 0.2)) : go;
  }
  p.shield = c.shield && s.ball.owner === p && !busy(p) ? 1 : 0;
  movePlayer(s, p, move, RUN * (pressing || c.sprint || due ? SPRINT : 0.95), dt);
  if (s.ball.owner === p) {
    held.wantStrike = 0;
    if (s.swing) { /* already kicking */ }
    else if (c.skill) skill(s, p, c.move);
    else if (c.shoot !== null && c.chip) chip(s, p, c.move, c.shoot);
    else if (c.shoot !== null) shoot(s, p, c.move, c.shoot, c.style);
    else if (c.pass) passTo(s, p, len(c.move) > 0.1 ? c.move : p.face, c.loft, c.power);
    else if (c.through) throughTo(s, p, c.move, c.loft, c.power);
    // pressed while the ball was still on its way: struck first time
    else if (held.first === 'pass') passTo(s, p, len(c.move) > 0.1 ? c.move : p.face);
    else if (held.first === 'shot') shoot(s, p, c.move, FIRST_TIME);
    held.wantTackle = 0; held.first = undefined;
  } else {
    // with the ball in the air near you, Shoot and Pass mean head or volley it
    const coming = helped(s, p.team) && incoming(s, p);
    if (!coming) held.first = undefined;
    if ((c.tackle || c.swap) && aerial(s, p, 16)) { held.wantStrike = 0.55; held.strikePass = c.swap; held.wantTackle = 0; }
    else if (coming && (c.tackle || c.swap)) held.first = c.swap ? 'pass' : 'shot';
    else if (c.tackle) held.wantTackle = 0.35; // long enough to outlast getting up from a slide
    if ((held.wantStrike ?? 0) > 0) { held.wantStrike! -= dt; if (strike(s, p, c.move, !!held.strikePass)) held.wantStrike = 0; }
    // a tackle you asked for can win the ball, even just after you have lost it or passed
    if (held.wantTackle > 0) { held.wantTackle -= dt; if (!busy(p)) { p.cooldown = Math.min(p.cooldown, 0.05); tackle(s, p); held.wantTackle = 0; } }
  }
}

function finish(s: State) {
  s.phase = 'over';
  s.message = s.score[0] > s.score[1] ? 'You win! Ay3 d3' : 'You lose. Go fetch the ball';
  s.events.push('over');
}
