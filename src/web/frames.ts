// Snapshots of what moves. Used to draw smoothly between physics steps and to replay goals.
import { FIELD, type State, type Player } from '../game/sim';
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

/** The pitch drawn end for end, for the second half: the ground stays put and the sides change ends. */
export function turned(s: State): State {
  const at = (v: Vec) => ({ x: v.x, y: FIELD.h - v.y }), way = (v: Vec) => ({ x: v.x, y: -v.y });
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, pos: at(p.pos), vel: way(p.vel), face: way(p.face) })),
    ball: { ...s.ball, pos: at(s.ball.pos), vel: way(s.ball.vel) },
  };
}
