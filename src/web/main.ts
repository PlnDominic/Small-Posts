import { createState, step, noControls, type State, type GameEvent } from '../game/sim';
import { rules, difficulty, type Difficulty, type Rules } from '../game/rules';
import { draw } from './render';
import { createView3D, NAMES, BALLS } from './three/render3d';
import { WEATHERS, type Weather } from './three/weather';
import { PARKS, type Park } from './three/park';
import { HAIR, FACES, SKIN_TONES, SHIRTS, SHORTS, SOCKS, BOOTS, loadSquad, saveSquad, clean, type Custom } from './three/look';
import { toPitch } from './three/heading';
import { capture, blend, type Frame } from './frames';
import { drawMap } from './minimap';
import { createInput } from './input';
import { play, toggleMute, unlockAudio, ambience } from './audio';
import { squads } from '../game/squad';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('pitch'), map = $<HTMLCanvasElement>('map');
const view = createView3D(canvas);
if (!view) $('game').classList.add('flat');
const input = createInput($('pad'), $('knob'), $('shoot'), $('pass'), $('through'));

// ---- match setup ----
const options = {
  park: PARKS,
  time: [[0, 'Afternoon'], [1, 'Night']],
  level: [['small', difficulty.small.label], ['normal', difficulty.normal.label], ['senior', difficulty.senior.label], ['expert', difficulty.expert.label]],
  goals: [[3, 'First to 3'], [5, 'First to 5'], [2, 'First to 2'], [1, 'Golden goal']],
  length: [[150, '2 min 30'], [240, '4 min'], [90, '1 min 30']],
  preset: [['street', 'Traditional small poles'], ['formal', 'Small-sided with keeper'], ['own', 'Your own']],
  players: [[3, '3 a side'], [4, '4 a side'], [5, '5 a side'], [1, '1 a side'], [2, '2 a side']],
  width: [[6.5, 'Normal'], [9, 'Wide'], [4.5, 'Narrow']],
  keeper: [[0, 'No keeper'], [1, 'Keeper in goal']],
  fouls: [[1, 'On'], [0, 'Off']],
  penalty: [[0, 'Free kick only'], [15.2, '15 feet']],
  goalkick: [[1, 'Goal kick'], [0, 'Play on']],
  gutter: [[1, 'Gutter: kick-in'], [0, 'Play off the kerb']],
  life: [[1, 'Goat and taxi'], [0, 'Clear street']],
  camera: [[1, 'Close'], [1.45, 'Wide']],
  weather: WEATHERS.map((w) => [w, w]),
  sound: [[1, 'On'], [0, 'Off']],
} as const;
type Key = keyof typeof options;
const pick = Object.fromEntries(Object.keys(options).map((k) => [k, 0])) as Record<Key, number>;
pick.level = 1; // start against the middle side, the area boys
// what each ready-made set of rules chooses (as positions in the lists above)
const PRESETS: Partial<Record<Key, number>>[] = [
  { width: 0, keeper: 0, fouls: 0, penalty: 0, goalkick: 0, gutter: 0, life: 0 },
  { width: 1, keeper: 1, fouls: 0, penalty: 1, goalkick: 0, gutter: 0, life: 1 },
];
// settings are remembered on this device; anything odd that is read back is ignored
const SAVED = 'small-poles-settings';
try {
  const saved = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Record<string, unknown>;
  for (const k of Object.keys(options) as Key[]) {
    const n = saved?.[k];
    if (Number.isInteger(n) && (n as number) >= 0 && (n as number) < options[k].length) pick[k] = n as number;
  }
} catch { /* no storage here */ }
const matching = () => { const i = PRESETS.findIndex((p) => Object.entries(p).every(([k, v]) => pick[k as Key] === v)); return i < 0 ? 2 : i; };
let ballStyle = 0;
const value = (k: Key) => options[k][pick[k]][0];
const num = (k: Key) => value(k) as number;
const label = (k: Key) => options[k][pick[k]][1];

function refreshSetup() {
  pick.preset = matching();
  for (const row of document.querySelectorAll<HTMLElement>('[data-option]')) row.querySelector('b')!.textContent = label(row.dataset.option as Key);
  $('ball-name').textContent = BALLS[ballStyle].name;
  document.querySelectorAll<HTMLElement>('.ball-card').forEach((c, i) => c.setAttribute('aria-pressed', String(i === ballStyle)));
  $('ball-note').textContent = BALLS[ballStyle].note;
  view?.setBall(ballStyle);
  view?.setZoom(value('camera') as number);
  view?.setWeather(value('weather') as Weather);
  view?.setPark(value('park') as Park, num('time') === 1);
}
function cycle(k: Key) {
  if (k === 'preset') Object.assign(pick, PRESETS[pick.preset === 0 ? 1 : 0]);
  else pick[k] = (pick[k] + 1) % options[k].length;
  if (k === 'sound') toggleMute();
  try { localStorage.setItem(SAVED, JSON.stringify(pick)); } catch { /* kept for this visit only */ }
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
  const keeper = num('keeper') === 1, life = num('life') === 1;
  const played: Rules = {
    ...rules, goalsToWin: num('goals'), matchSeconds: num('length'), teamSize: num('players'), goalHalf: num('width'),
    keeper, noKeeper: !keeper, fouls: num('fouls') === 1, penalty: num('penalty'), goalKick: num('goalkick') === 1, gutter: num('gutter') === 1,
    goat: life, carEvery: life ? rules.carEvery : [1e9, 1e9],
  };
  state = createState(value('level') as Difficulty, Math.random, played);
  [...$('kicker-list').children].forEach((b, slot) => ((b as HTMLElement).hidden = slot >= played.teamSize));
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

const slotName = (slot: number) => `${mine[slot].number} ${NAMES[0][slot]}`;

// ---- your squad: names, numbers and looks, kept on this device ----
const mine = loadSquad();
if (value('sound') === 0) toggleMute();
let editing = 0;
const WORDS: Partial<Record<keyof Custom, (n: number) => string>> = {
  hair: (n) => HAIR[n], face: (n) => FACES[n], skin: (n) => `Tone ${n + 1}`,
};
const SWATCH: Partial<Record<keyof Custom, string[]>> = { skin: SKIN_TONES, shirt: SHIRTS, shorts: SHORTS, socks: SOCKS, boots: BOOTS };
const SIZES: Partial<Record<keyof Custom, number>> = { hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, shirt: SHIRTS.length, shorts: SHORTS.length, socks: SOCKS.length, boots: BOOTS.length };
function showSquad() {
  const c = mine[editing];
  NAMES[0].forEach((_, i) => (NAMES[0][i] = mine[i].name));
  $('edit-who').textContent = `${c.number} ${c.name} · ${squads[0][editing].role} · pace ${squads[0][editing].pace} shot ${squads[0][editing].shot} pass ${squads[0][editing].pass}`;
  $<HTMLInputElement>('edit-name').value = c.name;
  for (const row of document.querySelectorAll<HTMLElement>('[data-look]')) {
    const key = row.dataset.look as keyof Custom, value = c[key] as number, out = row.querySelector('b')!;
    out.textContent = WORDS[key]?.(value) ?? (key === 'number' ? String(value) : '');
    out.style.background = key !== 'skin' && SWATCH[key] ? SWATCH[key]![value] : key === 'skin' ? SKIN_TONES[value] : '';
    out.classList.toggle('swatch', !!SWATCH[key]);
  }
  [...$('kicker-list').children].forEach((b, slot) => (b.textContent = slotName(slot)));
}
function change(next: Partial<Custom>) {
  mine[editing] = clean({ ...mine[editing], ...next }, editing);
  // a kit is for the whole side
  for (const key of ['shirt', 'shorts', 'socks'] as const) if (key in next) mine.forEach((c) => (c[key] = mine[editing][key]));
  saveSquad(mine);
  mine.forEach((c, slot) => { if (slot === editing || 'shirt' in next || 'shorts' in next || 'socks' in next) view?.customise(slot, c); });
  showSquad();
}
for (const row of document.querySelectorAll<HTMLElement>('[data-look]'))
  row.addEventListener('click', () => {
    const key = row.dataset.look as keyof Custom;
    if (key === 'number') change({ number: (mine[editing].number % 99) + 1 });
    else change({ [key]: ((mine[editing][key] as number) + 1) % SIZES[key]! });
  });
$('edit-next').addEventListener('click', () => { editing = (editing + 1) % mine.length; showSquad(); });
$<HTMLInputElement>('edit-name').addEventListener('change', (e) => change({ name: (e.target as HTMLInputElement).value }));
for (let slot = 0; slot < mine.length; slot++) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = slotName(slot);
  b.addEventListener('click', () => { state.taker = slot; picking = false; $('kicker-list').hidden = true; });
  $('kicker-list').append(b);
}
mine.forEach((c, slot) => view?.customise(slot, c));
showSquad();

// ---- set pieces: choose who takes it ----
const yourSetPiece = () => running && !replay && state.kickoff === 0 && (state.phase === 'ready' || state.phase === 'gutter' || state.phase === 'goalkick');

$('kicker').addEventListener('click', () => { picking = !picking; $('kicker-list').hidden = !picking; });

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

// sideways shows twice as much of the pitch: ask once, and wait while they turn it
const upright = window.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
let stayUpright = false;
const mustTurn = () => !!view && !!upright?.matches && !stayUpright;
$('stay').addEventListener('click', () => { stayUpright = true; });

function hud() {
  $('turn').hidden = !(running && !paused && mustTurn());
  const off = view && running && !replay ? view.goalOff() : null;
  $('goal-arrow').hidden = !off;
  if (off) {
    $('goal-arrow').className = off.side;
    $('goal-arrow').textContent = off.side === 'right' ? `Goal ${off.metres} m ▶` : `◀ Goal ${off.metres} m`;
  }
  $('score-you').textContent = String(state.score[0]);
  $('score-them').textContent = String(state.score[1]);
  const t = Math.ceil(state.time);
  $('clock').textContent = state.suddenDeath ? 'NEXT GOAL' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('target').textContent = state.rules.goalsToWin === 1 ? 'GOLDEN' : `TO ${state.rules.goalsToWin}`;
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
  if (!running || paused || picking || mustTurn()) return;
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
