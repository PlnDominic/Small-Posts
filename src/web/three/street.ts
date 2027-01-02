// The neighbourhood around the pitch.
import * as THREE from 'three';
import { FIELD, GOAL } from '../../game/sim';
import { rules } from '../../game/rules';
import { S, wz, box, cyl, ball3, mat, paint, HX, HZ, GW, GD } from './kit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { person, pose, freeze, SKINS, type Person } from './people';
import { ground, plaster, rust, type Line } from './textures';
import { tree, palm } from './plants';
import { backdrop, isTown, BOARDS } from './places';
import logo from './ecstasy.png?inline';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** Put a list in an order of its own for this street. */
const shuffled = <T,>(list: T[], rand: () => number) => list.map((v) => [rand(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

export function pitchLines(): Line[] {
  const lines: Line[] = [{ x: 0, z: 0, w: 0.11, d: 0, ring: 3.4 }, { x: 0, z: 0, w: HX * 2, d: 0.11 }];
  for (const z of [wz(GOAL.inset), wz(FIELD.h - GOAL.inset)]) lines.push({ x: 0, z, w: HX * 2, d: 0.11 });
  for (const x of [-HX, HX]) lines.push({ x, z: 0, w: 0.11, d: HZ * 2 });
  if (rules.noKeeper) for (const y of [GOAL.inset, FIELD.h - GOAL.inset]) lines.push({ x: 0, z: wz(y), w: 0.1, d: 0, ring: rules.noKeeperRadius * S, half: wz(y) < 0 ? 1 : -1 }); // in front of the poles only
  return lines;
}

export function groundPlane(scene: THREE.Scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GW, GD), ground(GW, GD, HX + 1.2, pitchLines()));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'ground';
  scene.add(floor);
}

/** A block whose painting repeats every `tile` metres instead of stretching over each face. */
export function block(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, tile = 3) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const across = Math.abs(n.getX(i)) > 0.5 ? d : w, up = Math.abs(n.getY(i)) > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * (across / tile), uv.getY(i) * (up / Math.max(h, 0.5)));
  }
  const m = new THREE.Mesh(g, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function sign(text: string, sub: string, bg: string, fg: string, lit: THREE.MeshStandardMaterial[]): THREE.Mesh {
  const tex = paint(512, 160, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 512, 160);
    c.fillStyle = fg; c.textAlign = 'center';
    c.font = '800 62px system-ui, sans-serif'; c.fillText(text, 256, 78, 488);
    c.font = '600 34px system-ui, sans-serif'; c.fillText(sub, 256, 130, 488);
  });
  const face = tex ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 }) : mat(bg);
  if (tex) lit.push(face);
  return new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), face);
}

/** The developer's board: the Ecstasy Technologies logo painted on a pale panel. */
export function brand(): THREE.Mesh {
  const tex = paint(600, 204, (c) => { c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, 600, 204); c.strokeStyle = '#0d1238'; c.lineWidth = 6; c.strokeRect(3, 3, 594, 198); });
  // Matt and held back, and never lit from inside like the shop boards: the pale panel glowed white
  // under floodlights once High added bloom.
  const face = tex ? new THREE.MeshStandardMaterial({ map: tex, color: '#bebbb1', roughness: 0.96, envMapIntensity: 0.35 }) : mat('#bebbb1');
  if (tex) {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(560 / img.width, 180 / img.height), w = img.width * k, h = img.height * k;
      (tex.image as HTMLCanvasElement).getContext('2d')!.drawImage(img, (600 - w) / 2, (204 - h) / 2, w, h);
      tex.needsUpdate = true;
    };
    img.src = logo;
  }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.5), face);
  board.name = 'brand';
  return board;
}

/** A roofing sheet with real ridges, so it catches the light like zinc. */
export function corrugated(w: number, d: number) {
  const g = new THREE.BoxGeometry(w, 0.05, d, Math.ceil(w * 10), 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin((p.getX(i) * Math.PI * 2) / 0.4) * 0.045);
  g.computeVertexNormals();
  return g;
}

export function house(x: number, z: number, w: number, color: string, turn: number, kind: number) {
  const g = new THREE.Group(), h = 3.1 + (kind % 3) * 0.45;
  g.add(block(w, h, 4, plaster(color), 0, h / 2, 0));
  g.add(block(w + 0.06, 0.55, 4.06, plaster('#8d6a52'), 0, 0.28, 0));
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(corrugated(w + 0.9, 2.7), rust(kind % 2 ? '#8c4a2f' : '#96705a'));
    roof.position.set(0, h + 0.55, side * 1.16); roof.rotation.x = side * 0.42; roof.castShadow = true; g.add(roof);
  }
  g.add(box(w + 0.9, 0.12, 0.12, '#5b4632', 0, h + 1.12, 0));
  for (let i = -1; i <= 1; i++) {
    if (i === (kind % 3) - 1) { // a door, with a step and a curtain
      g.add(box(1.15, 2.2, 0.08, '#3c2718', i * w * 0.31, 1.1, 2.02, false), box(0.95, 1.9, 0.05, kind % 2 ? '#7c2f35' : '#2f6070', i * w * 0.31, 1.06, 2.08, false), box(1.5, 0.16, 0.5, '#8b857a', i * w * 0.31, 0.08, 2.25));
      continue;
    }
    const wx0 = i * w * 0.31, wy = 1.95;
    g.add(box(1.2, 1.1, 0.07, '#d9d0bd', wx0, wy, 2.02, false), box(1.02, 0.94, 0.05, '#1c252c', wx0, wy, 2.05, false));
    for (let k = -2; k <= 2; k++) g.add(box(0.03, 0.96, 0.03, '#b9b4a8', wx0 + k * 0.19, wy, 2.1, false));
    g.add(box(1.02, 0.04, 0.03, '#b9b4a8', wx0, wy, 2.1, false), box(1.35, 0.1, 0.18, '#a79c88', wx0, wy - 0.62, 2.08, false));
  }
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

export function laundry(x: number, z: number, turn: number, high: number) {
  const g = new THREE.Group();
  g.add(cyl(0.05, 0.05, high, '#5b4632', -2.6, high / 2, 0), cyl(0.05, 0.05, high, '#5b4632', 2.6, high / 2, 0), box(5.2, 0.03, 0.03, '#ddd', 0, high - 0.05, 0, false));
  ['#d7a012', '#e4e0d6', '#2f6fa8', '#a8403c', '#2f8a5c', '#5a5f7a'].forEach((c, i) => {
    const long = 0.7 + (i % 3) * 0.22, cloth = box(0.66, long, 0.03, c, -2 + i * 0.8, high - 0.07 - long / 2, 0);
    cloth.rotation.z = (i % 3 - 1) * 0.05; g.add(cloth);
    if (i % 2 === 0) for (const side of [-1, 1]) g.add(box(0.2, 0.3, 0.03, c, -2 + i * 0.8 + side * 0.4, high - 0.25, 0)); // sleeves
  });
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

/** A wooden pole with its cross arm, and sagging wires to the next one. */
export function power(scene: THREE.Scene, x: number, from: number, to: number) {
  for (let z = from; z <= to; z += 11) {
    scene.add(cyl(0.09, 0.14, 7.4, '#4d3a28', x, 3.7, z), box(1.3, 0.1, 0.1, '#4d3a28', x, 7.1, z, false));
    if (z + 11 > to) continue;
    for (const dx of [-0.55, 0.55])
      for (let i = 0; i < 8; i++) {
        const at = (k: number) => new THREE.Vector3(x + dx, 7.15 - Math.sin((k / 8) * Math.PI) * 0.45, z + (k / 8) * 11), a = at(i), b = at(i + 1);
        const wire = box(0.015, 0.015, a.distanceTo(b), '#222', 0, 0, 0, false);
        wire.position.copy(a).lerp(b, 0.5); wire.lookAt(b); scene.add(wire);
      }
  }
}

/** A wooden kiosk with a zinc awning and goods on the counter. */
export function kiosk(x: number, z: number, turn: number) {
  const g = new THREE.Group();
  g.add(box(2.4, 2.2, 1.2, '#2f6a8a', 0, 1.1, 0), box(2, 0.8, 0.1, '#1b2326', 0, 1.45, 0.6), box(2.5, 0.12, 0.5, '#8a6a44', 0, 1, 0.75));
  const awning = new THREE.Mesh(corrugated(2.9, 1.4), rust('#8c5a3a')); awning.position.set(0, 2.3, 0.7); awning.rotation.x = 0.25; awning.castShadow = true; g.add(awning);
  for (let i = 0; i < 9; i++) g.add(cyl(0.07, 0.07, 0.22, ['#c9302c', '#e0b020', '#e8e8e8', '#2e7d32'][i % 4], -0.9 + i * 0.22, 1.18, 0.78));
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

export function motorbike(x: number, z: number, color: string) {
  const g = new THREE.Group();
  const rubber = mat('#151515');
  for (const dx of [-0.68, 0.68]) {
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.075, 8, 18), rubber); tyre.position.set(dx, 0.36, 0); tyre.castShadow = true; g.add(tyre);
    for (let i = 0; i < 4; i++) { const spoke = box(0.015, 0.56, 0.015, '#9a9a9a', dx, 0.36, 0, false); spoke.rotation.z = (i * Math.PI) / 4; g.add(spoke); }
  }
  const gloss = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  const part = (w: number, h: number, d: number, c: string, px: number, py: number, rot = 0) => { const m = box(w, h, d, c, px, py, 0); if (c === color) m.material = gloss; m.rotation.z = rot; g.add(m); };
  part(0.55, 0.24, 0.26, color, 0.12, 0.74, 0.12); part(0.62, 0.11, 0.24, '#141414', -0.38, 0.8, -0.05);
  part(0.5, 0.26, 0.2, '#55565a', 0, 0.46); part(0.08, 0.72, 0.1, '#8b8d92', 0.6, 0.66, 0.42); part(0.75, 0.07, 0.1, '#8b8d92', -0.45, 0.44, 0.2);
  part(0.62, 0.09, 0.09, '#b9bbc0', -0.36, 0.3, 0.04); part(0.34, 0.06, 0.3, color, -0.72, 0.74, -0.25);
  g.add(box(0.05, 0.05, 0.66, '#222', 0.46, 1.06, 0), box(0.16, 0.16, 0.2, '#e8e4d0', 0.62, 0.95, 0));
  g.position.set(x, 0, z);
  return g;
}

export interface Street { crowd: Person[]; seller: Person; lit: THREE.MeshStandardMaterial[] }

/** Bake everything that never moves into one mesh per material, for slow phones. */
function bake(scene: THREE.Scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map<string, { material: THREE.Material; cast: boolean; parts: THREE.BufferGeometry[] }>();
  const done = scene.children.filter((o) => !(o instanceof THREE.Light || o instanceof THREE.InstancedMesh)); // lights and many-copy meshes stay
  for (const root of done)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material as THREE.Material, key = material.uuid + o.castShadow;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { material, cast: o.castShadow, parts: [] }));
      const part = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.parts.push(part.applyMatrix4(o.matrixWorld));
    });
  scene.remove(...done);
  for (const { material, cast, parts } of groups.values()) {
    const m = new THREE.Mesh(mergeGeometries(parts), material);
    m.castShadow = cast; m.receiveShadow = true;
    scene.add(m);
  }
}

/** A glass office block: a grid of panes, none quite flat to its neighbour, over lit floor slabs. */
export function tower(x: number, z: number, wide: number, high: number, turn: number, tint: string, rand: () => number) {
  const g = new THREE.Group(), pane = 1.25, floor = 1.5;
  const glass = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.035, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 });
  g.add(box(wide - 0.1, high, 2.6, '#28323a', 0, high / 2, -1.4));
  for (let y = floor; y < high; y += floor) g.add(box(wide, 0.16, 0.1, '#aeb6ba', 0, y, -0.02, false));
  const cols = Math.round(wide / pane), rows = Math.round(high / floor), w = wide / cols, h = high / rows;
  const quad = new THREE.PlaneGeometry(w - 0.05, h - 0.18);
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const m = new THREE.Mesh(quad, glass);
      // real panes sit a little out of true, which is what breaks up the sky in them
      m.position.set(-wide / 2 + w * (i + 0.5), h * (k + 0.5), 0.02); m.rotation.set((rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05, 0);
      m.receiveShadow = true; g.add(m);
    }
  for (let i = 0; i <= cols; i++) g.add(box(0.05, high, 0.09, '#d5dadd', -wide / 2 + w * i, high / 2, 0.05, false));
  g.add(box(wide + 0.2, 0.3, 2.8, '#cfd3d5', 0, high + 0.15, -1.35));
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

/**
 * Everything round the pitch. The same seed always builds the same street; `place` picks a town,
 * and anything else is the home neighbourhood the three parks share.
 */
export function street(scene: THREE.Scene, seed = 11, place = 'sand'): Street {
  const town = isTown(place) ? place : null, open = town === 'village';
  const rand = seeded(seed), long_ = HZ / 22.5; // rows of things spread out along a longer pitch
  for (let i = 0; i < 4; i++) rand();
  const jig = (by: number) => (rand() - 0.5) * 2 * by;
  const kindAt = Math.floor(rand() * 6);
  const lit: THREE.MeshStandardMaterial[] = [];

  // the two concrete blocks of each goal, taller than real so they read on a phone

  // The camera stands on the near (+x) side: only a low kerb there. Across the pitch a narrow
  // gutter, the onlookers and a painted wall with the houses right behind it; a wall closes each end.
  const wall = (w: number, d: number, x: number, z: number, h: number, tint: string) => {
    scene.add(block(w, h, d, plaster(tint), x, h / 2, z), block(w + 0.08, 0.1, d + 0.08, plaster('#9a8a6a'), x, h, z));
  };
  const FAR = -HX - 3;
  const paintOf = { accra: ['#cfcfc8', '#c4c4bc'], kumasi: ['#d9b47a', '#cfa870'], bibiani: ['#d9c49a', '#cdb78c'], market: ['#c9a57a', '#bd9a70'] };
  const [long, short] = town && town !== 'village' ? paintOf[town] : ['#e3d3a6', '#d9c9a0'];
  if (open) {
    // no walls in the village: a low fence of sticks
    for (let z = -HZ - 1.4; z <= HZ + 1.4; z += 0.55) scene.add(cyl(0.035, 0.045, 0.75 + rand() * 0.2, '#6b4c33', FAR + jig(0.05), 0.4, z, 5));
    scene.add(box(0.05, 0.05, HZ * 2 + 3, '#6b4c33', FAR, 0.55, 0));
  } else {
    if (town === 'market') wall(0.3, HZ * 2 + 3, FAR - 3, 0, 1.1, long);
    else wall(0.4, HZ * 2 + 3, FAR, 0, town === 'bibiani' ? 0.6 : 2.3, long);
    for (const z of [-HZ - 1.4, HZ + 1.4]) wall(HX * 2 + 5.8, 0.4, -0.4, z, town === 'market' ? 0.9 : 2.2, short);
    wall(0.4, HZ * 2 + 3, HX + 2.4, 0, 0.28, '#b9ac90');
    scene.add(box(0.5, 0.04, HZ * 2 + 3, '#3a3326', -HX - 0.65, 0.02, 0, false));
    for (const x of [-HX - 0.38, -HX - 0.92]) scene.add(box(0.1, 0.1, HZ * 2 + 3, '#a49a88', x, 0.05, 0));
  }
  // patches of another colour of paint along the wall, one every few paces
  shuffled(['#4f8b84', '#c9764a', '#7d9a5c', '#d8a93a', '#7a6fa8', '#c2545f'], rand).slice(0, town ? 0 : 5).forEach((c, i) => scene.add(block(0.05, 1.9, 3.4 + rand() * 1.6, plaster(c), FAR + 0.23, 0.95, -HZ + 5 + i * 9.3 + jig(1))));

  const signs: [string, string, string, string][] = [
    ['MAAME’S KITCHEN', 'Waakye · Beans · Gari', '#efe0b0', '#8f2a1d'],
    ['GOD IS ABLE', 'Provisions & Cold Water', '#e0b21c', '#17395f'],
    ['POST NO BILL', 'By order', '#ddcfa4', '#262626'],
    ['SWEET MOTHER', 'Chop Bar · Fufu Daily', '#2e6b52', '#f3ead0'],
  ];
  const slide = jig(1.4);
  // the market's and the village's boards stand on posts; a low wall gets a low board
  const hang = town === 'bibiani' ? 0.75 : town === 'market' ? 2.95 : 1.25;
  shuffled(town ? BOARDS[town] : signs, rand).forEach(([a, b, bg, fg], i) => {
    const s = sign(a, b, bg, fg, lit);
    if (town === 'village' || town === 'bibiani') s.scale.setScalar(0.72);
    s.position.set(town === 'market' ? FAR - 0.2 : FAR + 0.27, open ? 1.5 : hang, 13.5 - i * 9.2 + slide); s.rotation.y = Math.PI / 2; scene.add(s);
  });
  // the logo boards: two along the far wall, between the shop boards, and one on each end wall
  for (const z of [8.9, -9.5]) {
    const b = brand();
    if (town === 'village' || town === 'bibiani') b.scale.setScalar(0.72);
    b.position.set(town === 'market' ? FAR - 0.2 : FAR + 0.28, open ? 1.5 : hang, z + slide); b.rotation.y = Math.PI / 2; scene.add(b);
  }
  if (!open) for (const side of [-1, 1]) {
    const b = brand(), low = town === 'market';
    if (low) b.scale.setScalar(0.55);
    b.position.set(-4, low ? 0.46 : 1.25, side * (HZ + 1.17)); b.rotation.y = side < 0 ? 0 : Math.PI; scene.add(b);
  }
  if (!town) { const bar = sign('NO URINATE HERE', 'Fine!', '#ddcfa4', '#8c1d18', lit); bar.position.set(5, 1.2, -HZ - 1.17); scene.add(bar); }

  if (town) backdrop(scene, town, rand, lit);
  else {
    const paints = shuffled(['#d79a5c', '#b9d2ca', '#e6d29c', '#c9745e', '#aebd94', '#d8cdb4', '#8fb3c9', '#e2a9a0'], rand);
    const paintAt = (i: number) => paints[i % paints.length];
    for (let i = 0; i < 8; i++) {
      const z = -HZ + 1 + i * 6.4 * long_ + jig(0.5);
      scene.add(house(FAR - 3.6 - (i % 2) * 1.4 - rand() * 0.5, z, 4.8 + rand() * 1.4, paintAt(i), Math.PI / 2, i + kindAt));
    }
    for (let i = 0; i < 6; i++) scene.add(house(FAR - 11 - (i % 2) - jig(0.8), -HZ + 4 + i * 9 * long_ + jig(1), 5.5 + rand() * 1.6, paintAt(i + 3), Math.PI / 2, i + 1 + kindAt));
    for (let i = 0; i < 4; i++) {
      scene.add(house((i - 1.6) * 7 + jig(0.6), -HZ - 6 - (i % 2) - rand(), 5 + rand() * 1.4, paintAt(i), 0, i + kindAt));
      scene.add(house((i - 1.6) * 7 + jig(0.6), HZ + 6 + (i % 2) + rand(), 5 + rand() * 1.4, paintAt(i + 2), Math.PI, i + 2 + kindAt));
    }
    const planted = seed * 7;
    for (let i = 0; i < 7; i++) scene.add(tree(FAR - 1.3 - rand() * 7, -HZ - 2 + i * 8.3 * long_ + rand() * 4, 4.2 + rand() * 2.4, planted + 100 + i));
    for (let i = 0; i < 5; i++) scene.add(palm(FAR - 2 - rand() * 9, -HZ + 3 + i * 10.5 * long_ + jig(3), 5.6 + rand() * 3, planted + 200 + i));
    for (const [x, z] of [[-9, -HZ - 3], [7, -HZ - 9], [-8, HZ + 3.5], [8, HZ + 9]]) scene.add(tree(x + jig(1), z + jig(0.6), 4.6 + rand() * 1.8, planted + 300 + Math.round(x + z)));
    scene.add(laundry(FAR - 0.9, 7.5 + jig(3), Math.PI / 2, 3.5), laundry(FAR - 0.9, -10 + jig(3), Math.PI / 2, 3.4), kiosk(FAR - 1.2, -2.5 + jig(2.5), Math.PI / 2));
    power(scene, FAR - 0.7, -HZ, HZ);
    const bikes = shuffled(['#9c2724', '#1f4c8c', '#23262b', '#1d6b4f', '#c58a12'], rand);
    scene.add(motorbike(FAR + 0.55, -HZ + 3 + jig(1.5), bikes[0]), motorbike(FAR + 0.55, 2.5 + jig(3), bikes[1]), motorbike(FAR + 0.55, HZ - 4 + jig(1.5), bikes[2]));
    for (const m of scene.children.slice(-3)) m.rotation.y = Math.PI / 2; // parked along the wall
  }
  // buckets, gallons, tyres and benches against the wall
  const mix = Math.floor(rand() * 4);
  for (let i = 0; i < 14; i++) {
    const z = -HZ + 2 + i * 3.2 * long_ + rand() * 1.5, x = FAR + 0.5 + rand() * 0.15, what = (i + mix + (rand() < 0.25 ? 1 : 0)) % 4;
    if (what === 0) scene.add(cyl(0.2, 0.16, 0.36, '#1f5fa8', x, 0.18, z, 12));
    else if (what === 1) scene.add(box(0.28, 0.45, 0.2, '#e6b800', x, 0.23, z), box(0.08, 0.08, 0.1, '#b08c00', x, 0.49, z));
    else if (what === 2) { const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.12, 8, 18), mat('#1a1a1a')); tyre.position.set(x - 0.1, 0.45, z); tyre.rotation.y = Math.PI / 2; tyre.castShadow = true; scene.add(tyre); }
    else scene.add(box(0.36, 0.08, 1.7, '#7a5a36', x + 0.1, 0.46, z), box(0.3, 0.44, 0.08, '#5e442a', x + 0.1, 0.22, z - 0.7), box(0.3, 0.44, 0.08, '#5e442a', x + 0.1, 0.22, z + 0.7));
  }

  // bare bulbs over the shop fronts, for when dark comes
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffd27a', emissiveIntensity: 0.2 });
  for (let i = -2; i <= 2; i++) { const b = ball3(0.14, '#fff3cf', FAR + 0.3, 2.5, i * 8); b.material = bulb; scene.add(b); }
  bulb.userData.lamp = true;
  lit.push(bulb);
  bake(scene);

  // onlookers right on the line along the far side, and behind each goal
  const crowd: Person[] = [];
  const colours = ['#c8463a', '#2b7bb0', '#d9a10a', '#6f3b8a', '#e4e0d6', '#1d7a42', '#d4701c', '#e08a84', '#20242c', '#8fb8d8'];
  const trousers = ['#2c2c34', '#8b7355', '#1f3050', '#46402e', '#5a5a60'];
  const hairs = ['#140d09', '#140d09', '#2b2420', '#8d8880'];
  const still: THREE.Mesh[] = [];
  let count = 0;
  const stand = (x: number, z: number, face: number, runner = false) => {
    const n = count, shape = n % 6 === 2 ? 'elder' : n % 4 === 1 ? 'woman' : 'player';
    const p = person({ shirt: colours[(n * 3) % colours.length], shorts: trousers[n % 5], socks: trousers[n % 5], skin: SKINS[n % SKINS.length], shoes: n % 2 ? '#3a2a1c' : '#e8e4da', hair: shape === 'elder' ? hairs[3] : hairs[n % 3], shape, far: true });
    p.root.position.set(x, 0, z); p.root.rotation.y = face + (rand() - 0.5) * 0.9; p.root.scale.set(1.1 + rand() * 0.16, 1.1 + rand() * 0.14, 1.1 + rand() * 0.16);
    const sitting = !runner && n % 5 === 0;
    pose(p, { sit: sitting, t: n * 2.3 });
    if (sitting) {
      // white plastic chair
      const chair = new THREE.Group();
      chair.add(box(0.5, 0.06, 0.48, '#eceae4', 0, 0.5, -0.04), box(0.5, 0.52, 0.05, '#eceae4', 0, 0.8, -0.3));
      for (const [cx, cz] of [[-0.21, -0.25], [0.21, -0.25], [-0.21, 0.17], [0.21, 0.17]]) chair.add(box(0.05, 0.5, 0.05, '#dcd9d0', cx, 0.25, cz));
      chair.position.set(x, 0, z); chair.rotation.y = p.root.rotation.y; scene.add(chair);
    }
    p.root.userData.sitting = sitting;
    // a few onlookers move; the rest are baked still, which costs a phone almost nothing
    if (runner || (x > -HX && n % 4 === 1)) { scene.add(p.root); crowd.push(p); } else still.push(freeze(p));
    count++;
  };
  // in knots of two or three, as people stand, with gaps between
  for (let z = -HZ + 1.5; z < HZ - 1; z += 2.7 + rand() * 1.6) {
    const n = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) stand(-HX - 1.55 - rand() * 0.8, z + i * 0.66, Math.PI / 2, i === 0);
  }
  for (let i = 0; i < 3; i++) {
    // back by the end walls, leaving the strip behind the goal line for the loose things
    stand(-7 + i * 5 + rand(), -HZ - 1.05, 0);
    stand(-7 + i * 5 + rand(), HZ + 1.05, Math.PI);
  }

  const seller = person({ shirt: '#f2b705', shorts: '#2e5fa8', skin: SKINS[1], shoes: '#5a3a22', shape: 'woman' });
  const basin = seller.height + 0.1;
  seller.root.add(cyl(0.3, 0.2, 0.16, '#2f7fc0', 0, basin, 0, 14));
  for (let i = 0; i < 6; i++) seller.root.add(box(0.1, 0.1, 0.1, '#dff4ff', Math.cos(i) * 0.14, basin + 0.11, Math.sin(i) * 0.14, false));
  pose(seller, { carry: true });
  scene.add(seller.root);

  const stillMesh = new THREE.Mesh(mergeGeometries(still.map((m) => m.geometry)), still[0].material);
  stillMesh.receiveShadow = true; scene.add(stillMesh);
  for (const p of crowd) p.root.traverse((o) => (o.castShadow = false)); // too many to shade

  return { crowd, seller, lit };
}
