// The 3D view. It only reads the game state; the rules live in src/game.
import * as THREE from 'three';
import { FIELD, GOAL, PLAYER_R, type State } from '../../game/sim';
import { clamp } from '../../game/vec';
import { S, wx, wz, box, ball3, cyl, paint } from './kit';
import { person, pose, setDetail, SKINS, type Person } from './people';
import { rainfall, rainAt, type Weather } from './weather';
import { street } from './street';
import { hdrSky } from './sky';
import { clutter, water, sunbeams, dust, motes, contactShadows, haze } from './effects';
import { createPost } from './post';

const KIT = [{ shirt: '#1668d8', shorts: '#14213d', socks: '#14213d' }, { shirt: '#d22f27', shorts: '#1b1b1b', socks: '#e9e4d8' }];
export const NAMES = [['Kofi', 'Ekow', 'Yaw', 'Fiifi'], ['Kojo', 'Kwesi', 'Nii', 'Selorm']];

export const BALLS = [
  { name: 'Classic', note: 'White leather with black patches.', base: '#fbf7ee', mark: '#1a1a1a' },
  { name: 'Red rubber', note: 'The bouncy one from the kiosk.', base: '#c8322b', mark: '#7c1712' },
  { name: 'Sunshine', note: 'Easy to spot after dark.', base: '#f5c518', mark: '#1f3a8a' },
  { name: 'Lagoon', note: 'White with green patches.', base: '#f4f7f2', mark: '#137a55' },
];

export function buildScene(teamSize: number, mirrors = true) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f3c98b');
  scene.fog = new THREE.Fog('#f3c98b', 40, 85);

  const sun = new THREE.DirectionalLight('#ffd9a0', 2.3);
  sun.position.set(14, 20, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 30, bottom: -30, near: 1, far: 80 });
  const sky = new THREE.HemisphereLight('#ffe9c9', '#8a5230', 0.85);
  scene.add(sun, sky);

  const { crowd, seller, lit } = street(scene);
  clutter(scene);
  const reflectors = water(scene, mirrors);
  const beams = sunbeams(scene);
  const puff = dust(scene);
  const drift = motes(scene);
  const rain = rainfall(scene, mirrors ? 1100 : 450);
  const banks = haze(scene, mirrors ? 14 : 8);
  let weather: Weather = 'Changing';
  const setWeather = (w: Weather) => { weather = w; };
  const floor = (scene.getObjectByName('ground') as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const dry = { colour: floor.color.clone(), roughness: floor.roughness };

  const players: Person[] = [];
  for (const team of [0, 1])
    for (let slot = 0; slot < teamSize; slot++) {
      const p = person({ shirt: KIT[team].shirt, shorts: KIT[team].shorts, skin: SKINS[(slot + team * 2) % SKINS.length], shoes: slot % 2 ? '#e8e4da' : '#1d1d24', socks: KIT[team].socks });
      p.root.scale.set(1.12 + (slot - 1) * 0.02, 1.12 + ((slot + team) % 3 - 1) * 0.025, 1.12);
      scene.add(p.root); players.push(p);
    }
  const kicking = players.map(() => 1); // 1 = not kicking
  const gait = players.map(() => 0), phase = players.map((_, i) => i), last = players.map(() => ({ x: 0, z: 0 }));

  const ball = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: BALLS[0].base, roughness: 0.55 });
  const patch = new THREE.MeshStandardMaterial({ color: BALLS[0].mark, roughness: 0.6 });
  const R = 0.13; // a size 5 ball is 11 cm across the middle; a touch more so it reads
  const skin = ball3(R, '#ffffff', 0, 0, 0, 24); skin.material = leather; ball.add(skin);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const spot = ball3(R * 0.34, '#000000', x * R * 0.74, y * R * 0.74, z * R * 0.74); spot.material = patch; ball.add(spot); }
  scene.add(ball);
  const setBall = (i: number) => { leather.color.set(BALLS[i].base); patch.color.set(BALLS[i].mark); };
  let zoom = 1;
  const setZoom = (z: number) => { zoom = z; };

  const ground = contactShadows(scene, teamSize * 2 + 1);

  const marker = new THREE.Mesh(new THREE.RingGeometry(0.74, 0.82, 40), new THREE.MeshBasicMaterial({ color: '#ffd84d', side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; scene.add(marker);

  const tags = NAMES[0].slice(0, teamSize).map((name) => {
    const tex = paint(256, 64, (c) => {
      c.font = '800 40px system-ui, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 8; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(name, 128, 46); c.fillStyle = '#fff'; c.fillText(name, 128, 46);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, visible: !!tex }));
    s.scale.set(1.1, 0.275, 1); return s;
  });
  const tag = new THREE.Group(); tags.forEach((t) => tag.add(t)); scene.add(tag);

  const goat = new THREE.Group();
  goat.add(box(1.3, 0.55, 0.5, '#e9dfcf', 0, 0.75, 0), box(0.45, 0.4, 0.34, '#e9dfcf', 0.8, 1.15, 0), box(0.5, 0.3, 0.52, '#4a362a', -0.2, 0.85, 0));
  for (const [x, z] of [[-0.45, -0.17], [-0.45, 0.17], [0.45, -0.17], [0.45, 0.17]]) goat.add(box(0.11, 0.5, 0.11, '#3b2c22', x, 0.25, z));
  for (const z of [-0.1, 0.1]) goat.add(box(0.07, 0.3, 0.07, '#3b2c22', 0.72, 1.45, z));
  scene.add(goat);

  const taxi = new THREE.Group();
  taxi.add(box(6, 1, 2.6, '#1f5fb0', 0, 0.85, 0), box(2.8, 0.8, 2.4, '#1f5fb0', -0.4, 1.7, 0), box(2.82, 0.55, 2.2, '#bfe0f2', -0.4, 1.7, 0), box(2.3, 0.55, 2.42, '#bfe0f2', -0.4, 1.7, 0));
  for (const x of [-2.2, 2.2]) taxi.add(box(1.2, 0.6, 2.66, '#f08c2e', x, 1.05, 0));
  for (const [x, z] of [[-2, -1.3], [-2, 1.3], [2, -1.3], [2, 1.3]]) { const w = cyl(0.52, 0.52, 0.34, '#141414', x, 0.52, z, 14); w.rotation.x = Math.PI / 2; taxi.add(w); }
  const lacquer = new Map<string, THREE.MeshPhysicalMaterial>();
  taxi.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const tint = '#' + (o.material as THREE.MeshStandardMaterial).color.getHexString();
    if (tint === '#141414') return;
    let m = lacquer.get(tint);
    if (!m) lacquer.set(tint, (m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.35, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 2.5 })));
    o.material = m;
  });
  scene.add(taxi);

  // close behind your player, facing the goal you attack, as in the reference video
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 130);
  const look = new THREE.Vector3(0, 0, 0); // the spot on the ground the camera stands behind
  let cheerUntil = 0, clock = 0, near = 1, yaw = 0, distance = 6.4, tilt = 0.2;

  function setAspect(aspect: number) {
    const fov = aspect < 1 ? 60 : 42; // tall phones need more height to keep some width
    distance = aspect < 1 ? 5.6 : 6.4;
    tilt = Math.atan(0.56 * Math.tan((fov * Math.PI) / 360)); // keeps the horizon near the top fifth
    camera.aspect = aspect; camera.fov = fov; camera.updateProjectionMatrix();
  }

  /** Move everything to match the game. `dt` is seconds since the last frame. */
  function update(s: State, dt: number, snap = false) {
    clock += dt;
    s.players.forEach((p, i) => {
      const m = players[i];
      m.root.position.set(wx(p.pos.x), 0, wz(p.pos.y));
      const turn = Math.atan2(p.face.x, p.face.y);
      const d = Math.atan2(Math.sin(turn - m.root.rotation.y), Math.cos(turn - m.root.rotation.y));
      m.root.rotation.y += snap ? d : d * Math.min(1, dt * 14);
      // ground actually covered since the last frame, so feet do not slide
      const x = m.root.position.x, z = m.root.position.z;
      let went = Math.hypot(x - last[i].x, z - last[i].z);
      if (went > 2 || snap) went = 0; // placed for a kickoff, not run
      last[i].x = x; last[i].z = z;
      if (dt > 0) gait[i] += (went / dt - gait[i]) * Math.min(1, dt * 9); // metres per second
      phase[i] += (went / (1.3 + 0.28 * gait[i])) * Math.PI * 2; // longer strides as they speed up
      // lean into bends, as a runner does
      const bend = clamp((-d * gait[i]) * 0.09, -0.2, 0.2);
      m.root.rotation.z += (bend - m.root.rotation.z) * Math.min(1, dt * 8);
      if ((s.events.includes('kick') || s.events.includes('pass')) && p.cooldown > 0.25 && p.stun <= 0) kicking[i] = 0.3;
      kicking[i] = Math.min(1, kicking[i] + dt * 2.6);
      const lunging = p.lunge > 0;
      pose(m, {
        stride: phase[i], speed: gait[i], t: clock + i,
        kick: kicking[i] < 1 ? kicking[i] : undefined, slide: lunging,
        cheer: s.phase === 'goal' && p.team !== s.kickoff,
      });
      m.root.rotation.x = lunging ? -0.75 : 0;
    });

    const b = s.ball.pos;
    ball.position.set(wx(b.x), R + s.ball.z * S, wz(b.y));
    const owner = s.ball.owner; // at the right foot when dribbled, so it shows past the legs
    if (owner) { ball.position.x -= owner.face.y * 0.2; ball.position.z += owner.face.x * 0.2; }
    const speed = Math.hypot(s.ball.vel.x, s.ball.vel.y);
    if (speed > 1) ball.rotateOnWorldAxis(new THREE.Vector3(s.ball.vel.y, 0, -s.ball.vel.x).normalize(), (speed * S * dt) / R);

    const me = s.players[s.active];
    marker.position.set(wx(me.pos.x), 0.03, wz(me.pos.y));
    marker.scale.setScalar((PLAYER_R * S) / 0.9);
    tags.forEach((t, i) => (t.visible = i === me.slot));
    tag.position.set(wx(me.pos.x), 2.4, wz(me.pos.y));

    goat.visible = !!s.goat;
    if (s.goat) { goat.position.set(wx(s.goat.pos.x), 0, wz(s.goat.pos.y)); goat.rotation.y = s.goat.vel.x > 0 ? 0 : Math.PI; }
    taxi.visible = !!s.car;
    if (s.car) taxi.position.set(wx(s.car.x), 0, 0);

    if (s.events.includes('goal')) cheerUntil = clock + 2.2;
    const excited = clock < cheerUntil;
    crowd.forEach((p, i) => {
      // at rest only every third onlooker fidgets, to spare slow phones
      if (!excited && (i % 3 !== 1) && !snap && clock > cheerUntil + 0.2) return;
      const sitting = !!p.root.userData.sitting;
      pose(p, { t: clock * 0.9 + i * 1.7, sit: sitting, cheer: excited && !sitting });
    });
    seller.root.position.set(-(FIELD.w / 2) * S - 2.6, 0, Math.sin(clock * 0.09) * 14);
    seller.root.rotation.y = Math.cos(clock * 0.09) > 0 ? 0 : Math.PI;
    pose(seller, { stride: clock * 3.4, run: 0.3, carry: true, t: clock });

    // evening comes as time runs out
    const late = s.suddenDeath ? 1 : clamp((1 - s.time / s.rules.matchSeconds - 0.45) * 1.8, 0, 1);
    sun.intensity = 2.3 - late * 1.6; sky.intensity = 0.85 - late * 0.25;
    scene.fog!.color.set('#f3c98b').lerp(new THREE.Color('#38305f'), late);
    if (scene.background instanceof THREE.Color) scene.background.copy(scene.fog!.color);
    scene.environmentIntensity = 0.55 - late * 0.35;
    scene.backgroundIntensity = 1 - late * 0.82;
    // weather: clouds take the sun, the air thickens and the sand turns dark and shiny
    const wet = rainAt(weather, s.rules.matchSeconds - s.time);
    sun.intensity *= 1 - wet * 0.65;
    sky.intensity *= 1 - wet * 0.2;
    const fog = scene.fog as THREE.Fog;
    fog.color.lerp(new THREE.Color(late > 0.5 ? '#2c2f45' : '#8f9aa8'), wet);
    fog.near = 40 - wet * 14; fog.far = 85 - wet * 27;
    scene.backgroundIntensity *= 1 - wet * 0.55;
    if (scene.background instanceof THREE.Color) scene.background.copy(fog.color);
    floor.color.copy(dry.colour).multiplyScalar(1 - wet * 0.38);
    floor.roughness = dry.roughness - wet * 0.62;
    rain(dt, wet, look);
    banks(dt, 0.22 + wet * 0.16, fog.color);
    lit.forEach((m) => (m.emissiveIntensity = 0.06 + Math.max(late, wet * 0.4) * 1.1));
    beams.opacity = beams.map ? 0.11 * (1 - late) * (1 - wet) : 0;
    puff(s, dt);
    drift(dt, Math.max(late, wet));
    ground([...s.players.map((p) => ({ x: wx(p.pos.x), z: wz(p.pos.y), r: 0.7 })), { x: ball.position.x, z: ball.position.z, r: 0.18 }]);

    // camera: behind your player, turned a little toward the ball and the goal
    const you = { x: wx(me.pos.x), z: wz(me.pos.y) }, at = { x: ball.position.x, z: ball.position.z };
    const hx = (FIELD.w / 2) * S;
    const k = snap ? 1 : 1 - Math.exp(-dt * 6);
    look.x += (clamp(you.x * 0.75 + at.x * 0.25, -hx, hx) - look.x) * k;
    // if the ball is behind you, step back far enough to keep it in view
    look.z += (clamp(at.z - 1, you.z, you.z + 16) - look.z) * k;
    near += (zoom - near) * k;
    const back = distance * near;
    const toward = (x: number, z: number) => Math.atan2(x - look.x, look.z + back - z);
    const aim = clamp(toward(0, -(FIELD.h / 2 - GOAL.inset) * S) * 0.5 + (at.z < look.z + 2 ? toward(at.x, at.z) * 0.6 : 0), -0.55, 0.55);
    yaw += (aim - yaw) * (snap ? 1 : 1 - Math.exp(-dt * 2.5));
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    camera.position.set(clamp(look.x - fx * back, -hx - 2.5, hx + 2.5), 3.25 * (0.4 + 0.6 * near), look.z - fz * back);
    // anyone standing right between the camera and you would fill the screen: leave them out
    const mine = (you.x - camera.position.x) * fx + (you.z - camera.position.z) * fz;
    players.forEach((m, i) => {
      const dx = m.root.position.x - camera.position.x, dz = m.root.position.z - camera.position.z;
      m.root.visible = i === s.active || !(dx * fx + dz * fz < mine - 1.2 && Math.abs(dx * fz - dz * fx) < 1);
    });
    camera.lookAt(camera.position.x + fx * 10, camera.position.y - 10 * Math.tan(tilt), camera.position.z + fz * 10);
  }

  return { scene, camera, update, heading: () => yaw, setAspect, setBall, setZoom, setWeather, reflectors };
}

/** Returns null when the phone cannot do WebGL; the caller then draws flat. */
export function createView3D(canvas: HTMLCanvasElement, teamSize: number) {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); } catch { return null; }
  // phones get no mirror puddles (they draw the whole street again) and fewer pixels
  const phone = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  let ratio = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // filtered, softened by the light's radius
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  setDetail(!phone);
  const world = buildScene(teamSize, !phone);
  // 5. the HDR sky lights the street and is what you see above it
  const sky = hdrSky(new THREE.Vector3(14, 20, 12));
  const pmrem = new THREE.PMREMGenerator(renderer);
  world.scene.environment = pmrem.fromEquirectangular(sky).texture;
  world.scene.background = sky;
  const post = createPost(renderer, world.scene, world.camera);
  let w = 0, h = 0, first = true, frames = 0, spent = 0, level = 2;

  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    post.size(w, h, ratio);
    world.setAspect(w / h);
  }

  /** Slow phone: give up reflections and bloom first, then sharpness. */
  function watchSpeed(dt: number) {
    if (dt <= 0 || level === 0) return;
    spent += dt; frames++;
    if (frames < 90) return;
    if (spent / frames > 1 / 48) {
      level--;
      if (level === 1) { world.reflectors.forEach((r) => (r.visible = false)); ratio = Math.min(ratio, 1.25); resize(); }
      else { post.bloom.enabled = false; ratio = Math.min(ratio, 1); resize(); }
    }
    frames = 0; spent = 0;
  }

  return {
    setBall: world.setBall,
    setZoom: world.setZoom,
    heading: world.heading,
    setWeather: world.setWeather,
    draw(s: State, dt: number) {
      if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
        w = canvas.clientWidth; h = canvas.clientHeight;
        if (!w || !h) return;
        resize();
      }
      world.update(s, dt, first); first = false;
      watchSpeed(dt);
      post.render();
    },
  };
}
