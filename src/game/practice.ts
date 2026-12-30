// Practice: free play and three challenges. Pure, like the lesson: it sets the ball up, watches
// the match and keeps the score. The match itself is played by sim.ts as always.
import { give, goalY, FIELD, type State, type Player } from './sim';
import { v, sub, norm, dist, len } from './vec';

export type Drill = 'free' | 'shots' | 'dribble' | 'passes';
export interface DrillInfo { id: Drill; name: string; blurb: string; how: string; size: number; away: number }
export const DRILLS: DrillInfo[] = [
  { id: 'free', name: 'Free play', blurb: 'You, a teammate and the goals', how: 'No clock and nobody to stop you.', size: 2, away: 0 },
  { id: 'shots', name: 'Spot shooting', blurb: '8 shots, further and wider each time', how: 'You stand still: aim with the stick, hold Shoot, let go.', size: 1, away: 1 },
  { id: 'dribble', name: 'Beat your man', blurb: 'Goals in 60 seconds, one defender', how: 'Get past him and score. Losing it sends you back.', size: 1, away: 1 },
  { id: 'passes', name: 'Keep ball', blurb: 'Passes in 45 seconds, one chaser', how: 'Pass between your three. Do not let him have it.', size: 3, away: 1 },
];
export const drill = (id: Drill) => DRILLS.find((d) => d.id === id)!;
export const SHOTS = 8;
const SECONDS: Partial<Record<Drill, number>> = { dribble: 60, passes: 45 };
/** Where each shot is taken from: how far out, and how far to the side. */
const SPOTS: [number, number][] = [[30, 0], [30, 12], [36, -14], [42, 0], [42, 18], [50, -20], [56, 8], [62, 0]];

export interface Practice {
  id: Drill; score: number; shot: number; left: number; // seconds, for the timed ones
  fresh: boolean; // the ball needs setting up
  live: number; // seconds since the shot was struck, or -1 before it
  holder: number; idle: number; counted: boolean; done: boolean;
  spot: { x: number; y: number }; // where a spot shot is taken from
}
export const newPractice = (id: Drill): Practice => ({ id, score: 0, shot: 0, left: SECONDS[id] ?? 0, fresh: true, live: -1, holder: -1, idle: 0, counted: false, done: false, spot: { x: 0, y: 0 } });

const line = () => goalY(1); // you always attack this goal
function stand(p: Player, x: number, y: number, look: { x: number; y: number }) {
  p.pos = v(x, y); p.vel = v(); p.face = norm(sub(look, p.pos)); p.cooldown = p.stun = p.down = p.stumble = p.rise = p.lunge = 0;
}
const goalMouth = () => v(FIELD.w / 2, line());

function setUp(pr: Practice, s: State) {
  const mine = s.players.filter((p) => p.team === 0), them = s.players.filter((p) => p.team === 1);
  const mid = FIELD.w / 2, towards = Math.sign(FIELD.h / 2 - line()); // from their goal back up the pitch
  s.phase = 'play'; s.message = ''; s.swing = null; s.wantTackle = 0;
  let me = mine[0]!;
  if (pr.id === 'shots') {
    const [out, side] = SPOTS[pr.shot]!;
    stand(me, mid + side, line() + towards * out, goalMouth());
    pr.spot = { ...me.pos };
    // the later shots have a man to get it past
    for (const p of them) if (pr.shot >= 4) stand(p, mid + side * 0.45, line() + towards * out * 0.45, me.pos);
    else stand(p, 8, FIELD.h / 2, goalMouth());
  } else if (pr.id === 'dribble') {
    stand(me, mid, line() + towards * 62, goalMouth());
    for (const p of them) stand(p, mid, line() + towards * 30, me.pos);
  } else if (pr.id === 'passes') {
    const spots = [v(mid, line() + towards * 62), v(mid - 20, line() + towards * 40), v(mid + 20, line() + towards * 40)];
    mine.forEach((p, i) => stand(p, spots[i % 3]!.x, spots[i % 3]!.y, v(mid, line() + towards * 48)));
    for (const p of them) stand(p, mid, line() + towards * 46, spots[0]!);
  } else {
    me = s.players[s.active]!.team === 0 ? s.players[s.active]! : me;
    stand(me, mid, line() + towards * 40, goalMouth());
    mine.filter((p) => p !== me).forEach((p) => stand(p, mid - 18, line() + towards * 28, goalMouth()));
  }
  s.active = s.players.indexOf(me);
  give(s, me);
  pr.fresh = false; pr.live = -1; pr.holder = s.active; pr.idle = 0; pr.counted = false;
}

/** A new ball, when the player asks for one. */
export const newBall = (pr: Practice) => { pr.fresh = true; };

export function prepare(pr: Practice, s: State, dt: number) {
  s.time = s.rules.matchSeconds; s.score = [0, 0]; s.suddenDeath = false;
  if (pr.done) return;
  if (s.phase === 'ready') pr.fresh = true;
  if (pr.fresh && s.phase !== 'goal') setUp(pr, s);
  if (pr.id === 'shots') for (const p of s.players) if (p.team === 1) p.stun = Math.max(p.stun, 0.2); // he stands in the way
  if (SECONDS[pr.id] && s.phase === 'play') pr.left = Math.max(0, pr.left - dt);
}

export function check(pr: Practice, s: State, dt: number) {
  if (pr.done) return;
  const scored = s.events.includes('goal') && s.ball.lastTouch === 0;
  const owner = s.ball.owner ? s.players.indexOf(s.ball.owner) : -1;
  if (pr.id === 'shots') {
    // until the ball is struck the shooter stays on his spot, so the stick only aims
    const me = s.players[s.active]!;
    if (pr.live < 0 && !s.events.includes('kick') && s.ball.owner === me) { me.pos = { ...pr.spot }; me.vel = v(); }
    if (s.events.includes('kick')) pr.live = 0;
    else if (pr.live >= 0) pr.live += dt;
    if (scored && !pr.counted) { pr.score++; pr.counted = true; }
    // over when it is in (and seen), stopped, taken, or has had long enough
    const spent = pr.live > 0.4 && (pr.counted ? s.phase !== 'goal' : s.phase !== 'goal' && (pr.live > 3 || len(s.ball.vel) < 4 || s.ball.owner !== null));
    if (spent) { pr.shot++; pr.fresh = true; if (pr.shot >= SHOTS) pr.done = true; }
    return;
  }
  if (pr.id === 'passes' && owner >= 0 && s.players[owner]!.team === 0) {
    if (pr.holder >= 0 && owner !== pr.holder) pr.score++;
    pr.holder = owner;
  }
  if (pr.id === 'dribble' && scored) pr.score++;
  // lost to the other man, or gone: start again
  const theirs = owner >= 0 && s.players[owner]!.team === 1;
  const stray = owner < 0 && s.phase === 'play' && dist(s.ball.pos, s.players[s.active]!.pos) > 30 && len(s.ball.vel) < 6;
  pr.idle = theirs || stray ? pr.idle + dt : 0;
  if (pr.idle > (theirs ? 0.6 : 1.5)) pr.fresh = true;
  if (SECONDS[pr.id] && pr.left <= 0 && s.phase !== 'goal') pr.done = true;
}
