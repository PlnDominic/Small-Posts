import { createState, step, noControls, invite, substitute, secondHalf, pitchFor, bench, aerial, type State, type GameEvent, type Controls, LOFT_AT } from '../game/sim';
import { SIDES, YOU, ROUNDS, newCup, round, champion, alive, opponent, levelFor, record, readCup, type Cup } from '../game/tournament';
import { pack, unpack, cleanControls, hold, used, readSetup } from '../game/online';
import { canLink, hostLink, joinLink, findLink, type Link, type Handlers } from './link';
import { DRILLS, SHOTS, drill, newPractice, newBall, prepare as ready, check as tally, type Drill, type Practice } from '../game/practice';
import { STEPS, newLesson, prepare, check, finished, type Lesson } from '../game/lesson';
import { rules, TIMED, difficulty, type Difficulty, type Rules } from '../game/rules';
import { draw } from './render';
import { createView3D, NAMES } from './three/render3d';
import { block, isBlocked, playerId } from './block';
import type { Weather } from './three/weather';
import type { Park } from './three/park';
import { AVATARS, avatarIndex, BUILDS, HAIR, FACES, SKIN_TONES, BOOTS, loadSquad, saveSquad, loadTeam, saveTeam, clean, type Custom } from './three/look';
import { toPitch } from './three/heading';
import { capture, blend, turned, type Frame } from './frames';
import { drawMap } from './minimap';
import { createInput, KEYS } from './input';
import { report, tell, watch } from './report';
import { play, setVolume, setCrowd, unlockAudio, ambience, output } from './audio';
import { music, intro, hush } from './music';
import { moodOf } from '../game/crowd';
import { newLeague, record as recordDay, table, opponent as leagueRival, over as seasonOver, day as matchDay, readLeague, DAYS, type League } from '../game/league';
import { newShootout, shootoutStep, type Shootout } from '../game/shootout';
import { newStay, stayStep, type Stay } from '../game/stay';
import { newCorners, cornersStep, CORNER_COLOURS, LIVES, type Corners } from '../game/corners';
import { load, cycle, reset, value, num, label, offers, type Key } from './settings';
import { createMenu, type Screen } from './menu';
import { createAccount } from './account';
import { KITS, TEAM_COLOURS, cloth, clash, theirKit, type Kit, BIBS } from './kits';
import { BEARDS, EXTRAS, MAX_SIDE, SQUAD } from './three/look';
import { today, challenge, streak, finish } from '../game/daily';
import { squads, arrange, ROSTER, SIDE } from '../game/squad';
import { closeUpOpen, hasCloseUp, openCloseUp } from './closeup';
import { createCareerUI } from './career-ui';
import { keepMoment, caption, recordClip, shareClip, clipType, type Moment } from './highlights';
import './style.css';
import './menu.css';
import { tooSoon } from './three/pace';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('pitch'), map = $<HTMLCanvasElement>('map');
// if the 3D street cannot be built on this phone, the game is still played on the flat pitch
const view = (() => { try { return createView3D(canvas); } catch (e) { report(String((e as Error).message ?? e), String((e as Error).stack ?? '')); return null; } })();
if (!view) $('game').classList.add('flat');
const input = createInput($('pad'), $('knob'), $('shoot'), $('pass'), $('through'), $('extra'), () => (duo ? KEYS.left : KEYS.one));
const second = createInput($('pad2'), $('knob2'), $('shoot2'), $('pass2'), $('through2'), $('extra2'), () => KEYS.right);

// #frame=844x390 pins the game to that size, to look over a phone layout on a computer
const frameSize = location.hash.match(/^#frame=(\d{3,4})x(\d{3,4})/);
// &meter=pass:0.5 holds the power meter there, to look it over in a still picture
const still = location.hash.match(/&meter=(shoot|pass|through):([\d.]+)$/);
const pinned = still ? { kind: still[1] as 'shoot' | 'pass' | 'through', power: Math.min(1, Number(still[2])) } : null;
if (frameSize) Object.assign($('game').style, { width: `${frameSize[1]}px`, height: `${frameSize[2]}px` });

// ---- settings ----
load();
watch(() => num('reports') === 1, () => `${value('park')} · ${label('graphics')} · ${label('players')}`);
if (!view) report('No 3D on this device: showing the flat pitch');
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); // asks the phone to give the picture back
  report('The 3D picture was lost (webglcontextlost)');
  broke('Your phone took the picture away, often to save memory. It may come back by itself. If it does not, reload the game.');
});
canvas.addEventListener('webglcontextrestored', () => ($('broke').hidden = true));
const lightPhone = matchMedia('(prefers-color-scheme: light)');
/** Menus in dark or light; Auto goes with the phone. The match itself always looks the same. */
function theme() {
  $('menu').dataset.theme = num('theme') === 2 || (num('theme') === 0 && lightPhone.matches) ? 'light' : 'dark';
}
lightPhone.addEventListener('change', theme);
// the two sides' kits; theirs is a fresh surprise each match unless you choose it
let surprise = Math.random();
let kits: [Kit, Kit] = [KITS[0], KITS[1]];
// the community cup: kept on the device; `cupMatch` while one of its matches is on
let cup: Cup | null = null, cupMatch = false;
const CUP = 'small-poles-cup';
try { cup = readCup(JSON.parse(localStorage.getItem(CUP) ?? 'null')); } catch { /* none saved */ }
const keepCup = () => { try { localStorage.setItem(CUP, JSON.stringify(cup)); } catch { /* kept for this visit only */ } };
// the league season, kept the same way
let league: League | null = null, leagueMatch = false;
const LEAGUE = 'small-poles-league';
try { league = readLeague(JSON.parse(localStorage.getItem(LEAGUE) ?? 'null')); } catch { /* none saved */ }
const keepLeague = () => { try { localStorage.setItem(LEAGUE, JSON.stringify(league)); } catch { /* kept for this visit only */ } };
// street career: `careerMatch` while one of its matches is on; `ownGoals` are your own player's in it
let careerMatch = false, ownGoals = 0;
/** The invented side you are up against in a cup, league or career match. */
const rival = (): { name: string; kit: number } | null => {
  if (careerMatch) return career.rival();
  const n = cupMatch ? opponent(cup!) : leagueMatch ? leagueRival(league!) : null;
  return n !== null ? SIDES[n]! : null;
};
/** Own jerseys for this side? Not online, and a cup or league side wears its club's kit. */
const own = (team: number) => num('wear') === 2 && !net && !(team === 1 && (cupMatch || leagueMatch || careerMatch));
/** The bib your whole side has on, if any. Not online, where the two phones must agree on colours. */
const sideBib = () => (net ? BIBS[0] : BIBS[num('bibs')]!);
/** A side's colours for the score, the map and the flat picture: with own jerseys, blue and red. */
const flag = (team: number): Kit => (team === 0 && sideBib().color ? { ...kits[0]!, name: sideBib().name, main: sideBib().color, second: '#14213d', pattern: 'plain' } : own(team) ? { ...kits[team]!, name: ['Blue', 'Red'][team]!, main: TEAM_COLOURS[team]!, second: '#f4f4f0', pattern: 'plain', shorts: '#14213d' } : kits[team]!);
const flags = (): [Kit, Kit] => [flag(0), flag(1)];
const teamName = (team: number) => ((team === 1 ? rival()?.name : null) ?? flag(team).name).toUpperCase();
function dressSides() {
  const mine = KITS[num('kit')];
  const side = rival();
  const seen: Kit = sideBib().color ? { ...mine, main: sideBib().color, pattern: 'plain' } : mine; // they must not look like your bibs
  kits = [mine, theirKit(seen, side ? side.kit : num('rival'), surprise)];
  wear();
}
function wear() {
  view?.setClothes(num('wear') === 1);
  view?.setStreet(mini?.kind === 'stay');
  view?.setKits(...kits);
  view?.setOwn(!!mini || own(0), !!mini || own(1));
  view?.setBib(mini ? '' : sideBib().color);
  document.querySelector('.score .you')!.textContent = teamName(0);
  document.querySelector('.score .them')!.textContent = teamName(1);
  const bar = (kit: Kit) => `linear-gradient(90deg, ${kit.main} 50%, ${kit.second} 50%)`;
  $('game').style.setProperty('--you', bar(flag(0)));
  $('game').style.setProperty('--them', bar(flag(1)));
}
let greeted = false, wasRunning = false;
function apply() {
  theme();
  // changed from the pause screen: it counts at once (an online guest only draws the host's match)
  if (net?.role !== 'guest') state.rules = { ...state.rules, assist: num('assist') === 1, formation: num('formation'), defence: num('defence'), attack: num('attack') };
  dressSides();
  view?.setBall(num('ball'));
  view?.setZoom(num('zoom'));
  view?.setWeather(value('weather') as Weather);
  const home = careerMatch ? career.stage() : null;
  // a street game is never on the turf, and everyone wears their own shirt
  const ground = mini && value('park') === 'astro' ? 'sand' : null;
  view?.setPark((ground ?? home?.park ?? value('park')) as Park, home ? home.night : num('time') === 1);
  view?.setQuality(num('graphics'));
  view?.setNames(num('names') === 1);
  setVolume(num('loud'));
  setCrowd(num('crowd') === 1);
  $('game').style.setProperty('--size', String(value('buttons')));
  $('game').classList.toggle('mirrored', num('side') === 1);
  map.style.display = num('map') === 0 ? 'none' : '';
  // the little phone on the settings screen shows what each choice does
  const shot = $('preview').dataset;
  for (const k of ['map', 'names', 'arrow', 'replays', 'side', 'music', 'graphics'] as Key[]) shot[k] = String(value(k));
  $('preview').style.setProperty('--size', String(value('buttons')));
  $('preview').style.setProperty('--loud', String(value('loud')));
  $('preview-note').textContent = `${label('angle')} camera · ${['Auto graphics', 'Sharp, with glow', 'Light and fast'][num('graphics')]}`;
  $('play-note').textContent = learnt() ? `${label('players')} · ${label('level')} · ${label('park')} · ${label('length')}` : 'Starts with a short lesson';
}
const rulesNow = (): Rules => {
  const keeper = num('keeper') === 1, any = (n: number) => Math.floor(Math.random() * n);
  return {
    ...rules,
    // a different computer side each match, so it cannot be read
    foe: { formation: any(12), defence: any(3), attack: any(4) },
    goalsToWin: num('win'), matchSeconds: num('length'), teamSize: num('players'), pitch: num('pitch') < 0 ? pitchFor(num('players')) : num('pitch'), goalHalf: num('goalWidth'), poles: num('poles'),
    keeper, noKeeper: !keeper, formation: num('formation'), defence: num('defence'), attack: num('attack'), assist: num('assist') === 1, halfTime: num('half') === 1, fouls: num('fouls') === 1, penalty: num('penalty'), goalKick: num('goalkick') === 1, gutter: num('gutter') === 1,
  };
};

// ---- match ----
let state: State = createState('normal');
let running = false, paused = false, picking = false, last = 0, acc = 0;
let previous: Frame = capture(state), current: Frame = previous;
let history: Frame[] = [];
// highlights of this match, the one being waited out, and the one being played back to be recorded
let moments: Moment<Frame>[] = [], coming: { kind: 'Skill' | 'Tackle'; who: string; clock: string; wait: number } | null = null;
let playing: { frames: Frame[]; at: number; rec: ReturnType<typeof recordClip> } | null = null, clip: File | null = null;
let replay: { frames: Frame[]; at: number } | null = null;
// where replays are watched from; the choice lasts until the page is closed
const REPLAY_VIEWS = ['Close', 'Side on', 'Broadcast', 'Follow', 'Behind goal', 'Scorer'];
let replayView = 0;
let pending: GameEvent[] = [];
let goals: string[] = [];
const STEP = 1 / 60;

// ends change at half-time in the side-on views; from behind you always look at the goal you attack
const swappedEnds = (s: State) => !!view && s.half === 2 && view.heading() !== 0;
function pitchMove(move: { x: number; y: number }, yaw: number) {
  const to = toPitch(move, yaw);
  return swappedEnds(state) ? { x: to.x, y: -to.y } : to;
}

// ---- the daily challenge and showing off ----
const DAILY_KEY = 'small-poles-daily';
const dailyRecord = () => { try { const r = JSON.parse(localStorage.getItem(DAILY_KEY) ?? ''); if (Number.isInteger(r.day) && Number.isInteger(r.streak)) return r as { day: number; streak: number }; } catch { /* nothing yet */ } return { day: 0, streak: 0 }; };
function showDaily() {
  const day = today(), r = dailyRecord(), run = streak(r, day);
  $('daily').textContent = `Today: ${challenge(day).text}${r.day === day ? ' (done)' : ''}${run ? ` · ${run} day streak` : ''}`;
}
showDaily();
$('brag').addEventListener('click', async () => {
  const run = streak(dailyRecord(), today()), url = location.protocol === 'https:' ? location.origin : 'https://small-poles.vercel.app';
  const text = `Small Poles: ${$('final').textContent}.${run ? ` ${run} day streak.` : ''} Can you beat that?`;
  try {
    if (navigator.share) await navigator.share({ title: 'Small Poles', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('brag').textContent = 'Copied'; }
  } catch { /* closed the share sheet */ }
});

const showClipTiles = () => { for (const b of document.querySelectorAll<HTMLElement>('.clips')) b.hidden = !moments.length || !!net; };
/** The winning score given to matches played without you. */
const typicalScore = () => (state.rules.goalsToWin >= TIMED ? 3 : state.rules.goalsToWin);
const clockNow = () => { const t = Math.max(0, Math.floor(state.rules.matchSeconds - state.time)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function keepClip(kind: Moment<Frame>['kind'], who: string, clock: string, frames: Frame[]) {
  if (lesson || net || frames.length < 30) return;
  moments = keepMoment(moments, { kind, who, clock, frames });
  showClipTiles();
}
/** Your own moves and won tackles are worth another look: wait a moment to see how they end. */
function watchForMoments() {
  if (coming && --coming.wait <= 0) { keepClip(coming.kind, coming.who, coming.clock, history.slice(-150)); coming = null; }
  const events = state.events;
  if (coming || (!events.includes('skill') && !events.includes('tackle'))) return;
  const skilled = events.includes('skill') ? state.players.find((p) => p.team === 0 && p.act >= 3 && p.act <= 8) : undefined;
  const won = !skilled && events.includes('tackle') && state.ball.lastTouch === 0 ? state.players[state.active] : undefined;
  const by = skilled ?? won;
  if (by) coming = { kind: skilled ? 'Skill' : 'Tackle', who: NAMES[0]![by.slot]!, clock: clockNow(), wait: 60 };
}

function showClips() {
  $('clip-share').hidden = !clip;
  $('clip-status').textContent = clip ? 'Your clip is ready.' : clipType() ? 'Pick a moment: it plays again and is recorded as a video.' : 'Pick a moment to watch it again. This browser cannot record video.';
  $('clip-rows').replaceChildren(...[...moments].reverse().map((m) => {
    const row = document.createElement('div'); row.className = 'row';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pick';
    b.append(Object.assign(document.createElement('span'), { textContent: caption(m) }));
    b.addEventListener('click', () => playClip(m));
    row.append(b);
    return row;
  }));
}
function playClip(m: Moment<Frame>) {
  clip = null;
  $('scorer').textContent = `${m.who} · ${m.clock}`; $('scorer-team').textContent = teamName(0);
  $('replay-kind').textContent = m.kind.toUpperCase();
  menu.go(null);
  playing = { frames: m.frames, at: 0, rec: recordClip(canvas, caption(m)) };
}
/** Back to the list: with the video, unless they skipped it. */
async function endClip(keepIt: boolean) {
  const was = playing;
  playing = null;
  if (!was) return;
  const file = await was.rec?.stop();
  clip = keepIt ? file ?? null : null;
  menu.go(state.phase === 'over' ? 'full' : 'pause');
  showClips(); menu.open('highlights');
}
for (const b of document.querySelectorAll('.clips')) b.addEventListener('click', () => { showClips(); menu.open('highlights'); });
$('clip-share').addEventListener('click', () => { if (clip) void shareClip(clip); });

/** Outside a match the two sides stand ready, set out the way the next match will be. */
function lineUp() {
  lesson = null; practice = null; shootout = null; $('game').classList.remove('pens'); view?.setPenalty(null);
  const wasStreet = !!mini; mini = null; $('game').classList.remove('street', 'corners', 'stay'); $('lives').hidden = true;
  if (wasStreet) apply(); // back to your own place, time and shirts
  
  if (cupMatch || leagueMatch) { cupMatch = leagueMatch = false; dressSides(); }
  if (careerMatch) { careerMatch = false; useTeam(team); apply(); } // your own six come back, and your chosen ground
  $('rematch').textContent = 'Rematch';
  state = createState(value('level') as Difficulty, Math.random, rulesNow());
  duo = false; view?.setDuo(false); $('game').classList.remove('duo');
  running = false; paused = false; picking = false; replay = null; history = []; pending = [];
  moments = []; coming = null; playing = null; clip = null; showClipTiles();
  previous = current = capture(state);
}

// ---- two players, one phone: yours on the left of the screen, theirs on the right ----
let duo = false;
function startDuo() {
  unlockAudio();
  surprise = Math.random();
  lineUp();
  dressSides();
  state = createState(value('level') as Difficulty, Math.random, { ...rulesNow(), away: undefined, halfTime: false });
  invite(state);
  duo = true; view?.setDuo(true); $('game').classList.add('duo'); $('controls2').hidden = false;
  previous = current = capture(state);
  streetSeed = 1 + Math.floor(Math.random() * 100000);
  view?.newMatch(streetSeed);
  running = true; goals = [];
  menu.go(null);
  input.read(false); second.read(false);
}
$('duo').addEventListener('click', startDuo);

// ---- the first match lesson ----
let lesson: Lesson | null = null;
const LEARNT = 'small-poles-lesson';
const learnt = () => { try { return !!localStorage.getItem(LEARNT); } catch { return true; } };
const remember = () => { try { localStorage.setItem(LEARNT, '1'); } catch { /* asked again next visit */ } };
const touchScreen = !!window.matchMedia?.('(pointer: coarse)').matches;
function coach() {
  const card = $('coach'), l = running ? lesson : null;
  const p = running ? practice : null;
  card.hidden = !(l || p) || paused || !!replay;
  $('coach-skip').hidden = !l;
  $('coach-ball').hidden = !p || p.id !== 'free';
  $('game').classList.toggle('practice', !!p);
  const step = l && l.rest <= 0 ? STEPS[l.at] : null;
  for (const [id, on] of [['ring', step?.id === 'move' || step?.id === 'sprint'], ['pass', step?.id === 'pass' || step?.id === 'lob' || step?.id === 'switch'], ['shoot', step?.id === 'shoot' || step?.id === 'tackle']] as const)
    $(id).classList.toggle('want', on);
  if (p) {
    const d = drill(p.id);
    card.classList.remove('done');
    $('coach-step').textContent = p.id === 'shots' ? `Shot ${Math.min(SHOTS, p.shot + 1)} of ${SHOTS}` : p.left || p.id !== 'free' ? `0:${String(Math.ceil(p.left)).padStart(2, '0')} left` : 'Practice';
    $('coach-title').textContent = p.id === 'free' ? d.name : scoreLine(p);
    $('coach-text').textContent = d.how;
  }
  if (!l) return;
  card.classList.toggle('done', l.rest > 0);
  const at = Math.min(l.at, STEPS.length - 1);
  $('coach-step').textContent = `Lesson · ${l.at >= STEPS.length ? STEPS.length : at + 1} of ${STEPS.length}`;
  $('coach-title').textContent = l.rest > 0 ? (l.at >= STEPS.length ? 'You are ready' : 'Nice one') : STEPS[at]!.title;
  const goal = num('win') >= TIMED ? 'Most goals when time is up wins.' : num('win') === 1 ? 'The first goal wins.' : `First to ${num('win')} goals wins.`;
  $('coach-text').textContent = l.rest > 0 ? (l.at >= STEPS.length ? `Now the real match. ${num('angle') === 0 ? `Score on the right${num('half') === 1 ? ' until half-time' : ''}. ` : ''}${goal}` : 'Next one coming.') : STEPS[at]![touchScreen ? 'touch' : 'keys'];
}

// ---- the penalty shootout ----
let shootout: Shootout | null = null;
function startShootout(keeper: boolean) {
  unlockAudio();
  surprise = Math.random();
  dressSides();
  lineUp();
  shootout = newShootout(keeper); over = 0;
  const size = keeper ? 2 : 1;
  state = createState(value('level') as Difficulty, Math.random, { ...rulesNow(), teamSize: size, away: size, pitch: 1, halfTime: false, keeper, noKeeper: !keeper, goalHalf: 5.6 });
  shootoutStep(shootout, state, noControls(), 0);
  previous = current = capture(state);
  view?.newMatch(streetSeed);
  running = true; goals = [];
  $('game').classList.add('pens'); view?.setPenalty(1);
  menu.go(null);
  input.read(false);
}
const marks = (kicks: number[]) => kicks.map((k) => (k ? '●' : '○')).join(' ') || '–';
function endShootout(so: Shootout) {
  running = false;
  $('result').textContent = so.winner === 0 ? 'You win' : 'You lose';
  $('final').textContent = `${teamName(0)} ${state.score[0]} - ${state.score[1]} ${teamName(1)}`;
  $('custom').textContent = `On penalties, ${so.keeper ? 'with a keeper' : 'open goal from far out'}.`;
  $('scorers').replaceChildren(...so.taken.map((k, i) => Object.assign(document.createElement('li'), { textContent: `${teamName(i)}  ${marks(k)}` })));
  $('rematch').textContent = 'Again';
  menu.go('full');
}

// ---- the street games: stay for you, and four corners ----
let mini: { kind: 'stay'; g: Stay } | { kind: 'corners'; g: Corners } | null = null;
function startStreet(kind: 'stay' | 'corners') {
  unlockAudio();
  surprise = Math.random();
  dressSides();
  lineUp();
  const level = value('level') as Difficulty, who = (p: { team: number; slot: number }) => NAMES[p.team]![p.slot]!;
  if (kind === 'stay') { const [g, s] = newStay(level, Math.random, who); mini = { kind, g }; state = s; }
  else { const [g, s] = newCorners(level, Math.random, who); mini = { kind, g }; state = s; }
  state.rules.assist = num('assist') === 1;
  state.rules.poles = num('poles');
  previous = current = capture(state);
  apply();
  streetSeed = 1 + Math.floor(Math.random() * 100000);
  view?.newMatch(streetSeed);
  running = true; goals = []; over = 0;
  $('game').classList.add('street', kind);
  menu.go(null);
  input.read(false);
}
$('stay-open').addEventListener('click', () => startStreet('stay'));
$('corners-open').addEventListener('click', () => startStreet('corners'));

/** One step of a street game, in place of the match. */
function street(m: NonNullable<typeof mini>) {
  const mineNow = m.kind === 'stay' ? m.g.thrower === state.active && m.g.stage === 'hold' : state.ball.owner === state.players[state.active];
  const controls = input.read(mineNow);
  if (view) controls.move = pitchMove(controls.move, view.heading());
  if (m.kind === 'stay') stayStep(m.g, state, controls, STEP); else cornersStep(m.g, state, controls, STEP);
  state.events.forEach((e) => play(e, e !== 'goal' || state.lastPlayer === state.active));
  pending.push(...state.events);
  previous = current; current = capture(state);
  if (m.kind === 'corners' && m.g.done) endCorners(m.g);
}
function endCorners(g: Corners) {
  running = false;
  const won = g.winner === state.active;
  $('result').textContent = won ? 'You win' : 'You are out';
  $('final').textContent = won ? 'Last one standing.' : 'Your three lives are gone.';
  $('custom').textContent = 'Four corners';
  $('scorers').replaceChildren(...g.lives.map((n, i) => Object.assign(document.createElement('li'), { textContent: `${g.names[i]}  ${hearts(n)}` })));
  $('rematch').textContent = 'Again';
  menu.go('full');
}
const hearts = (n: number) => (n > 0 ? '♥'.repeat(n) + '♡'.repeat(LIVES - n) : 'out');
/** The buttons, the lives or the tally, and what is being shouted. */
function streetHud(m: NonNullable<typeof mini>) {
  const say = (id: string, text: string) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
  const me = state.active;
  let shoot = 'Tackle';
  if (m.kind === 'stay') {
    const g = m.g;
    shoot = g.thrower === me ? (g.stage === 'hold' ? 'Throw' : g.stage === 'rebound' ? 'Catch' : 'Chase') : g.stage === 'hold' ? 'Stand' : 'Kick';
    say('lives', `You made ${g.hits} · Hit ${g.taken} ${g.taken === 1 ? 'time' : 'times'}`);
  } else {
    if (state.ball.owner === state.players[me]) shoot = 'Shoot';
    const html = m.g.lives.map((n, i) => `<span style="--c:${CORNER_COLOURS[i]}">${i === me ? 'You' : m.g.names[i]!.replace(/[<&]/g, '')} <b>${hearts(n)}</b></span>`).join('');
    if ($('lives').innerHTML !== html) $('lives').innerHTML = html;
  }
  $('lives').hidden = !running;
  say('shoot', shoot);
  $('shoot').classList.toggle('defend', shoot !== 'Shoot' && shoot !== 'Throw');
  const hold = running && !paused ? input.charging() : null;
  $('shoot').classList.toggle('charging', hold?.kind === 'shoot');
  $('shoot').style.setProperty('--charge', String(hold?.kind === 'shoot' ? hold.power : 0));
  $('power').hidden = !hold;
  if (hold) { $('power').className = 'shoot'; $('power').style.setProperty('--charge', String(hold.power)); say('power-name', shoot === 'Throw' ? 'Throw' : 'Shot'); say('power-value', `${Math.round(hold.power * 100)}%`); }
  say('banner', view && running ? state.message : '');
  say('who', NAMES[0][state.players[me].slot]!);
  $('kicker').hidden = true; $('goal-arrow').hidden = true; $('coach').hidden = true; $('replay').hidden = true;
}

// ---- practice: free play and challenges ----
let practice: Practice | null = null, over = 0;
const BEST = 'small-poles-practice';
const bests = (): Partial<Record<Drill, number>> => { try { return JSON.parse(localStorage.getItem(BEST) ?? '{}') ?? {}; } catch { return {}; } };
const best = (id: Drill) => { const n = bests()[id]; return Number.isInteger(n) ? n! : 0; };
const scoreLine = (p: Practice) => p.id === 'shots' ? `${p.score} of ${SHOTS} shots in` : p.id === 'passes' ? `${p.score} passes` : `${p.score} goals`;
function startPractice(id: Drill) {
  unlockAudio();
  surprise = Math.random();
  dressSides();
  lineUp();
  const d = drill(id);
  practice = newPractice(id); over = 0;
  state = createState(value('level') as Difficulty, Math.random, { ...rulesNow(), teamSize: d.size, away: d.away, pitch: 1, goalsToWin: 999, halfTime: false, fouls: false, goalKick: false, gutter: false, keeper: false, noKeeper: true });
  state.timer = 0;
  previous = current = capture(state);
  view?.newMatch(streetSeed);
  running = true; goals = [];
  menu.go(null);
  input.read(false);
}
function endPractice(p: Practice) {
  running = false;
  const record = p.score > best(p.id);
  if (record) try { localStorage.setItem(BEST, JSON.stringify({ ...bests(), [p.id]: p.score })); } catch { /* kept for this visit only */ }
  $('result').textContent = drill(p.id).name;
  $('final').textContent = scoreLine(p);
  $('custom').textContent = record ? 'A new best!' : `Your best: ${best(p.id)}`;
  $('scorers').replaceChildren();
  $('rematch').textContent = 'Again';
  menu.go('full');
}
$('pens-keeper').addEventListener('click', () => startShootout(true));
function showDrills() {
  $('drills').replaceChildren(...DRILLS.map((d) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tile';
    b.append(d.name, Object.assign(document.createElement('small'), { textContent: d.id !== 'free' && best(d.id) ? `${d.blurb} · best ${best(d.id)}` : d.blurb }));
    b.addEventListener('click', () => startPractice(d.id));
    return b;
  }));
}
$('coach-ball').addEventListener('click', () => { if (practice) newBall(practice); });

// ---- the league season ----
const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const place = (l: League) => table(l).findIndex((r) => r.side === YOU) + 1;
function showLeague() {
  league ??= newLeague(Math.random);
  keepLeague();
  const l = league, rows = table(l), next = leagueRival(l);
  $('table').querySelector('tbody')!.replaceChildren(...rows.map((r, i) => {
    const tr = document.createElement('tr');
    for (const text of [i + 1, sideName(r.side), r.played, r.won, r.lost, `${r.for}-${r.against}`, r.points])
      tr.append(Object.assign(document.createElement('td'), { textContent: String(text) }));
    if (r.side === YOU) tr.className = 'you';
    return tr;
  }));
  $('league-line').textContent = seasonOver(l)
    ? rows[0]!.side === YOU ? 'Champions! The league is yours.' : `${sideName(rows[0]!.side)} won the league. You finished ${nth(place(l))}.`
    : `Match ${matchDay(l) + 1} of ${DAYS}: you meet ${sideName(next!)}.`;
  $('league-play').hidden = next === null;
}
$('league-open').addEventListener('click', () => { showLeague(); menu.open('league'); });
$('league-new').addEventListener('click', () => { league = newLeague(Math.random); showLeague(); });
$('league-play').addEventListener('click', () => startLeague());
function startLeague() {
  if (!league || leagueRival(league) === null) return;
  start(false, false, false, true);
}
function endLeague() {
  const [a, b] = state.score, lost = teamName(1);
  league = recordDay(league!, a, b, Math.random, typicalScore());
  keepLeague();
  const top = table(league)[0]!.side;
  $('result').textContent = seasonOver(league) ? (top === YOU ? 'Champions' : 'Season over') : a > b ? 'Three points' : 'You lose';
  $('final').textContent = `${teamName(0)} ${a} - ${b} ${lost}`;
  $('custom').textContent = seasonOver(league) ? (top === YOU ? 'The league is yours.' : `You finished ${nth(place(league))}. ${sideName(top)} won it.`) : `You are ${nth(place(league))} after ${matchDay(league)} of ${DAYS}.`;
  $('rematch').textContent = 'The table';
}

// ---- the community cup ----
const sideName = (n: number) => (n === YOU ? 'Your side' : SIDES[n]!.name);
function showCup() {
  cup ??= newCup(Math.random);
  keepCup();
  const c = cup, won = champion(c);
  const columns = ROUNDS.map((title, r) => {
    const column = document.createElement('div');
    column.append(Object.assign(document.createElement('h3'), { textContent: title }));
    const inIt = c.rounds[r];
    for (let i = 0; i < 8 >> r; i += 2) {
      const tie = document.createElement('p');
      const score = c.scores[r]?.[i / 2]?.split('-');
      for (const k of [0, 1]) {
        const who = inIt?.[i + k], line = document.createElement('span');
        line.append(Object.assign(document.createElement('em'), { textContent: who === undefined ? '...' : sideName(who) }),
          Object.assign(document.createElement('b'), { textContent: score?.[k] ?? '' }));
        if (who === YOU) line.className = 'you';
        else if (who !== undefined && c.rounds[r + 1] && !c.rounds[r + 1]!.includes(who)) line.className = 'out';
        tie.append(line);
      }
      if (r === round(c) && inIt?.slice(i, i + 2).includes(YOU)) tie.className = 'next';
      column.append(tie);
    }
    return column;
  });
  $('bracket').replaceChildren(...columns);
  const next = opponent(c);
  $('cup-line').textContent = won === YOU ? 'Champions! The cup is yours.' : won !== null ? `You are out. ${sideName(won)} won the cup.` : `${ROUNDS[round(c)]}: you meet ${sideName(next!)}.`;
  $('cup-play').hidden = next === null;
  $('cup-play').textContent = next === null ? 'Play' : `Play ${ROUNDS[round(c)]!.toLowerCase()}`;
  $('cup-new').textContent = won === null && round(c) === 0 ? 'New draw' : won === null ? 'Start over' : 'New cup';
}
$('cup-open').addEventListener('click', () => { showCup(); menu.open('cup'); });
$('cup-new').addEventListener('click', () => { cup = newCup(Math.random); showCup(); });
$('cup-play').addEventListener('click', () => startCup());
function startCup() {
  if (!cup || opponent(cup) === null) return;
  start(false, false, true);
}
function endCup() {
  const [a, b] = state.score, lost = teamName(1);
  cup = record(cup!, a, b, Math.random, typicalScore());
  keepCup();
  const won = champion(cup);
  $('result').textContent = won === YOU ? 'Champions' : alive(cup) ? 'You go through' : 'Knocked out';
  $('final').textContent = `${teamName(0)} ${a} - ${b} ${lost}`;
  $('custom').textContent = won === YOU ? 'The community cup is yours.' : alive(cup) ? `Next: the ${ROUNDS[round(cup)]!.toLowerCase()}.` : `${sideName(won!)} won the cup.`;
  $('rematch').textContent = 'The draw';
}

/** Your player takes the first place in your side, with what they have earned. */
function startCareer() {
  const can = career.ratings();
  if (!can) return;
  start(false, false, false, false);
  const look = career.look();
  careerMatch = true; ownGoals = 0;
  mine[0] = look; NAMES[0]![0] = look.name; squads[0]![0] = can;
  view?.customise(0, look, 0, 0);
  state = createState(career.stage().level, Math.random, rulesNow());
  previous = current = capture(state);
  apply();
}
function endCareer() {
  const [a, b] = state.score, lost = teamName(1), where = career.stage();
  const r = career.finish(a, b, ownGoals, typicalScore());
  $('result').textContent = r.season === 'won' ? 'League won' : r.season === 'lost' ? 'Season over' : a > b ? 'Three points' : 'You lose';
  $('final').textContent = `${teamName(0)} ${a} - ${b} ${lost}`;
  $('custom').textContent = `+${r.earned} XP${r.levelled ? ' and an upgrade to spend' : ''}. ${r.season === 'won' ? `You topped ${where.area}. Next stop awaits.` : r.season === 'lost' ? `You finished ${nth(r.place)} in ${where.area}. Play the league again.` : `You are ${nth(r.place)} in ${where.area}.`}`;
  $('rematch').textContent = 'My career';
}

/** `again` is a rematch or a restart: the same street, with everything stood up again. */
let streetSeed = 11;
function start(again = false, teach = !learnt(), forCup = false, forLeague = false) {
  unlockAudio();
  surprise = Math.random();
  lineUp();
  cupMatch = forCup; leagueMatch = forLeague;
  dressSides();
  if (cupMatch) state = createState(levelFor(cup!, value('level') as Difficulty), Math.random, rulesNow());
  if (cupMatch) previous = current = capture(state);
  if (leagueMatch) { state = createState(value('level') as Difficulty, Math.random, rulesNow()); previous = current = capture(state); }
  lesson = teach ? newLesson() : null;
  if (lesson) { // two a side, no end to it, and nothing that stops play
    state = createState('small', Math.random, { ...rulesNow(), teamSize: Math.max(2, Math.min(3, num('players'))), pitch: 1, goalsToWin: 99, halfTime: false, fouls: false, goalKick: false, gutter: false, keeper: false, noKeeper: true });
    state.timer = 0;
    previous = current = capture(state);
  }
  if (!again) streetSeed = 1 + Math.floor(Math.random() * 100000);
  view?.newMatch(streetSeed);
  running = true; goals = [];
  [...$('kicker-list').children].forEach((b, slot) => ((b as HTMLElement).hidden = slot >= state.rules.teamSize));
  menu.go(null);
  input.read(false);
}
function pause() {
  if (!running || paused) return;
  paused = !net; // a match with a friend goes on behind the menu
  $('report-names').hidden = $('block-player').hidden = net?.role !== 'guest' || stranger;
  $('restart').hidden = !!net; $('subs-open').hidden = !!net || !!shootout || !!mini || duo;
  $('pause-score').textContent = mini ? (mini.kind === 'stay' ? 'Stay for you' : 'Four corners') : `${teamName(0)} ${state.score[0]} - ${state.score[1]} ${teamName(1)}`;
  menu.go('pause');
}
const resume = () => { paused = false; menu.go(null); input.read(false); };
$('kickoff').addEventListener('click', () => start());
// Play now opens the match setup first; a first visit goes straight to the short lesson
$('play').addEventListener('click', () => { if (learnt()) menu.open('setup'); else start(); });
$('rematch').addEventListener('click', () => {
  if (net) { if (net.role === 'host') hostMatch(); return; }
  if (duo) startDuo();
  else if (shootout) startShootout(shootout.keeper);
  else if (mini) startStreet(mini.kind);
  else if (practice) startPractice(practice.id);
  else if (careerMatch) { lineUp(); menu.go('home'); career.show(); menu.open('career'); }
  else if (cupMatch) { lineUp(); menu.go('home'); menu.open('modes'); showCup(); menu.open('cup'); }
  else if (leagueMatch) { lineUp(); menu.go('home'); menu.open('modes'); showLeague(); menu.open('league'); }
  else start(true);
});
$('restart').addEventListener('click', () => (duo ? startDuo() : mini ? startStreet(mini.kind) : shootout ? startShootout(shootout.keeper) : practice ? startPractice(practice.id) : careerMatch ? startCareer() : cupMatch ? startCup() : leagueMatch ? startLeague() : start(true, !!lesson)));
$('lesson').addEventListener('click', () => start(false, true));
$('coach-skip').addEventListener('click', () => { remember(); start(true, false); });
$('resume').addEventListener('click', resume);
$('pause').addEventListener('click', pause);
let angleSaid = 0;
/** A new angle on the goal, shown from the start of the move so you see all of it from there. */
function turnReplay() {
  replayView = (replayView + 1) % REPLAY_VIEWS.length;
  $('replay-angle').textContent = `🎥 ${REPLAY_VIEWS[replayView]}`;
  if (replay) replay.at = 0;
  if (playing) playing.at = 0;
}
$('replay-angle').addEventListener('click', turnReplay);
$('camera').addEventListener('click', () => {
  if (replay || playing) return turnReplay();
  cycle('angle'); apply();
  $('angle-name').textContent = label('angle'); $('angle-name').hidden = false;
  clearTimeout(angleSaid); angleSaid = window.setTimeout(() => ($('angle-name').hidden = true), 1600);
});
$('skip').addEventListener('click', () => { if (playing) void endClip(false); else replay = null; });
$('reset').addEventListener('click', () => { reset(); apply(); menu.refresh(); });
for (const b of document.querySelectorAll<HTMLElement>('[data-home]'))
  b.addEventListener('click', () => {
    const wasOnline = !!net;
    leaveOnline(); if (wasOnline) apply();
    lineUp(); menu.go('home');
    if (b.dataset.openAfter) menu.open(b.dataset.openAfter as Screen);
  });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' && e.key.toLowerCase() !== 'p') return;
  if (e.target instanceof HTMLInputElement) return;
  if (menu.on() === null) pause();
  else if (menu.on() === 'pause') resume();
  else if (menu.on() !== 'home' && menu.on() !== 'full' && !(menu.on() === 'subs' && atBreak())) menu.back();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

const whoIn = (slot: number) => state.players.find((p) => p.team === 0 && p.slot === slot)?.who ?? slot;
const slotName = (slot: number) => `${mine[whoIn(slot)].number} ${NAMES[0][slot]}`;

// ---- your squad: names, numbers and looks, kept on this device ----
let borrowed: number | null = null; // a place lent to someone off the pitch, to be seen in the menu
/** Give the lent place back to whoever plays there. */
function giveBack() {
  if (borrowed === null) return;
  view?.customise(borrowed, mine[whoIn(borrowed)], 0, whoIn(borrowed));
  borrowed = null;
}
/** The place on the pitch where one of your squad can be looked at. */
function stand(who: number) {
  giveBack();
  const on = state.players.find((p) => p.team === 0 && p.who === who);
  const slot = on ? on.slot : who < MAX_SIDE && !state.players.some((p) => p.team === 0 && p.slot === who) ? who : MAX_SIDE - 1;
  view?.customise(slot, mine[who], 0, who);
  if (whoIn(slot) !== who) borrowed = slot;
  return slot;
}
// all twelve as they look, and which six are yours
const everyone = loadSquad();
let team = loadTeam(), order: number[] = [], mine: Custom[] = [], theirs: Custom[] = [];
let dressed = ''; // who was last seen on the pitch, to spot a substitution
/** Put a six on your side and the other six on theirs. */
function useTeam(six: number[]) {
  giveBack();
  order = arrange(six);
  mine = order.slice(0, SIDE).map((i) => everyone[i]!);
  theirs = order.slice(SIDE).map((i) => everyone[i]!);
  NAMES[0]!.splice(0, SIDE, ...mine.map((c) => c.name));
  NAMES[1]!.splice(0, SIDE, ...theirs.map((c) => c.name));
  view?.setRoster(order, everyone);
  mine.slice(0, MAX_SIDE).forEach((c, slot) => view?.customise(slot, c));
  dressed = '';
}
useTeam(team); // before anything reads your six

let editing = 0;
const WORDS: Partial<Record<keyof Custom, (n: number) => string>> = {
  build: (n) => BUILDS[n], beard: (n) => BEARDS[n], extra: (n) => EXTRAS[n], hair: (n) => HAIR[n], face: (n) => FACES[n], skin: (n) => `Tone ${n + 1}`, jersey: (n) => KITS[n]!.name, bib: (n) => BIBS[n]!.name,
};
const SWATCH: Partial<Record<keyof Custom, string[]>> = { skin: SKIN_TONES, boots: BOOTS };
const SIZES: Partial<Record<keyof Custom, number>> = { build: BUILDS.length, hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, boots: BOOTS.length, jersey: KITS.length, beard: BEARDS.length, extra: EXTRAS.length, bib: BIBS.length };
function showSquad() {
  const c = mine[editing], rating = squads[0][editing];
  NAMES[0].forEach((_, i) => (NAMES[0][i] = mine[i].name));
  $('avatar-title').textContent = AVATARS[avatarIndex(c)]?.title ?? 'Custom';
  $('edit-who').textContent = `${c.number} ${c.name} · ${rating.role}`;
  const marks = ['pace', 'shot', 'pass', 'control', 'tackle'] as const;
  $('card-rating').textContent = String(Math.round(marks.reduce((sum, k) => sum + rating[k], 0) / marks.length));
  $('card-rating').setAttribute('aria-label', `Overall ${$('card-rating').textContent}`);
  $('card-side').textContent = 'Overall';
  $('card-shirt').style.background = cloth(KITS[c.jersey]!);
  $('stats').innerHTML = (['pace', 'shot', 'pass', 'control', 'tackle'] as const)
    .map((k) => `<span>${k}<i style="--v:${rating[k]}"></i><b>${rating[k]}</b></span>`).join('');
  $<HTMLInputElement>('edit-name').value = c.name;
  for (const row of document.querySelectorAll<HTMLElement>('[data-look]')) {
    const key = row.dataset.look as keyof Custom, value = c[key] as number, out = row.querySelector('b')!;
    out.textContent = WORDS[key]?.(value) ?? (key === 'number' ? String(value) : '');
    out.style.background = key !== 'skin' && SWATCH[key] ? SWATCH[key]![value] : key === 'skin' ? SKIN_TONES[value] : '';
    out.classList.toggle('swatch', !!SWATCH[key]);
  }
  $('jersey-cloth').style.background = cloth(KITS[c.jersey]!);
  $('closeup-open').querySelector('span')!.textContent = `See ${c.name} up close`;
  [...$('kicker-list').children].forEach((b, slot) => (b.textContent = slotName(slot)));
  [...$('roster').children].forEach((b, slot) => { b.textContent = mine[slot].name; b.setAttribute('aria-selected', String(slot === editing)); });
}
function change(next: Partial<Custom>) {
  const who = order[editing]!;
  mine[editing] = everyone[who] = clean({ ...mine[editing], ...next }, who);
  saveSquad(everyone);
  view?.setShowcase(stand(editing));
  showSquad();
}
for (const row of document.querySelectorAll<HTMLElement>('[data-look]'))
  row.addEventListener('click', () => {
    const key = row.dataset.look as keyof Custom;
    if (key === 'number') change({ number: (mine[editing].number % 99) + 1 });
    else change({ [key]: ((mine[editing][key] as number) + 1) % SIZES[key]! });
  });
for (let slot = 0; slot < SIDE; slot++) {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('role', 'tab');
  b.addEventListener('click', () => { editing = slot; showSquad(); view?.setShowcase(stand(slot)); });
  $('roster').append(b);
}
$('avatar-row').addEventListener('click', () => {
  const next = (avatarIndex(mine[editing]) + 1) % AVATARS.length;
  change(AVATARS[next]);
});
$<HTMLInputElement>('edit-name').addEventListener('change', (e) => change({ name: (e.target as HTMLInputElement).value }));
for (let slot = 0; slot < MAX_SIDE; slot++) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = slotName(slot);
  b.addEventListener('click', () => { state.taker = slot; picking = false; $('kicker-list').hidden = true; });
  $('kicker-list').append(b);
}

// ---- pick your six from all twelve ----
let choosing: number[] = [];
function showPick() {
  $('pool').replaceChildren(...ROSTER.map((player, i) => {
    const c = everyone[i]!, place = choosing.indexOf(i);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pool-card'; b.setAttribute('aria-pressed', String(place >= 0));
    b.setAttribute('aria-label', `${c.name}, ${player.role}${place >= 0 ? `, number ${place + 1} in your team` : ''}`);
    const shirt = Object.assign(document.createElement('i'), { className: 'shirt' });
    shirt.style.background = cloth(KITS[c.jersey]!);
    b.append(shirt,
      Object.assign(document.createElement('span'), { textContent: c.name }),
      Object.assign(document.createElement('small'), { textContent: player.role }),
      Object.assign(document.createElement('b'), { textContent: place >= 0 ? String(place + 1) : '' }));
    b.addEventListener('click', () => {
      if (place >= 0) choosing.splice(place, 1);
      else if (choosing.length < SIDE) choosing.push(i);
      showPick();
      $('pool').children[i]!.querySelector<HTMLElement>('.pool-card')!.focus();
    });
    return poolItem(b, hasCloseUp ? upCloseButton(c) : null);
  }), ...(hasCloseUp ? [poolItem(closeUpCard(), null)] : []));
  const left = SIDE - choosing.length;
  $('pick-note').textContent = left ? `Pick ${left} more. Tap a chosen player to drop him.` : 'The first three start a 3 a side; the sixth sits on the bench.';
  $<HTMLButtonElement>('pick-done').disabled = left > 0;
}
const poolItem = (card: HTMLElement, upclose: HTMLElement | null) => {
  const item = Object.assign(document.createElement('div'), { className: 'pool-item' });
  item.append(card, ...(upclose ? [upclose] : []));
  return item;
};
/** What the detailed view needs to draw this player as they are dressed now. */
function seeUpClose(c: Custom) {
  const kit = KITS[c.jersey]!;
  openCloseUp($('menu'), { name: c.name, who: { face: c.face, skin: SKIN_TONES[c.skin]!, hair: HAIR[c.hair]!, beard: c.beard, number: c.number, shirt: kit.main, second: kit.second, shorts: kit.shorts, socks: kit.socks, boots: BOOTS[c.boots]! } });
}
function upCloseButton(c: Custom) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'upclose' });
  const icon = $('closeup-open').querySelector('svg')!.cloneNode(true);
  b.append(icon, Object.assign(document.createElement('span'), { textContent: `See ${c.name} up close` }));
  b.addEventListener('click', () => seeUpClose(c));
  return b;
}
// the close-up player stands with the squad: seen here in full detail, not yet one you can pick
function closeUpCard() {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pool-card';
  b.setAttribute('aria-label', 'Nii, close-up preview. He cannot be picked for a match yet.');
  const shirt = Object.assign(document.createElement('i'), { className: 'shirt' });
  shirt.style.background = '#0f7a5a';
  b.append(shirt,
    Object.assign(document.createElement('span'), { textContent: 'Nii' }),
    Object.assign(document.createElement('small'), { textContent: 'See up close' }));
  b.addEventListener('click', () => openCloseUp($('menu')));
  return b;
}
$('closeup-open').hidden = !hasCloseUp;
$('closeup-open').addEventListener('click', () => seeUpClose(mine[editing]!));
$('pick-open').addEventListener('click', () => { choosing = [...team]; showPick(); menu.open('pick'); });
$('pick-clear').addEventListener('click', () => { choosing = []; showPick(); });
$('pick-done').addEventListener('click', () => {
  team = [...choosing]; saveTeam(team);
  useTeam(team); lineUp(); apply();
  editing = 0; showSquad();
  menu.back();
});

// ---- half time and substitutions ----
/** After a change, the man who came on is the one seen and named. */
function lineupSeen() {
  const now = state.players.map((p) => p.who).join();
  if (now === dressed) return;
  const before = dressed.split(',');
  state.players.forEach((p, i) => {
    if (String(p.who) === (before[i] ?? String(p.slot))) return;
    const look = (p.team === 0 ? mine : theirs)[p.who]!;
    NAMES[p.team]![p.slot] = look.name;
    view?.customise(p.slot, look, p.team, p.who);
  });
  dressed = now;
  [...$('kicker-list').children].forEach((b, slot) => (b.textContent = slotName(slot)));
}
const atBreak = () => state.phase === 'half';
function showSubs() {
  const half = atBreak();
  $('subs-title').textContent = half ? 'Half time' : 'Substitutions';
  $('subs-score').textContent = `${teamName(0)} ${state.score[0]} - ${state.score[1]} ${teamName(1)}`;
  $('subs-back').hidden = half;
  $('second').hidden = !half;
  const spare = bench(state, 0).length + state.changes.filter((c) => c.team === 0).length;
  $('subs-help').textContent = !spare ? 'Everyone is playing: no one on the bench at this team size.'
    : half ? 'Tap a player to bring on someone else.' : 'Tap a player to change him. It happens when play stops.';
  $('subs-rows').replaceChildren(...state.players.filter((p) => p.team === 0).map((p) => {
    const next = state.changes.find((c) => c.team === 0 && c.slot === p.slot)?.who;
    const fresh = Math.round(p.energy * 100);
    const row = document.createElement('div');
    row.className = 'row sub' + (next === undefined ? '' : ' changed');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pick'; b.disabled = !spare;
    b.setAttribute('aria-label', `${mine[p.who].name}, ${fresh}% fresh`);
    const name = Object.assign(document.createElement('span'), { textContent: `${mine[p.who].number} ${mine[p.who].name} · ${squads[0][p.who].role}` });
    const bar = document.createElement('i'); bar.style.setProperty('--v', String(fresh));
    const on = Object.assign(document.createElement('b'), { textContent: next === undefined ? `${fresh}% fresh` : `${mine[next].name} on` });
    b.append(name, bar, on);
    b.addEventListener('click', () => {
      // round the bench and back to the man already there
      const free = [...bench(state, 0), ...(next === undefined ? [] : [next])].sort((x, y) => x - y);
      const after = next === undefined ? free[0] : free[free.indexOf(next) + 1];
      state.changes = state.changes.filter((c) => !(c.team === 0 && c.slot === p.slot));
      if (after !== undefined) substitute(state, 0, p.slot, after);
      showSubs();
    });
    row.append(b);
    return row;
  }));
}
$('subs-open').addEventListener('click', () => { showSubs(); menu.open('subs'); });
$('subs-back').addEventListener('click', () => menu.back());
$('second').addEventListener('click', () => { secondHalf(state); previous = current = capture(state); history = []; menu.go(null); input.read(false); });

// ---- the screens ----
let account: ReturnType<typeof createAccount> | null = null;
const menu = createMenu(
  (k: Key | null) => {
    apply();
    // a change to who plays or the goals shows at once behind the menu
    if (k && !running) lineUp();
    if (k === 'loud') { unlockAudio(); play('kick'); }
    // the player in the picture is one of the side whose kit you are choosing
    if (k === 'kit' || k === 'rival') view?.setShowcase(k === 'kit' ? 0 : MAX_SIDE);
    const picked = KITS[num('rival')];
    if ((k === 'kit' || k === 'rival') && picked && clash(kits[0], picked))
      for (const e of document.querySelectorAll('[data-help]')) e.textContent = `${picked.name} looks too much like your ${kits[0].name}: they wear ${kits[1].name}.`;
  },
  // the menus show one of your players close up; the match and its pause show the pitch
  (screen) => {
    if (screen === 'modes') showDrills(); if (screen !== 'squad') giveBack(); if (screen === 'home') view?.setSixth(mine[SQUAD - 1]!);
    // your career player takes the first place while you are making them
    if (trying && screen !== 'create') { view?.customise(0, mine[whoIn(0)]!, 0, whoIn(0)); trying = false; }
    if (screen === 'create') preview(career.look());
    account?.shown(screen);
    view?.setSquad(screen === 'squad' || screen === 'create'); view?.setShowcase(screen === 'create' ? 0 : screen === 'squad' ? stand(editing) : screen === 'home' ? 'lineup' : screen === 'setup' ? 0 : screen === 'settings' ? 'pitch' : null);
  },
);
let trying = false;
function preview(look: Custom) { view?.customise(0, look, 0, whoIn(0)); trying = true; }
const career = createCareerUI(menu, preview, startCareer);
showSquad();

// ---- set pieces: choose who takes it ----
const yourSetPiece = () => running && !replay && !net && !duo && state.kickoff === 0 && (state.phase === 'ready' || state.phase === 'gutter' || state.phase === 'goalkick');

$('kicker').addEventListener('click', () => { picking = !picking; $('kicker-list').hidden = !picking; });

// sideways shows twice as much of the pitch: ask once, and wait while they turn it
const upright = window.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
let stayUpright = false;
const mustTurn = () => !!view && !!upright?.matches && !stayUpright;
$('stay').addEventListener('click', () => { stayUpright = true; });

/** Writing the same words again still costs a phone a fresh layout: only write what changed. */
function say(id: string, text: string) { const e = $(id); if (e.textContent !== text) e.textContent = text; }

function hud() {
  if (mini) return streetHud(mini);
  $('turn').hidden = !(running && !paused && mustTurn());
  const off = view && running && !replay && num('arrow') === 1 ? view.goalOff() : null;
  $('goal-arrow').hidden = !off;
  if (off) {
    $('goal-arrow').className = off.side;
    say('goal-arrow', off.side === 'right' ? `Goal ${off.metres} m ▶` : `◀ Goal ${off.metres} m`);
  }
  say('score-you', String(state.score[0]));
  say('score-them', String(state.score[1]));
  const t = Math.ceil(state.time);
  say('clock', state.suddenDeath ? 'NEXT GOAL' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  if (shootout) {
    const n = shootout.taken[shootout.turn].length + (shootout.stage === 'after' ? 0 : 1);
    say('clock', n > 5 ? 'SUDDEN DEATH' : `KICK ${Math.max(1, n)} OF 5`);
  }
  say('target', shootout ? 'PENS' : state.rules.goalsToWin === 1 ? 'GOLDEN' : state.rules.goalsToWin >= TIMED ? 'ON TIME' : `TO ${state.rules.goalsToWin}`);
  const haveBall = !!pinned || (shootout ? shootout.turn === 0 : state.ball.owner === state.players[state.active]);
  const up = haveBall || shootout ? null : aerial(state, state.players[state.active], 16); // a ball in the air near you
  say('shoot', haveBall ? 'Shoot' : shootout ? 'Dive' : up === 'head' ? 'Head' : up === 'volley' ? 'Volley' : 'Tackle');
  say('pass', haveBall ? 'Pass' : up ? 'Nod on' : 'Switch');
  say('through', haveBall ? 'Through' : 'Press');
  $('through').classList.toggle('defend', !haveBall);
  say('extra', haveBall ? 'Shield' : 'Help');
  $('extra').classList.toggle('defend', !haveBall);
  const hold = running && !paused && !replay ? (pinned ?? input.charging()) : null;
  for (const id of ['shoot', 'pass', 'through'] as const) {
    $(id).classList.toggle('charging', hold?.kind === id);
    $(id).style.setProperty('--charge', String(hold?.kind === id ? hold.power : 0));
  }
  $('power').hidden = !hold;
  if (hold) {
    const lob = hold.kind !== 'shoot' && hold.power >= LOFT_AT;
    $('power').className = hold.kind + (lob ? ' lob' : '') + (hold.power >= 1 ? ' full' : '');
    $('power').style.setProperty('--charge', String(hold.power));
    say('power-name', (hold as { move?: string }).move || (lob ? 'Lob' : hold.kind === 'shoot' ? 'Shot' : hold.kind === 'pass' ? 'Pass' : 'Through'));
    say('power-value', `${Math.round(hold.power * 100)}%`);
  }
  if (duo && state.friend) {
    const his = state.players[state.friend.active]!, has = state.ball.owner === his, high = has ? null : aerial(state, his, 16);
    say('shoot2', has ? 'Shoot' : high === 'head' ? 'Head' : high === 'volley' ? 'Volley' : 'Tackle');
    say('pass2', has ? 'Pass' : high ? 'Nod on' : 'Switch');
    say('through2', has ? 'Through' : 'Press');
    $('through2').classList.toggle('defend', !has);
    say('extra2', has ? 'Shield' : 'Help');
    $('extra2').classList.toggle('defend', !has);
    const his2 = running && !paused && !replay ? second.charging() : null;
    for (const id of ['shoot', 'pass', 'through'] as const) {
      $(id + '2').classList.toggle('charging', his2?.kind === id);
      $(id + '2').style.setProperty('--charge', String(his2?.kind === id ? his2.power : 0));
    }
  }
  say('banner', view && running && !replay && !lesson ? state.message : '');
  if (practice) say('banner', '');
  say('who', NAMES[0][state.players[state.active].slot]);
  const set = shootout ? null : yourSetPiece();
  $('kicker').hidden = !set || !!lesson || !!practice;
  coach();
  if (!set && picking) { picking = false; $('kicker-list').hidden = true; }
  say('kicker-name', slotName(state.taker ?? 0));
  $('replay').hidden = !replay && !playing;
  $('energy').style.setProperty('--left', String(state.players[state.active].energy));
}

function end() {
  running = false;
  const [a, b] = state.score;
  $('result').textContent = duo ? `${teamName(a > b ? 0 : 1)} win` : a > b ? 'You win' : 'You lose';
  $('final').textContent = `${teamName(0)} ${a} - ${b} ${teamName(1)}`;
  $('custom').textContent = a > b ? 'Winners stay.' : 'Loser fetches the ball.';
  $('scorers').replaceChildren(...goals.map((g) => Object.assign(document.createElement('li'), { textContent: g })));
  if (!duo && !net) { localStorage.setItem(DAILY_KEY, JSON.stringify(finish(dailyRecord(), today(), a, b))); showDaily(); }
  $('brag').textContent = 'Share result';
  if (cupMatch) endCup();
  if (leagueMatch) endLeague();
  if (careerMatch) endCareer();
  menu.go('full');
}

function tick() {
  if (net?.role === 'guest') return steer();
  if (playing) {
    playing.at += 0.6;
    if (playing.at >= playing.frames.length - 1) void endClip(true);
    return;
  }
  if (!running || paused || picking || mustTurn()) return;
  if (replay) {
    replay.at += 0.6; // slow motion
    if (replay.at >= replay.frames.length - 1) replay = null;
    return;
  }
  if (shootout) return shoot(shootout);
  if (mini) return street(mini);
  const controls = state.phase === 'play' ? input.read(state.ball.owner === state.players[state.active])
    : state.phase !== 'goal' && (state.phase === 'ready' || duo) && state.kickoff === 0 ? input.read(false) : (input.read(false), noControls());
  // stick directions are screen directions: turn them by the way the camera faces
  if (view) controls.move = pitchMove(controls.move, view.heading());
  const was = state.phase;
  if (lesson) prepare(lesson, state, STEP);
  if (practice) ready(practice, state, STEP);
  let across: Controls | undefined;
  if (duo) { // the right-hand player: heard in play and at his own restart
    across = state.phase === 'play' ? second.read(state.ball.owner === state.players[state.friend!.active])
      : state.phase !== 'goal' && state.kickoff === 1 ? second.read(false) : (second.read(false), noControls());
    if (view) across.move = pitchMove(across.move, view.heading());
  }
  step(state, controls, STEP, net ? friend : across);
  if (net) {
    friend = used(friend);
    outbox.push(...state.events);
    if (++ticks % 3 === 0 || state.phase === 'over') { net.link.send({ t: 's', d: pack(state, outbox) }); outbox = []; }
  }
  if (lesson) learn(lesson, controls);
  if (practice) {
    tally(practice, state, STEP);
    if (practice.done && (over += STEP) > 1.2) return endPractice(practice);
  }
  if (!running) return;
  sound(state.events);
  pending.push(...state.events);
  previous = current; current = capture(state);
  if (was === 'play') { history.push(current); if (history.length > 200) history.shift(); }
  if (was === 'play') watchForMoments();
  if (state.events.includes('goal')) {
    // the last three seconds, then a short hold on the ball in the net
    if (num('replays') === 1 && !lesson && !practice && !net) replay = { frames: [...history.slice(-180), ...Array(20).fill(current)], at: 0 };
    noteGoal();
    coming = null;
    const by = state.players[state.scorer]!;
    keepClip('Goal', NAMES[by.team]![by.slot]!, clockNow(), [...history.slice(-180), ...Array(20).fill(current)]);
    history = [];
  }
  if ((state.phase as string) === 'over' && !replay) end();
}

/** One step of the shootout, in place of the match. */
function shoot(so: Shootout) {
  // Shoot charges your kick; while they are taking theirs it is the keeper's dive
  const controls = input.read(so.turn === 0 && so.stage === 'aim');
  if (view) controls.move = pitchMove(controls.move, view.heading());
  shootoutStep(so, state, controls, STEP, Object.keys(difficulty).indexOf(value('level') as string));
  state.events.forEach((e) => play(e, so.turn === 0));
  pending.push(...state.events);
  view?.setPenalty((1 - so.turn) as 0 | 1);
  previous = current; current = capture(state);
  if (so.done && (over += STEP) > 1.6) endShootout(so);
}

/** The match's events, heard from your side of the touchline. */
function sound(events: readonly GameEvent[]) {
  const felt = moodOf(state);
  events.forEach((e) => play(e, !felt || felt.by === 0));
}

function noteGoal() {
  const who = state.players[state.scorer];
  const elapsed = Math.max(0, Math.floor(state.rules.matchSeconds - state.time));
  $('replay-kind').textContent = 'GOAL';
  $('scorer').textContent = `${NAMES[who.team][who.slot]} · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  $('scorer-team').textContent = teamName(who.team);
  goals.push(`${teamName(who.team)} · ${$('scorer').textContent}`);
  if (careerMatch && who.team === 0 && who.who === 0) ownGoals++;
}

// ---- playing a friend ----
// The host runs the match as usual, with the friend's controls for the other side; the guest only
// sends controls and draws what arrives.
let net: { role: 'host' | 'guest'; link: Link } | null = null, dropLink: (() => void) | null = null;
let stranger = false; // met through Find a player, not by a friend's code
let friend = noControls(), outbox: GameEvent[] = [], ticks = 0, gotAt = 0;
declare const __VERSION__: string;
declare const __MATCH__: string; // what two phones must share to play, see vite.config.ts
const match = typeof __MATCH__ === 'string' ? __MATCH__ : '';
const version = typeof __VERSION__ === 'string' ? __VERSION__ : '';
// so anyone can see which build their phone is showing
$('version').textContent = version ? `Updated ${version.replace('T', ' ')} GMT` : '';

function leaveOnline() {
  if (!dropLink) return;
  dropLink(); dropLink = null; net = null; friend = noControls(); outbox = [];
  useTeam(team); wear();
  $('rematch').hidden = false; $('online-code').textContent = ''; $('online-invite').hidden = true;
}
// names a friend's phone sent us: they can be reported, and their sender blocked
let host = '', ownNames: string[][] = [];
function reportNames() {
  tell(`Names reported: ${NAMES.flat().join(', ')}`, `player ${host}`);
  NAMES.forEach((t, i) => t.splice(0, t.length, ...ownNames[i]!));
}
$('report-names').addEventListener('click', () => {
  reportNames();
  $('report-names').textContent = 'Reported. Names hidden.';
  $<HTMLButtonElement>('report-names').disabled = true;
});
$('block-player').addEventListener('click', () => {
  if (!$<HTMLButtonElement>('report-names').disabled) reportNames();
  block(localStorage, host);
  leaveOnline(); running = paused = false; apply(); lineUp(); menu.go('home');
});
function hostMatch() {
  useTeam([0, 1, 2, 3, 4, 5]); // online is played with the standard sides, so both phones show the same
  lineUp();
  surprise = Math.random(); dressSides();
  state = createState(value('level') as Difficulty, Math.random, { ...rulesNow(), away: undefined, halfTime: false });
  invite(state);
  previous = current = capture(state);
  friend = noControls(); outbox = [];
  streetSeed = 1 + Math.floor(Math.random() * 100000);
  net!.link.send({ t: 'setup', setup: {
    v: match, rules: state.rules, level: state.level, kits: kits.map((k) => KITS.indexOf(k)), names: stranger ? [[], []] : NAMES, from: playerId(localStorage),
    park: value('park'), weather: value('weather'), night: num('time') === 1, seed: streetSeed,
  } });
  begin();
}
function begin() {
  view?.newMatch(streetSeed);
  running = true; goals = [];
  menu.go(null);
  input.read(false);
}
function joinMatch(raw: unknown) {
  const setup = readSetup(raw);
  if (!setup || setup.v !== match) { leaveOnline(); menu.go('home'); menu.open('online'); $('online-status').textContent = 'One of you has an older game. Update the app, or reload the web page, then try again.'; return; }
  useTeam([0, 1, 2, 3, 4, 5]);
  lineUp();
  kits = [KITS[setup.kits[0]] ?? KITS[0], KITS[setup.kits[1]] ?? KITS[1]];
  wear();
  if (isBlocked(localStorage, setup.from)) { leaveOnline(); menu.go('home'); menu.open('online'); $('online-status').textContent = 'You blocked this player, so the match was not joined.'; return; }
  host = setup.from ?? ''; ownNames = NAMES.map((t) => [...t]);
  // a stranger's squad names are not shown: anything could be typed there
  if (!stranger) NAMES.forEach((t, i) => t.splice(0, t.length, ...setup.names[i]!));
  view?.setPark((offers('park', setup.park) ? setup.park : 'sand') as Park, setup.night);
  view?.setWeather((offers('weather', setup.weather) ? setup.weather : 'Clear') as Weather);
  state = createState(setup.level, Math.random, setup.rules);
  previous = current = capture(state);
  streetSeed = setup.seed;
  $('rematch').hidden = true;
  $('report-names').textContent = 'Report names';
  $<HTMLButtonElement>('report-names').disabled = false;
  begin();
}
function arrived(data: unknown) {
  const m = data as { t?: string; c?: unknown; d?: unknown; setup?: unknown };
  if (!net || !m) return;
  if (net.role === 'host') { if (m.t === 'c') friend = hold(friend, cleanControls(m.c)); return; }
  if (m.t === 'setup') return joinMatch(m.setup);
  if (m.t !== 's' || !running) return;
  const before = current;
  if (!unpack(m.d, state)) return;
  previous = before; current = capture(state); gotAt = performance.now();
  sound(state.events);
  pending.push(...state.events);
  if (state.events.includes('goal')) noteGoal();
}
/** The guest's side of a tick: read the stick and buttons and send them across. */
function steer() {
  if (!running || mustTurn()) return;
  const c = input.read(state.ball.owner === state.players[state.active]);
  if (view) c.move = pitchMove(c.move, view.heading());
  c.move = { x: c.move.x, y: -c.move.y }; // the guest sees the pitch turned round
  if (c.shoot !== null || c.pass || c.through || c.tackle || c.swap || c.skill || c.run || ++ticks % 3 === 0) net!.link.send({ t: 'c', c });
}
const handlers = (role: 'host' | 'guest'): Handlers => ({
  code: (code) => { $('online-code').textContent = code; $('online-invite').hidden = false; $('online-status').textContent = 'Send your friend the invite, then stay here. Waiting for them to join...'; },
  open: (link) => { net = { role, link }; if (role === 'host') hostMatch(); },
  message: arrived,
  lost: (why) => {
    leaveOnline();
    running = false; lineUp(); apply(); menu.go('home'); menu.open('modes'); menu.open('online');
    $('online-status').textContent = stranger ? why.replace(/Your friend/g, 'The other player') : why;
  },
});
$('more-options').addEventListener('click', () => {
  const open = $('match-rows').classList.toggle('more');
  $('more-options').textContent = open ? 'Fewer options' : 'More options';
  $('more-options').setAttribute('aria-expanded', String(open));
});
$('online-open').hidden = !canLink();
$('online-open').addEventListener('click', () => { leaveOnline(); $('online-status').textContent = ''; menu.open('online'); });
$('online-invite').addEventListener('click', async () => {
  const url = `${location.origin}/?join=${$('online-code').textContent}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Small Poles', text: 'Play me at Small Poles', url });
    else { await navigator.clipboard.writeText(url); $('online-status').textContent = 'Link copied. Paste it to your friend, then stay here.'; }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') $('online-status').textContent = 'Could not share. Tell your friend the code instead.';
  }
});
$('online-find').addEventListener('click', () => {
  leaveOnline(); unlockAudio(); stranger = true;
  $('online-status').textContent = 'Looking for a player. Stay on this screen...';
  dropLink = findLink(match, { ...handlers('host'), code: () => {} }, handlers('guest'));
});
$('online-host').addEventListener('click', () => {
  leaveOnline(); unlockAudio(); stranger = false;
  $('online-status').textContent = 'Making a code...';
  dropLink = hostLink(handlers('host'));
});
$('online-join').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $<HTMLInputElement>('online-entry').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { $('online-status').textContent = 'A code has six letters and numbers.'; return; }
  leaveOnline(); unlockAudio(); stranger = false;
  $('online-status').textContent = 'Joining...';
  dropLink = joinLink(code, handlers('guest'));
});

function learn(l: Lesson, controls: Controls) {
  check(l, state, controls, STEP);
  if (l.at >= STEPS.length) remember();
  if (finished(l)) start(true, false);
}

// ---- when something in the game breaks ----
let faults: number[] = [];
/** Stop the match where it is, and offer a way on. */
function broke(why: string) {
  pause();
  $('broke-text').textContent = why;
  if ($('broke').hidden) { $('broke').hidden = false; $('broke-on').focus(); }
}
$('broke-on').addEventListener('click', () => { faults = []; $('broke').hidden = true; if (paused) resume(); });
$('broke-menu').addEventListener('click', () => {
  faults = []; $('broke').hidden = true;
  leaveOnline(); running = paused = false; replay = null; playing = null; apply(); lineUp(); menu.go('home');
});
$('broke-reload').addEventListener('click', () => location.reload());

function frame(now: number) {
  // booked first, so one fault can never stop the game for good
  requestAnimationFrame(frame);
  try { turn(now); } catch (e) {
    const x = e as Error;
    report(String(x?.message ?? x), String(x?.stack ?? ''));
    acc = 0;
    // a single slip is ridden over; three close together and the player is told
    faults = [...faults.filter((t) => now - t < 3000), now];
    if (faults.length >= 3) broke('The match hit a fault and has been paused. Carry on, or go back to the menu.');
  }
}
function turn(now: number) {
  // a 120 Hz screen would draw twice as often as the game can show a difference, and run hot
  if (tooSoon(now - last, view?.gap())) return;
  if (dropLink && !net && menu.on() !== 'online') leaveOnline(); // they backed out before anyone joined
  lineupSeen();
  if (running && !paused && !replay && !playing && atBreak() && menu.on() === null) { showSubs(); menu.go('subs'); }
  const dt = Math.min(0.1, (now - last) / 1000);
  acc += dt; last = now;
  while (acc >= STEP) { acc -= STEP; tick(); }
  if (running && !replay && !playing && state.phase === 'over') end();
  let shown: State;
  const rolling = playing ?? replay;
  if (rolling) {
    const i = Math.min(Math.floor(rolling.at), rolling.frames.length - 2);
    shown = { ...blend(state, rolling.frames[i]!, rolling.frames[i + 1]!, Math.min(1, rolling.at - i)), message: '', phase: 'play', events: rolling.frames[i]!.events };
  } else {
    // draw part-way between the last two physics steps, so motion does not stutter
    shown = { ...blend(state, previous, current, net?.role === 'guest' ? Math.min(1, (performance.now() - gotAt) / 50) : acc / STEP), events: pending };
  }
  view?.setReplay(!!rolling);
  view?.setReplayView(replayView);
  const inPlay = running && !paused && !document.hidden;
  ambience(inPlay);
  const screen = menu.on();
  // the opening tune once sound is allowed, and a short call as each game starts
  if (running && !wasRunning) { if (num('music') === 1) intro('game'); greeted = true; }
  wasRunning = running;
  if (!greeted && !running && output()?.ctx.state === 'running') { greeted = true; if (num('music') === 1) intro('open'); }
  if (num('music') !== 1 || document.hidden) hush();
  music(!running && screen !== null && screen !== 'pause' && screen !== 'subs' && num('music') === 1 && !document.hidden);
  // the lesson speaks of left and right, and online both ends share one picture: those stay side on
  // the street games have no one goal to face: they are watched from on high
  view?.setAngle(mini ? 1 : lesson || net ? 0 : num('angle'));
  const swap = swappedEnds(shown), seen = swap ? turned(shown) : shown;
  view?.setSwapped(swap);
  // behind the close-up the game's own picture rests, to leave the phone to it
  if (closeUpOpen()) { /* nothing to draw */ } else if (view) view.draw(seen, playing ? dt * 0.6 : paused || picking ? 0 : replay ? dt * 0.6 : dt); else draw(canvas, shown, flags());
  // straight after drawing, while the picture is still there to copy
  playing?.rec?.frame();
  pending = [];
  drawMap(map, seen, flags());
  hud();
}

// a line while the players arrive; the game can be played meanwhile
view?.watchLoading((done) => {
  $('loading').hidden = done >= 1;
  $('loading').style.setProperty('--done', String(done));
  $('loading-text').textContent = done < 0.35 ? 'Chalking the pitch' : done < 0.75 ? 'Calling the boys' : 'Pumping the ball';
});
apply();
lineUp();
menu.go('home');
account = createAccount({ menu, quiet: () => !running });
// opened from an invite link: fill the code in, and leave joining to them
const invited = new URLSearchParams(location.search).get('join')?.toUpperCase() ?? '';
if (canLink() && /^[A-Z0-9]{6}$/.test(invited)) {
  window.history.replaceState(null, '', location.pathname);
  menu.open('modes'); menu.open('online');
  $<HTMLInputElement>('online-entry').value = invited;
  $('online-status').textContent = 'Your friend invited you. Press Join to play.';
}
// browsers allow sound only after a touch, so any one wakes it; the phone app may allow it at once
unlockAudio();
for (const type of ['pointerup', 'keydown']) addEventListener(type, () => unlockAudio(), { capture: true });
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
