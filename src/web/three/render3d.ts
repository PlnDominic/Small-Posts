// The 3D view. It only reads the game state; the rules live in src/game.
import * as THREE from 'three';
import { FIELD, PLAYER_R, type State } from '../../game/sim';
import { clamp } from '../../game/vec';
import { S, wx, wz, box, ball3, cyl, paint } from './kit';
import { person, pose, SKINS, type Person } from './people';
import { street } from './street';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clutter, water, sunbeams, dust } from './effects';
import { createPost } from './post';

const KIT = [{ shirt: '#1668d8', shorts: '#14213d', socks: '#14213d' }, { shirt: '#d22f27', shorts: '#1b1b1b', socks: '#e9e4d8' }];
export const NAMES = [['Kofi', 'Ekow', 'Yaw', 'Fiifi'], ['Kojo', 'Kwesi', 'Nii', 'Selorm']];

export function buildScene(teamSize: number, mirrors = true) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f3c98b');
  scene.fog = new THREE.Fog('#f3c98b', 40, 85);

  const sun = new THREE.DirectionalLight('#ffd9a0', 2.3);
  sun.position.set(14, 20, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 30, bottom: -30, near: 1, far: 80 });
  const sky = new THREE.HemisphereLight('#ffe9c9', '#8a5230', 1.25);
  scene.add(sun, sky);

  const { crowd, seller, lit } = street(scene);
  clutter(scene);
  const reflectors = mirrors ? water(scene) : [];
  const beams = sunbeams(scene);
  const puff = dust(scene);

  const players: Person[] = [];
  for (const team of [0, 1])
    for (let slot = 0; slot < teamSize; slot++) {
      const p = person({ shirt: KIT[team].shirt, shorts: KIT[team].shorts, skin: SKINS[(slot + team * 2) % SKINS.length], shoes: slot % 2 ? '#e8e4da' : '#1d1d24', socks: KIT[team].socks });
      p.root.scale.set(1.12 + (slot - 1) * 0.02, 1.12 + ((slot + team) % 3 - 1) * 0.025, 1.12);
      scene.add(p.root); players.push(p);
    }
  const kicking = players.map(() => 1); // 1 = not kicking
  const gait = players.map(() => 0);

  const ball = new THREE.Group();
  ball.add(ball3(0.27, '#fbf7ee', 0, 0, 0, 16));
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) ball.add(ball3(0.09, '#1a1a1a', x * 0.2, y * 0.2, z * 0.2));
  scene.add(ball);

  const marker = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 32), new THREE.MeshBasicMaterial({ color: '#ffd84d', side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; scene.add(marker);

  const tags = NAMES[0].slice(0, teamSize).map((name) => {
    const tex = paint(256, 64, (c) => {
      c.font = '800 40px system-ui, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 8; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(name, 128, 46); c.fillStyle = '#fff'; c.fillText(name, 128, 46);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, visible: !!tex }));
    s.scale.set(2.2, 0.55, 1); return s;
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

  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 130);
  const look = new THREE.Vector3(0, 0, 0);
  let cheerUntil = 0, clock = 0;

  let distance = 17;
  function setAspect(aspect: number) {
    // Keep a useful width on tall phones, and come closer when the phone is on its side.
    const wide = 2 * Math.atan(Math.tan((24 * Math.PI) / 180) / aspect) * (180 / Math.PI);
    distance = aspect < 1 ? 17 : 13.5;
    camera.aspect = aspect; camera.fov = clamp(wide, 38, 68); camera.updateProjectionMatrix();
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
      const moving = s.phase === 'play' ? clamp(Math.hypot(p.vel.x, p.vel.y) / 24, 0, 1) : 0;
      if ((s.events.includes('kick') || s.events.includes('pass')) && p.cooldown > 0.25 && p.stun <= 0) kicking[i] = 0.3;
      kicking[i] = Math.min(1, kicking[i] + dt * 2.6);
      const lunging = p.lunge > 0;
      // ease the run in and out so the legs never snap
      gait[i] += (moving - gait[i]) * (snap ? 1 : Math.min(1, dt * 10));
      pose(m, {
        stride: p.step * 0.72, run: gait[i], t: clock + i,
        kick: kicking[i] < 1 ? kicking[i] : undefined, slide: lunging,
        cheer: s.phase === 'goal' && p.team !== s.kickoff,
      });
      m.root.rotation.x = lunging ? -0.75 : 0;
    });

    const b = s.ball.pos;
    ball.position.set(wx(b.x), 0.29, wz(b.y));
    const speed = Math.hypot(s.ball.vel.x, s.ball.vel.y);
    if (speed > 1) ball.rotateOnWorldAxis(new THREE.Vector3(s.ball.vel.y, 0, -s.ball.vel.x).normalize(), (speed * S * dt) / 0.27);

    const me = s.players[s.active];
    marker.position.set(wx(me.pos.x), 0.03, wz(me.pos.y));
    marker.scale.setScalar((PLAYER_R * S) / 0.9);
    tags.forEach((t, i) => (t.visible = i === me.slot));
    tag.position.set(wx(me.pos.x), 2.6, wz(me.pos.y));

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
    sun.intensity = 2.3 - late * 1.6; sky.intensity = 1.25 - late * 0.45;
    const c = new THREE.Color('#f3c98b').lerp(new THREE.Color('#38305f'), late);
    (scene.background as THREE.Color).copy(c); scene.fog!.color.copy(c);
    scene.environmentIntensity = 0.35 - late * 0.2;
    lit.forEach((m) => (m.emissiveIntensity = 0.06 + late * 1.1));
    beams.opacity = beams.map ? 0.11 * (1 - late) : 0;
    puff(s, dt);

    // camera: on the touchline, following the ball, so you attack left to right
    const fx = clamp(wx(b.x) * 0.7, -9, 9), fz = clamp(wz(b.y), -17, 17);
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    look.x += (fx - look.x) * k; look.z += (fz - look.z) * k;
    camera.position.set(look.x + distance, distance * 0.48, look.z);
    camera.lookAt(look.x, 0.6, look.z);
  }

  return { scene, camera, update, setAspect, reflectors };
}

/** Returns null when the phone cannot do WebGL; the caller then draws flat. */
export function createView3D(canvas: HTMLCanvasElement, teamSize: number) {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); } catch { return null; }
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const world = buildScene(teamSize);
  const pmrem = new THREE.PMREMGenerator(renderer);
  world.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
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
    if (spent / frames > 1 / 40) {
      level--;
      if (level === 1) world.reflectors.forEach((r) => (r.visible = false));
      else { post.bloom.enabled = false; ratio = Math.min(ratio, 1); resize(); }
    }
    frames = 0; spent = 0;
  }

  return {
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
