// "Stay" / "stay for you", played around the neighbourhood: the thrower hits someone with the
// ball and catches the rebound before it touches the ground, and the one hit becomes thrower.
// A miss or a dropped catch and the same thrower chases the ball; the others may kick it away.
// No goals and no final winner. Pure: it moves the same State the match uses.
import { createState, PLAYER_R, type State, type Player, type Controls } from './sim';
import { rules, type Difficulty, type Rules } from './rules';
import { v, add, sub, mul, len, dist, norm, rotate, clamp, type Vec } from './vec';
import { walk, keepApart, fly, GRAVITY, type Thing, type Box } from './street';

export const YARD: Box = { x0: 4, y0: 22, x1: 72, y1: 128 };
export const YARD_THINGS: Thing[] = [
  { kind: 'tree', x: 46, y: 44, w: 4, d: 4, h: 30 },
  { kind: 'wall', x: 20, y: 58, w: 18, d: 2, h: 4 },
  { kind: 'kiosk', x: 56, y: 68, w: 5, d: 9, h: 8 },
  { kind: 'barrel', x: 30, y: 84, w: 3, d: 3, h: 4 },
  { kind: 'wall', x: 54, y: 98, w: 2, d: 16, h: 4 },
  { kind: 'bike', x: 18, y: 108, w: 3, d: 7, h: 3 },
  { kind: 'tree', x: 34, y: 116, w: 4, d: 4, h: 30 },
];
const HAND = 7.2; // how high the ball is held
const RUN = 23;
/** How often the computer holds a catch, and how often it dodges a throw meant for it. */
const CATCH: Record<Difficulty, number> = { small: 0.5, normal: 0.65, senior: 0.75, expert: 0.85 };
const DODGE: Record<Difficulty, number> = { small: 0.15, normal: 0.35, senior: 0.5, expert: 0.65 };

export interface Stay {
  thrower: number; stage: 'hold' | 'flight' | 'rebound' | 'loose'; t: number;
  hit: number; // who the throw struck, while the rebound is in the air
  dodge: number[]; // seconds each is still stepping aside
  side: number[]; // and which way
  kickRest: number; wantCatch: number; holdFor: number; willCatch: boolean;
  hits: number; taken: number; // hits you made good, and times you were made to chase
  names: string[];
}

export function newStay(level: Difficulty, rand: () => number, names: (p: Player) => string): [Stay, State] {
  const s = createState(level, rand, { ...rules, teamSize: 4, away: 4, halfTime: false, keeper: false } as Rules);
  const spots: Vec[] = [v(36, 74), v(16, 38), v(64, 40), v(12, 80), v(64, 86), v(22, 98), v(46, 108), v(40, 34)];
  s.players.forEach((p, i) => { p.pos = { ...spots[i]! }; p.vel = v(); p.face = norm(sub(v(36, 74), p.pos)); if (!len(p.face)) p.face = v(0, -1); });
  s.phase = 'play'; s.active = 0; // the clock is not used: time stays as at kick-off
  s.arena = { kind: 'yard', open: [], things: YARD_THINGS };
  const g: Stay = { thrower: 0, stage: 'hold', t: 0, hit: -1, dodge: s.players.map(() => 0), side: s.players.map(() => 1), kickRest: 0, wantCatch: 0, holdFor: 1.2, willCatch: true, hits: 0, taken: 0, names: s.players.map(names) };
  take(g, s, 0);
  s.message = 'Stay! Hit someone, then catch it';
  return [g, s];
}

const handOf = (p: Player) => add(p.pos, mul(v(-p.face.y, p.face.x), 1.3));

function take(g: Stay, s: State, i: number) {
  g.thrower = i; g.stage = 'hold'; g.t = 0; g.hit = -1; g.wantCatch = 0;
  g.holdFor = 0.7 + s.rand() * 0.9;
  const p = s.players[i]!;
  Object.assign(s.ball, { pos: handOf(p), vel: v(), z: HAND, vz: 0, owner: null, spin: 0 });
}

/** Who the throw is meant for: the one you point at, else the nearest. */
export function target(s: State, from: number, aim: Vec): number {
  const at = s.players[from]!.pos, pointed = len(aim) > 0.1 ? norm(aim) : null;
  let best = -1, score = -Infinity;
  s.players.forEach((p, i) => {
    if (i === from) return;
    const to = sub(p.pos, at), d = norm(to);
    const sc = (pointed ? (d.x * pointed.x + d.y * pointed.y) * 80 : 0) - len(to);
    if (sc > score) { best = i; score = sc; }
  });
  return best;
}

export function launch(g: Stay, s: State, to: number, power: number) {
  const p = s.players[g.thrower]!, q = s.players[to]!;
  const speed = 46 + 34 * clamp(power, 0, 1), from = handOf(p);
  const t = dist(from, q.pos) / speed, spot = add(q.pos, mul(q.vel, t * 0.8));
  const far = Math.max(2, dist(from, spot)), time = far / speed;
  const error = (s.rand() - 0.5) * (s.rules.assist && g.thrower === s.active ? 0.05 : 0.13);
  const way = rotate(norm(sub(spot, from)), error);
  p.face = way;
  Object.assign(s.ball, { pos: from, vel: mul(way, speed), z: HAND, vz: (4 - HAND + 0.5 * GRAVITY * time * time) / time });
  g.stage = 'flight'; g.t = 0;
  if (to !== s.active && s.rand() < DODGE[s.level]) { g.dodge[to] = 0.45; g.side[to] = s.rand() < 0.5 ? -1 : 1; }
  s.events.push('pass');
}

function miss(g: Stay, s: State, why: string) {
  g.stage = 'loose'; g.t = 0; g.hit = -1;
  s.message = why;
  s.events.push('miss');
}

export function stayStep(g: Stay, s: State, c: Controls, dt: number) {
  s.events = [];
  g.t += dt;
  g.kickRest = Math.max(0, g.kickRest - dt);
  g.wantCatch = Math.max(0, g.wantCatch - dt);
  const b = s.ball, me = s.active, thrower = s.players[g.thrower]!, mine = g.thrower === me;
  const pace = difficultyPace[s.level];
  const runner = g.stage === 'loose' ? nearestRunner(g, s) : -1;

  s.players.forEach((p, i) => {
    p.cooldown = Math.max(0, p.cooldown - dt);
    g.dodge[i] = Math.max(0, g.dodge[i]! - dt);
    if (i === me) { walk(p, c.move, RUN * (i === g.thrower ? 1 : 0.95) * (c.sprint ? 1.2 : 1), dt); return; }
    let want = v(), speed = RUN * pace * 0.78;
    if (i === g.thrower) {
      speed = RUN * pace * 0.95;
      if (g.stage === 'hold') { const q = s.players[target(s, i, v())]!; if (dist(p.pos, q.pos) > 16) want = sub(q.pos, p.pos); p.face = norm(sub(q.pos, p.pos)); }
      else if (g.stage === 'rebound') want = sub(add(b.pos, mul(b.vel, 0.25)), p.pos);
      else want = sub(b.pos, p.pos);
    } else if (g.dodge[i]! > 0) {
      want = mul(v(-b.vel.y, b.vel.x), g.side[i]!); speed = RUN * pace;
    } else if (i === runner) {
      want = sub(b.pos, p.pos); speed = RUN * pace * 0.9;
    } else {
      // keep away from the thrower, spread out, and wander when well clear
      const from = sub(p.pos, thrower.pos), far = len(from);
      want = far < 30 ? norm(from) : v(Math.sin(g.t * 0.7 + i * 2), Math.cos(g.t * 0.5 + i * 3));
      if (far >= 30) speed *= 0.45;
      for (const q of s.players) if (q !== p && dist(q.pos, p.pos) < 12) want = add(want, mul(norm(sub(p.pos, q.pos)), 0.5));
      // and do not get pinned against the edge of the neighbourhood
      if (p.pos.x < 14) want.x += 1; if (p.pos.x > 62) want.x -= 1;
      if (p.pos.y < 34) want.y += 1; if (p.pos.y > 116) want.y -= 1;
    }
    walk(p, want, speed, dt);
  });
  keepApart(s.players, YARD_THINGS, YARD);

  if (g.stage === 'hold') {
    b.pos = handOf(thrower); b.z = HAND; b.vel = v(); b.vz = 0;
    if (mine) { if (c.shoot !== null) launch(g, s, target(s, me, c.move), c.shoot); }
    else if (g.t > g.holdFor && dist(thrower.pos, s.players[target(s, g.thrower, v())]!.pos) < 34) launch(g, s, target(s, g.thrower, v()), 0.35 + s.rand() * 0.45);
    else if (g.t > g.holdFor + 3) launch(g, s, target(s, g.thrower, v()), 1);
  } else if (g.stage === 'flight') {
    const was = { ...b.pos };
    fly(s, YARD_THINGS, YARD, dt);
    // the ball goes far in one step, so look at the whole stretch it covered
    const way = sub(b.pos, was), long = len(way) ** 2 || 1;
    const struck = s.players.findIndex((p, i) => {
      if (i === g.thrower || b.z > 7.5) return false;
      const k = clamp(((p.pos.x - was.x) * way.x + (p.pos.y - was.y) * way.y) / long, 0, 1);
      return dist(p.pos, add(was, mul(way, k))) < PLAYER_R * 0.8 + 1.2;
    });
    if (struck >= 0) {
      const p = s.players[struck]!, back = sub(thrower.pos, p.pos), far = len(back);
      b.pos = { ...p.pos };
      b.vel = rotate(mul(norm(back), clamp(far * 0.45, 5, 20)), (s.rand() - 0.5) * 0.7);
      b.z = Math.max(b.z, 3); b.vz = 21;
      p.stumble = 0.4; g.hit = struck; g.stage = 'rebound'; g.t = 0;
      g.willCatch = mine || s.rand() < CATCH[s.level];
      s.message = mine ? `You hit ${g.names[struck]}! Catch it` : struck === me ? 'Hit! Hope they drop it' : `${g.names[struck]} is hit`;
      s.events.push('tackle');
    } else if (b.z <= 0.01 || g.t > 2.5) miss(g, s, mine ? 'Missed! Chase the ball' : 'Missed!');
  } else if (g.stage === 'rebound') {
    fly(s, YARD_THINGS, YARD, dt);
    // a press is remembered for a moment, so it need not land on the very frame
    if (mine && (c.tackle || c.shoot !== null || c.pass)) g.wantCatch = 0.35;
    const reach = s.rules.assist ? 6 : 4.5;
    const under = dist(thrower.pos, b.pos) < reach && b.z < 9.5 && b.vz < 0;
    if (under && (mine ? g.wantCatch > 0 : g.willCatch)) {
      const next = g.hit;
      if (mine) g.hits++;
      if (next === me) g.taken++;
      s.events.push('save');
      take(g, s, next);
      s.message = next === me ? 'Caught! You are the thrower' : `Caught! ${g.names[next]} is the thrower`;
    } else if (b.z <= 0.01) miss(g, s, mine ? 'Dropped it! Chase the ball' : 'Dropped!');
  } else {
    fly(s, YARD_THINGS, YARD, dt);
    if (b.z < 4 && dist(thrower.pos, b.pos) < 4) { take(g, s, g.thrower); s.message = mine ? 'Got it. Throw again' : `${g.names[g.thrower]} has it`; }
    else if (g.kickRest <= 0 && b.z < 2.5) {
      const by = !mine && (c.tackle || c.shoot !== null) && dist(s.players[me]!.pos, b.pos) < 5 ? me
        : runner >= 0 && dist(s.players[runner]!.pos, b.pos) < 4 ? runner : -1;
      if (by >= 0) {
        const p = s.players[by]!, away = norm(sub(b.pos, thrower.pos));
        b.vel = rotate(mul(away, 30 + s.rand() * 10), (s.rand() - 0.5) * 1.2);
        b.vz = 6; p.cooldown = 0.35; p.face = norm(b.vel); s.lastPlayer = by;
        g.kickRest = 2.5;
        s.message = by === me ? 'You kicked it away!' : `${g.names[by]} kicks it away`;
        s.events.push('kick');
      }
    }
  }
  s.players.forEach((p, i) => { p.stumble = Math.max(0, p.stumble - dt); p.hold = i === g.thrower && g.stage === 'hold'; });
}

const difficultyPace: Record<Difficulty, number> = { small: 0.82, normal: 0.95, senior: 1.02, expert: 1.05 };

/** The computer player best placed to run at a loose ball and kick it away. */
function nearestRunner(g: Stay, s: State) {
  let best = -1, far = 30;
  s.players.forEach((p, i) => {
    if (i === g.thrower || i === s.active) return;
    const d = dist(p.pos, s.ball.pos);
    if (d < far && d < dist(s.players[g.thrower]!.pos, s.ball.pos)) { best = i; far = d; }
  });
  return best;
}
