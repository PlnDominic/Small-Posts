// The penalty shootout: five kicks each, then one each until it is settled. With a keeper it is
// taken from the spot; without one (the traditional goal) it is taken from far out, where only a
// straight and well weighted ball goes in. Pure: it moves the same State the match uses, so it is
// drawn by the same renderer, but the match rules in sim.ts play no part.
import { FIELD, GOAL, ratings, goalY, type State, type Player, type Controls, type Team } from './sim';
import { v, sub, mul, norm, clamp, type Vec } from './vec';

const GRAVITY = 32.7, SPOT = 30, FAR = 56, RUN_UP = 0.5, SWEET = 0.55, DIVE_SPEED = 30, REACH = 3.1, KICKS = 5;
const MID = FIELD.w / 2;

export interface Shootout {
  keeper: boolean;
  turn: Team; taken: [number[], number[]]; // 1 in, 0 not, for each kick
  stage: 'aim' | 'run' | 'flight' | 'after'; t: number;
  aim: number; power: number; // the kick being run up to: -1..1 across, 0..1
  lift: number; dive: number | null; guess: number; // where the computer's keeper goes, and when yours did
  winner: Team | null; done: boolean;
}
export const newShootout = (keeper: boolean): Shootout => ({ keeper, turn: 0, taken: [[], []], stage: 'after', t: 0, aim: 0, power: 0, lift: 0, dive: null, guess: 0, winner: null, done: false });

const total = (a: number[]) => a.reduce((n, x) => n + x, 0);
/** Settled once the side behind cannot catch up, or a sudden-death pair comes out uneven. */
export function winnerOf(taken: [number[], number[]]): Team | null {
  const [a, b] = taken, [x, y] = [total(a), total(b)];
  if (a.length <= KICKS && b.length <= KICKS) {
    if (x > y + (KICKS - b.length)) return 0;
    if (y > x + (KICKS - a.length)) return 1;
  }
  if (a.length === b.length && a.length >= KICKS && x !== y) return x > y ? 0 : 1;
  return null;
}

/** The goal a side shoots at, and the way up the pitch from it. */
const target = (team: Team) => goalY((1 - team) as Team);
const back = (team: Team) => (team === 0 ? 1 : -1);
const spot = (so: Shootout) => v(MID, target(so.turn) + back(so.turn) * (so.keeper ? SPOT : FAR));
const kicker = (s: State, team: Team) => s.players.find((p) => p.team === team && p.slot === 0)!;
const keeperOf = (s: State, team: Team) => s.players.find((p) => p.team === team && p.slot === 1);

function stand(p: Player, at: Vec, face: Vec) {
  p.pos = { ...at }; p.vel = v(); p.face = face; p.lunge = p.stun = p.down = p.stumble = p.rise = p.cooldown = p.actT = p.act = 0; p.slide = false;
}

/** Ball on the spot, kicker a few paces back, the other keeper on the line, everyone else out of it. */
function setUp(so: Shootout, s: State) {
  const at = spot(so), toGoal = v(0, -back(so.turn));
  for (const p of s.players) stand(p, v((p.team === 0 ? 8 : 20) + p.slot * 6, at.y + back(so.turn) * 18), toGoal);
  stand(kicker(s, so.turn), v(at.x - 2.5, at.y + back(so.turn) * 9), toGoal);
  const keep = so.keeper ? keeperOf(s, (1 - so.turn) as Team) : undefined;
  if (keep) stand(keep, v(MID, target(so.turn) + back(so.turn) * 2), v(0, back(so.turn)));
  Object.assign(s.ball, { pos: { ...at }, vel: v(), owner: null, z: 0, vz: 0, spin: 0, chip: false, lastTouch: so.turn });
  // your kick is yours to take; on theirs you are the keeper
  s.active = s.players.indexOf(so.turn === 0 ? kicker(s, 0) : keeperOf(s, 0) ?? kicker(s, 0));
  s.phase = 'play'; s.swing = null;
  s.message = so.turn === 0 ? 'Your kick: aim up or down, hold Shoot' : so.keeper ? 'Save it: hold up or down, press Dive' : 'Their kick';
  so.stage = 'aim'; so.t = 0; so.dive = null;
  s.events.push('whistle');
}

function settle(so: Shootout, s: State, scored: boolean, why: string) {
  so.taken[so.turn].push(scored ? 1 : 0);
  s.score = [total(so.taken[0]), total(so.taken[1])];
  s.message = why;
  so.stage = 'after'; so.t = 0;
  so.winner = winnerOf(so.taken);
}

/** One step. `level` 0..3 is how often the computer's keeper reads you and how true its kickers are. */
export function shootoutStep(so: Shootout, s: State, c: Controls, dt: number, level = 1) {
  s.events = [];
  if (so.done) return;
  so.t += dt;
  const b = s.ball;
  if (!so.taken[0].length && !so.taken[1].length && so.stage === 'after') { so.turn = 0; setUp(so, s); return; }
  const me = kicker(s, so.turn), keep = so.keeper ? keeperOf(s, (1 - so.turn) as Team) : undefined;
  const line = target(so.turn);

  if (so.stage === 'aim') {
    // the ball waits; the stick aims, and your own kicker turns to show where
    if (so.turn === 0) me.face = norm(v(clamp(c.move.x, -1, 1) * 0.25, -1));
    const go = so.turn === 0 ? c.shoot !== null && so.t > 0.4 : so.t > 1.6;
    if (go) {
      if (so.turn === 0) { so.aim = clamp(c.move.x * 1.2, -1, 1); so.power = c.shoot!; }
      else if (so.keeper) { so.aim = (s.rand() < 0.5 ? -1 : 1) * (0.25 + s.rand() * (0.45 + level * 0.08)); so.power = 0.45 + s.rand() * 0.35; }
      else { so.aim = (s.rand() - 0.5) * 0.3; so.power = SWEET + (s.rand() - 0.5) * (0.6 - level * 0.1); }
      // the computer's keeper makes up its mind as the kicker starts to run
      const read = s.rand() < 0.22 + level * 0.1, side = Math.abs(so.aim) < 0.3 ? 0 : Math.sign(so.aim);
      // a ball down the middle is easy to stand and wait for
      so.guess = read || (side === 0 && s.rand() < 0.6) ? side : [-1, 0, 1].filter((x) => x !== side)[s.rand() < 0.5 ? 0 : 1]!;
      so.stage = 'run'; so.t = 0; s.message = '';
    }
  } else if (so.stage === 'run') {
    const to = v(spot(so).x - 0.6, spot(so).y + back(so.turn) * 2.6), left = Math.max(dt, RUN_UP - so.t);
    me.vel = mul(sub(to, me.pos), 1 / left); me.pos = { x: me.pos.x + me.vel.x * dt, y: me.pos.y + me.vel.y * dt };
    me.step += Math.hypot(me.vel.x, me.vel.y) * dt; me.face = v(0, -back(so.turn));
    if (so.t >= RUN_UP) strikeIt(so, s, me);
  }

  // the keeper's dive: yours when you press, the computer's just after the strike
  if (keep && so.dive === null && so.stage !== 'aim' && so.stage !== 'after') {
    const yours = keep.team === 0;
    const side = yours ? (c.tackle || c.shoot !== null ? Math.sign(Math.abs(c.move.x) > 0.3 ? c.move.x : 0) : null) : so.stage === 'flight' && so.t > 0.07 ? so.guess : null;
    if (side !== null) {
      so.dive = side;
      if (side) { keep.face = v(side, 0); keep.slide = true; keep.lunge = 0.34; }
    }
  }
  if (keep && keep.lunge > 0) {
    keep.lunge -= dt; keep.vel = v(so.dive! * DIVE_SPEED * (keep.lunge > 0.12 ? 1 : 0.3), 0);
    keep.pos.x = clamp(keep.pos.x + keep.vel.x * dt, MID - GOAL.half, MID + GOAL.half);
    if (keep.lunge <= 0) { keep.lunge = 0; keep.slide = false; keep.vel = v(); keep.down = 0.8; }
  } else if (keep && keep.down > 0) keep.down -= dt;

  if (so.stage === 'run') return;
  // the ball in the air
  const before = { ...b.pos }, z0 = b.z;
  if (so.stage === 'flight' || so.stage === 'after') {
    b.pos = { x: b.pos.x + b.vel.x * dt, y: b.pos.y + b.vel.y * dt };
    b.vz -= GRAVITY * dt; b.z += b.vz * dt;
    if (b.z <= 0) { b.z = 0; b.vz = b.vz < -5 ? -b.vz * 0.5 : 0; b.vel = mul(b.vel, 0.9); }
    b.vel = mul(b.vel, Math.exp((b.z > 0 ? -0.25 : -0.85) * dt));
    // the net holds it, and the wall behind the goal sends it back
    const past = (line - b.pos.y) * back(so.turn);
    if (past > GOAL.depth && Math.abs(b.pos.x - MID) < GOAL.half) { b.pos.y = line - back(so.turn) * GOAL.depth; b.vel = mul(b.vel, -0.08); }
    b.pos.x = clamp(b.pos.x, 2, FIELD.w - 2); b.pos.y = clamp(b.pos.y, 2, FIELD.h - 2);
  }

  if (so.stage === 'flight') {
    // meets the keeper just in front of the line
    if (keep) {
      const plane = keep.pos.y;
      if ((before.y - plane) * (b.pos.y - plane) <= 0 && b.z < 6 && Math.abs(b.pos.x - keep.pos.x) < REACH + (keep.lunge > 0 ? 0.8 : 0)) {
        b.vel = v(b.vel.x * 0.3 + (b.pos.x - keep.pos.x) * 4, -b.vel.y * 0.25); b.vz = 5;
        s.events.push('save');
        return settle(so, s, false, keep.team === 0 ? 'You saved it!' : 'Saved!');
      }
    }
    if ((before.y - line) * (b.pos.y - line) <= 0 && before.y !== b.pos.y) {
      const k = (line - before.y) / (b.pos.y - before.y), x = before.x + (b.pos.x - before.x) * k, z = z0 + (b.z - z0) * k;
      const off = Math.abs(x - MID), high = z + 0.45;
      if (off < GOAL.half - 0.6 && high < GOAL.height - 0.4) { s.events.push('goal', 'net'); b.vel = mul(b.vel, 0.35); return settle(so, s, true, so.turn === 0 ? 'GOAL!' : 'Dem score'); }
      if (off < GOAL.half + 0.7 && high < GOAL.height + 0.7) { b.pos.y = before.y; b.vel = v(b.vel.x * 0.5, -b.vel.y * 0.4); s.events.push('post'); return settle(so, s, false, 'Off the post!'); }
      s.events.push('miss');
      return settle(so, s, false, high >= GOAL.height + 0.7 ? 'Over the bar!' : 'Wide!');
    }
    if (so.t > 3 || Math.hypot(b.vel.x, b.vel.y) < 2) { s.events.push('miss'); return settle(so, s, false, 'Short!'); }
  } else if (so.stage === 'after' && so.t > 1.8) {
    if (so.winner !== null) { so.done = true; s.message = so.winner === 0 ? 'You win on penalties!' : 'You lose on penalties'; s.events.push('over'); return; }
    so.turn = (1 - so.turn) as Team;
    setUp(so, s);
  }
}

/** The boot meets the ball: more power is faster and higher, and too much clears the bar. */
function strikeIt(so: Shootout, s: State, me: Player) {
  const b = s.ball, at = spot(so), line = target(so.turn), skill = ratings(me).shot;
  // from far out the strike has to be weighted: it strays more the further the power is from half
  const wobble = (s.rand() - 0.5) * (so.keeper ? ((110 - skill) / 100) * 1.8 * (0.5 + so.power) : 2 + 34 * Math.abs(so.power - SWEET) + (90 - Math.min(90, skill)) / 8);
  const x = MID + so.aim * (so.keeper ? GOAL.half - 0.9 : 7.5) + wobble;
  const speed = so.keeper ? 42 + so.power * 44 : 58 + so.power * 34;
  const d = Math.hypot(x - at.x, line - at.y), time = (d / speed) * (so.keeper ? 1.04 : 1.1);
  // the height it will cross the line at, in pitch units; the bar is at 5
  const height = so.keeper ? 0.3 + so.power ** 2.4 * 7 : 0.2 + Math.max(0, so.power - 0.3) ** 1.6 * 9;
  b.vel = mul(norm(v(x - at.x, line - at.y)), speed);
  b.vz = (height + 0.5 * GRAVITY * time * time) / time; b.z = 0.05; b.lastTouch = so.turn;
  me.cooldown = 0.35; me.vel = v();
  s.lastPlayer = s.players.indexOf(me); s.scorer = s.lastPlayer;
  s.events.push('kick');
  so.stage = 'flight'; so.t = 0;
}
