// Everything the player can choose, and how it is remembered on this device.
import { difficulty, FORMATIONS, TIMED } from '../game/rules';
import { PARKS } from './three/park';
import { WEATHERS } from './three/weather';
import { BALLS } from './three/render3d';
import { KITS, BIBS } from './kits';

type List = readonly (readonly [string | number, string])[];
const onOff: List = [[1, 'On'], [0, 'Off']];
export type Control = 'arrows' | 'switch' | 'choices' | 'slider';
export interface Option { label: string; help: string; list: List; as: Control; start: number }
const o = (label: string, help: string, list: List, as: Control = list === onOff ? 'switch' : 'arrows', start = 0): Option => ({ label, help, list, as, start });

export const OPTIONS = {
  // match
  level: o('Opponents', 'How good the other side is.', [['small', difficulty.small.label], ['normal', difficulty.normal.label], ['senior', difficulty.senior.label], ['expert', difficulty.expert.label]]),
  // a new name, so a phone that saved the old choice starts on the timed match
  win: o('Winner', 'Most goals when the time is up, or end early at a goal target.', [[TIMED, 'Most goals'], [3, 'First to 3'], [5, 'First to 5'], [2, 'First to 2'], [1, 'Golden goal']]),
  length: o('Match time', 'When time is up, more goals wins. Level? Next goal wins.', [[150, '2 min 30'], [240, '4 min'], [90, '1 min 30'], [360, '6 min']]),
  players: o('Players', 'How many on each side.', [[3, '3 a side'], [4, '4 a side'], [5, '5 a side'], [1, '1 a side'], [2, '2 a side']]),
  pitch: o('Pitch size', 'Auto gives more players more room.', [[-1, 'Auto'], [0, 'Small'], [1, 'Medium'], [2, 'Big'], [3, 'Very big']]),
  park: o('Place', 'Three parks and five towns.', PARKS),
  poles: o('Poles', 'What the goals are made of.', [[0, 'Pipes and net'], [1, 'Bamboo sticks'], [2, 'Stones'], [3, 'Sandals'], [4, 'Old tyres'], [5, 'Bricks']]),
  wear: o('Clothes', 'Each player’s own jersey, one kit a side, or street clothes.', [[2, 'Own jerseys'], [0, 'Team kits'], [1, 'Street clothes']]),
  time: o('Time', 'Night matches are under floodlights.', [[0, 'Afternoon'], [1, 'Night']]),
  weather: o('Weather', 'Rain makes the ground dark and shiny.', WEATHERS.map((w) => [w, w] as const)),
  ball: o('Ball', 'Pick the ball you want to play with.', BALLS.map((b, i) => [i, b.name] as const)),
  bibs: o('Your bibs', 'A bib over your whole side’s jerseys. For one player at a time, use My squad.', BIBS.map((b, i) => [i, i ? b.name : 'As each picks'] as const)),
  kit: o('Your kit', 'Your side’s shirts, shorts and socks.', KITS.map((k, i) => [i, k.name] as const), 'arrows', KITS.findIndex(k => k.name === 'Ivory')),
  rival: o('Their kit', 'A kit that looks like yours is never worn against you.', [[-1, 'Surprise me'], ...KITS.map((k, i) => [i, k.name] as const)]),
  // rules
  preset: o('Rules', 'A ready-made set, or your own.', [['street', 'Traditional'], ['formal', 'Small-sided'], ['own', 'Your own']]),
  // a new name, so a phone that saved the old choice starts on narrow poles
  goalWidth: o('Goal width', 'The gap between the two posts.', [[5.6, 'Normal'], [7.8, 'Wide'], [4.2, 'Narrow']], undefined, 2),
  keeper: o('Goal', 'Traditional small poles has no keeper.', [[0, 'No keeper'], [1, 'Keeper in goal']]),
  fouls: o('Fouls', 'A tackle from behind gives a free kick.', onOff),
  penalty: o('Foul near goal', 'What a foul close to goal gives.', [[0, 'Free kick only'], [15.2, '15 feet']]),
  goalkick: o('Past the goal line', 'When the attackers put it wide.', [[1, 'Goal kick'], [0, 'Play on']]),
  gutter: o('Touchline', 'Gutter on the side, or a kerb you can play off.', [[1, 'Gutter: kick-in'], [0, 'Play off the kerb']]),
  half: o('Half-time', 'A break to rest and change players.', onOff),
  // tactics, for your side
  // the shapes on offer follow the number a side
  formation: { label: 'Formation', help: 'Your shape, counted from the back.', as: 'arrows' as Control, start: 0,
    get list(): List { return FORMATIONS[value('players') as number]!.map((f, i) => [i, f] as const); } },
  defence: o('Defending', 'How your side wins it back.', [[0, 'Balanced'], [1, 'High press'], [2, 'Sit back']]),
  attack: o('Attacking', 'How your side goes forward.', [[0, 'Balanced'], [1, 'Short passing'], [2, 'Long balls'], [3, 'Down the wings']]),
  // display
  theme: o('Theme', 'Dark or light menus. Auto follows your phone.', [[0, 'Auto'], [1, 'Dark'], [2, 'Light']], 'choices'),
  angle: o('Camera angle', 'Where you watch from. The stick always follows the screen.', [[0, 'Side on'], [1, 'Broadcast'], [2, 'Follow'], [3, 'Behind goal']]),
  // a new name, so a phone that saved the old close view starts wide
  zoom: o('Zoom', 'Close like a phone video, or more of the pitch.', [[1, 'Close'], [1.45, 'Wide']], 'choices', 1),
  graphics: o('Graphics', 'High starts sharpest and eases off if the game lags. Auto starts lighter on phones. Fast saves battery.', [[0, 'Auto'], [1, 'High'], [2, 'Fast']], 'choices', 1),
  map: o('Map', 'The small map of the pitch.', onOff),
  names: o('Player name', 'The name over the player you control.', onOff),
  arrow: o('Goal arrow', 'Points to the goal when it is out of view.', onOff),
  replays: o('Goal replays', 'Slow motion after every goal.', onOff),
  // sound
  loud: o('Volume', 'Match sounds and menu music.', Array.from({ length: 11 }, (_, i) => [i / 10, i ? `${i * 10}%` : 'Off'] as const), 'slider', 10),
  crowd: o('Crowd and drums', 'Voices, claps, bell and drums while you play.', onOff),
  music: o('Music', 'Highlife songs on the menus and as a game starts, made for this game.', onOff),
  // controls
  assist: o('Play', 'Assisted aims passes and shots and keeps the ball close. Manual is all your own thumbs.', [[1, 'Assisted'], [0, 'Manual']], 'choices'),
  buttons: o('Button size', 'Stick and buttons.', [[0.86, 'Small'], [1, 'Normal'], [1.18, 'Large']], 'slider', 1),
  reports: o('Crash reports', 'If the game breaks, send what broke. No name, nothing about you.', onOff),
  side: o('Stick side', 'Put the stick under the thumb you like.', [[0, 'Left'], [1, 'Right']], 'choices'),
} satisfies Record<string, Option>;
export type Key = keyof typeof OPTIONS;

export const SECTIONS = {
  match: ['level', 'win', 'length', 'players', 'keeper', 'pitch', 'park', 'poles', 'time', 'weather', 'ball', 'wear', 'kit', 'bibs', 'rival'],
  corners: ['poles'],
  rules: ['preset', 'goalWidth', 'keeper', 'fouls', 'penalty', 'goalkick', 'gutter', 'half'],
  tactics: ['formation', 'defence', 'attack'],
  display: ['theme', 'angle', 'zoom', 'graphics', 'map', 'names', 'arrow', 'replays'],
  sound: ['loud', 'crowd', 'music'],
  controls: ['assist', 'buttons', 'side', 'reports'],
} satisfies Record<string, Key[]>;

// what each ready-made set of rules chooses (as positions in the lists above)
const PRESETS: Partial<Record<Key, number>>[] = [
  { goalWidth: 2, keeper: 0, fouls: 0, penalty: 0, goalkick: 0, gutter: 0 },
  { goalWidth: 1, keeper: 1, fouls: 0, penalty: 1, goalkick: 0, gutter: 0 },
];

const SAVED = 'small-poles-settings';
const pick = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, 0])) as Record<Key, number>;
for (const k of Object.keys(pick) as Key[]) pick[k] = OPTIONS[k].start;
pick.level = 0; // small boys to begin with

/** Anything odd that is read back is ignored. */
export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Record<string, unknown>;
    for (const k of Object.keys(OPTIONS) as Key[]) {
      const n = saved?.[k];
      if (Number.isInteger(n) && (n as number) >= 0 && (n as number) < OPTIONS[k].list.length) pick[k] = n as number;
    }
    // High became the starting choice: a phone that had only ever saved Auto moves up once; Fast stays
    if (saved.sharp === undefined && pick.graphics === 0) pick.graphics = 1;
    // the opponents everyone started with were too strong: a choice saved before assisted play came starts again
    if (saved.level === 1 && saved.assist === undefined) pick.level = 0;
    // choices made before the sliders
    if (saved.loud === undefined && (saved.sound === 1 || saved.volume === 2)) pick.loud = 0;
    else if (saved.loud === undefined && saved.volume === 1) pick.loud = 5;
    if (saved.buttons === undefined && (saved.size === 1 || saved.size === 2)) pick.buttons = saved.size === 1 ? 2 : 0;
  } catch { /* no storage here */ }
}
function save() {
  try { localStorage.setItem(SAVED, JSON.stringify({ ...pick, sharp: 1 })); } catch { /* kept for this visit only */ }
}
const matching = () => { const i = PRESETS.findIndex((p) => Object.entries(p).every(([k, v]) => pick[k as Key] === v)); return i < 0 ? 2 : i; };

/** Whether a setting can take this value: for anything that comes from another phone. */
export const offers = (k: Key, v: unknown) => OPTIONS[k].list.some(([x]) => x === v);
// a formation chosen for more players wraps round when there are fewer
export const at = (k: Key) => (k === 'preset' ? matching() : pick[k] % OPTIONS[k].list.length);
export const value = (k: Key): string | number => OPTIONS[k].list[at(k)]![0];
export const num = (k: Key) => value(k) as number;
export const label = (k: Key) => OPTIONS[k].list[at(k)]![1];
export function choose(k: Key, i: number) {
  if (k === 'preset') Object.assign(pick, PRESETS[i] ?? {});
  else pick[k] = Math.max(0, Math.min(OPTIONS[k].list.length - 1, Math.round(i)));
  save();
}
export function cycle(k: Key, by = 1) {
  if (k === 'preset') Object.assign(pick, PRESETS[matching() === 0 ? 1 : 0]);
  else pick[k] = (pick[k] + by + OPTIONS[k].list.length) % OPTIONS[k].list.length;
  save();
}
/** Put the screen, sound and control settings back; the match and rules are left alone. */
export function reset() {
  for (const k of [...SECTIONS.display, ...SECTIONS.sound, ...SECTIONS.controls]) pick[k as Key] = OPTIONS[k as Key].start;
  save();
}
