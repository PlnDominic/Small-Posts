// The neighbourhood around the pitch.
import * as THREE from 'three';
import { FIELD, GOAL, stones } from '../../game/sim';
import { rules } from '../../game/rules';
import { S, wx, wz, box, cyl, ball3, mat, paint } from './kit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { person, pose, freeze, SKINS, type Person } from './people';
import { laterite, plaster, rust } from './textures';

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S; // half the pitch in metres
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function ground(scene: THREE.Scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 110), laterite());
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'ground';
  scene.add(floor);

  // lines scratched into the sand
  const line = new THREE.MeshBasicMaterial({ color: '#f1ddc0', transparent: true, opacity: 0.55 });
  const flat = (g: THREE.BufferGeometry, x: number, z: number) => { const m = new THREE.Mesh(g, line); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); scene.add(m); };
  flat(new THREE.RingGeometry(4, 4.12, 48), 0, 0);
  flat(new THREE.PlaneGeometry(HX * 2, 0.12), 0, 0);
  for (const z of [-HZ, HZ]) flat(new THREE.PlaneGeometry(HX * 2, 0.12), 0, z);
  for (const x of [-HX, HX]) flat(new THREE.PlaneGeometry(0.12, HZ * 2), x, 0);
  if (rules.noKeeper)
    for (const y of [GOAL.inset, FIELD.h - GOAL.inset]) flat(new THREE.RingGeometry(rules.noKeeperRadius * S - 0.06, rules.noKeeperRadius * S + 0.06, 40), 0, wz(y));
}

function sign(text: string, sub: string, bg: string, fg: string, lit: THREE.MeshStandardMaterial[]): THREE.Mesh {
  const tex = paint(512, 160, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 512, 160);
    c.fillStyle = fg; c.textAlign = 'center';
    c.font = '800 62px system-ui, sans-serif'; c.fillText(text, 256, 78);
    c.font = '600 34px system-ui, sans-serif'; c.fillText(sub, 256, 130);
  });
  const face = tex ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 }) : mat(bg);
  if (tex) lit.push(face);
  return new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), face);
}

/** A roofing sheet with real ridges, so it catches the light like zinc. */
function corrugated(w: number, d: number) {
  const g = new THREE.BoxGeometry(w, 0.05, d, Math.ceil(w * 10), 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin((p.getX(i) * Math.PI * 2) / 0.4) * 0.045);
  g.computeVertexNormals();
  return g;
}

function house(x: number, z: number, w: number, color: string, turn: number, roofs: THREE.MeshStandardMaterial[]) {
  const g = new THREE.Group();
  const walls = box(w, 3.4, 4, color, 0, 1.7, 0); walls.material = plaster(color); g.add(walls);
  for (const side of [-1, 1]) { const roof = box(w + 0.6, 0.14, 2.6, side < 0 ? '#8c4a2f' : '#a25b38', 0, 4, side * 1.15);
    roof.geometry = corrugated(w + 0.6, 2.6); roof.material = roofs[side < 0 ? 0 : 1]; roof.rotation.x = side * 0.45; g.add(roof); }
  for (let i = -1; i <= 1; i++) {
    g.add(box(0.9, 0.9, 0.06, '#2e4a5e', i * w * 0.3, 2.2, 2.02, false), box(1.02, 0.1, 0.1, '#e8dcc4', i * w * 0.3, 2.72, 2.04, false));
  }
  g.add(box(1, 1.9, 0.07, '#4b2e1c', w * 0.15, 0.95, 2.02, false));
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

function palm(x: number, z: number, h: number) {
  const g = new THREE.Group();
  const trunk = cyl(0.16, 0.28, h, '#6e4a2a', 0, h / 2, 0); g.add(trunk);
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.Group();
    const blade = box(0.5, 0.05, 2.6, i % 2 ? '#2f6b34' : '#3d7d3b', 0, 0, 1.3); leaf.add(blade);
    leaf.position.y = h; leaf.rotation.set(0.35 + (i % 3) * 0.12, (i / 8) * Math.PI * 2, 0, 'YXZ');
    g.add(leaf);
  }
  g.add(ball3(0.22, '#8a6a24', 0.2, h - 0.2, 0), ball3(0.22, '#8a6a24', -0.2, h - 0.25, 0.1));
  g.position.set(x, 0, z);
  return g;
}

function laundry(x: number, z: number, turn: number) {
  const g = new THREE.Group();
  g.add(cyl(0.05, 0.05, 2.6, '#5b4632', -2.6, 1.3, 0), cyl(0.05, 0.05, 2.6, '#5b4632', 2.6, 1.3, 0), box(5.2, 0.03, 0.03, '#ddd', 0, 2.55, 0, false));
  ['#f2b705', '#e8e4da', '#2f7fc0', '#c2413b', '#2f9c6a'].forEach((c, i) => g.add(box(0.7, 0.8 + (i % 2) * 0.25, 0.04, c, -1.9 + i * 0.95, 2.1, 0)));
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

function motorbike(x: number, z: number) {
  const g = new THREE.Group();
  for (const dx of [-0.6, 0.6]) { const w = cyl(0.34, 0.34, 0.14, '#161616', dx, 0.34, 0, 14); w.rotation.x = Math.PI / 2; g.add(w); }
  g.add(box(1, 0.28, 0.24, '#b32d2a', 0, 0.62, 0), box(0.55, 0.1, 0.26, '#151515', -0.2, 0.82, 0), box(0.06, 0.55, 0.06, '#999', 0.6, 0.75, 0), box(0.06, 0.06, 0.6, '#222', 0.58, 1.04, 0));
  g.position.set(x, 0, z);
  return g;
}

export interface Street { crowd: Person[]; seller: Person; lit: THREE.MeshStandardMaterial[] }

/** Bake everything that never moves into one mesh per material, for slow phones. */
function bake(scene: THREE.Scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map<string, { material: THREE.Material; cast: boolean; parts: THREE.BufferGeometry[] }>();
  const done = scene.children.filter((o) => !(o instanceof THREE.Light) && o.name !== 'ground'); // lights stay
  for (const root of done)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material as THREE.Material, key = material.uuid + o.castShadow;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { material, cast: o.castShadow, parts: [] }));
      g.parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    });
  scene.remove(...done);
  for (const { material, cast, parts } of groups.values()) {
    const m = new THREE.Mesh(mergeGeometries(parts), material);
    m.castShadow = cast; m.receiveShadow = true;
    scene.add(m);
  }
}

export function street(scene: THREE.Scene): Street {
  const rand = seeded(11);
  ground(scene);
  const lit: THREE.MeshStandardMaterial[] = [];
  const roofs = [rust('#8c4a2f'), rust('#a2623f')];
  const wallSkin = plaster('#e6d3a3');

  // the two concrete blocks of each goal, taller than real so they read on a phone
  for (const st of stones()) scene.add(box(0.75, 0.65, 0.75, '#d9d3c6', wx(st.x), 0.33, wz(st.y)), box(0.8, 0.14, 0.8, '#f2b705', wx(st.x), 0.7, wz(st.y)));

  // The camera stands on the near (+x) side: only a low kerb there. Gutter, wall,
  // signs and most onlookers are across the pitch; a wall closes each end.
  const wall = (w: number, d: number, x: number, z: number, h: number) => { const face = box(w, h, d, '#e6d3a3', x, h / 2, z); face.material = wallSkin; scene.add(face, box(w + 0.05, 0.35, d + 0.05, '#2f5e8c', x, 0.18, z), box(w + 0.05, 0.1, d + 0.05, '#8d7b55', x, h, z)); };
  const FAR = -HX - 3.6;
  wall(0.4, HZ * 2 + 3, FAR, 0, 1.8);
  wall(HX * 2 + 7.6, 0.4, 0, -HZ - 1.4, 2);
  wall(HX * 2 + 7.6, 0.4, 0, HZ + 1.4, 0.4); // low behind your own goal, so the camera sees over it
  wall(0.4, HZ * 2 + 3, -FAR, 0, 1.8);
  scene.add(box(1.3, 0.06, HZ * 2 + 3, '#27301f', -HX - 1, 0.02, 0, false));
  for (const x of [-HX - 0.25, -HX - 1.75]) scene.add(box(0.22, 0.22, HZ * 2 + 3, '#8b857a', x, 0.11, 0));
  for (let z = -HZ; z <= HZ; z += 9) scene.add(box(1.8, 0.14, 1.1, '#9a948a', -HX - 1, 0.24, z));

  const signs: [string, string, string, string][] = [
    ['MAAME’S KITCHEN', 'Waakye · Beans · Gari', '#f6e7b8', '#a3291f'],
    ['GOD IS ABLE', 'Provisions & Cold Water', '#f2c21b', '#173f6b'],
    ['POST NO BILL', 'By order', '#e6d3a3', '#1c1c1c'],
  ];
  signs.forEach(([a, b, bg, fg], i) => { const s = sign(a, b, bg, fg, lit); s.position.set(FAR + 0.23, 1.05, (1 - i) * 11); s.rotation.y = Math.PI / 2; scene.add(s); });
  const bar = sign('NO URINATE HERE', 'Fine!', '#e6d3a3', '#8c1d18', lit); bar.position.set(5, 0.95, -HZ - 1.17); scene.add(bar);

  const paints = ['#d9a066', '#c4d8d0', '#e8d9a8', '#cf7f6a', '#b8c6a0'];
  for (let i = 0; i < 6; i++) scene.add(house(-HX - 8 - (i % 2), -HZ + 3 + i * 8, 6, paints[(i + 4) % 5], Math.PI / 2, roofs));
  for (let i = 0; i < 4; i++) {
    scene.add(house((i - 1.7) * 7.6, -HZ - 6.5 - (i % 2), 6, paints[i], 0, roofs));
    scene.add(house((i - 1.7) * 7.6, HZ + 15 + (i % 2), 6, paints[(i + 2) % 5], Math.PI, roofs));
  }
  for (let i = 0; i < 6; i++) scene.add(house(HX + 8 + (i % 2), -HZ + 3 + i * 8, 6, paints[(i + 1) % 5], -Math.PI / 2, roofs));
  for (const [x, z] of [[HX + 5, -13], [HX + 5, 9], [-13, -HZ - 3], [6, -HZ - 10], [-HX - 5, -8], [-HX - 5, 14], [-8, HZ + 11], [7, HZ + 10]]) scene.add(palm(x, z, 5.5 + rand() * 2.5));
  scene.add(laundry(-HX - 5, 3, Math.PI / 2), laundry(-HX - 5, -17, Math.PI / 2), motorbike(FAR + 0.8, -HZ + 3), motorbike(FAR + 0.8, HZ - 5));

  // bare bulbs over the shop fronts, for when dark comes
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffd27a', emissiveIntensity: 0.2 });
  for (let i = -2; i <= 2; i++) { const b = ball3(0.14, '#fff3cf', FAR + 0.3, 2.15, i * 8); b.material = bulb; scene.add(b); }
  lit.push(bulb);
  bake(scene);

  // onlookers along both sides and behind the far goal
  const crowd: Person[] = [];
  const colours = ['#d5483c', '#2e86c1', '#f2b705', '#7d3c98', '#e8e4da', '#1e8449', '#e67e22', '#f1948a'];
  const hairs = ['#140d09', '#140d09', '#2b2420', '#8d8880'];
  const still: THREE.Mesh[] = [];
  let count = 0;
  const stand = (x: number, z: number, face: number) => {
    const n = count, shape = n % 5 === 2 ? 'elder' : n % 4 === 1 ? 'woman' : 'player';
    const p = person({ shirt: colours[n % colours.length], shorts: n % 3 ? '#2c2c34' : '#8b7355', skin: SKINS[n % SKINS.length], shoes: n % 2 ? '#3a2a1c' : '#e8e4da', hair: shape === 'elder' ? hairs[3] : hairs[n % 3], shape, far: true });
    p.root.position.set(x, 0, z); p.root.rotation.y = face; p.root.scale.setScalar(0.96 + rand() * 0.08);
    const sitting = n % 3 === 0;
    pose(p, { sit: sitting });
    if (sitting) {
      // white plastic chair
      const chair = new THREE.Group();
      chair.add(box(0.48, 0.06, 0.46, '#eceae4', 0, 0.45, -0.04), box(0.48, 0.5, 0.05, '#eceae4', 0, 0.74, -0.28));
      for (const [cx, cz] of [[-0.2, -0.24], [0.2, -0.24], [-0.2, 0.16], [0.2, 0.16]]) chair.add(box(0.05, 0.45, 0.05, '#dcd9d0', cx, 0.22, cz));
      chair.position.set(x, 0, z); chair.rotation.y = face; scene.add(chair);
    }
    p.root.userData.sitting = sitting;
    // a few onlookers move; the rest are baked still, which costs a phone almost nothing
    if (n % 4 === 1) { scene.add(p.root); crowd.push(p); } else still.push(freeze(p));
    count++;
  };
  for (let i = 0; i < 13; i++) stand(-HX - 2.3 - rand() * 0.6, -HZ + 2 + i * 3.2 + rand(), Math.PI / 2);
  for (let i = 0; i < 9; i++) stand(HX + 2.3 + rand() * 0.6, -HZ + 4 + i * 4.6 + rand(), -Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    stand(-9 + i * 5 + rand(), -HZ - 0.7, 0);
    stand(-9 + i * 5 + rand(), HZ + 0.7, Math.PI);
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
