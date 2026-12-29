// Small top-down map, turned the same way as the camera: you attack to the right.
import { FIELD, type State } from '../game/sim';

export function drawMap(canvas: HTMLCanvasElement, s: State) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const W = canvas.width, H = canvas.height;
  const at = (p: { x: number; y: number }) => [((FIELD.h - p.y) / FIELD.h) * W, (p.x / FIELD.w) * H] as const;
  c.clearRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2;
  c.strokeRect(1, 1, W - 2, H - 2);
  c.beginPath(); c.moveTo(W / 2, 1); c.lineTo(W / 2, H - 1); c.stroke();
  const dot = (p: { x: number; y: number }, r: number, fill: string) => { const [x, y] = at(p); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
  s.players.forEach((p, i) => { if (i === s.active) dot(p.pos, 9, '#f5b81c'); dot(p.pos, 6, p.team === 0 ? '#4f9dff' : '#ff6b60'); });
  dot(s.ball.pos, 4.5, '#fff');
}
