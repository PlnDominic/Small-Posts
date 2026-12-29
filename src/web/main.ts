import { createState, step, noControls, type State, type GameEvent } from '../game/sim';
import { rules, type Difficulty } from '../game/rules';
import { draw } from './render';
import { createView3D, NAMES } from './three/render3d';
import { createInput } from './input';
import { play, toggleMute, unlockAudio } from './audio';
import { sideOn } from './three/sideOn';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('pitch');
const menu = $('menu');
const view = createView3D(canvas, rules.teamSize);
if (!view) $('game').classList.add('flat');
const input = createInput($('pad'), $('knob'), $('shoot'), $('pass'));

let state: State = createState('normal');
let running = false, paused = false, last = 0, acc = 0;
const STEP = 1 / 60;

function start(level: Difficulty) {
  unlockAudio();
  state = createState(level);
  running = true; paused = false; menu.hidden = true;
  input.read(false);
}

function showMenu(title: string, sub: string, resume = false) {
  $('menu-title').textContent = title;
  $('menu-sub').textContent = sub;
  $('resume').hidden = !resume;
  menu.hidden = false;
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-level]'))
  b.addEventListener('click', () => start(b.dataset.level as Difficulty));
$('resume').addEventListener('click', () => { paused = false; menu.hidden = true; });
$('pause').addEventListener('click', () => { if (running) { paused = true; showMenu('Water break', 'Or pick a side and start again', true); } });
$('mute').addEventListener('click', () => { $('mute').textContent = toggleMute() ? 'Sound off' : 'Sound on'; });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) $('pause').click(); });

function hud() {
  $('score-you').textContent = String(state.score[0]);
  $('score-them').textContent = String(state.score[1]);
  const t = Math.ceil(state.time);
  $('clock').textContent = state.suddenDeath ? 'Next goal wins' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const banner = $('banner');
  banner.textContent = view && running ? state.message : '';
  $('who').textContent = NAMES[0][state.players[state.active].slot];
  const haveBall = state.ball.owner === state.players[state.active];
  $('shoot').textContent = haveBall ? 'Shoot' : 'Tackle';
  $('pass').textContent = haveBall ? 'Pass' : 'Switch';
  $('shoot').style.setProperty('--charge', String(input.charge()));
}

let pending: GameEvent[] = [];

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  acc += dt; last = now;
  while (acc >= STEP) {
    acc -= STEP;
    if (!running || paused) continue;
    const controls = state.phase === 'play' ? input.read(state.ball.owner === state.players[state.active]) : (input.read(false), noControls());
    // the 3D camera is on the touchline: screen right is up the pitch
    if (view) controls.move = sideOn(controls.move);
    step(state, controls, STEP);
    state.events.forEach(play);
    pending.push(...state.events);
    if ((state.phase as string) === 'over') {
      running = false;
      const [a, b] = state.score;
      showMenu(a > b ? 'You win!' : 'You lose', `${a} - ${b}. ${a > b ? 'Winners stay.' : 'Loser fetches the ball.'} Play again?`);
    }
  }
  // the view sees every event since its last frame, not just the last step's
  if (view) { state.events = pending; view.draw(state, paused ? 0 : dt); } else draw(canvas, state);
  state.events = []; pending = [];
  hud();
  requestAnimationFrame(frame);
}

$('rules-line').textContent = `${rules.teamSize}-a-side. No keeper, no referee, no offside. First to ${rules.goalsToWin}.`;
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
