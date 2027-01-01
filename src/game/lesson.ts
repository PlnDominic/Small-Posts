// The first match lesson: seven things to do, taught during play. Pure, like the rest of src/game:
// it only watches the match and sets the ball up for the next thing to try.
import { give, nearest, goalY, FIELD, type Controls, type State } from './sim';
import { v, add, sub, mul, len, dist, norm, clamp } from './vec';

export interface Step { id: 'move' | 'sprint' | 'pass' | 'lob' | 'shoot' | 'switch' | 'tackle'; title: string; touch: string; keys: string }
export const STEPS: Step[] = [
  { id: 'move', title: 'Run', touch: 'You score in the small posts on the right. Drag the stick to run.', keys: 'You score in the small posts on the right. Run with the arrows or WASD.' },
  { id: 'sprint', title: 'Sprint', touch: 'Push the stick all the way to sprint.', keys: 'Hold Shift while you run.' },
  { id: 'pass', title: 'Pass', touch: 'Tap Pass to give it to your teammate.', keys: 'Press J to pass.' },
  { id: 'lob', title: 'Lift it', touch: 'Hold Pass until the bar says Lob, then let go.', keys: 'Hold J until the bar says Lob, then let go.' },
  { id: 'shoot', title: 'Shoot', touch: 'Hold Shoot for power, aim at the small goal, let go.', keys: 'Hold Space for power, aim at the small goal, let go.' },
  { id: 'switch', title: 'Change player', touch: 'They have the ball. Tap Switch to take another man.', keys: 'They have the ball. Press J to take another man.' },
  { id: 'tackle', title: 'Win it back', touch: 'Run at him from the front and tap Tackle.', keys: 'Run at him from the front and press Space.' },
];

export interface Lesson { at: number; held: number; rest: number; idle: number; set: number }
export const newLesson = (): Lesson => ({ at: 0, held: 0, rest: 0, idle: 0, set: -1 });
export const finished = (l: Lesson) => l.at >= STEPS.length && l.rest <= 0;
const theirBall = (id: Step['id']) => id === 'switch' || id === 'tackle';

/** Before each physics step: keep the lesson calm and the ball where this step needs it. */
export function prepare(l: Lesson, s: State, dt: number) {
  s.time = s.rules.matchSeconds; s.suddenDeath = false; s.score = [0, 0];
  if (s.phase !== 'play') { if (s.phase === 'ready') s.timer = Math.min(s.timer, 0); return; }
  const step = STEPS[Math.min(l.at, STEPS.length - 1)]!;
  // the other side stands and watches; while you learn to defend, your own mates hold back too
  for (const p of s.players) if (p.team === 1 || (theirBall(step.id) && p !== s.players[s.active])) p.stun = Math.max(p.stun, 0.2);
  if (l.at >= STEPS.length) return;
  const owner = s.ball.owner, fresh = l.set !== l.at;
  if (theirBall(step.id)) {
    l.idle = owner?.team === 1 ? 0 : l.idle + dt;
    if (fresh || l.idle > 1.5) {
      const me = s.players[s.active];
      const him = nearest(s, 1, me.pos);
      // a few paces up the pitch from you, facing you, so a tackle from here is a fair one
      him.pos = v(clamp(me.pos.x, 12, FIELD.w - 12), clamp(me.pos.y - 24, 26, FIELD.h - 26));
      if (dist(him.pos, me.pos) < 12) him.pos.y = clamp(me.pos.y + 24, 26, FIELD.h - 26);
      him.vel = v(); him.face = norm(sub(me.pos, him.pos)); him.down = him.stumble = 0; him.cooldown = 0;
      give(s, him);
      l.set = l.at; l.idle = 0;
    }
  } else {
    l.idle = owner?.team === 0 ? 0 : l.idle + dt;
    if (fresh || l.idle > 2.5) {
      let me = s.players[s.active];
      if (me.team !== 0) me = nearest(s, 0, s.ball.pos);
      // for a shot, start within range of their goal
      if (step.id === 'shoot') {
        const line = goalY(1);
        if (Math.abs(me.pos.y - line) > 45 || dist(me.pos, v(FIELD.w / 2, line)) < 16) me.pos = v(FIELD.w / 2 + 8, line + 32);
        me.face = norm(sub(v(FIELD.w / 2, line), me.pos));
        for (const p of s.players) if (p.team === 1 && Math.abs(p.pos.x - FIELD.w / 2) < 20 && Math.abs(p.pos.y - line) < 40) p.pos = add(p.pos, mul(v(p.pos.x < FIELD.w / 2 ? -1 : 1, 0), 22));
      }
      if (fresh && owner?.team === 0 && step.id !== 'shoot') { l.set = l.at; return; }
      me.cooldown = 0; me.stun = 0;
      s.active = s.players.indexOf(me);
      give(s, me);
      l.set = l.at; l.idle = 0;
    }
  }
}

/** After each physics step: has this one been done? */
export function check(l: Lesson, s: State, c: Controls, dt: number) {
  if (l.rest > 0) { l.rest -= dt; return; }
  const step = STEPS[l.at];
  if (!step) return;
  const moving = len(c.move) > 0.3, mine = s.ball.lastTouch === 0;
  let done = false;
  if (step.id === 'move') done = (l.held += moving ? dt : 0) > 1.2;
  else if (step.id === 'sprint') done = (l.held += moving && c.sprint ? dt : 0) > 0.8;
  else if (step.id === 'pass') done = s.events.includes('pass') && mine;
  else if (step.id === 'lob') done = s.events.includes('pass') && mine && s.ball.vz > 5;
  else if (step.id === 'shoot') done = s.events.includes('kick') && mine;
  else if (step.id === 'switch') done = l.set === l.at && c.swap;
  else done = l.set === l.at && s.ball.owner?.team !== 1 && (s.events.includes('tackle') || s.ball.owner === s.players[s.active]);
  if (done) { l.at++; l.held = 0; l.idle = 0; l.rest = 1.3; }
}
