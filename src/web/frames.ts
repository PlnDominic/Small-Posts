// Snapshots of what moves. Used to draw smoothly between physics steps and to replay goals.
import type { State, Player } from '../game/sim';
import type { Vec } from '../game/vec';

interface Mover { pos: Vec; vel: Vec; face: Vec; step: number; lunge: number; cooldown: number; stun: number; down: number; stumble: number; slide: boolean; rise: number; act: Player['act']; actT: number; shield: number }
export interface Frame { players: Mover[]; ball: Vec; ballVel: Vec; ballZ: number; active: number; events: State['events']; swing: State['swing'] }

const copy = (v: Vec) => ({ x: v.x, y: v.y });
export const capture = (s: State): Frame => ({
  players: s.players.map((p) => ({ pos: copy(p.pos), vel: copy(p.vel), face: copy(p.face), step: p.step, lunge: p.lunge, cooldown: p.cooldown, stun: p.stun, down: p.down, stumble: p.stumble, slide: p.slide, rise: p.rise, act: p.act, actT: p.actT, shield: p.shield })),
  ball: copy(s.ball.pos), ballVel: copy(s.ball.vel), ballZ: s.ball.z, active: s.active,
  events: [...s.events], swing: s.swing ? { ...s.swing } : null,
});

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Between two positions; a jump (kickoff, set piece) is not slid across the pitch. */
const between = (a: Vec, b: Vec, t: number) => (Math.hypot(b.x - a.x, b.y - a.y) > 8 ? b : { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

export function blend(s: State, a: Frame, b: Frame, t: number): State {
  const players: Player[] = s.players.map((p, i) => ({
    ...p, ...b.players[i], pos: between(a.players[i].pos, b.players[i].pos, t), step: mix(a.players[i].step, b.players[i].step, t),
  }));
  return {
    ...s, players, active: b.active,
    ball: { ...s.ball, pos: between(a.ball, b.ball, t), vel: b.ballVel, z: mix(a.ballZ, b.ballZ, t) },
    swing: b.swing,
  };
}
