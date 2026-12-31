// "Stay" / "stay for you", played around the neighbourhood. The thrower shouts "Stay!" and
// everyone else stands to attention until the ball leaves his hands. Anyone may then swing a kick
// at it: connect and the ball flies off for the thrower to chase; miss, and the one who missed
// throws next. A throw that hits someone and is caught off the rebound also passes the turn to
// the one hit. A clean miss or a dropped catch and the same thrower goes after the ball.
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
const HAND = 4.4; // the ball is held in both hands at the chest
const SWING = 0.4; // how long a kick at a thrown ball lasts
const RUN = 23;
/** How often the computer holds a catch, and how often its kick at a throw connects. */
const CATCH: Record<Difficulty, number> = { small: 0.5, normal: 0.65, senior: 0.75, expert: 0.85 };
const KICKS: Record<Difficulty, number> = { small: 0.35, normal: 0.5, senior: 0.65, expert: 0.75 };

export interface Stay {
  thrower: number; stage: 'hold' | 'flight' | 'rebound' | 'loose'; t: number;
  hit: number; // who the throw struck, while the rebound is in the air
  swing: number[]; // seconds left of each player's kick at a thrown ball
  tries: number; // the computer player who means to kick this throw
  makes: boolean; // and whether that kick will connect
  kickRest: number; wantCatch: number; holdFor: number; willCatch: boolean;
  hits: number; taken: number; // hits you made good, and times you were made to chase
  names: string[];
}

export function newStay(level: Difficulty, rand: () => number, names: (p: Player) => string): [Stay, State] {
  const s = createState(level, rand, { ...rules, teamSize: 4, away: 4, halfTime: false, keeper: false, pitch: 1 } as Rules);
  const spots: Vec[] = [v(36, 74), v(16, 38), v(64, 40), v(12, 80), v(64, 86), v(22, 98), v(46, 108), v(40, 34)];
  s.players.forEach((p, i) => { p.pos = { ...spots[i]! }; p.vel = v(); p.face = norm(sub(v(36, 74), p.pos)); if (!len(p.face)) p.face = v(0, -1); });
  s.phase = 'play'; s.active = 0; // the clock is not used: time stays as at kick-off
  s.arena = { kind: 'yard', open: [], things: YARD_THINGS };
  const g: Stay = { thrower: 0, stage: 'hold', t: 0, hit: -1, swing: s.players.map(() => 0), tries: -1, makes: false, kickRest: 0, wantCatch: 0, holdFor: 1.2, willCatch: true, hits: 0, taken: 0, names: s.players.map(names) };
  take(g, s, 0);
  s.message = 'Stay! Hit someone, then catch it';
  return [g, s];
}

const handOf = (p: Player) => add(p.pos, mul(p.face, 1.5));

function take(g: Stay, s: State, i: number) {
  g.thrower = i; g.stage = 'hold'; g.t = 0; g.hit = -1; g.wantCatch = 0;
  g.holdFor = 1 + s.rand() * 0.9;
  g.swing.fill(0); g.tries = -1;
  const p = s.players[i]!;
  p.vel = v();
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
  // the one aimed at usually has a swing at it
  g.swing.fill(0); g.tries = to !== s.active && s.rand() < 0.7 ? to : -1; g.makes = s.rand() < KICKS[s.level];
  s.message = '';
  s.events.push('pass');
}

function miss(g: Stay, s: State, why: string) {
  g.stage = 'loose'; g.t = 0; g.hit = -1;
  s.message = why;
  s.events.push('miss');
}

/** A swing that hit nothing: whoever missed the kick throws next, once they have the ball. */
function whiff(g: Stay, s: State, i: number) {
  g.swing.fill(0); g.tries = -1;
  miss(g, s, i === s.active ? 'You missed! Get the ball, you throw' : `${g.names[i]} missed and throws next`);
  g.thrower = i;
}

export function stayStep(g: Stay, s: State, c: Controls, dt: number) {
  s.events = [];
  g.t += dt;
  g.kickRest = Math.max(0, g.kickRest - dt);
  const press = c.tackle || c.shoot !== null || c.pass;
  g.wantCatch = Math.max(0, g.wantCatch - dt);
  const b = s.ball, me = s.active, thrower = s.players[g.thrower]!, mine = g.thrower === me;
  const pace = difficultyPace[s.level];
  const runner = g.stage === 'loose' ? nearestRunner(g, s) : -1;

  const still = g.stage === 'hold' ? s.players.map((p) => ({ ...p.pos })) : null;
  s.players.forEach((p, i) => {
    p.cooldown = Math.max(0, p.cooldown - dt);
    if (still && i !== g.thrower) { p.vel = v(); p.face = norm(sub(thrower.pos, p.pos)); return; } // standing to attention
    if (i === me) { walk(p, c.move, RUN * (i === g.thrower ? 1 : 0.95) * (c.sprint ? 1.2 : 1), dt); return; }
    let want = v(), speed = RUN * pace * 0.78;
    if (i === g.thrower) {
      speed = RUN * pace * 0.95;
      if (g.stage === 'hold') { const q = s.players[target(s, i, v())]!; if (dist(p.pos, q.pos) > 16) want = sub(q.pos, p.pos); p.face = norm(sub(q.pos, p.pos)); }
      else if (g.stage === 'rebound') want = sub(add(b.pos, mul(b.vel, 0.25)), p.pos);
      else want = sub(b.pos, p.pos);
    } else if (g.stage === 'flight' && i === g.tries) {
      want = sub(add(b.pos, mul(b.vel, 0.08)), p.pos); speed = RUN * pace * 0.8; // step in to kick it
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
  if (still) s.players.forEach((p, i) => { if (i !== g.thrower) p.pos = still[i]!; });

  if (g.stage === 'hold') {
    b.pos = handOf(thrower); b.z = HAND; b.vel = v(); b.vz = 0;
    if (mine) { if (c.shoot !== null) launch(g, s, target(s, me, c.move), c.shoot); }
    else if (g.t > g.holdFor && dist(thrower.pos, s.players[target(s, g.thrower, v())]!.pos) < 34) launch(g, s, target(s, g.thrower, v()), 0.35 + s.rand() * 0.45);
    else if (g.t > g.holdFor + 3) launch(g, s, target(s, g.thrower, v()), 1);
  } else if (g.stage === 'flight') {
    const was = { ...b.pos };
    fly(s, YARD_THINGS, YARD, dt);
    if (!mine && press && g.swing[me]! <= 0) g.swing[me] = SWING;
    if (g.tries >= 0 && g.swing[g.tries]! <= 0 && dist(s.players[g.tries]!.pos, b.pos) < 11) g.swing[g.tries] = SWING;
    // the ball goes far in one step, so look at the whole stretch it covered
    const way = sub(b.pos, was), long = len(way) ** 2 || 1;
    const near = (p: Player) => dist(p.pos, add(was, mul(way, clamp(((p.pos.x - was.x) * way.x + (p.pos.y - was.y) * way.y) / long, 0, 1))));
    const reach = s.rules.assist ? 5.5 : 4.2;
    const kicker = b.z > 7.5 ? -1 : s.players.findIndex((p, i) => g.swing[i]! > 0 && (i === me || g.makes) && near(p) < reach);
    // a player in mid-swing is kicking at it, not being hit by it
    const struck = b.z > 7.5 ? -1 : s.players.findIndex((p, i) => i !== g.thrower && g.swing[i]! <= 0 && near(p) < PLAYER_R * 0.8 + 1.2);
    if (kicker >= 0) {
      const p = s.players[kicker]!, away = norm(sub(p.pos, thrower.pos));
      b.pos = { ...p.pos };
      b.vel = rotate(mul(away, 30 + s.rand() * 12), (s.rand() - 0.5) * 1.1);
      b.vz = 8; p.face = norm(mul(away, -1)); s.lastPlayer = kicker;
      g.tries = -1; g.stage = 'loose'; g.t = 0; g.kickRest = 1.5;
      g.swing.forEach((left, i) => { if (i !== kicker) g.swing[i] = 0; else g.swing[i] = Math.min(left, 0.2); });
      s.message = kicker === me ? 'You kicked it!' : `${g.names[kicker]} kicks it away`;
      s.events.push('kick');
    } else if (struck >= 0) {
      g.swing.fill(0); g.tries = -1;
      const p = s.players[struck]!, back = sub(thrower.pos, p.pos), far = len(back);
      b.pos = { ...p.pos };
      b.vel = rotate(mul(norm(back), clamp(far * 0.45, 5, 20)), (s.rand() - 0.5) * 0.7);
      b.z = Math.max(b.z, 3); b.vz = 21;
      p.stumble = 0.4; g.hit = struck; g.stage = 'rebound'; g.t = 0;
      g.willCatch = mine || s.rand() < CATCH[s.level];
      s.message = mine ? `You hit ${g.names[struck]}! Catch it` : struck === me ? 'Hit! Hope they drop it' : `${g.names[struck]} is hit`;
      s.events.push('tackle');
    } else if (b.z <= 0.01 || g.t > 2.5) {
      const swung = g.swing.findIndex((left) => left > 0);
      if (swung >= 0) whiff(g, s, swung); else miss(g, s, mine ? 'Missed! Chase the ball' : 'Missed!');
    }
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
      s.message = next === me ? 'Caught! Stay! Your throw' : `Caught! Stay! ${g.names[next]} throws`;
    } else if (b.z <= 0.01) miss(g, s, mine ? 'Dropped it! Chase the ball' : 'Dropped!');
  } else {
    fly(s, YARD_THINGS, YARD, dt);
    if (b.z < 4 && dist(thrower.pos, b.pos) < 4) { take(g, s, g.thrower); s.message = g.thrower === me ? 'Stay! Your throw' : `Stay! ${g.names[g.thrower]} throws`; }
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
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i]!, left = g.swing[i]!;
    p.stumble = Math.max(0, p.stumble - dt); p.hold = i === g.thrower && g.stage === 'hold';
    if (left > 0) {
      g.swing[i] = left - dt;
      if (g.swing[i]! <= 0 && g.stage === 'flight') whiff(g, s, i);
    }
    p.swing = g.swing[i]! > 0 ? 1 - g.swing[i]! / SWING : undefined;
  }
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
