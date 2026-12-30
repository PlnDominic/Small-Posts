// What the two street games share: moving about, keeping off things and off each other.
import { PLAYER_R, type State, type Player } from './sim';
import { v, add, sub, mul, len, norm, clamp, dist, type Vec } from './vec';

export const GRAVITY = 32.7;
export interface Box { x0: number; y0: number; x1: number; y1: number }
export type ThingKind = 'kiosk' | 'wall' | 'tree' | 'barrel' | 'bike';
/** Something of the neighbourhood standing in the way; sizes are in pitch units. */
export interface Thing { kind: ThingKind; x: number; y: number; w: number; d: number; h: number }
export interface Arena {
  kind: 'corners' | 'yard';
  /** Four corners: whose goal is still open, in the order of CORNER_GOALS. */
  open: boolean[];
  things: Thing[];
}

export function walk(p: Player, want: Vec, speed: number, dt: number) {
  const to = mul(len(want) > 1 ? norm(want) : want, speed), by = sub(to, p.vel), far = len(by), most = 120 * dt;
  p.vel = far <= most ? to : add(p.vel, mul(by, most / far));
  p.pos = add(p.pos, mul(p.vel, dt));
  p.step += len(p.vel) * dt;
  if (len(p.vel) > 2) p.face = norm(p.vel);
}

/** Push a round thing of radius `r` out of a thing that stands there; true if they touched. */
export function outOf(pos: Vec, r: number, t: Thing): Vec | null {
  const x = clamp(pos.x, t.x - t.w / 2, t.x + t.w / 2), y = clamp(pos.y, t.y - t.d / 2, t.y + t.d / 2);
  const d = dist(pos, v(x, y));
  if (d >= r) return null;
  if (d > 0.001) return add(v(x, y), mul(sub(pos, v(x, y)), r / d));
  // right inside it: out by the nearest side
  const sides = [[t.x - t.w / 2 - r - pos.x, 0], [t.x + t.w / 2 + r - pos.x, 0], [0, t.y - t.d / 2 - r - pos.y], [0, t.y + t.d / 2 + r - pos.y]] as const;
  const [dx, dy] = sides.reduce((a, b) => (Math.abs(a[0] + a[1]) < Math.abs(b[0] + b[1]) ? a : b));
  return v(pos.x + dx, pos.y + dy);
}

export function keepApart(players: Player[], things: Thing[], box: Box) {
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    for (let j = i + 1; j < players.length; j++) {
      const q = players[j]!, d = dist(p.pos, q.pos), least = PLAYER_R * 1.4;
      if (d > 0.001 && d < least) {
        const push = mul(sub(p.pos, q.pos), (least - d) / d / 2);
        p.pos = add(p.pos, push); q.pos = sub(q.pos, push);
      }
    }
    for (const t of things) p.pos = outOf(p.pos, PLAYER_R * 0.7, t) ?? p.pos;
    p.pos = v(clamp(p.pos.x, box.x0, box.x1), clamp(p.pos.y, box.y0, box.y1));
  }
}

/** A free ball: falls, bounces, rolls to a stop, and comes back off walls and things. */
export function fly(s: State, things: Thing[], box: Box, dt: number) {
  const b = s.ball;
  if (b.z > 0 || b.vz !== 0) {
    b.vz -= GRAVITY * dt; b.z += b.vz * dt;
    if (b.z <= 0) { b.z = 0; b.vz = b.vz < -8 ? -b.vz * 0.45 : 0; }
  }
  b.vel = mul(b.vel, Math.exp(-(b.z > 0 ? 0.15 : 1.1) * dt));
  b.pos = add(b.pos, mul(b.vel, dt));
  if (b.pos.x < box.x0 || b.pos.x > box.x1) { b.pos.x = clamp(b.pos.x, box.x0, box.x1); b.vel.x *= -0.6; }
  if (b.pos.y < box.y0 || b.pos.y > box.y1) { b.pos.y = clamp(b.pos.y, box.y0, box.y1); b.vel.y *= -0.6; }
  for (const t of things) {
    if (b.z > t.h) continue;
    const out = outOf(b.pos, 1.2, t);
    if (!out) continue;
    const n = norm(sub(out, b.pos)), into = b.vel.x * n.x + b.vel.y * n.y;
    if (into < 0) b.vel = sub(b.vel, mul(n, into * 1.6));
    b.pos = out;
  }
}

