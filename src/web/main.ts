import { createState, step, noControls, type State, type GameEvent } from '../game/sim';
import { rules, difficulty, type Difficulty } from '../game/rules';
import { draw } from './render';
import { createView3D, NAMES, BALLS } from './three/render3d';
import { WEATHERS, type Weather } from './three/weather';
import { toPitch } from './three/heading';
import { capture, blend, type Frame } from './frames';
import { drawMap } from './minimap';
import { createInput } from './input';
import { play, toggleMute, unlockAudio, ambience } from './audio';
import { squads } from '../game/squad';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('pitch'), map = $<HTMLCanvasElement>('map');
const view = createView3D(canvas, rules.teamSize);
if (!view) $('game').classList.add('flat');
const input = createInput($('pad'), $('knob'), $('shoot'), $('pass'), $('through'));

// ---- match setup ----
const options = {
  level: [['small', difficulty.small.label], ['normal', difficulty.normal.label], ['senior', difficulty.senior.label]],
  goals: [[3, 'First to 3'], [5, 'First to 5'], [2, 'First to 2']],
  length: [[150, '2 min 30'], [240, '4 min'], [90, '1 min 30']],
  camera: [[1, 'Close'], [1.45, 'Wide']],
  weather: WEATHERS.map((w) => [w, w]),
  keeper: [[0, 'No keeper'], [1, 'Keeper in goal']],
  sound: [[1, 'On'], [0, 'Off']],
} as const;
type Key = keyof typeof options;
const pick: Record<Key, number> = { level: 1, goals: 0, length: 0, camera: 0, sound: 0, weather: 0, keeper: 0 };
let ballStyle = 0;
const value = (k: Key) => options[k][pick[k]][0];
const label = (k: Key) => options[k][pick[k]][1];

function refreshSetup() {
  for (const row of document.querySelectorAll<HTMLElement>('[data-option]')) row.querySelector('b')!.textContent = label(row.dataset.option as Key);
  $('ball-name').textContent = BALLS[ballStyle].name;
  document.querySelectorAll<HTMLElement>('.ball-card').forEach((c, i) => c.setAttribute('aria-pressed', String(i === ballStyle)));
  $('ball-note').textContent = BALLS[ballStyle].note;
  view?.setBall(ballStyle);
  view?.setZoom(value('camera') as number);
  view?.setWeather(value('weather') as Weather);
}
function cycle(k: Key) {
  pick[k] = (pick[k] + 1) % options[k].length;
  if (k === 'sound') toggleMute();
  refreshSetup();
}
for (const row of document.querySelectorAll<HTMLElement>('[data-option]')) row.addEventListener('click', () => cycle(row.dataset.option as Key));
for (const tab of document.querySelectorAll<HTMLElement>('[data-tab]'))
  tab.addEventListener('click', () => {
    for (const t of document.querySelectorAll<HTMLElement>('[data-tab]')) t.setAttribute('aria-selected', String(t === tab));
    for (const panel of document.querySelectorAll<HTMLElement>('[data-panel]')) panel.hidden = panel.dataset.panel !== tab.dataset.tab;
  });
BALLS.forEach((ball, i) => {
  const card = document.createElement('button');
  card.type = 'button'; card.className = 'ball-card';
  card.innerHTML = `<span style="--base:${ball.base};--mark:${ball.mark}"></span>${ball.name}`;
  card.addEventListener('click', () => { ballStyle = i; refreshSetup(); });
  $('balls').append(card);
});
$('ball-row').addEventListener('click', () => { $('balls-sheet').hidden = false; });
$('balls-done').addEventListener('click', () => { $('balls-sheet').hidden = true; });

// ---- match ----
let state: State = createState('normal');
let running = false, paused = false, picking = false, last = 0, acc = 0;
let previous: Frame = capture(state), current: Frame = previous;
let history: Frame[] = [];
let replay: { frames: Frame[]; at: number } | null = null;
let pending: GameEvent[] = [];
const STEP = 1 / 60;

function start() {
  unlockAudio();
  state = createState(value('level') as Difficulty, Math.random, { ...rules, goalsToWin: value('goals') as number, matchSeconds: value('length') as number, keeper: value('keeper') === 1 });
  running = true; paused = false; picking = false; replay = null; history = [];
  previous = current = capture(state);
  $('menu').hidden = true; $('result').textContent = '';
  input.read(false);
}
$('kickoff').addEventListener('click', start);
$('resume').addEventListener('click', () => { paused = false; $('menu').hidden = true; });
$('pause').addEventListener('click', () => {
  if (!running) return;
  paused = true; $('resume').hidden = false; $('kickoff').textContent = 'Start again'; $('menu').hidden = false;
});
$('camera').addEventListener('click', () => cycle('camera'));
$('skip').addEventListener('click', () => { replay = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && running) $('pause').click(); });

// ---- set pieces: choose who takes it ----
const yourSetPiece = () => running && !replay && state.kickoff === 0 && (state.phase === 'ready' || state.phase === 'gutter');
const slotName = (slot: number) => `${slot + 7} ${NAMES[0][slot]}`;
const card = (slot: number) => { const p = squads[0][slot]; return `${slotName(slot)} · ${p.role} · pace ${p.pace} shot ${p.shot} pass ${p.pass}`; };
$('squad').textContent = squads[0].slice(0, rules.teamSize).map((_, slot) => card(slot)).join('\n');
$('kicker').addEventListener('click', () => { picking = !picking; $('kicker-list').hidden = !picking; });
for (let slot = 0; slot < rules.teamSize; slot++) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = card(slot);
  b.addEventListener('click', () => { state.taker = slot; picking = false; $('kicker-list').hidden = true; });
  $('kicker-list').append(b);
}

// short shouts from the touchline
const CALLS: Partial<Record<GameEvent, string[]>> = {
  kick: ['He shoots!', 'Hit am!', 'Chale, look shot!'],
  tackle: ['Clean tackle!', 'He take am!', 'Ei, strong man!'],
  stone: ['Off the stone!', 'So close!'],
  save: ['What a save!', 'Keeper!', 'He catch am!'],
  foul: ['Foul! From behind!', 'Ref no dey, but that be foul!'],
  goat: ['Goat on the pitch!'],
};
let callText = '', callUntil = 0;
function shout(e: GameEvent) {
  const lines = CALLS[e];
  if (!lines || (performance.now() < callUntil && e !== 'save' && e !== 'foul')) return;
  callText = lines[Math.floor(Math.random() * lines.length)]; callUntil = performance.now() + 1400;
}

function hud() {
  $('score-you').textContent = String(state.score[0]);
  $('score-them').textContent = String(state.score[1]);
  const t = Math.ceil(state.time);
  $('clock').textContent = state.suddenDeath ? 'NEXT GOAL' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('target').textContent = `TO ${state.rules.goalsToWin}`;
  const haveBall = state.ball.owner === state.players[state.active];
  $('shoot').textContent = haveBall ? 'Shoot' : 'Tackle';
  $('pass').textContent = haveBall ? 'Pass' : 'Switch';
  $('through').textContent = 'Through';
  $('through').classList.toggle('off', !haveBall);
  $('shoot').style.setProperty('--charge', String(input.charge()));
  $('banner').textContent = view && running && !replay ? state.message : '';
  $('who').textContent = NAMES[0][state.players[state.active].slot];
  const set = yourSetPiece();
  $('kicker').hidden = !set;
  if (!set && picking) { picking = false; $('kicker-list').hidden = true; }
  $('kicker-name').textContent = slotName(state.taker ?? 0);
  $('replay').hidden = !replay;
  $('energy').style.setProperty('--left', String(state.players[state.active].energy));
  $('call').textContent = running && !replay && performance.now() < callUntil ? callText : '';
}

function end() {
  running = false;
  const [a, b] = state.score;
  $('result').textContent = `${a > b ? 'You win' : 'You lose'} ${a} - ${b}. ${a > b ? 'Winners stay.' : 'Loser fetches the ball.'}`;
  $('resume').hidden = true; $('kickoff').textContent = 'Play again'; $('menu').hidden = false;
}

function tick() {
  if (!running || paused || picking) return;
  if (replay) {
    replay.at += 0.6; // slow motion
    if (replay.at >= replay.frames.length - 1) replay = null;
    return;
  }
  const controls = state.phase === 'play' ? input.read(state.ball.owner === state.players[state.active])
    : state.phase === 'ready' && state.kickoff === 0 ? input.read(false) : (input.read(false), noControls());
  // stick directions are screen directions: turn them by the way the camera faces
  if (view) controls.move = toPitch(controls.move, view.heading());
  const was = state.phase;
  step(state, controls, STEP);
  state.events.forEach(play);
  state.events.forEach(shout);
  pending.push(...state.events);
  previous = current; current = capture(state);
  if (was === 'play') { history.push(current); if (history.length > 200) history.shift(); }
  if (state.events.includes('goal')) {
    // the last three seconds, then a short hold on the ball in the net
    replay = { frames: [...history.slice(-180), ...Array(20).fill(current)], at: 0 };
    const who = state.players[state.scorer];
    const elapsed = Math.max(0, Math.floor(state.rules.matchSeconds - state.time));
    $('scorer').textContent = `${NAMES[who.team][who.slot]} · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
    $('scorer-team').textContent = who.team === 0 ? 'BLUE' : 'RED';
    history = [];
  }
  if ((state.phase as string) === 'over' && !replay) end();
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  acc += dt; last = now;
  while (acc >= STEP) { acc -= STEP; tick(); }
  if (running && !replay && state.phase === 'over') end();
  let shown: State;
  if (replay) {
    const i = Math.floor(replay.at);
    shown = { ...blend(state, replay.frames[i], replay.frames[i + 1], replay.at - i), message: '', phase: 'play', events: replay.frames[i].events };
  } else {
    // draw part-way between the last two physics steps, so motion does not stutter
    shown = { ...blend(state, previous, current, acc / STEP), events: pending };
  }
  view?.setReplay(!!replay);
  ambience(running && !paused && !document.hidden);
  if (view) view.draw(shown, paused || picking ? 0 : replay ? dt * 0.6 : dt); else draw(canvas, shown);
  pending = [];
  drawMap(map, shown);
  hud();
  requestAnimationFrame(frame);
}

refreshSetup();
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
