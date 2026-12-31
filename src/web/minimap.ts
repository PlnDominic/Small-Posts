// Small top-down map, turned the same way as the camera: you attack to the right.
import { FIELD, GOAL, type State } from '../game/sim';
import type { Kit } from './kits';

export function drawMap(canvas: HTMLCanvasElement, s: State, kits: readonly Kit[]) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const W = canvas.width, H = canvas.height;
  const at = (p: { x: number; y: number }) => [((FIELD.h - p.y) / FIELD.h) * W, (p.x / FIELD.w) * H] as const;
  c.clearRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2;
  c.strokeRect(1, 1, W - 2, H - 2);
  c.beginPath(); c.moveTo(W / 2, 1); c.lineTo(W / 2, H - 1); c.stroke();
  // both goals, net side toward the end walls
  const wide = ((s.rules.goalHalf * 2) / FIELD.w) * H, deep = (GOAL.depth / FIELD.h) * W * 2;
  for (const x of [(GOAL.inset / FIELD.h) * W - deep, W - (GOAL.inset / FIELD.h) * W]) c.strokeRect(x, (H - wide) / 2, deep, wide);
  const dot = (p: { x: number; y: number }, r: number, fill: string) => { const [x, y] = at(p); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
  s.players.forEach((p, i) => { if (i === s.active) dot(p.pos, 9, '#aaff18'); dot(p.pos, 7.5, kits[p.team].second); dot(p.pos, 5.5, kits[p.team].main); });
  dot(s.ball.pos, 4.5, '#fff');
}
