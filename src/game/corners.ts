// Four corners: four players, each guarding a goal at the middle of one side of a square. A goal
// costs that goal's keeper a life; the last one with lives wins. Pure, on the match's State.
import { createState, ratings, GOAL, type State, type Player, type Controls } from './sim';
import { rules, type Difficulty, type Rules } from './rules';
import { v, add, sub, mul, len, dist, norm, rotate, clamp, type Vec } from './vec';
import { walk, keepApart, fly, type Box } from './street';

export const SQUARE: Box = { x0: 2, y0: 39, x1: 74, y1: 111 };
const MID = v(38, 75);
/** Where each goal stands and the way into the square from it: yours first, then round. */
export const CORNER_GOALS: { at: Vec; in: Vec }[] = [
  { at: v(38, 107), in: v(0, -1) }, { at: v(70, 75), in: v(-1, 0) }, { at: v(38, 43), in: v(0, 1) }, { at: v(6, 75), in: v(1, 0) },
];
export const LIVES = 3;
/** Each player's own colour, on their bib and in front of their goal. */
export const CORNER_COLOURS = ['#f7e11a', '#35c4f5', '#ff4fa3', '#3fd65a'];
export const HALF = 4.2; // narrow: a street goal between two sticks or stones
const LINE = 6; // how far out a keeper stands to guard
const GUARD = 0.5; // and how briskly they shuffle across the mouth
const RUN = 23;
const PACE: Record<Difficulty, number> = { small: 0.8, normal: 0.93, senior: 1, expert: 1.04 };
const AIM: Record<Difficulty, number> = { small: 0.24, normal: 0.14, senior: 0.09, expert: 0.04 };
const STEAL: Record<Difficulty, number> = { small: 0.25, normal: 0.5, senior: 0.65, expert: 0.75 };

export interface Corners {
  lives: number[]; pause: number; winner: number | null; done: boolean;
  think: number[]; hold: number[]; // how long each computer player has had the ball
  mark: number[]; // whose goal each is going for
  first: number; // the computer player who goes for the ball at this kick-off
  names: string[];
}

export function newCorners(level: Difficulty, rand: () => number, names: (p: Player) => string): [Corners, State] {
  const s = createState(level, rand, { ...rules, teamSize: 1, away: 3, halfTime: false, keeper: false, goalHalf: HALF, pitch: 1 } as Rules);
  s.arena = { kind: 'corners', open: [true, true, true, true], things: [] };
  s.active = 0; // the clock is not used: time stays as at kick-off
  const g: Corners = { lives: [LIVES, LIVES, LIVES, LIVES], pause: 1.4, winner: null, done: false, think: [0, 0, 0, 0], hold: [0, 0, 0, 0], mark: [2, 3, 0, 1], first: 1, names: s.players.map(names) };
  line(g, s);
  s.message = 'Four corners! Guard your goal, three lives each';
  s.events.push('whistle');
  return [g, s];
}

/** Everyone back in front of their own goal, the ball in the middle. */
function line(g: Corners, s: State) {
  s.players.forEach((p, i) => {
    const goal = CORNER_GOALS[i]!;
    // out of lives: they stand aside at a corner and watch
    p.pos = g.lives[i]! > 0 ? add(goal.at, mul(goal.in, 9)) : v(i % 2 ? SQUARE.x1 - 3 : SQUARE.x0 + 3, i < 2 ? SQUARE.y1 - 3 : SQUARE.y0 + 3);
    p.vel = v(); p.face = g.lives[i]! > 0 ? goal.in : norm(sub(MID, p.pos)); p.cooldown = 0; p.stumble = 0; p.stun = 0;
  });
  Object.assign(s.ball, { pos: { ...MID }, vel: v(), owner: null, z: 0, vz: 0, spin: 0 });
  // only one computer player runs for the kick-off; the rest hold their goals
  const can = [1, 2, 3].filter((i) => g.lives[i]! > 0);
  g.first = can[Math.floor(s.rand() * can.length)] ?? -1;
  s.phase = 'play';
}

const boot = (p: Player) => add(p.pos, mul(p.face, 1.9));

function strike(s: State, i: number, way: Vec, power: number, error: number) {
  const p = s.players[i]!, b = s.ball;
  const dir = rotate(norm(way), (s.rand() - 0.5) * error * 2);
  p.face = dir; p.cooldown = 0.45; s.lastPlayer = i;
  b.owner = null; b.pos = boot(p); b.vel = mul(dir, 42 + 34 * power); b.vz = 2 + 9 * power * power; b.z = 0.1;
  s.events.push('kick');
}

/** The open goal a shot is meant for: the one pointed at, else the best in front. */
export function aimFor(g: Corners, s: State, i: number, aim: Vec): number {
  const p = s.players[i]!, pointed = len(aim) > 0.1 ? norm(aim) : p.face;
  let best = -1, score = -Infinity;
  CORNER_GOALS.forEach((goal, k) => {
    if (k === i || g.lives[k]! <= 0) return;
    const to = sub(goal.at, p.pos), d = norm(to);
    const sc = (d.x * pointed.x + d.y * pointed.y) * 60 - len(to) * 0.3;
    if (sc > score) { best = k; score = sc; }
  });
  return best;
}
/** A spot in the goal mouth away from its keeper. */
function corner(s: State, k: number) {
  const goal = CORNER_GOALS[k]!, along = v(-goal.in.y, goal.in.x), keeper = s.players[k]!;
  const theirs = (keeper.pos.x - goal.at.x) * along.x + (keeper.pos.y - goal.at.y) * along.y;
  return add(goal.at, mul(along, (theirs > 0 ? -1 : 1) * HALF * 0.72));
}

/** Whose patch the ball is in: the nearest goal still standing, or nobody's (-1) in the middle. */
function patch(g: Corners, at: Vec) {
  if (dist(at, MID) < 12) return -1;
  let best = -1, far = Infinity;
  CORNER_GOALS.forEach((goal, k) => { const d = dist(at, goal.at); if (g.lives[k]! > 0 && d < far) { best = k; far = d; } });
  return best;
}

/** The one computer player who leaves their line for the ball. Everyone else stays home. */
export function hunter(g: Corners, s: State): number {
  const b = s.ball, me = s.active;
  if (b.owner && b.owner !== s.players[me]) return s.players.indexOf(b.owner);
  const at = patch(g, b.pos);
  if (at >= 0 && at !== me) return at; // its keeper comes out and clears it
  if (at < 0 && g.first >= 0 && g.lives[g.first]! > 0 && !b.owner) return g.first;
  // in your patch, or you have it: the nearest of them presses
  let best = -1, far = Infinity;
  s.players.forEach((p, i) => { const d = dist(p.pos, b.pos); if (i !== me && g.lives[i]! > 0 && d < far) { best = i; far = d; } });
  return best;
}

export function cornersStep(g: Corners, s: State, c: Controls, dt: number) {
  s.events = [];
  if (g.done) return;
  if (g.pause > 0) {
    g.pause -= dt;
    if (g.pause <= 0) {
      if (g.winner !== null || g.lives[s.active]! <= 0) { g.done = true; s.events.push('over'); }
      else { line(g, s); s.events.push('whistle'); s.message = ''; }
    }
    return;
  }
  if (s.message && s.ball.owner) s.message = '';
  const b = s.ball, level = s.level;
  const alive = s.players.map((_, i) => g.lives[i]! > 0);

  const out = hunter(g, s);
  s.players.forEach((p, i) => {
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.stumble = Math.max(0, p.stumble - dt);
    if (!alive[i]) { p.vel = v(); return; }
    const owner = b.owner === p, goal = CORNER_GOALS[i]!;
    if (i === s.active) {
      walk(p, c.move, RUN * (owner ? 0.85 : c.sprint ? 1.2 : 1) * (p.stumble > 0 ? 0.5 : 1), dt);
      if (owner && (c.shoot !== null || c.pass)) {
        const k = aimFor(g, s, i, c.move);
        const way = k >= 0 && s.rules.assist ? sub(corner(s, k), p.pos) : len(c.move) > 0.1 ? c.move : p.face;
        strike(s, i, way, c.shoot ?? 0.3, s.rules.assist ? 0.04 : 0.09);
      } else if (!owner && c.tackle) tackle(s, i, 0.7);
      return;
    }
    g.think[i] = g.think[i]! - dt;
    let want: Vec, speed = RUN * PACE[level] * (owner ? 0.82 : 0.96) * (p.stumble > 0 ? 0.5 : 1);
    if (owner) {
      g.hold[i] = g.hold[i]! + dt;
      // the goal picked on getting the ball: the one whose keeper has strayed furthest
      if (g.hold[i]! <= dt || g.lives[g.mark[i]!]! <= 0) {
        let best = i, score = -Infinity;
        CORNER_GOALS.forEach((other, j) => {
          if (j === i || !alive[j]) return;
          const sc = dist(s.players[j]!.pos, add(other.at, mul(other.in, LINE))) - dist(p.pos, other.at) * 0.4 + s.rand() * 18;
          if (sc > score) { best = j; score = sc; }
        });
        g.mark[i] = best;
      }
      const k = g.mark[i]!;
      const spot = corner(s, k);
      want = norm(sub(spot, p.pos));
      for (let j = 0; j < 4; j++) if (j !== i && alive[j] && dist(s.players[j]!.pos, p.pos) < 10) want = add(want, mul(norm(sub(p.pos, s.players[j]!.pos)), 0.7));
      if (g.hold[i]! > 0.4 && (dist(p.pos, spot) < 40 || g.hold[i]! > 1.6)) strike(s, i, sub(spot, p.pos), 0.55 + s.rand() * 0.45, AIM[level]);
    } else {
      g.hold[i] = 0;
      if (i === out) want = sub(add(b.pos, mul(b.vel, 0.2)), p.pos);
      else {
        // stay home: a few paces out, shuffling across to keep between the ball and the goal
        const along = v(-goal.in.y, goal.in.x);
        const across = (b.pos.x - goal.at.x) * along.x + (b.pos.y - goal.at.y) * along.y;
        const deep = Math.max(1, (b.pos.x - goal.at.x) * goal.in.x + (b.pos.y - goal.at.y) * goal.in.y);
        const shift = clamp(across * Math.min(1, LINE / deep), -HALF * 0.6, HALF * 0.6);
        const stand = add(add(goal.at, mul(goal.in, LINE)), mul(along, shift));
        want = mul(sub(stand, p.pos), 0.25); speed *= GUARD;
      }
      if (g.think[i]! <= 0 && b.owner && dist(boot(b.owner), p.pos) < 4.2) { g.think[i] = 0.7; tackle(s, i, STEAL[level]); }
    }
    walk(p, want, speed, dt);
    if (!owner && i !== out && len(p.vel) < 6) p.face = norm(sub(b.pos, p.pos)); // eyes on the ball
  });
  keepApart(s.players.filter((_, i) => alive[i]), [], SQUARE);

  if (b.owner) {
    const p = b.owner;
    b.pos = boot(p); b.vel = { ...p.vel }; b.z = 0; b.vz = 0;
  } else {
    const was = { ...b.pos };
    fly(s, [], SQUARE, dt);
    if (score(g, s, was)) return;
    // whoever it reaches first takes it; a hard shot struck at a body just comes off it
    s.players.forEach((p, i) => {
      if (b.owner || !alive[i] || p.cooldown > 0 || b.z > 6) return;
      // a keeper on their line covers less of a hard shot than a player going for the ball
      const reach = i === s.active || i === out || len(b.vel) < 20 ? 3.6 : 2.4;
      if (dist(p.pos, b.pos) > reach && dist(boot(p), b.pos) > reach - 0.6) return;
      s.lastPlayer = i;
      if (len(b.vel) > 46 && s.rand() > 0.35 + ratings(p).control / 300) {
        b.vel = rotate(mul(b.vel, -0.35), (s.rand() - 0.5) * 1.4); p.cooldown = 0.4; s.events.push('tackle');
      } else { b.owner = p; p.cooldown = 0; g.hold[i] = 0; }
    });
  }
}

function tackle(s: State, i: number, chance: number) {
  const p = s.players[i]!, held = s.ball.owner;
  if (!held || held === p || p.cooldown > 0 || dist(boot(held), p.pos) > 5) return;
  p.cooldown = 0.6;
  s.events.push('tackle');
  if (s.rand() >= chance) { p.stumble = 0.4; return; }
  held.cooldown = 0.7; held.stumble = 0.35; p.cooldown = 0;
  s.ball.owner = p; s.lastPlayer = i;
}

/** Posts, goals and the backs of the nets. True when a goal went in. */
function score(g: Corners, s: State, was: Vec) {
  const b = s.ball;
  for (let k = 0; k < 4; k++) {
    if (g.lives[k]! <= 0) continue;
    const goal = CORNER_GOALS[k]!, along = v(-goal.in.y, goal.in.x);
    const side = (q: Vec) => (q.x - goal.at.x) * goal.in.x + (q.y - goal.at.y) * goal.in.y;
    const across = (q: Vec) => (q.x - goal.at.x) * along.x + (q.y - goal.at.y) * along.y;
    for (const end of [-1, 1]) {
      const post = add(goal.at, mul(along, end * HALF));
      if (b.z <= GOAL.height && dist(b.pos, post) < 1.6) {
        const n = norm(sub(b.pos, post)), into = b.vel.x * n.x + b.vel.y * n.y;
        if (into < 0) { b.vel = sub(b.vel, mul(n, into * 1.7)); b.pos = add(post, mul(n, 1.6)); s.events.push('post'); }
      }
    }
    const before = side(was), now = side(b.pos);
    if (Math.abs(across(b.pos)) >= HALF || b.z > GOAL.height) continue;
    if (before >= 0 && now < 0) {
      g.lives[k] = g.lives[k]! - 1;
      const out = g.lives[k] === 0;
      if (out) s.arena!.open[k] = false;
      const left = g.lives.map((n, i) => [n, i] as const).filter(([n]) => n > 0);
      if (left.length === 1) g.winner = left[0]![1];
      g.pause = 1.8;
      s.message = k === s.active ? (out ? 'You are out!' : `In your goal! ${g.lives[k]} left`) : g.winner === s.active ? 'You win the four corners!' : out ? `${g.names[k]} is out!` : `Goal! ${g.names[k]} has ${g.lives[k]} left`;
      b.vel = mul(b.vel, 0.12);
      s.events.push('net', 'goal');
      return true;
    }
    if (before < 0 && now >= 0 && before > -GOAL.depth) { b.pos = { ...was }; b.vel = mul(b.vel, -0.4); } // the back of the net
  }
  return false;
}
