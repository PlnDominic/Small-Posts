// What stands behind the pitch in each named place. Drawn from photographs looked at on
// Wikimedia Commons (Nima and High Street in Accra, Kejetia in Kumasi, village houses); Bibiani from
// descriptions of a mining and cocoa town in forest hills, as no photograph of it was found.
// Every shop, board and building here is made up.
import * as THREE from 'three';
import { FIELD } from '../../game/sim';
import { S, box, cyl, ball3, mat } from './kit';
import { plaster, rust } from './textures';
import { tree, palm } from './plants';
import { block, corrugated, house, kiosk, laundry, motorbike, power, sign, tower } from './street';

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S;
export const FAR = -HX - 3;

export type Town = 'accra' | 'kumasi' | 'bibiani' | 'village' | 'market';
export const isTown = (p: string): p is Town => ['accra', 'kumasi', 'bibiani', 'village', 'market'].includes(p);

export type Board = [string, string, string, string];
export const BOARDS: Record<Town, Board[]> = {
  accra: [['KELEWELE CORNER', 'Hot every evening', '#e8e4da', '#8f2a1d'], ['RING ROAD PHONES', 'Screens · Batteries', '#1f4c8c', '#f3ead0'], ['CHALE CAR WASH', 'Open Sundays', '#2e8a86', '#ffffff'], ['POST NO BILL', 'A.M.A. order', '#d8d8d4', '#262626']],
  kumasi: [['ADUM CLOTH HOUSE', 'Kente · Wax prints', '#7c2f35', '#f3d27a'], ['NYAME ADOM SPARES', 'All motor parts', '#e0b21c', '#17395f'], ['OSEI PHONE CLINIC', 'We repair all', '#2e6b52', '#f3ead0'], ['LIGHT SOUP BASE', 'Fufu from 11', '#efe0b0', '#8f2a1d']],
  bibiani: [['COCOA BUYING SHED', 'Scales checked', '#6b4423', '#f3ead0'], ['GOLD CITY HARDWARE', 'Boots · Ropes · Pumps', '#d8a93a', '#2a1c10'], ['FOREST VIEW CHOP BAR', 'Ampesi · Kontomire', '#2e6b52', '#f3ead0'], ['SEEDLINGS FOR SALE', 'Cocoa · Plantain', '#e6e0cc', '#2c5a1e']],
  village: [['COMMUNITY CENTRE', 'Meeting on Friday', '#e6e0cc', '#1f4c8c']],
  market: [['TOMATO SELLERS', 'Association', '#c9302c', '#ffffff'], ['YAM LANE', 'Best Puna yams', '#e0b21c', '#3a2410'], ['SMOKED FISH', 'Fresh from the oven', '#1f4c8c', '#f3ead0'], ['NO CREDIT TODAY', 'Come tomorrow', '#efe0b0', '#262626']],
};

type Rand = () => number;
const pick = <T,>(list: T[], rand: Rand) => list[Math.floor(rand() * list.length)]!;

/** A plain white minibus, parked. */
function minibus(x: number, z: number, color: string) {
  const g = new THREE.Group();
  g.add(box(1.6, 0.85, 3.9, color, 0, 0.85, 0), box(1.56, 0.7, 3.1, color, 0, 1.6, -0.3), box(1.62, 0.42, 2.9, '#1c252c', 0, 1.62, -0.3), box(1.5, 0.45, 0.06, '#1c252c', 0, 1.55, 1.27));
  for (const dx of [-0.78, 0.78]) for (const dz of [-1.25, 1.35]) { const w = cyl(0.34, 0.34, 0.24, '#151515', dx, 0.34, dz, 14); w.rotation.z = Math.PI / 2; g.add(w); }
  g.position.set(x, 0, z);
  return g;
}

/** A trader's umbrella in two colours. */
function parasol(x: number, z: number, a: string, b: string, y = 0) {
  const g = new THREE.Group();
  g.add(cyl(0.03, 0.03, 2.2, '#8b8d92', 0, 1.1, 0));
  for (let i = 0; i < 8; i++) {
    const slice = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.42, 3, 1, true, (i * Math.PI) / 4, Math.PI / 4), mat(i % 2 ? a : b));
    slice.position.y = 2.3; slice.castShadow = true; g.add(slice);
  }
  g.position.set(x, y, z);
  return g;
}

/** A tall roadside board on two legs. */
function billboard(x: number, z: number, high: number, text: string, sub: string, bg: string, fg: string, lit: THREE.MeshStandardMaterial[]) {
  const g = new THREE.Group(), face = sign(text, sub, bg, fg, lit);
  face.scale.set(1, 1.9, 1); face.position.y = high;
  g.add(face, box(4.8, 2.9, 0.1, '#3a4048', 0, high, -0.08), cyl(0.12, 0.14, high, '#5a5f66', -1.6, high / 2, -0.2), cyl(0.12, 0.14, high, '#5a5f66', 1.6, high / 2, -0.2));
  g.position.set(x, 0, z); g.rotation.y = Math.PI / 2;
  return g;
}

/** A small far house: a painted box under a pitched zinc roof. */
function farHouse(x: number, y: number, z: number, rand: Rand) {
  const g = new THREE.Group(), w = 2 + rand() * 1.8, h = 1.5 + rand() * 1.1;
  g.add(box(2.2, h, w, pick(['#d8cdb4', '#c9a57a', '#e6d29c', '#b9d2ca', '#c9745e', '#cfcfc8'], rand), 0, h / 2, 0, false));
  const tint = pick(['#8c4a2f', '#96705a', '#7a3a22', '#a5a29a'], rand);
  for (const side of [-1, 1]) { const roof = box(1.4, 0.08, w + 0.3, tint, side * 0.62, h + 0.28, 0, false); roof.rotation.z = -side * 0.42; g.add(roof); }
  g.add(box(0.05, 0.5, 0.4, '#1c252c', 1.12, h * 0.55, w * 0.22, false), box(0.05, 0.9, 0.45, '#4a2f1c', 1.12, 0.45, -w * 0.22, false));
  g.position.set(x, y, z);
  return g;
}

const GREENS = ['#37541f', '#2b461b', '#476628', '#52702c', '#213a17'];
/** Many leafy crowns at once, one draw for each green. Lumpy, so no two read as the same ball. */
function canopy(scene: THREE.Scene, n: number, at: (i: number) => [number, number, number, number], rand: Rand) {
  const leaf = new THREE.IcosahedronGeometry(1, 1), p = leaf.getAttribute('position');
  for (let i = 0; i < p.count; i++) { // the same bump for every copy of a corner, so no gaps open
    const k = 1 + 0.28 * Math.sin(p.getX(i) * 9 + p.getY(i) * 13 + p.getZ(i) * 7);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  leaf.computeVertexNormals();
  const each = GREENS.map((c) => new THREE.InstancedMesh(leaf, mat(c), n)), used = GREENS.map(() => 0), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const [x, y, z, r] = at(i), g = Math.floor(rand() * GREENS.length);
    turn.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6));
    m.compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(r, r * (0.7 + rand() * 0.4), r));
    each[g]!.setMatrixAt(used[g]!++, m);
  }
  each.forEach((mesh, i) => { mesh.count = used[i]!; scene.add(mesh); });
}

/** A forested hill: crowns packed over the whole face that looks at the pitch. */
function hill(scene: THREE.Scene, x: number, z: number, wide: number, high: number, tint: string, rand: Rand) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(tint));
  dome.scale.set(wide * 0.45, high, wide); dome.position.set(x, -0.2, z); scene.add(dome);
  canopy(scene, Math.round(wide * 32), () => {
    const a = (rand() - 0.5) * Math.PI * 1.15, up = Math.asin(rand()), r = 0.55 + rand() * 0.65;
    return [x + Math.cos(a) * Math.cos(up) * wide * 0.45, -0.2 + Math.sin(up) * high, z + Math.sin(a) * Math.cos(up) * wide, r];
  }, rand);
}

/** The edge of the forest behind the last houses: green floor, undergrowth, trunks and two heights of crowns. */
function forestEdge(scene: THREE.Scene, rand: Rand) {
  const long = HZ * 2 + 50;
  scene.add(box(34, 0.1, long, '#35481f', FAR - 26, 0.01, 0, false));
  const spread = (i: number, n: number) => -long / 2 + ((i + rand()) * long) / n;
  canopy(scene, 190, (i) => [FAR - 10.5 - rand() * 2, 0.3 + rand() * 0.5, spread(i, 190), 0.6 + rand() * 0.7], rand);
  canopy(scene, 150, (i) => [FAR - 12.5 - rand() * 3, 1.4 + rand() * 1.4, spread(i, 150), 0.9 + rand() * 0.9], rand);
  canopy(scene, 110, (i) => [FAR - 16 - rand() * 4, 2.6 + rand() * 2.2, spread(i, 110), 1.2 + rand()], rand);
  for (let i = 0; i < 40; i++) scene.add(cyl(0.1, 0.16, 3.4, '#8b7f6c', FAR - 12 - rand() * 3, 1.7, spread(i, 40), 6));
}

/** Cocoa beans drying on a raised mat. */
function cocoaRack(x: number, z: number, rand: Rand) {
  const g = new THREE.Group();
  g.add(box(1.5, 0.06, 2.6, '#b08a52', 0, 0.9, 0));
  for (const dx of [-0.65, 0.65]) for (const dz of [-1.15, 1.15]) g.add(cyl(0.05, 0.05, 0.9, '#5b4632', dx, 0.45, dz));
  for (let i = 0; i < 90; i++) { const bean = ball3(0.055, i % 3 ? '#6b3a1e' : '#8a4f26', (rand() - 0.5) * 1.35, 0.96, (rand() - 0.5) * 2.4, 6); g.add(bean); }
  g.position.set(x, 0, z);
  return g;
}

/** The winding tower of a mine, on the skyline. */
function headframe(x: number, z: number, y: number) {
  const g = new THREE.Group(), steel = '#8a3b2a';
  for (const dz of [-1.3, 1.3]) { const leg = box(0.22, 7.4, 0.22, steel, 0, 3.6, dz * 0.62); leg.rotation.x = -dz * 0.1; g.add(leg); const stay = box(0.18, 8.2, 0.18, steel, -1.7, 3.5, dz * 0.62); stay.rotation.z = -0.42; g.add(stay); }
  for (const h of [2, 4, 6, 7.2]) g.add(box(0.14, 0.14, 1.9, steel, 0, h, 0));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.09, 8, 24), mat('#2c3138'));
  wheel.rotation.y = Math.PI / 2; wheel.position.y = 7.9; g.add(wheel);
  g.add(box(3, 1.6, 3.4, '#b9ac90', -3.6, 0.8, 0), box(3.3, 0.2, 3.7, '#7a3a22', -3.6, 1.7, 0));
  g.position.set(x, y, z);
  return g;
}

/** A round room under straw. */
function thatch(x: number, z: number) {
  const g = new THREE.Group();
  g.add(cyl(1.5, 1.55, 1.8, '#b98a5e', 0, 0.9, 0, 18));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.7, 18), mat('#a8905a')); roof.position.y = 2.6; roof.castShadow = true; g.add(roof);
  for (let i = 0; i < 46; i++) { const a = (i / 46) * Math.PI * 2, straw = box(0.06, 0.55, 0.06, '#8d7647', Math.cos(a) * 2.1, 1.75, Math.sin(a) * 2.1, false); straw.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(straw); }
  g.add(box(0.1, 1.4, 0.8, '#3c2718', 1.52, 0.7, 0, false));
  g.position.set(x, 0, z);
  return g;
}

/** A long single-storey house with a sheet roof, one wall colour all along. */
function longHouse(x: number, z: number, long: number, color: string, roofTint: string) {
  const g = new THREE.Group();
  g.add(block(3, 2.5, long, plaster(color), 0, 1.25, 0), block(3.04, 0.35, long + 0.04, plaster('#7d6a52'), 0, 0.18, 0));
  for (const side of [-1, 1]) { const roof = new THREE.Mesh(corrugated(2, long + 0.7), rust(roofTint)); roof.position.set(side * 0.86, 2.88, 0); roof.rotation.z = -side * 0.36; roof.castShadow = true; g.add(roof); }
  for (let dz = -long / 2 + 1.1, i = 0; dz < long / 2 - 0.8; dz += 2.1, i++) {
    if (i % 2) g.add(box(0.06, 1.8, 0.85, '#2a6a9a', 1.52, 0.9, dz, false));
    else g.add(box(0.06, 0.9, 0.85, '#8a7a62', 1.52, 1.45, dz, false), box(0.04, 0.8, 0.05, '#4a3a2a', 1.56, 1.45, dz, false));
  }
  g.position.set(x, 0, z);
  return g;
}

/** A market stall: posts, a sheet roof, goods on the table and cloth hung behind. */
function stall(x: number, z: number, kind: number, rand: Rand) {
  const g = new THREE.Group();
  for (const dx of [-0.8, 0.8]) for (const dz of [-1.05, 1.05]) g.add(cyl(0.05, 0.05, 2.3, '#5b4632', dx, 1.15, dz));
  const roof = new THREE.Mesh(corrugated(2.3, 2.5), rust(['#8c4a2f', '#a5a29a', '#96705a'][kind % 3]!)); roof.position.y = 2.38; roof.rotation.z = -0.12; roof.castShadow = true; g.add(roof);
  g.add(box(1.1, 0.08, 2, '#8a6a44', 0.3, 0.8, 0), box(0.1, 0.8, 1.9, '#6b4c2e', 0.3, 0.4, 0));
  if (kind % 4 === 0) for (let i = 0; i < 5; i++) { // basins of tomatoes and peppers
    g.add(cyl(0.2, 0.13, 0.14, '#c8ccd0', 0.35, 0.92, -0.8 + i * 0.4, 12));
    for (let k = 0; k < 9; k++) g.add(ball3(0.065, i % 2 ? '#c8261c' : '#e0601c', 0.35 + (rand() - 0.5) * 0.25, 1.02 + (k > 5 ? 0.08 : 0), -0.8 + i * 0.4 + (rand() - 0.5) * 0.25, 6));
  }
  else if (kind % 4 === 1) for (let i = 0; i < 16; i++) { const yam = cyl(0.08, 0.06, 0.62, '#8a6440', 0.3 + (i % 3 - 1) * 0.2, 0.92 + Math.floor(i / 9) * 0.14, -0.85 + (i % 9) * 0.21, 8); yam.rotation.z = Math.PI / 2 + (rand() - 0.5) * 0.3; g.add(yam); }
  else for (let i = 0; i < 9; i++) { // folded and hanging cloth
    const c = ['#d9a10a', '#2f6fa8', '#a8403c', '#2f8a5c', '#6f3b8a', '#d4701c'][(i + kind) % 6]!;
    g.add(box(0.05, 1.1, 0.24, c, -0.72, 1.55, -0.96 + i * 0.24), box(0.5, 0.1 + (i % 3) * 0.05, 0.2, c, 0.35, 0.9, -0.9 + i * 0.22));
  }
  g.position.set(x, 0, z);
  return g;
}

/** A tied sack, a woven basket, a heap of firewood: what lies about. */
function sacks(x: number, z: number, n: number, rand: Rand) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) { // jute, a shade each, tied at the neck
    const tint = i % 3 ? '#8f7547' : '#a58a5a', x0 = (rand() - 0.5) * 0.3, y0 = i > 2 ? 0.55 : 0, z0 = (i % 3) * 0.55 - 0.55;
    g.add(cyl(0.2, 0.27, 0.5, tint, x0, y0 + 0.25, z0, 9), cyl(0.07, 0.2, 0.13, tint, x0, y0 + 0.56, z0, 9), cyl(0.11, 0.06, 0.09, tint, x0, y0 + 0.66, z0, 9));
  }
  g.position.set(x, 0, z);
  return g;
}
function firewood(x: number, z: number, rand: Rand) {
  const g = new THREE.Group();
  for (let i = 0; i < 40; i++) { const stick = cyl(0.05, 0.05, 1 + rand() * 0.3, '#6b4c33', (rand() - 0.5) * 0.15, 0.08 + Math.floor(i / 10) * 0.11, -0.55 + (i % 10) * 0.12, 6); stick.rotation.z = Math.PI / 2; g.add(stick); }
  g.position.set(x, 0, z);
  return g;
}

/** Everything behind the far wall (and past both ends) for one town. */
export function backdrop(scene: THREE.Scene, town: Town, rand: Rand, lit: THREE.MeshStandardMaterial[]) {
  const jig = (by: number) => (rand() - 0.5) * 2 * by;
  const seed = Math.floor(rand() * 1000);
  const trees = (n: number, from: number, deep: number, high: number, fn: typeof tree = tree) => {
    for (let i = 0; i < n; i++) scene.add(fn(FAR - from - rand() * deep, -HZ - 6 + (i + rand()) * ((HZ * 2 + 12) / n), high + rand() * 2, seed + i));
  };
  const ends = (make: (x: number, z: number, i: number) => THREE.Object3D) => {
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) { const o = make((i - 1.6) * 7 + jig(0.6), side * (HZ + 6 + (i % 2) + rand()), i); o.rotation.y = side < 0 ? 0 : Math.PI; scene.add(o); }
  };

  if (town === 'accra') {
    // glass and concrete offices, the deep window grid of the older blocks, palms and parked minibuses
    scene.add(tower(FAR - 7, -13, 9, 12, Math.PI / 2, '#7fa9c2', rand), tower(FAR - 12, 2, 8, 15, Math.PI / 2, '#8ba2c4', rand), tower(FAR - 8, 17, 10, 9, Math.PI / 2, '#93b7ae', rand));
    const gridded = (x: number, z: number, wide: number, floors: number) => {
      const h = floors * 1.45;
      scene.add(box(3, h, wide, '#e9e7e1', x, h / 2, z), box(3.3, 0.3, wide + 0.3, '#b9896a', x, h + 0.15, z));
      for (let f = 0; f < floors; f++) {
        scene.add(box(0.35, 0.12, wide, '#f4f3ee', x + 1.65, f * 1.45 + 1.4, z));
        for (let dz = -wide / 2 + 0.6; dz < wide / 2; dz += 1.05) scene.add(box(0.06, 0.85, 0.7, '#2b3a46', x + 1.52, f * 1.45 + 0.75, z + dz, false), box(0.4, 1.45, 0.09, '#f4f3ee', x + 1.62, f * 1.45 + 0.72, z + dz + 0.52, false));
      }
    };
    gridded(FAR - 5, -2.5 + jig(1), 9, 4);
    gridded(FAR - 5.5, 10 + jig(1), 6.5, 3);
    // what sits on and hangs off Accra walls: black water tanks, air conditioners, balconies
    const tank = (x: number, y: number, z: number) => {
      for (const dx of [-0.45, 0.45]) for (const dz of [-0.45, 0.45]) scene.add(box(0.08, 0.7, 0.08, '#5a5f66', x + dx, y + 0.35, z + dz, false));
      scene.add(box(1.15, 0.08, 1.15, '#5a5f66', x, y + 0.72, z), cyl(0.55, 0.55, 1.1, '#17181a', x, y + 1.31, z, 14), cyl(0.2, 0.5, 0.2, '#17181a', x, y + 1.96, z, 14));
      for (const h of [1, 1.45]) scene.add(cyl(0.57, 0.57, 0.06, '#2c2e31', x, y + h, z, 14));
    };
    for (const [x, z, floors, wide] of [[FAR - 5, -2.5, 4, 9], [FAR - 5.5, 10, 3, 6.5]] as const) {
      const top = floors * 1.45 + 0.3;
      tank(x + 0.6, top, z - wide / 2 + 1); tank(x + 0.6, top, z + wide / 2 - 1.1);
      for (let f = 1; f < floors; f++) {
        for (let dz = -wide / 2 + 1.4; dz < wide / 2 - 0.6; dz += 2.1) if (rand() > 0.35) scene.add(box(0.3, 0.36, 0.6, '#cfd2d4', x + 1.82, f * 1.45 + 0.12, z + dz), box(0.02, 0.24, 0.34, '#4a4f55', x + 1.98, f * 1.45 + 0.12, z + dz - 0.08, false));
        if (f % 2 === 0) { // a balcony rail the length of the floor, washing on it
          scene.add(box(0.8, 0.1, wide, '#d9d6cd', x + 1.9, f * 1.45 + 0.04, z), box(0.05, 0.05, wide, '#7a3a22', x + 2.26, f * 1.45 + 0.62, z, false));
          for (let dz = -wide / 2; dz <= wide / 2; dz += 0.3) scene.add(box(0.03, 0.56, 0.03, '#7a3a22', x + 2.26, f * 1.45 + 0.34, z + dz, false));
          for (let i = 0; i < 4; i++) scene.add(box(0.04, 0.4, 0.45, pick(['#c9302c', '#e0b021', '#2b5fb0', '#1f7a42'], rand), x + 2.3, f * 1.45 + 0.42, z - wide / 2 + 0.8 + rand() * (wide - 1.6), false));
        }
      }
    }
    // depth: two more rows of the city behind, paler with distance, with their own tanks and masts
    for (const [back, tints, tall] of [[14, ['#d8cdbb', '#c9b39a', '#dcd9d0', '#b7c4c6'], 6.5], [23, ['#b9c2c8', '#c6c4bd', '#aebcc6'], 10]] as const) {
      for (let z = -HZ - 18; z < HZ + 18; z += 3.6 + rand() * 2.4) {
        const h = tall * (0.55 + rand() * 0.6), w = 2.4 + rand() * 1.8, x = FAR - back - rand() * 3;
        scene.add(box(2.6, h, w, pick([...tints], rand), x, h / 2, z, false), box(2.8, 0.18, w + 0.2, '#8f7466', x, h + 0.09, z, false));
        for (let y = 1.2; y < h - 0.5; y += 1.15) scene.add(box(0.05, 0.45, w - 0.5, '#66767f', x + 1.33, y, z, false));
        if (rand() > 0.55) tank(x + 0.3, h + 0.18, z);
        else if (rand() > 0.6) scene.add(box(0.06, 2.4, 0.06, '#8a8f95', x, h + 1.3, z, false), box(0.5, 0.05, 0.05, '#8a8f95', x, h + 2.2, z, false));
      }
    }
    ends((x, z, i) => house(x, z, 5, ['#e9e7e1', '#d8c8a0', '#c9a58a', '#b9d2ca'][i]!, 0, i));
    trees(6, 1.4, 1.4, 5.5, palm);
    scene.add(minibus(FAR - 1.7, -9 + jig(2), '#e8e8e4'), minibus(FAR - 1.7, 14 + jig(1), '#c8ccd0'));
    for (let z = -HZ; z <= HZ; z += 10) scene.add(cyl(0.07, 0.1, 6, '#5a5f66', FAR - 0.7, 3, z), box(1, 0.1, 0.2, '#5a5f66', FAR - 0.25, 6, z));
  } else if (town === 'kumasi') {
    // roofs stepping up the hill beyond, a twin-towered church on top, big boards and traders' umbrellas
    for (let row = 0; row < 6; row++) {
      const rise = row * row * 0.16 + row * 0.25;
      scene.add(box(3.4, rise + 0.1, HZ * 2 + 34, '#8a5f42', FAR - 5 - row * 3.3, rise / 2 - 0.05, 0, false));
      for (let z = -HZ - 14 + jig(1); z < HZ + 14; z += 2.6 + rand() * 1.4) scene.add(farHouse(FAR - 4.5 - row * 3.3 + jig(0.5), rise, z, rand));
    }
    const church = new THREE.Group();
    church.add(box(3, 2.6, 5, '#e6e0cc', 0, 1.3, 0));
    for (const dz of [-2.9, 2.9]) { church.add(box(1.4, 6, 1.4, '#e6e0cc', 0.3, 3, dz), box(1.5, 0.2, 1.5, '#7a3a22', 0.3, 6.1, dz)); const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.3, 4), mat('#7a3a22')); spire.position.set(0.3, 7.3, dz); spire.rotation.y = Math.PI / 4; church.add(spire); for (const y of [2, 3.6, 5]) church.add(box(0.06, 0.8, 0.4, '#3a2a22', 1.02, y, dz, false)); }
    church.scale.setScalar(0.8); church.position.set(FAR - 8.2, 0.8, -1.5 + jig(1.5)); scene.add(church);
    scene.add(billboard(FAR - 2.4, -11.5 + jig(1), 3.5, 'AKWAABA RICE', 'Long grain', '#c9302c', '#fff4c8', lit), billboard(FAR - 2.6, 8 + jig(1), 3.7, 'SUNRISE SOAP', 'Fresh all day', '#f2c21a', '#1f4c8c', lit));
    for (let i = 0; i < 9; i++) scene.add(parasol(FAR - 0.9 - rand() * 1.2, -HZ + 1 + i * 4.3 + jig(1), pick(['#c9302c', '#1f7a42', '#e0b021', '#2b5fb0', '#6f3b8a'], rand), '#e8e4da'));
    ends((x, z, i) => house(x, z, 5.2, ['#d79a5c', '#e6d29c', '#c9745e', '#d8cdb4'][i]!, 0, i));
    trees(3, 2, 3, 3.8);
  } else if (town === 'bibiani') {
    // a mining and cocoa town in forest: hills all round, the winding tower, beans drying on racks
    hill(scene, FAR - 30, -16, 18, 9.5, '#35501f', rand);
    hill(scene, FAR - 34, 12, 22, 12, '#2d4520', rand);
    hill(scene, FAR - 22, 34, 14, 6.5, '#3f5c26', rand);
    forestEdge(scene, rand);
    const winding = headframe(FAR - 3.2, -2.6, 0); winding.scale.setScalar(0.66); scene.add(winding);
    for (let i = 0; i < 5; i++) if (i !== 2) scene.add(house(FAR - 5 - jig(1), -HZ + 2 + i * 9.4 + jig(1), 5 + rand(), ['#e8dcc0', '#d9b98a', '#e8dcc0', '#c9d0c0', '#d9b98a'][i]!, Math.PI / 2, i));
    ends((x, z, i) => house(x, z, 5, ['#e8dcc0', '#d9b98a', '#c9d0c0', '#e8dcc0'][i]!, 0, i + 1));
    for (let i = 0; i < 4; i++) scene.add(cocoaRack(FAR - 1.3, -HZ + 4 + i * 10.5 + jig(1.5), rand));
    trees(9, 9, 7, 6.6);
    trees(5, 1.2, 1.2, 3.4);
    for (let i = 0; i < 6; i++) scene.add(palm(FAR - 8 - rand() * 8, -HZ + 1 + i * 8 + jig(2), 5 + rand() * 2, seed + 40 + i));
    power(scene, FAR - 0.7, -HZ, HZ);
  } else if (town === 'village') {
    // one-room-deep houses round bare sand, thatch, coconut palms, firewood and washing
    scene.add(longHouse(FAR - 3.2, -13 + jig(1), 9, '#4fb0a0', '#a5a29a'), longHouse(FAR - 4.4, 3 + jig(1), 8, '#d9a860', '#a5a29a'), longHouse(FAR - 3.4, 16.5 + jig(1), 7, '#e6d8b8', '#96705a'));
    scene.add(thatch(FAR - 3.6, -5 + jig(0.6)), thatch(FAR - 4, 10.6 + jig(0.6)), thatch(FAR - 10, -1));
    ends((x, z, i) => (i % 2 ? thatch(x, z) : longHouse(x, z, 4, ['#e6d8b8', '#d9a860', '#4fb0a0', '#c98a6a'][i]!, '#a5a29a')));
    trees(8, 6, 10, 6, palm);
    trees(9, 4.5, 2, 2.9, palm);
    trees(8, 9, 9, 4.6);
    scene.add(firewood(FAR - 0.9, -8 + jig(1), rand), firewood(FAR - 1, 13 + jig(1), rand), laundry(FAR - 1.2, -0.5 + jig(2), Math.PI / 2, 2.6));
    for (let i = 0; i < 7; i++) { const pot = ball3(0.28 + rand() * 0.14, '#9a5230', FAR - 0.6 - rand() * 0.6, 0.3, -HZ + 3 + i * 6.1 + jig(1.5), 12); pot.scale.y = 0.85; scene.add(pot); }
  } else {
    // the market: rows of stalls under sheet roofs, umbrellas, sacks and more roofs behind
    for (let i = 0; i < 14; i++) scene.add(stall(FAR - 1.3, -HZ - 3 + i * 2.95 + jig(0.2), i + seed, rand));
    for (let i = 0; i < 16; i++) scene.add(parasol(FAR - 3.4 - rand() * 4.5, -HZ - 4 + i * 2.7 + jig(1), pick(['#c9302c', '#1f7a42', '#e0b021', '#2b5fb0', '#6f3b8a', '#d4701c'], rand), pick(['#e8e4da', '#e0b021', '#2b5fb0'], rand), 0.7));
    for (let row = 0; row < 4; row++)
      for (let z = -HZ - 10 + jig(1); z < HZ + 10; z += 3.1 + rand()) {
        const roof = new THREE.Mesh(corrugated(2.8, 3), rust(pick(['#8c4a2f', '#a5a29a', '#96705a', '#7a3a22'], rand)));
        roof.position.set(FAR - 9 - row * 3 + jig(0.5), 2.3 + row * 0.55 + jig(0.25), z); roof.rotation.z = -0.18 + jig(0.08); scene.add(roof);
        const high = roof.position.y - 0.25; // the shaded goods under each roof
        scene.add(box(0.3, high, 2.7, pick(['#5c4632', '#6b4c2e', '#4a3a30'], rand), roof.position.x - 0.8, high / 2, z, false));
      }
    for (let i = 0; i < 5; i++) scene.add(house(FAR - 22 - jig(1), -HZ + i * 10 + jig(1), 6, ['#d8cdb4', '#c9a57a', '#b9d2ca', '#e6d29c', '#d8cdb4'][i]!, Math.PI / 2, i + 2));
    for (let i = 0; i < 6; i++) scene.add(sacks(FAR + 0.55, -HZ + 3 + i * 6.6 + jig(1.5), 3 + (i % 3), rand));
    ends((x, z, i) => stall(x, z, i + seed, rand));
    scene.add(kiosk(FAR - 4.5, 0, Math.PI / 2), motorbike(FAR - 3, -7, '#9c2724'));
  }
}
