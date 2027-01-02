import { ballReturn } from './returnBall';
import { footing } from './footing';
import { exertion } from './exertion';
import { sandBed } from './sand';
import { fittedKit } from './tailoring';
import { arenas } from './arena';
import { CORNER_COLOURS } from '../../game/corners';
// The 3D view. It only reads the game state; the rules live in src/game.
import { setDust } from './dirt';
import { moodOf, reaction, supports, type Buzz } from '../../game/crowd';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FIELD, PLAYER_R, goalY, type State, ACT_SECONDS } from '../../game/sim';
import { squads } from '../../game/squad';
import { STREET, STREETWEAR, BIBS } from '../kits';
import { proportions, HAIR, SKIN_TONES, BOOTS, defaults, MAX_SIDE, SQUAD, PLAYERS, type Custom } from './look';
import { clamp } from '../../game/vec';
import { S, wx, wz, ball3, paint, fitPitch } from './kit';
import { person, pose, dirty, stride, setDetail, gazeAt, watchFor, type Person } from './people';
import { rainfall, rainAt, type Weather } from './weather';
import { street, groundPlane } from './street';
import { props } from './props';
import { cascades } from './shadows';
import { CLIPS } from './motion-data';
import { loadHeads, addHead, type Mood } from './faces';
import { loadCast, figure, WHO, type Cast, type Figure, type Dressing } from './cast';
import { parks, type Park } from './park';
import { isTown } from './places';
import { hdrSky } from './sky';
import { clutter, water, sunbeams, dust, contactShadows, haze } from './effects';
import { createPost } from './post';
import { makeGoal } from './goal';
import { KITS, TEAM_COLOURS, type Kit } from '../kits';
import { pacer, SOONEST, EVEN } from './pace';

export const NAMES = squads.map((team) => team.map((p) => p.name));

export const BALLS = [
  { name: 'Classic', note: 'White leather with black patches.', base: '#fbf7ee', mark: '#1a1a1a' },
  { name: 'Red rubber', note: 'The bouncy one from the kiosk.', base: '#c8322b', mark: '#7c1712' },
  { name: 'Sunshine', note: 'Easy to spot after dark.', base: '#f5c518', mark: '#1f3a8a' },
  { name: 'Lagoon', note: 'White with green patches.', base: '#f4f7f2', mark: '#137a55' },
];

export const SUNWARD = new THREE.Vector3(0.66, 0.46, 0.36).normalize();
const HAZE = '#e3d3b8', SUN = 3.3, FILL = 0.75;

export function buildScene(mirrors = true) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 45, 120);

  // a low golden sun from over the camera's shoulder: lit walls and long, crisp shadows
  const sun = new THREE.DirectionalLight('#ffdcab', SUN);
  sun.position.copy(SUNWARD).multiplyScalar(34); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 1.6; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 30, bottom: -30, near: 1, far: 80 });
  const sky = new THREE.HemisphereLight('#c5d8f5', '#a5845c', FILL);
  scene.add(sun, sky);

  // Everything laid out to the size of the pitch goes in one group, so it can be laid again.
  fitPitch();
  let laid = `${FIELD.w}x${FIELD.h}`, bed = new THREE.Group();
  scene.add(bed);
  groundPlane(bed as unknown as THREE.Scene);
  // the street is rebuilt when a new match, or a city park, asks for a different one
  let hood = new THREE.Group(), seed = 11, place = 'sand';
  const retrieval = ballReturn();
  let { crowd, seller, lit } = street(hood as unknown as THREE.Scene, seed, place);
  scene.add(hood);
  function rebuild(nextSeed: number, nextPlace: string) {
    if (nextSeed === seed && nextPlace === place) return;
    retrieval.reset();
    seed = nextSeed; place = nextPlace;
    hood.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    scene.remove(hood); hood = new THREE.Group();
    ({ crowd, seller, lit } = street(hood as unknown as THREE.Scene, seed, place));
    scene.add(hood);
    changed = true;
  }
  let loose = props(bed as unknown as THREE.Scene);
  let litter = clutter(bed as unknown as THREE.Scene);
  const reflectors = water(bed as unknown as THREE.Scene, mirrors);
  const beams = sunbeams(scene);
  beams.visible = false; // only dusty air makes them, and it washed the picture out
  const puff = dust(scene);
  const rain = rainfall(scene, mirrors ? 1100 : 450);
  let banks = haze(bed as unknown as THREE.Scene, mirrors ? 14 : 8);
  let weather: Weather = 'Changing';
  const setWeather = (w: Weather) => { weather = w; };
  let pitch = bed.getObjectByName('ground') as THREE.Mesh;
  let sand = sandBed(pitch.material as THREE.MeshStandardMaterial);
  const planted = new Uint8Array(MAX_SIDE * 4);
  let surface: Park = 'sand';
  let setGround = parks(bed as unknown as THREE.Scene);
  setDust('sand');
  let night = false;
  const setPark = (park: Park, dark: boolean) => {
    if (surface !== park) {
      surface = park;
      puff.reset();
      planted.fill(0);
    }
    night = dark;
    setDust(park);
    rebuild(seed, isTown(park) ? park : 'sand'); // the three parks share one neighbourhood
    setGround(park, dark, !marked);
    changed = true;
    litter.visible = !lean && park !== 'astro'; // a swept pitch: no stones or grass on the turf
    // after dark the light comes from high floodlights, cool and even
    sun.color.set(dark ? '#f4f7ff' : '#ffdcab'); // white floodlight
    if (dark) sun.position.set(9, 30, 5); else sun.position.copy(SUNWARD).multiplyScalar(34);
    // each town's daylight has its own colour: hard and white on the coast, soft and green in the forest
    const air = { accra: ['#fff0d8', '#cfe2fa', '#9a948a'], kumasi: ['#ffd29a', '#cdd6ea', '#a8764e'], bibiani: ['#f4e6c8', '#c2d6d8', '#7d7a4a'], village: ['#ffe8c0', '#bfdcff', '#b59a6c'], market: ['#ffd8a4', '#c8d4ea', '#9a7c5c'] }[park as string] ?? ['#ffdcab', '#c5d8f5', '#a5845c'];
    if (!dark) sun.color.set(air[0]!);
    sky.color.set(dark ? '#c3d0f0' : air[1]!); sky.groundColor.set(dark ? '#8a8f78' : air[2]!);
  };

  let changed = true; // something new needs its shaders prepared
  const players: Person[] = [], looks: Custom[] = [];
  // Editable heads are local. Load the Blender cast once for the original looks.
  const heads = loadHeads();
  let cast: Cast | null = null, fetching = false, squadOpen = false, closeUps = true;
  const swap: (((on: boolean, mood?: Mood) => void) | null)[] = [];
  const figures: (Figure | null)[] = [], dressings: Dressing[] = [];
  const usesCast = (c: Custom, i: number) => !plainWear && !c.build && !c.beard && !c.extra && c.boots < 5 && !fittedKit(dressings[i].team);
  /** Put one of the Blender squad in the place of a light figure, dust and all. */
  function stand(i: number) {
    const p = players[i], team = wearing[i]!;
    // The fitted kits and avatar presets use the editable player mesh.
    if (!usesCast(looks[i], i)) return;
    const f = figure(cast!, p, WHO.flat()[ids[team * SQUAD + playing[i]!]!]!, dressings[i]!);
    figures[i] = f; swap[i] = f.show;
    p.root.userData.soiled = f.soil;
    const g = (p.root.children[0] as THREE.SkinnedMesh).geometry;
    f.soil(g.getAttribute('dirt').array as Float32Array, g.getAttribute('position').array);
  }
  let loading: (done: number) => void = () => {};
  let arrived: () => void = () => {};
  const onCast = (fn: () => void) => { arrived = fn; };
  /** Hear how far the players have come, 0 to 1. */
  const watchLoading = (fn: (done: number) => void) => { loading = fn; };
  function needHeads() {
    if (fetching || !looks.some(usesCast)) return;
    fetching = true;
    loading(0);
    loadCast((done) => loading(done)).then((c) => { cast = c; players.forEach((_, i) => stand(i)); changed = true; arrived(); })
      .catch(() => { /* The editable players already have their heads. */ })
      .finally(() => loading(1));
  }
  const setSquad = (on: boolean) => { squadOpen = on; if (on) needHeads(); };
  const allowCloseUps = (on: boolean) => { closeUps = on; };
  /** Replays, celebrations and the squad screen show the better heads; play does not. */
  function faces(s: State) {
    const close = closeUps && (showcase === null ? replaying || s.phase === 'goal' : squadOpen || showcase === 'lineup' || typeof showcase === 'number');
    swap.forEach((f, i) => f?.(close, mood(s, i)));
  }
  /** Everyone blinks in his own time; after a goal the scorers shout and grin, the others fall long-faced. */
  const moisture = new Float32Array(PLAYERS);
  const kitEffects: ReturnType<typeof exertion>[] = [];
  const sweatAt = (i: number) => wearing[i] * SQUAD + playing[i];
  const strain = new Float32Array(PLAYERS), impact = new Float32Array(PLAYERS);
  function mood(s: State, i: number): Mood {
    const every = 2.6 + (i % 5) * 0.7, t = (clock + i * 1.3) % every;
    const playingNow = showcase === null;
    const tired = playingNow ? strain[i] : 0, pain = playingNow ? impact[i] : 0;
    const regret = playingNow && i === missed ? clamp((sad - clock) * 2, 0, 1) : 0;
    const after = playingNow && s.phase === 'goal' && !replaying, ours = Math.floor(i / MAX_SIDE) !== s.kickoff;
    const beat = 0.5 + 0.5 * Math.sin(clock * 5 + i);
    return {
      sweat: playingNow ? moisture[sweatAt(i)] : 0,
      blink: t < 0.18 ? Math.sin((t / 0.18) * Math.PI) : .38 * pain,
      shout: after && ours ? 0.45 + 0.55 * beat : .35 * pain + tired * (.16 + .22 * beat),
      grin: squadOpen ? (looks[i].face === 3 ? .24 : 0) : after && ours ? 0.7 : 0,
      dismay: after && !ours ? 0.9 : Math.max(.8 * regret, .7 * pain, .26 * tired),
    };
  }
  let sides: [Kit, Kit] = [KITS[0], KITS[1]];
  /** Change into street clothes, or back. */
  const setClothes = (on: boolean) => {
    if (on === casual) return;
    casual = on;
    looks.forEach((c, i) => dress(Math.floor(i / MAX_SIDE), i % MAX_SIDE, c, playing[i], wearing[i]));
  };
  let teamBib = ''; // one colour for your whole side
  const setBib = (color: string) => {
    if (color === teamBib) return;
    teamBib = color;
    looks.forEach((c, i) => dress(Math.floor(i / MAX_SIDE), i % MAX_SIDE, c, playing[i], wearing[i]));
  };
  /** Which sides wear their own jerseys rather than one kit. */
  const setOwn = (mine: boolean, theirs: boolean) => {
    if (mine === own[0] && theirs === own[1]) return;
    own = [mine, theirs];
    looks.forEach((c, i) => dress(Math.floor(i / MAX_SIDE), i % MAX_SIDE, c, playing[i], wearing[i]));
  };
  let own: [boolean, boolean] = [false, false];
  let ids = Array.from({ length: PLAYERS }, (_, i) => i); // who is in each of the two squads' places
  let seats: Custom[] = ids.map(defaults); // and how each of them looks
  /** A new choice of team: everyone takes their new place. */
  const setRoster = (order: readonly number[], all: readonly Custom[]) => {
    ids = [...order]; seats = order.map((i) => all[i]!);
    sixth = seats[MAX_SIDE]!;
    stains.clear();
    for (const team of [0, 1]) for (let slot = 0; slot < MAX_SIDE; slot++) dress(team, slot, seats[team * SQUAD + slot]!, slot, team);
  };
  const playing: number[] = []; // which of the squad is in each place, after substitutions
  const wearing: number[] = []; // whose squad that is: your side's, but for one man lent to the title line-up
  let casual = false; // street clothes, not team kits
  let plainWear = false; // everyone in what they came out in, for stay for you
  const setStreet = (on: boolean) => {
    if (on === plainWear) return;
    plainWear = on;
    looks.forEach((c, i) => dress(Math.floor(i / MAX_SIDE), i % MAX_SIDE, c, playing[i], wearing[i]));
  };
  // dust on each of the squad, so it comes back after a change of shirt and goes off with a substitute
  const stains = new Map<string, Float32Array>(), touched: boolean[] = [], slid: boolean[] = [];
  /** Build (or rebuild) one player from how they are meant to look. */
  function dress(team: number, slot: number, c: Custom, who = playing[team * MAX_SIDE + slot] ?? slot, as = team) {
    const i = team * MAX_SIDE + slot, old = players[i];
    playing[i] = who; wearing[i] = as;
    const side = own[as] ? KITS[c.jersey]! : sides[as]!, home = STREET[as]![who % STREET[as]!.length]!;
    const kit = casual ? { shirt: home[0], trim: home[0], pattern: 'plain' as const, shorts: home[1], socks: '#e9e4d8' } : { shirt: side.main, trim: side.second, pattern: side.pattern, shorts: side.shorts, socks: side.socks };
    const name = c.name, crest = casual || plainWear ? '' : side.name;
    // your side's colour for everyone, or each man's own choice; the other side wears none
    const bibbed = as === 0 && !plainWear ? teamBib || BIBS[c.bib]!.color : '';
    looks[i] = c;
    const out = plainWear ? STREETWEAR[i % STREETWEAR.length]! : null;
    if (out) Object.assign(kit, { shirt: out.top, trim: out.top, pattern: 'plain', shorts: out.bottom, socks: '#e9e4d8' });
    const p = person({ ...kit, wear: out ?? undefined, skin: SKIN_TONES[c.skin], shoes: out?.shoes ?? BOOTS[c.boots], style: HAIR[c.hair], face: c.face, number: out ? undefined : c.number, name, team: crest, extra: c.extra, bib: bibbed });
    const [broad, tall] = proportions(c);
    const build = squads[as]![who]!; // tall back, lean winger
    p.root.scale.set(1.2 * build.width * broad, 1.2 * build.height * tall, 1.2 * build.width * broad);
    if (old) { p.root.position.copy(old.root.position); p.root.rotation.copy(old.root.rotation); scene.remove(old.root); (old.root.children[0] as THREE.SkinnedMesh).geometry.dispose(); old.root.traverse((o) => { if (o.userData.bib) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } }); }
    p.root.userData.moves = true;
    scene.add(p.root); players[i] = p;
    dirty(p, stains.get(String(ids[as * SQUAD + who])));
    dressings[i] = {
      ...kit, boots: BOOTS[c.boots]!,
      skin: SKIN_TONES[c.skin]!, style: HAIR[c.hair]!, hair: '#140d09', number: c.number, name, team: crest, bib: bibbed,
    };
    figures[i]?.dispose(); figures[i] = null;
    kitEffects[i] = exertion(p);
    swap[i] = addHead(p, heads, c);
    if (cast) stand(i);
    else if (squadOpen && usesCast(c, i)) needHeads();
    changed = true;
  }
  for (const team of [0, 1]) for (let slot = 0; slot < MAX_SIDE; slot++) dress(team, slot, seats[team * SQUAD + slot]!);

  /** A new match gets a street of its own; a rematch keeps the one it had. */
  const newMatch = (next: number) => { layPitch(); retrieval.reset(); moisture.fill(0); strain.fill(0); impact.fill(0); missed = shooter = -1; sand.reset(); puff.reset(); planted.fill(0); rebuild(next, place); loose.reset(); needHeads(); goalsSeen = 0; stains.clear(); players.forEach((m) => dirty(m, undefined)); };

  /** Both sides change shirts. */
  const setKits = (mine: Kit, theirs: Kit) => {
    if (mine === sides[0] && theirs === sides[1]) return;
    sides = [mine, theirs];
    looks.forEach((c, i) => dress(Math.floor(i / MAX_SIDE), i % MAX_SIDE, c, playing[i], wearing[i]));
  };

  // a netted pipe goal at each end, built to whatever width is being played
  const goals = ([0, 1] as const).map((t) => {
    const g = makeGoal();
    g.group.position.set(0, 0, wz(goalY(t)));
    if (wz(goalY(t)) < 0) g.group.rotation.y = Math.PI; // net always behind the line
    scene.add(g.group);
    return g;
  });
  const kicking = players.map(() => 1); // 1 = not kicking
  const gaze = players.map(() => 0); // how far each has turned to watch the ball
  const palm = new THREE.Vector3();
  const trapping = players.map(() => 1), aloft = players.map(() => false); // 1 = not taking a ball
  let held = -1, flying = 0, height = 0, since = 0, goalsSeen = 0;
  const sliding = players.map(() => 0), poking = players.map(() => 0); // how far into each tackle, eased
  const gait = players.map(() => 0), surge = players.map(() => 0), phase = players.map((_, i) => i), last = players.map(() => ({ x: 0, z: 0 }));

  const ball = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: BALLS[0].base, roughness: 0.55 });
  const patch = new THREE.MeshStandardMaterial({ color: BALLS[0].mark, roughness: 0.6 });
  const R = 0.13; // a size 5 ball is 11 cm across the middle; a touch more so it reads
  const skin = ball3(R, '#ffffff', 0, 0, 0, 24); skin.material = leather; ball.add(skin);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const spot = ball3(R * 0.34, '#000000', x * R * 0.74, y * R * 0.74, z * R * 0.74); spot.material = patch; ball.add(spot); }
  ball.userData.moves = true; scene.add(ball);
  const setBall = (i: number) => { leather.color.set(BALLS[i].base); patch.color.set(BALLS[i].mark); };
  let zoom = 1;
  let showcase: number | 'pitch' | 'lineup' | null = null, names = true;
  let sixth: Custom = defaults(MAX_SIDE); // your sixth man, who stands with the five for the title
  /** A player's slot for a close-up, 'pitch' to frame the match on the right of a menu, or nothing. */
  const setSixth = (c: Custom) => {
    sixth = c;
    if (showcase === 'lineup') dress(1, 0, sixth, MAX_SIDE, 0);
  };
  const setShowcase = (on: number | 'pitch' | 'lineup' | null) => {
    // the sixth man borrows one of their places while the line-up is up, and gives it back
    if (on === 'lineup' && wearing[MAX_SIDE] !== 0) dress(1, 0, sixth, MAX_SIDE, 0);
    else if (on !== 'lineup' && wearing[MAX_SIDE] === 0) dress(1, 0, seats[SQUAD]!, 0, 1);
    if (showcase !== on) puff.reset();
    showcase = on;
    chalk.visible = on === 'lineup';
    if (on === 'pitch' && camera.aspect > 1) camera.setViewOffset(1000 * camera.aspect, 1000, -330 * camera.aspect, -40, 1000 * camera.aspect, 1000);
    else if (on === 'lineup' && camera.aspect > 1) camera.setViewOffset(1000 * camera.aspect, 1000, -185 * camera.aspect, 0, 1000 * camera.aspect, 1000);
    else camera.clearViewOffset();
  };
  const setNames = (on: boolean) => { names = on; };
  const setZoom = (z: number) => { zoom = z; };
  // where the match is watched from: 0 side on, 1 high broadcast, 2 behind your player, 3 behind your goal
  let angle = 0;
  const setAngle = (a: number) => { angle = a; };
  /** Two on one phone and penalties are always watched side on. */
  // replays: 0 close on the ball, 1 side on, 2 broadcast, 3 follow, 4 behind the goal, 5 on the scorer
  let replayView = 0;
  const setReplayView = (v: number) => { replayView = v; };
  const watched = () => (replaying ? (replayView >= 1 && replayView <= 4 ? replayView - 1 : 0) : duo || penalty !== null ? 0 : angle);
  /** Which way is "up" on the screen, for the stick. */
  const heading = () => (watched() >= 2 ? 0 : -Math.PI / 2);
  let swapped = false; // the second half, drawn end for end: you attack the other goal
  const setSwapped = (on: boolean) => { swapped = on; };
  const aim = { x: 0, z: 0 }; // what the cameras behind look at, eased

  const ground = contactShadows(scene, MAX_SIDE * 6 + 1);
  const sole = new THREE.Vector3(), direction = new THREE.Vector3();
  const contacts: Parameters<typeof ground>[0] = [];
  const plant = players.map(() => footing());
  const feet = ['footL', 'footR'] as const;

  const marker = new THREE.Mesh(new THREE.RingGeometry(0.74, 0.82, 40), new THREE.MeshBasicMaterial({ color: '#ffd84d', side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; scene.add(marker);
  const other = new THREE.Mesh(marker.geometry, new THREE.MeshBasicMaterial({ color: '#38e1ff', side: THREE.DoubleSide }));
  other.rotation.x = -Math.PI / 2; other.visible = false; scene.add(other);
  let duo = false; // two people on one phone
  // own jerseys do not say which side anyone is on: a ring in the side's colour does, all drawn at once
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.5, 0.64, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), MAX_SIDE * 2);
  rings.frustumCulled = false; scene.add(rings);
  const hue = new THREE.Color(), spot = new THREE.Matrix4();
  for (let i = 0; i < MAX_SIDE * 2; i++) rings.setColorAt(i, hue.set(TEAM_COLOURS[i < MAX_SIDE ? 0 : 1]!));
  // the street game being played, if any: its own ground stands in for the pitch
  const street2 = arenas(scene);
  let playground: 'corners' | 'yard' | undefined, marked = true;
  function ringSides() {
    rings.visible = (own[0] && !casual && playground !== 'yard') || playground === 'corners';
    const own4 = playground === 'corners';
    if (own4 !== rings.userData.four) {
      rings.userData.four = own4;
      for (let i = 0; i < MAX_SIDE * 2; i++) rings.setColorAt(i, hue.set(own4 ? CORNER_COLOURS[i < MAX_SIDE ? 0 : 1 + ((i - MAX_SIDE) % 3)]! : TEAM_COLOURS[i < MAX_SIDE ? 0 : 1]!));
      rings.instanceColor!.needsUpdate = true;
    }
    if (!rings.visible) return;
    players.forEach((m, i) => {
      if (m.root.visible) spot.makeTranslation(m.root.position.x, 0.03, m.root.position.z); else spot.makeScale(0, 0, 0);
      rings.setMatrixAt(i, spot);
    });
    rings.instanceMatrix.needsUpdate = true;
  }
  const setDuo = (on: boolean) => { duo = on; };

  const label = (name: string) => {
    const tex = paint(256, 64, (c) => {
      c.font = '800 40px system-ui, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 8; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(name, 128, 46); c.fillStyle = '#fff'; c.fillText(name, 128, 46);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, visible: !!tex }));
    s.scale.set(1.1, 0.275, 1); return s;
  };
  const tags = NAMES[0].map(label);
  const tag = new THREE.Group(); tags.forEach((t) => tag.add(t)); scene.add(tag);
  /** A player's looks, and for your side the name tag. After a substitution `who` is another man of the squad. */
  const customise = (slot: number, c: Custom, team = 0, who = slot) => {
    if (slot >= MAX_SIDE) return;
    dress(team, slot, c, who);
    if (team) return;
    const next = label(c.name);
    tag.remove(tags[slot]); tags[slot] = next; tag.add(next);
  };
  let missed = -1, sad = 0, shooter = -1;


  // side-on from the touchline, attacking left to right, as close as the reference video
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 130);
  const look = new THREE.Vector3(0, 0, 0);
  let penalty: 0 | 1 | null = null; // whose goal a shootout kick is at
  let crowdFrame = 0;
  /** A phone that cannot keep up: half the onlookers who move, and no loose stones or grass. */
  let lean = false;
  const setLean = (on: boolean) => { lean = on; litter.visible = !on && surface !== 'astro'; };
  let replaying = false;
  const setReplay = (on: boolean) => { if (on !== replaying) puff.reset(); replaying = on; };
  let buzz: Buzz | null = null, cheerUntil = 0, clock = 0, near = 1, distance = 9, half = 6;

  let framing = 0;
  let reshape: () => void = () => {};
  let lift = 4.6, reach = 2.5; // camera height, and how far past your player it looks
  let wide = 40; // the side-on view's field of view
  function setAspect(aspect: number) {
    const tall = aspect < 1;
    const fov = tall ? 52 : 38;
    distance = tall ? 10.2 : 10.4;
    lift = tall ? 4.5 : 4.1; reach = tall ? 2.6 : 2;
    half = distance * Math.tan((fov * Math.PI) / 360) * aspect; // half the width in view, in metres
    wide = fov;
    camera.aspect = aspect; camera.fov = fov; camera.updateProjectionMatrix();
    reshape();
    setShowcase(showcase);
  }

  /** A match on a different pitch: lay the ground, the park and the street out again to fit it. */
  function layPitch() {
    if (laid === `${FIELD.w}x${FIELD.h}`) return;
    laid = `${FIELD.w}x${FIELD.h}`;
    fitPitch();
    retrieval.reset();
    const mirrored = reflectors[0]?.visible ?? true;
    bed.traverse((o) => { if (o instanceof Reflector) o.dispose(); if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    scene.remove(bed); bed = new THREE.Group(); scene.add(bed);
    const on = bed as unknown as THREE.Scene;
    groundPlane(on);
    loose = props(on);
    litter = clutter(on);
    reflectors.splice(0, reflectors.length, ...water(on, mirrors));
    reflectors.forEach((r) => (r.visible = mirrored));
    banks = haze(on, mirrors ? 14 : 8);
    pitch = bed.getObjectByName('ground') as THREE.Mesh;
    sand = sandBed(pitch.material as THREE.MeshStandardMaterial);
    setGround = parks(on);
    seed += 1; rebuild(seed - 1, place); // the same street, set out round the new pitch
    goals.forEach((g, t) => g.group.position.set(0, 0, wz(goalY(t as 0 | 1))));
    setPark(surface, night);
    marked = true; playground = undefined;
  }

  /** Move everything to match the game. `dt` is seconds since the last frame. */
  function update(s: State, dt: number, snap = false) {
    layPitch();
    clock += dt;
    contacts.length = 0;
    ball.position.set(wx(s.ball.pos.x), R + s.ball.z * S, wz(s.ball.pos.y));
    const wet = rainAt(weather, s.rules.matchSeconds - s.time);
    const active = !snap && !replaying && showcase === null && s.phase === 'play' && dt > 0;
    goals.forEach((g) => g.set(s.rules.goalHalf * S, s.rules.poles));
    if (playground !== s.arena?.kind) {
      playground = s.arena?.kind;
      if (marked !== !playground) { marked = !playground; setGround(surface, night, !marked); }
      changed = true;
    }
    goals.forEach((g) => (g.group.visible = !playground));
    street2.set(s.arena, s.rules.poles);
    players.forEach((m, i) => (m.root.visible = i % MAX_SIDE < (i < MAX_SIDE ? s.rules.teamSize : s.rules.away ?? s.rules.teamSize)));
    s.players.forEach((p) => {
      const i = p.team * MAX_SIDE + p.slot, m = players[i];
      m.root.position.set(wx(p.pos.x), 0, wz(p.pos.y));
      const turn = Math.atan2(p.face.x, p.face.y);
      const d = Math.atan2(Math.sin(turn - m.root.rotation.y), Math.cos(turn - m.root.rotation.y));
      m.root.rotation.y += snap ? d : d * Math.min(1, dt * 14);
      // ground actually covered since the last frame, so feet do not slide
      const x = m.root.position.x, z = m.root.position.z;
      let went = Math.hypot(x - last[i].x, z - last[i].z);
      if (went > 2 || snap) went = 0; // placed for a kickoff, not run
      last[i].x = x; last[i].z = z;
      const was = gait[i];
      if (dt > 0) gait[i] += (went / dt - gait[i]) * Math.min(1, dt * 9); // metres per second
      if (dt > 0) surge[i] += (clamp((gait[i] - was) / dt / 7, -1, 1) - surge[i]) * Math.min(1, dt * 7);
      phase[i] += (went / stride(gait[i])) * Math.PI * 2; // the recording's own stride, so feet stay planted
      // lean into bends, as a runner does
      const bend = clamp((-d * gait[i]) * 0.09, -0.2, 0.2);
      m.root.rotation.z += (bend - m.root.rotation.z) * Math.min(1, dt * 8);
      const swinging = s.swing && s.players[s.swing.p] === p;
      // how far through a special move; it has met the ball by the time it starts, so a header joins mid-leap
      const done = p.act ? 1 - p.actT / ACT_SECONDS[p.act] : 0;
      const header = p.act === 1 ? 0.3 + 0.7 * done : undefined, volley = p.act === 2 ? 0.35 + 0.65 * done : undefined;
      if (p.act === 1 || p.act === 2) kicking[i] = 1;
      if (swinging && kicking[i] >= 1) kicking[i] = 0.25;
      if (p.swing !== undefined) kicking[i] = Math.max(0.02, p.swing); // swinging at a thrown ball, hit or miss
      // if the frame with the wind-up was missed (a replay), join at the moment of contact
      if ((s.events.includes('kick') || s.events.includes('pass')) && p.cooldown > 0.25 && p.stun <= 0 && !p.act && kicking[i] >= 1) kicking[i] = 0.6;
      if (p.swing === undefined) kicking[i] = Math.min(1, kicking[i] + dt * (kicking[i] < 0.6 ? 3.8 : 2.6));
      const lunging = p.lunge > 0;
      // moving against the way they face: backwards, or across
      const v = Math.hypot(p.vel.x, p.vel.y);
      const forward = v > 1 ? (p.vel.x * p.face.x + p.vel.y * p.face.y) / v : 1;
      const across = v > 1 ? (p.face.x * p.vel.y - p.face.y * p.vel.x) / v : 0;
      const falling = p.down > 0 ? clamp(1 - p.down / 1, 0.02, 0.99) : undefined;
      // going to ground marks the kit, once each time (a replay shows it, but does not add to it)
      const down = p.down > 0, sliding0 = p.slide && p.lunge > 0;
      strain[i] = clamp(1 - p.energy, 0, 1);
      const id = sweatAt(i);
      if (active) {
        const effort = .12 + Math.min(1, gait[i] / 6) + .55 * strain[i];
        moisture[id] = Math.min(1, moisture[id] + effort * dt / 65);
      }
      kitEffects[i].soak(showcase === null ? moisture[id] : 0);
      const hit = impact[i] === 0 && (down || sliding0 || lunging || p.stumble > 0 || p.stun > 0);
      impact[i] = down || p.stumble > 0 || p.stun > 0 ? 1 : lunging ? .55 : Math.max(0, impact[i] - dt * 3);
      if (!replaying && ((down && !touched[i]) || (sliding0 && !slid[i]))) {
        const key = `${p.team}:${playing[i]}`;
        stains.set(key, dirty(m, stains.get(key), sliding0 ? 'slide' : 'fall'));
      }
      if (!replaying) { touched[i] = down; slid[i] = sliding0; }
      m.root.rotation.x = 0; m.root.position.y = 0;
      // into a tackle fast, out of it more gently
      const ease = (now: number, to: number) => (snap ? to : now + (to - now) * Math.min(1, dt * (to > now ? 18 : 8)));
      sliding[i] = ease(sliding[i], lunging && p.slide ? 1 : 0);
      poking[i] = ease(poking[i], lunging && !p.slide ? 1 : 0);
      trapping[i] = Math.min(1, trapping[i] + dt * 3);
      // "Stay!": while the ball is in the thrower's hands the rest stand straight and do not stir
      const attention = s.arena?.kind === 'yard' && s.players.some((q) => q.hold);
      pose(m, {
        // a cushioned or hard first touch, or a ball taken out of the air
        trap: p.act === 9 || p.act === 10 ? done : trapping[i] < 1 && kicking[i] >= 1 ? trapping[i] : undefined, high: aloft[i] && p.act !== 9 && p.act !== 10,
        stance: i, stride: phase[i], speed: gait[i], t: attention && !p.hold ? i : clock + i,
        ready: attention && !p.hold ? 0 : s.phase === 'play' ? 1 : 0.3, surge: snap ? 0 : surge[i], dribble: s.ball.owner?.team === p.team && s.ball.owner.slot === p.slot,
        back: clamp(-forward, 0, 1), side: Math.abs(across) > 0.55 ? clamp(across, -1, 1) : 0,
        arm: 0.85 + ((i * 7) % 5) * 0.08, lean: 0.8 + ((i * 3) % 5) * 0.12,
        kick: kicking[i] < 1 ? kicking[i] : undefined, slide: sliding[i], poke: poking[i], fall: falling,
        stumble: p.stumble > 0 ? p.stumble / 0.5 : 0,
        head: header, volley, cut: p.act === 3 || p.act === 5 ? done : undefined, flick: p.act === 4 ? done : undefined,
        feint: p.act === 6 ? done : undefined, nutmeg: p.act === 7 ? done : undefined, drag: p.act === 8 ? done : undefined,
        barge: p.act === 11 ? done : undefined, shield: !!p.shield,
        clutch: !!p.hold,
        despair: (s.phase === 'goal' && p.team === s.kickoff) || (i === missed && clock < sad),
        cheer: s.phase === 'goal' && p.team !== s.kickoff,
      });
      // eyes on the ball: heads and shoulders follow it, the closer and lower it is the further down they look
      const busyBody = p.act > 0 || falling !== undefined || sliding[i] > 0.05 || s.phase !== 'play' || (attention && !p.hold);
      const away = Math.hypot(ball.position.x - x, ball.position.z - z);
      const want = busyBody ? 0 : gazeAt(Math.atan2(ball.position.x - x, ball.position.z - z) - m.root.rotation.y);
      gaze[i] += (want - gaze[i]) * (snap ? 1 : Math.min(1, dt * 7));
      watchFor(m, gaze[i], busyBody || away < 0.1 ? 0 : clamp((1.6 - ball.position.y) / (away + 2), 0, 0.3));
      const gust = Math.sin(clock * 2.4 + x * .38 + z * .14) * (.65 + .35 * Math.cos(turn));
      kitEffects[i].ripple(snap ? 0 : dt, gust, surge[i], hit);
      m.root.rotation.x += -0.75 * sliding[i];
      // off the ground for it
      if (header !== undefined) m.root.position.y += Math.sin(Math.min(1, header) * Math.PI) * 0.55;
      if (volley !== undefined) m.root.position.y += Math.sin(Math.min(1, volley) * Math.PI) * 0.2;
      if (p.act === 4) m.root.position.y += Math.sin(done * Math.PI) * 0.22;
      // on the ground means on it: seat, knees and feet come down to the dirt
      if (sliding[i] > 0.02) aground(m, Math.min(1, sliding[i] * 1.3));
      else if (falling !== undefined) {
        const down = falling < 0.25 ? falling / 0.25 : falling < 0.55 ? 1 : 1 - (falling - 0.55) / 0.45;
        m.root.rotation.z *= 1 - down; // no lean left over from the turn he was making
        level(m, down * down); // only near the ground: standing, ankles and chest are not meant to be level
        aground(m, down);
      }
      contacts.push({ x, z, r: .78, lift: m.root.position.y, opacity: .68 });
      for (let j = 0; j < 2; j++) {
        const grounded = !snap && !down && sliding[i] < .02 && !header && !volley && p.act !== 4;
        const carrier = s.ball.owner?.team === p.team && s.ball.owner.slot === p.slot;
        const striking = j === 1 && Math.abs(kicking[i] - .6) < .13;
        plant[i](m, j, grounded, carrier || striking ? ball.position : null);
        const bone = m.bones[feet[j]];
        bone.updateWorldMatrix(true, false);
        sole.set(0, -.087, .052).applyMatrix4(bone.matrixWorld);
        direction.set(0, 0, 1).transformDirection(bone.matrixWorld);
        const angle = Math.atan2(direction.x, direction.z);
        contacts.push({ x: sole.x, z: sole.z, r: .155, depth: .245, angle, lift: sole.y });
        const index = i * 2 + j;
        // Hysteresis prevents a bouncing ankle stamping twice on landing.
        const touching = sole.y < (planted[index] ? .095 : .052);
        if (active && went > 0 && touching && !planted[index] && !down && !sliding0) {
          const pressure = .55 + .45 * Math.min(1, gait[i] / 6);
          if (surface === 'sand') sand.press(sole.x, sole.z, angle, pressure);
          if (surface !== 'astro' && surface !== 'accra' && wet < .9 && gait[i] > 1)
            puff.emit(sole.x, sole.z, pressure);
        }
        if (!replaying) planted[index] = Number(touching);
      }
      if (active && sliding0 && wet < .9 && surface !== 'astro' && surface !== 'accra' &&
        Math.floor(clock * 20) !== Math.floor((clock - dt) * 20)) puff.emit(x, z, 1.3);
    });

    // held in both hands: the ball sits between them, wherever the arms are
    s.players.forEach((p) => {
      if (!p.hold) return;
      const m = players[p.team * MAX_SIDE + p.slot]!;
      m.root.updateMatrixWorld(true);
      m.bones.handL.getWorldPosition(ball.position).add(m.bones.handR.getWorldPosition(palm)).multiplyScalar(0.5);
      ball.position.x += p.face.x * 0.07; ball.position.z += p.face.y * 0.07;
    });

    // first touch: a ball that was travelling has just come under someone's control
    const holder = s.ball.owner ? s.ball.owner.team * MAX_SIDE + s.ball.owner.slot : -1;
    if (holder >= 0 && holder !== held && flying > 3.5) { trapping[holder] = 0; aloft[holder] = height > 2.5; }
    held = holder; flying = Math.hypot(s.ball.vel.x, s.ball.vel.y); height = s.ball.z;
    if (s.events.includes('goal')) goalsSeen++;

    // a shot off the woodwork: the man who hit it holds his head
    if (s.events.includes('kick')) { const who = s.players[s.lastPlayer]; shooter = who.team * MAX_SIDE + who.slot; }
    if ((s.events.includes('post') || s.events.includes('miss')) && shooter >= 0) { missed = shooter; sad = clock + 1.3; shooter = -1; }

    const b = s.ball.pos;
    const returning = retrieval.update(crowd, s, ball.position, dt);
    loose.update(ball.position, dt);
    const speed = Math.hypot(s.ball.vel.x, s.ball.vel.y);
    if (speed > 1) ball.rotateOnWorldAxis(new THREE.Vector3(s.ball.vel.y, 0, -s.ball.vel.x).normalize(), (speed * S * dt) / R);

    const end = goals[b.y > FIELD.h / 2 ? 0 : 1];
    if (s.events.includes('net')) end.strike(ball.position, Math.max(4, Math.hypot(s.ball.vel.x, s.ball.vel.y) * S));
    goals.forEach((g) => g.update(dt, ball.position));
    street2.update(dt, ball.position, s.arena && s.events.includes('net') ? 8 : 0);

    const me = s.players[s.active];
    marker.position.set(wx(me.pos.x), 0.03, wz(me.pos.y));
    marker.scale.setScalar((PLAYER_R * S) / 0.9);
    const them = duo && s.friend ? s.players[s.friend.active]! : null;
    other.visible = !!them;
    if (them) { other.position.set(wx(them.pos.x), 0.03, wz(them.pos.y)); other.scale.copy(marker.scale); }
    tags.forEach((t, i) => (t.visible = i === me.slot));
    tag.position.set(wx(me.pos.x), 2.4, wz(me.pos.y));


    const felt = moodOf(s);
    if (felt) { buzz = felt; cheerUntil = clock + (felt.kind === 'goal' ? 2.6 : felt.kind === 'skill' ? .8 : 1.4); }
    const excited = clock < cheerUntil;
    crowdFrame++;
    crowd.forEach((p, i) => {
      p.root.visible = !lean || i % 2 === 0 || p === returning;
      if (p === returning || !p.root.visible) return;
      if (!mirrors && !snap && !excited && (i + crowdFrame) % 2) return;
      // at rest only every third onlooker fidgets, to spare slow phones
      if (!excited && (i % 3 !== 1) && !snap && clock > cheerUntil + 0.2) return;
      const sitting = !!p.root.userData.sitting;
      const does = excited && buzz ? reaction(buzz, supports(i)) : null;
      pose(p, { t: clock * 0.9 + i * 1.7, sit: sitting, cheer: does === 'cheer' && !sitting, despair: does === 'despair' });
    });
    seller.root.position.set(-(FIELD.w / 2) * S - 2.6, 0, Math.sin(clock * 0.09) * 14);
    seller.root.rotation.y = Math.cos(clock * 0.09) > 0 ? 0 : Math.PI;
    pose(seller, { stride: clock * 3.4, run: 0.3, carry: true, t: clock });

    // evening comes as time runs out
    const late = s.suddenDeath ? 1 : clamp((1 - s.time / s.rules.matchSeconds - 0.45) * 1.8, 0, 1);
    const floor = pitch.material as THREE.MeshStandardMaterial;
    const fade = night ? 0 : late; // floodlights do not go down with the sun
    sun.intensity = night ? 3.6 : SUN - late * 1.5; sky.intensity = night ? 1.6 : FILL - late * 0.1;
    scene.fog!.color.set(night ? '#0b1026' : HAZE).lerp(new THREE.Color('#38305f'), fade);
    if (scene.background instanceof THREE.Color) scene.background.copy(scene.fog!.color);
    scene.environmentIntensity = night ? 0.45 : 0.4 - late * 0.15;
    scene.backgroundIntensity = night ? 0.05 : 1 - late * 0.82;
    // weather: clouds take the sun, the air thickens and the sand turns dark and shiny
    sun.intensity *= 1 - wet * 0.65;
    sky.intensity *= 1 - wet * 0.2;
    const fog = scene.fog as THREE.Fog;
    fog.color.lerp(new THREE.Color(night ? '#141a30' : late > 0.5 ? '#2c2f45' : '#8f9aa8'), wet);
    fog.near = 45 - wet * 20; fog.far = 120 - wet * 55;
    scene.backgroundIntensity *= 1 - wet * 0.55;
    if (scene.background instanceof THREE.Color) scene.background.copy(fog.color);
    floor.userData.dry ??= floor.roughness;
    floor.color.setScalar(1 - wet * 0.38);
    floor.roughness = floor.userData.dry - wet * 0.62;
    rain(dt, wet, look);
    banks(dt, wet * 0.3, fog.color);
    lit.forEach((m) => {
      m.emissiveIntensity = 0.06 + Math.max(night ? 0.55 : late, wet * 0.4) * 1.1;
      if (m.userData.lamp) m.visible = night || late > 0.6; // by day a bare globe looks like a floating ball
    });
    beams.opacity = 0;
    puff.update(dt, wet, night);
    contacts.push({ x: ball.position.x, z: ball.position.z, r: .23, lift: ball.position.y - R });
    ground(contacts);

    // camera: follows the play from the side, never letting your player leave the picture
    const at = { x: ball.position.x, z: ball.position.z };
    // waiting on a restart, watch the spot: your player is about to be put there
    const you = replaying || duo || s.phase === 'gutter' || s.phase === 'foul' || s.phase === 'goalkick' ? at : { x: wx(me.pos.x), z: wz(me.pos.y) };
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    near += (zoom - near) * (dt === 0 ? 1 : k); // a paused match still shows a camera change
    // close to either goal, pull back and slide across until the goal is in the picture
    const goalZ = wz(goalY(penalty ?? (at.z < 0 ? 1 : 0))), gap = Math.abs(at.z - goalZ);
    framing += ((playground ? 0 : 1 - THREE.MathUtils.smoothstep(gap, 9, 17)) - framing) * (snap ? 1 : 1 - Math.exp(-dt * 3));
    if (penalty !== null) framing = 1; // a penalty is nothing without its goal
    const need = Math.max(1, Math.min(penalty !== null ? 2.6 : 1.5, (gap / 2 + (penalty !== null ? 4.2 : 1.6)) / (half * near)));
    const pull = near * (1 + (need - 1) * framing), room = half * pull * 0.62;
    let z = clamp((you.z + at.z) / 2 - 1, you.z - room, you.z + room); // a little ahead
    z += (clamp((goalZ + at.z) / 2, you.z - room, you.z + room) - z) * framing;
    if (penalty !== null) z = (goalZ + at.z) / 2; // kicker and goal both, whoever you are
    look.z += (z - look.z) * k;
    // never so far across that your own player drops under the thumbs at the foot of the screen
    look.x += ((penalty !== null ? at.x : Math.max((you.x + at.x) / 2, you.x - 0.4)) - look.x) * k;
    const from = watched(), tall = camera.aspect < 1, ease = snap || dt === 0 ? 1 : k;
    let fov = wide;
    if (from >= 2) {
      // both look up the pitch at the goal you attack; the side-to-side eases, so a pass does not jerk it
      const x = from === 2 ? you.x * 0.7 + at.x * 0.3 : at.x * 0.6;
      const z = from === 2 ? Math.max(you.z, at.z - 3) : at.z;
      aim.x += (x - aim.x) * ease; aim.z += (z - aim.z) * ease;
      if (from === 2) {
        camera.position.set(aim.x * 0.85, 3.6 * near, aim.z + (tall ? 9 : 7) * near);
        camera.lookAt(aim.x, 0.6, aim.z - 4);
      } else {
        // the camera stays put behind your goal and the lens closes in as play goes away from it
        // (a replay is filmed from behind the goal the ball went to)
        const end = wz(goalY(replaying && at.z < 0 ? 1 : 0)), out = Math.sign(end) * 7;
        camera.position.set(0, 7.5, end + out);
        camera.lookAt(aim.x, 0.4, aim.z - Math.sign(end));
        const away = Math.hypot(end + out - aim.z, 7.5);
        fov = clamp((2 * Math.atan(((tall ? 8.5 : 5) * near) / away) * 180) / Math.PI, 13, 55);
      }
    } else {
      const back = distance * pull * (from === 1 ? 1.25 : 1);
      camera.position.set(look.x + back, lift * pull * (from === 1 ? 2.5 : 1), look.z);
      camera.lookAt(look.x - reach * (from === 1 ? 0.55 : 1), from === 1 ? 0.2 : 0.9, look.z);
    }
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); reshape(); }
  }

  const seen = new THREE.Vector3();
  /** When the goal you attack is out of the picture: which way it is, and how many metres. */
  function goalOff(): { side: 'left' | 'right'; metres: number } | null {
    if (watched() >= 2) return null; // it is straight ahead
    camera.updateMatrixWorld();
    const goal = wz(goalY(swapped ? 0 : 1));
    seen.set(0, 0.4, goal).project(camera);
    if (Math.abs(seen.x) < 0.95 && seen.z < 1) return null;
    return { side: goal < look.z ? 'right' : 'left', metres: Math.round(Math.abs(goal - look.z)) };
  }

  /** Replays are filmed low from the touchline, close on the ball. */
  function film() {
    camera.position.set(clamp(ball.position.x + 6.5, -8, (FIELD.w / 2) * S + 2.5), 1.5, ball.position.z + (ball.position.z < 0 ? 4 : -4));
    camera.lookAt(ball.position.x, 0.9, ball.position.z);
    tag.visible = marker.visible = other.visible = rings.visible = false;
  }

  /** A replay from the angle asked for: the match cameras have already been placed by `update`. */
  function filmed(s: State) {
    if (replayView === 0) return film();
    if (replayView === 5) { // low and close, going with the man who scored
      const at = scorerOf(s).root.position, side = ball.position.x > at.x ? -1 : 1;
      camera.position.set(at.x + side * 3.4, 1.7, at.z + 2.4);
      camera.lookAt(at.x, 1, at.z);
    }
    tag.visible = marker.visible = other.visible = rings.visible = false;
  }

  /** After the goal (and its replay): close on the man who scored, who turns to the camera. */
  const scorerOf = (s: State) => { const who = s.players[s.scorer]!; return players[who.team * MAX_SIDE + who.slot]!; };
  /** Lying, sliding or turning over, keep hands, feet, knees and head on top of the ground, not in it. */
  const point = new THREE.Vector3();
  const THICK = { pelvis: 0.12, chest: 0.13, head: 0.1, handL: 0.03, handR: 0.03, shinL: 0.06, shinR: 0.06, footL: 0.045, footR: 0.045 } as const; // bone to skin
  function aground(man: Person, k: number) {
    man.root.updateMatrixWorld(true);
    let low = Infinity;
    for (const [b, r] of Object.entries(THICK)) low = Math.min(low, man.bones[b as keyof typeof THICK].getWorldPosition(point).y - r);
    man.root.position.y -= low * k;
  }
  /**
   * Lying on his front, the run he fell out of still shapes him (hips back, legs trailing), so tip him
   * until ankles and chest are level. `k` is how far down he is.
   */
  const ankles = new THREE.Vector3(), breast = new THREE.Vector3();
  function level(man: Person, k: number) {
    man.root.updateMatrixWorld(true);
    man.bones.footL.getWorldPosition(ankles).add(man.bones.footR.getWorldPosition(point)).multiplyScalar(0.5);
    man.bones.chest.getWorldPosition(breast);
    man.root.rotation.x += Math.atan2(breast.y - ankles.y, Math.hypot(breast.x - ankles.x, breast.z - ankles.z)) * k;
  }
  /** Turning over, only make sure nothing goes through the ground. */
  function keepAbove(man: Person) {
    man.root.updateMatrixWorld(true);
    let low = Infinity;
    for (const b of ['handL', 'handR', 'footL', 'footR', 'head'] as const) low = Math.min(low, man.bones[b].getWorldPosition(point).y);
    man.root.position.y += Math.max(0, 0.09 - low);
  }
  const PARTY = [null, 'cartwheel', 'backflip', 'leap'] as const; // null: arms up, bouncing
  function celebrate(s: State) {
    const man = scorerOf(s);
    man.root.rotation.y = Math.PI / 2 - 0.3; // towards the side the match is watched from, the wall behind him
    const move = PARTY[(goalsSeen + s.scorer) % PARTY.length];
    if (move) {
      const clip = CLIPS[move], u = Math.min(1, (clock - since) / clip.seconds), at = u * (clip.path!.length - 1), i = Math.floor(at), j = Math.min(clip.path!.length - 1, i + 1);
      const [dx, dz] = [0, 1].map((k) => clip.path![i]![k]! + (clip.path![j]![k]! - clip.path![i]![k]!) * (at - i));
      const c = Math.cos(man.root.rotation.y), n = Math.sin(man.root.rotation.y);
      pose(man, u < 1 ? { move: { clip: move, u } } : { cheer: true, t: clock });
      man.root.position.x += dx! * c + dz! * n; man.root.position.z += dz! * c - dx! * n;
      keepAbove(man);
    }
    const at = man.root.position; // go with him: a cartwheel travels a long way
    camera.position.set(at.x + 4.3, 1.55, at.z + 0.4);
    camera.lookAt(at.x, 1.15, at.z);
    tag.visible = marker.visible = other.visible = rings.visible = false;
  }

  // the name in chalk on the ground, in front of where the six stand
  const lettersInChalk = paint(1024, 256, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 900 158px system-ui, sans-serif';
    c.fillStyle = 'rgba(250,246,236,.96)'; c.fillText('SMALL POLES', 512, 134, 990);
    c.globalCompositeOperation = 'destination-out'; // the grain of chalk on sand
    for (let i = 0; i < 2600; i++) { const x = (i * 7919) % 1024, y = (i * 104729) % 256; c.fillStyle = `rgba(0,0,0,${0.35 + (i % 5) * 0.12})`; c.fillRect(x, y, 2 + (i % 4), 2 + (i % 3)); }
  });
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshStandardMaterial({ map: lettersInChalk, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
  chalk.rotation.set(-Math.PI / 2, 0, Math.PI / 2); chalk.position.set(1.35, 0.025, 0); chalk.visible = false; chalk.receiveShadow = true; scene.add(chalk);

  /** The title picture: your six in a line behind the chalked name. */
  function lineup() {
    if (wearing[MAX_SIDE] !== 0) dress(1, 0, sixth, MAX_SIDE, 0); // a substitution elsewhere may have taken the place back
    const six = [0, 1, 2, 3, 4, MAX_SIDE].map((i) => players[i]!);
    players.forEach((m) => (m.root.visible = six.includes(m)));
    tag.visible = marker.visible = other.visible = rings.visible = false;
    six.forEach((p, k) => {
      pose(p, { t: clock + k * 1.9, stance: k });
      p.root.position.set(k % 2 ? -0.18 : 0, 0, (k - 2.5) * 0.86); p.root.rotation.set(0, Math.PI / 2, 0);
    });
    ball.position.set(0.55, R, -1.5);
    const tall = camera.aspect < 1, far = tall ? 15 : 7.2;
    camera.position.set(far + Math.sin(clock * 0.2) * 0.25, tall ? 4.6 : 2.5, Math.sin(clock * 0.15) * 0.3);
    camera.lookAt(0.4, tall ? 1.6 : 0.72, 0);
    ground([...six.map((p) => ({ x: p.root.position.x, z: p.root.position.z, r: 0.7 })), { x: ball.position.x, z: ball.position.z, r: 0.18 }]);
  }

  /** Behind the menus: one of your players close up, the camera drifting round them. */
  function present(i: number) {
    const p = players[i];
    players.forEach((m, n) => (m.root.visible = n === i));
    tag.visible = marker.visible = other.visible = rings.visible = false;
    p.root.rotation.set(0, Math.PI / 2 - 0.35, 0);
    const { x, z } = p.root.position, swing = Math.sin(clock * 0.22) * 0.35, far = 4.3;
    ball.position.set(x + 0.45, R, z + 0.3);
    camera.position.set(x + Math.cos(swing) * far, 1.45, z + Math.sin(swing) * far);
    // looking past them to one side leaves the other side of a wide screen for the menu
    camera.lookAt(x, 1.05, z + (camera.aspect > 1 ? Math.min(1.45, camera.aspect * 0.68) : 0));
    ground([{ x, z, r: 0.7 }, { x: ball.position.x, z: ball.position.z, r: 0.18 }]);
  }

  const shade = cascades(scene, camera, sun);
  reshape = shade.reshape;
  /** How far off the thing worth looking at is, when the picture should have a soft background. */
  function focusOn(s: State): number | null {
    if (typeof showcase === 'number') return camera.position.distanceTo(players[showcase].root.position);
    if (showcase !== null) return null;
    if (replaying) return camera.position.distanceTo(ball.position);
    return s.phase === 'goal' ? camera.position.distanceTo(scorerOf(s).root.position) : null;
  }
  /** Run after the camera is placed: shadows follow it, and anything new learns to read them. */
  function light() {
    const refreshShadows = changed;
    if (changed) { shade.adopt(); changed = false; }
    shade.update();
    return refreshShadows;
  }

  const setPenalty = (end: 0 | 1 | null) => { penalty = end; };
  // players outside the picture are not drawn at all
  const view = new THREE.Frustum(), lens = new THREE.Matrix4(), round = new THREE.Sphere(undefined, 1.7);
  function cull() {
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of players) {
      if (!m.root.visible) continue;
      round.center.copy(m.root.position); round.center.y += 1;
      m.root.visible = view.intersectsSphere(round);
    }
  }
  return { setLean, setSwapped, setPenalty, scene, camera, shade, focusOn, light, faces, setSquad, allowCloseUps, customise, setKits, setShowcase, setNames, setClothes, setStreet, setBib, setOwn, setRoster, setSixth, setDuo, watchLoading, onCast, cull, update: (s: State, dt: number, snap = false) => { tag.visible = names; marker.visible = true; update(s, dt, snap); ringSides(); if (typeof showcase === 'number') present(showcase); else if (showcase === 'lineup') lineup(); else if (replaying && showcase === null) filmed(s); else if (s.phase === 'goal' && showcase === null) celebrate(s); if (s.phase !== 'goal' || replaying) since = clock; }, setReplay, newMatch, resetProps: () => loose.reset(), heading, setAngle, setReplayView, setAspect, setBall, setZoom, setWeather, setPark, goalOff, reflectors };
}

/** Returns null when the phone cannot do WebGL; the caller then draws flat. */
export function createView3D(canvas: HTMLCanvasElement) {
  // phones get no mirror puddles (they draw the whole street again) and fewer pixels
  const phone = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  // a phone with little memory starts as light as it can (only some browsers say how much there is)
  const weak = phone && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance' }); } catch { return null; }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // filtered, softened by the light's radius
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  setDetail(!phone);
  const world = buildScene(!phone);
  // 5. the HDR sky lights the street and is what you see above it
  const sky = hdrSky(SUNWARD);
  const pmrem = new THREE.PMREMGenerator(renderer);
  world.scene.environment = pmrem.fromEquirectangular(sky).texture;
  world.scene.background = sky;
  const post = createPost(renderer, world.scene, world.camera);
  // after the phone has taken the picture away and given it back, the sky's light has to be made again
  canvas.addEventListener('webglcontextrestored', () => { world.scene.environment = pmrem.fromEquirectangular(sky).texture; shadowsDirty = true; });
  let w = 0, h = 0, first = true, ratio = 1;

  /**
   * How much the picture costs, dearest first. The first step is the whole effects chain (computers,
   * and High). The rest draw straight to the screen with the street's shadows kept from one frame to
   * the next and a soft patch under each player, at fewer and fewer pixels. Phones start on the third.
   */
  const STEPS = [1.75, 1.5, 1.25, 1, 0.8, 0.65] as const;
  const FAST = 3, LIGHT = 4; // from LIGHT down the scenery is thinned too
  /** 0 eases off by itself on a slow phone, 1 starts sharpest and eases off only if it lags, 2 stays light. */
  const initialStep = weak ? LIGHT : phone ? 2 : 0;
  let quality = 0, step = initialStep;
  const full = () => step === 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    ratio = Math.min(dpr, quality === 1 && full() ? 2 : STEPS[step]!);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    if (full()) post.size(w, h, ratio);
    world.setAspect(w / h);
  }
  function setStep(to: number) {
    step = to;
    world.reflectors.forEach((r) => (r.visible = full()));
    world.shade.set(full() && !phone);
    world.setLean(step >= LIGHT);
    renderer.shadowMap.autoUpdate = full(); // otherwise the sun is drawn now and then, not every frame
    shadowsDirty = true;
    if (w) resize();
  }
  function setQuality(q: number) {
    if (q === quality) return;
    quality = q; pace.restart(); gap = SOONEST;
    post.bloom.enabled = q !== 2;
    setStep(q === 1 ? 0 : q === 2 ? FAST : initialStep);
  }

  /** Slower than about 48 pictures a second for a while: one step cheaper. It never steps back up. */
  const pace = phone ? pacer(12, 30) : pacer();
  // at the lightest step and still under about 36 a second: hold an even 30, which looks smoother than a jumpy 36
  const floor = phone ? pacer(12, 30, 1 / 36) : pacer(30, 60, 1 / 36);
  let gap = SOONEST;
  let seen = 0;
  function watchSpeed(dt: number) {
    const now = performance.now(), took = (now - seen) / 1000;
    seen = now;
    if (dt <= 0 || quality === 2) return;
    if (step < STEPS.length - 1) { if (pace.tick(took)) { setStep(step + 1); pace.restart(); } }
    else if (floor.tick(took)) gap = EVEN;
  }

  /** The cheap way to shadows: refresh the static map when the scene or lighting changes. */
  let shadowsDirty = true;
  function keepShadows() {
    if (full()) {
      if (shadowsDirty) { world.scene.traverse((o) => { if (o.userData.cast !== undefined) { o.castShadow = o.userData.cast; delete o.userData.cast; } }); shadowsDirty = false; }
      return;
    }
    if (!shadowsDirty) return;
    shadowsDirty = false;
    world.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      // Boots, hair and faces also move, several bones below the player root.
      for (let parent: THREE.Object3D | null = o; parent; parent = parent.parent) {
        if (parent instanceof THREE.SkinnedMesh || parent.userData.moves) {
          o.userData.cast = true;
          o.castShadow = false;
          break;
        }
      }
    });
    renderer.shadowMap.needsUpdate = true;
  }
  world.onCast(() => { shadowsDirty = true; renderer.compileAsync?.(world.scene, world.camera).catch(() => {}); });
  setStep(step);

  return {
    setBall: world.setBall,
    setZoom: world.setZoom,
    heading: world.heading,
    setSwapped: world.setSwapped,
    setAngle: world.setAngle,
    setReplayView: world.setReplayView,
    setReplay: world.setReplay,
    customise: world.customise,
    newMatch: world.newMatch,
    setPenalty: world.setPenalty,
    setSquad: world.setSquad,
    setWeather: world.setWeather,
    setPark: world.setPark,
    goalOff: world.goalOff,
    setShowcase: world.setShowcase,
    setKits: world.setKits,
    setNames: world.setNames,
    setClothes: world.setClothes,
    setStreet: world.setStreet,
    setBib: world.setBib,
    setOwn: world.setOwn,
    setRoster: world.setRoster,
    setSixth: world.setSixth,
    setDuo: world.setDuo,
    watchLoading: world.watchLoading,
    setQuality,
    /** The least milliseconds to leave between pictures. */
    gap: () => gap,
    /** For the picture and speed checks in the tests. */
    parts: { world, renderer, post },
    draw(s: State, dt: number) {
      if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
        w = canvas.clientWidth; h = canvas.clientHeight;
        if (!w || !h) return;
        resize();
      }
      world.update(s, dt, first); first = false;
      watchSpeed(dt);
      world.allowCloseUps(quality !== 2 && step <= 2);
      world.faces(s);
      if (world.light()) shadowsDirty = true;
      world.cull();
      keepShadows();
      if (!full()) { renderer.render(world.scene, world.camera); return; }
      post.focus(world.focusOn(s));
      post.render();
    },
  };
}
