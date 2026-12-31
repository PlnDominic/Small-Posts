// Canvas drawing. All art is drawn here, so it is original.
import { FIELD, GOAL, PLAYER_R, BALL_R, type State, type Player } from '../game/sim';
import { CORNER_GOALS, CORNER_COLOURS, SQUARE, HALF } from '../game/corners';
import type { Arena } from '../game/street';
import { clamp } from '../game/vec';
import type { Kit } from './kits';

const view = () => ({ x: -9, y: -5, w: FIELD.w + 38, h: FIELD.h + 10 });
const SKIN = ['#6b3f24', '#8a5433', '#4f2e1a', '#7a4a2c'];

// Fixed scatter of pebbles so the ground does not flicker.
const pebbles = () => Array.from({ length: 170 }, (_, i) => ({ x: (i * 61.8) % FIELD.w, y: (i * 97.3 + (i % 7) * 11) % FIELD.h, r: 0.25 + (i % 5) * 0.11 }));

function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
function rect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  c.fillStyle = fill; c.fillRect(x, y, w, h);
}

function ground(c: CanvasRenderingContext2D, s: State) {
  const VIEW = view();
  rect(c, VIEW.x, VIEW.y, VIEW.w, VIEW.h, '#8f4a2b');
  rect(c, 0, 0, FIELD.w, FIELD.h, '#c26a3a'); // laterite
  for (const p of pebbles()) circle(c, p.x, p.y, p.r, p.r > 0.5 ? '#a9572f' : '#d98a57');
  // chalkless "lines": the worn path kids make
  c.strokeStyle = 'rgba(255,230,200,.18)'; c.lineWidth = 0.8;
  c.beginPath(); c.arc(FIELD.w / 2, FIELD.h / 2, 14, 0, Math.PI * 2); c.stroke();
  if (s.rules.noKeeper) {
    c.setLineDash([2, 2.5]);
    // only the half in front of each goal
    for (const y of [GOAL.inset, FIELD.h - GOAL.inset]) { const from = y < FIELD.h / 2 ? 0 : Math.PI; c.beginPath(); c.arc(FIELD.w / 2, y, s.rules.noKeeperRadius, from, from + Math.PI); c.stroke(); }
    c.setLineDash([]);
  }
  // gutter, left
  rect(c, -7, -5, 7, FIELD.h + 10, '#6f6a62');
  rect(c, -5.8, -5, 4.6, FIELD.h + 10, '#2f3a2a');
  for (let y = 4; y < FIELD.h; y += 23) rect(c, -7, y, 7, 3.4, '#86807a'); // slabs
  // block walls
  for (let y = 0; y < FIELD.h; y += 7) rect(c, FIELD.w + 0.6, y + 0.4, 4, 6.2, y % 14 ? '#b9b3a8' : '#aaa398');
  for (let x = 0; x < FIELD.w; x += 10) { rect(c, x + 0.4, -4.4, 9.2, 4, '#3b6ea5'); rect(c, x + 0.4, FIELD.h + 0.4, 9.2, 4, '#a8434f'); }
  c.fillStyle = '#fff4dc'; c.font = '700 2.9px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('POST NO BILL', 25, -2.3); c.fillText('CHOP BAR', 75, -2.3);
  c.fillText('PROVISIONS', 25, FIELD.h + 2.5); c.fillText('NO URINATE HERE', 75, FIELD.h + 2.5);
}

/** A netted goal seen from above: `back` is the way its net runs. */
function goal(c: CanvasRenderingContext2D, y: number, half: number, back: number, poles: number) {
  const x = FIELD.w / 2 - half, w = half * 2, top = back * GOAL.top, deep = back * GOAL.depth;
  if (poles) { // two markers, no net
    for (const at of [x, x + w]) circle(c, at, y, poles === 4 ? 1.5 : 1.1, ['', '#c9a04a', '#9a968d', '#d8552f', '#1b1b1d', '#c4512f'][poles]!);
    return;
  }
  rect(c, x + 0.8, Math.min(y, y + deep) + 1, w, GOAL.depth, 'rgba(0,0,0,.2)');
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.18; c.beginPath();
  for (let i = 1.4; i < w; i += 1.4) { c.moveTo(x + i, y); c.lineTo(x + i, y + deep); }
  for (let i = 1.2; i < GOAL.depth; i += 1.2) { c.moveTo(x, y + back * i); c.lineTo(x + w, y + back * i); }
  c.stroke();
  c.strokeStyle = '#f4f2ec'; c.lineWidth = 0.7; c.lineCap = 'round'; c.beginPath();
  for (const at of [x, x + w]) { c.moveTo(at, y); c.lineTo(at, y + deep); }
  c.moveTo(x, y + deep); c.lineTo(x + w, y + deep);
  c.moveTo(x, y + top); c.lineTo(x + w, y + top);
  c.stroke();
  c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); // the bar
  for (const at of [x, x + w]) circle(c, at, y, 0.95, '#fff');
}

function player(c: CanvasRenderingContext2D, p: Player, mine: boolean, k: Kit) {
  const { x, y } = p.pos;
  const swing = Math.sin(p.step * 0.55) * 1.6;
  const fx = p.face.x, fy = p.face.y, sx = -fy, sy = fx;
  circle(c, x + 1, y + 1.4, PLAYER_R, 'rgba(0,0,0,.25)');
  if (mine) { c.beginPath(); c.arc(x, y, PLAYER_R + 1.7, 0, Math.PI * 2); c.strokeStyle = '#fff'; c.lineWidth = 0.8; c.stroke(); }
  for (const [side, s] of [[1, swing], [-1, -swing]]) circle(c, x + sx * side * 1.5 + fx * s, y + sy * side * 1.5 + fy * s, 1.15, '#22170f'); // feet
  circle(c, x, y, PLAYER_R, k.main);
  // the second colour, roughly as the shirt wears it
  if (k.pattern !== 'plain') {
    c.save(); c.beginPath(); c.arc(x, y, PLAYER_R, 0, Math.PI * 2); c.clip(); c.fillStyle = k.second;
    const r = PLAYER_R;
    if (k.pattern === 'halves') c.fillRect(x, y - r, r, r * 2);
    else if (k.pattern === 'quarters') { c.fillRect(x, y - r, r, r); c.fillRect(x - r, y, r, r); }
    else if (k.pattern === 'sleeves') { c.fillRect(x - r, y - r, 1.3, r * 2); c.fillRect(x + r - 1.3, y - r, 1.3, r * 2); }
    else if (k.pattern === 'yoke') c.fillRect(x - r, y - r, r * 2, r * 0.7);
    else if (k.pattern === 'trim') { c.lineWidth = 1.2; c.strokeStyle = k.second; c.beginPath(); c.arc(x, y, r - 0.4, 0, Math.PI * 2); c.stroke(); }
    else { const g = c.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0.35, k.main); g.addColorStop(0.95, k.second); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.restore();
  }
  circle(c, x + fx * 0.5, y + fy * 0.5, 1.9, SKIN[(p.slot + p.team * 2) % SKIN.length]);
  circle(c, x + fx * 0.1, y + fy * 0.1, 1.45, '#17100b'); // hair
  if (p.stun > 0) { c.fillStyle = '#fff'; c.font = '700 3px system-ui'; c.textAlign = 'center'; c.fillText('✶', x + 3, y - 3); }
}

/** The square and its four goals, or the neighbourhood's walls, kiosk and trees, seen from above. */
function streetGround(c: CanvasRenderingContext2D, a: Arena, poles: number) {
  if (a.kind === 'corners') {
    c.strokeStyle = '#efe6d3'; c.lineWidth = 0.6;
    c.strokeRect(SQUARE.x0, SQUARE.y0, SQUARE.x1 - SQUARE.x0, SQUARE.y1 - SQUARE.y0);
    CORNER_GOALS.forEach((g, i) => {
      if (!a.open[i]) return;
      const w = g.in.x ? 3 : HALF * 2, d = g.in.x ? HALF * 2 : 3;
      rect(c, g.at.x - w / 2, g.at.y - d / 2, w, d, CORNER_COLOURS[i]!);
      // and the two poles themselves
      for (const end of [-1, 1]) circle(c, g.at.x + (g.in.x ? 0 : end * HALF), g.at.y + (g.in.x ? end * HALF : 0), 1.3, ['#f4f4f0', '#c9a55a', '#8d8a83', '#3a6fd0', '#1c1c1c', '#b5512f'][poles] ?? '#f4f4f0');
    });
    return;
  }
  const paint = { kiosk: '#2f6a8a', wall: '#d9c9a0', tree: '#3f7a35', barrel: '#2f6fa8', bike: '#1f4c8c' };
  for (const t of a.things) {
    if (t.kind === 'tree') circle(c, t.x, t.y, t.w, paint.tree);
    else rect(c, t.x - t.w / 2, t.y - t.d / 2, t.w, t.d, paint[t.kind]);
  }
}

export function draw(canvas: HTMLCanvasElement, s: State, kits: readonly Kit[]) {
  const c = canvas.getContext('2d')!;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
  const VIEW = view(), scale = Math.min(cw / VIEW.w, ch / VIEW.h);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ((cw - VIEW.w * scale) / 2 - VIEW.x * scale), dpr * ((ch - VIEW.h * scale) / 2 - VIEW.y * scale));

  ground(c, s);
  if (s.arena) streetGround(c, s.arena, s.rules.poles);
  else {
    goal(c, FIELD.h - GOAL.inset, s.rules.goalHalf, 1, s.rules.poles);
    goal(c, GOAL.inset, s.rules.goalHalf, -1, s.rules.poles);
  }
  s.players.forEach((p, i) => player(c, p, i === s.active || i === s.friend?.active, kits[p.team]));
  const b = s.ball.pos;
  circle(c, b.x + 0.6, b.y + 0.9, BALL_R, 'rgba(0,0,0,.3)');
  circle(c, b.x, b.y, BALL_R, '#fbf7ee'); circle(c, b.x - 0.35, b.y - 0.3, 0.55, '#1a1a1a');

  // evening falls as the match runs out
  const dusk = s.suddenDeath ? 0.5 : clamp((1 - s.time / s.rules.matchSeconds - 0.5) * 0.8, 0, 0.4);
  if (dusk > 0 && !s.arena) rect(c, VIEW.x, VIEW.y, VIEW.w, VIEW.h, `rgba(24,18,70,${dusk})`);

  if (s.message) {
    c.font = '800 6.4px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(s.message).width + 8;
    rect(c, FIELD.w / 2 - w / 2, FIELD.h * 0.36 - 6, w, 12, 'rgba(20,12,6,.82)');
    c.fillStyle = '#ffd84d'; c.fillText(s.message, FIELD.w / 2, FIELD.h * 0.36);
  }
}
