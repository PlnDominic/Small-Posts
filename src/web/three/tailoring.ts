import * as THREE from 'three';
import type { Look } from './people';

// Map cloth in the rest pose. All decorations deform with the original skin weights.
const cache = new Map<string, THREE.MeshStandardMaterial>();
function cloth(look: Look, base: THREE.MeshStandardMaterial) {
  const key = look.team + look.skin;
  const saved = cache.get(key);
  if (saved) return saved;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const blue = look.team === 'Cobalt', plain = look.team === 'Pearl';
  const trim = look.trim!, dark = '#171c28', pale = '#f9f9fa';
  c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 1024);
  c.fillStyle = look.shirt; c.fillRect(0, 0, 512, 385);
  c.fillStyle = look.shorts; c.fillRect(0, 400, 512, 280);
  c.fillStyle = look.skin; c.fillRect(0, 710, 512, 300);
  c.fillStyle = look.socks!; c.fillRect(0, 787, 512, 225);
  if (blue) {
    const grad = c.createLinearGradient(0, 94, 0, 360);
    grad.addColorStop(0, '#0e3068'); grad.addColorStop(.52, look.shirt); grad.addColorStop(1, '#3779ca');
    c.fillStyle = grad; c.fillRect(0, 0, 512, 385);
    c.fillStyle = pale; c.fillRect(0, 0, 512, 111);
    c.fillRect(0, 601, 512, 76); c.fillRect(0, 853, 512, 23);
  }
  const line = (points: number[][], color: string, width: number) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
  };
  // Ribbed collar, piping along the shoulders, sleeve cuffs and a captain's band.
  for (const side of [-1, 1]) {
    c.save(); c.translate(256, 0); c.scale(side, 1);
    line([[0, 65], [31, 51], [56, 26]], plain ? '#dedde1' : dark, 8);
    line([[0, 59], [29, 46], [56, 21]], pale, 2);
    if (!plain) {
      for (const d of [0, 7]) {
        line([[43, 33 + d], [104, 50 + d], [141, 61 + d], [190, 102 + d]], dark, 4);
        line([[104 + d, 421], [118 + d, 507], [136 + d, 648]], trim, 4);
      }
      line([[118, 177], [215, 99]], trim, 10);
      if (side > 0) line([[126, 142], [194, 87]], dark, 19);
    }
    c.restore();
  }
  for (const y of [347, 355, 617, 625, 790, 795]) {
    line([[0, y], [512, y]], '#12162633', 1.5);
    line([[0, y + 2], [512, y + 2]], '#ffffff77', 1);
  }
  if (!plain) for (const y of [797, 810]) {
    c.fillStyle = trim; c.fillRect(0, y, 512, 6);
  }
  return finish(canvas, base, key);
}

function finish(canvas: HTMLCanvasElement, base: THREE.MeshStandardMaterial, key: string) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mat = base.clone();
  mat.map = map; mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
  cache.set(key, mat);
  return mat;
}

// A single shirt map per team, shared across the squad. The rest of the body
// samples white and retains the player's original vertex colours.
function jersey(look: Look, base: THREE.MeshStandardMaterial) {
  const key = look.team!;
  const saved = cache.get(key);
  if (saved) return saved;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const slate = key === 'Slate', surge = key === 'Surge', lagoon = key === 'Lagoon';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 512, 512);
  const dye = c.createLinearGradient(0, 0, 0, 370);
  dye.addColorStop(0, look.shirt);
  if (surge) {
    dye.addColorStop(.35, look.shirt);
    dye.addColorStop(.53, '#093eb1');
    dye.addColorStop(.78, look.trim!);
  } else if (slate) {
    dye.addColorStop(.34, look.shirt);
    dye.addColorStop(.53, '#343d57');
    dye.addColorStop(.72, '#939eb7');
    dye.addColorStop(.91, look.trim!);
  } else if (!lagoon) {
    dye.addColorStop(.24, look.shirt);
    dye.addColorStop(.42, '#074932');
    dye.addColorStop(.64, look.trim!);
    dye.addColorStop(.77, '#54dac1');
    dye.addColorStop(.98, '#f4f5f6');
  }
  c.fillStyle = dye;
  c.fillRect(0, 0, 512, 420);
  if (surge) {
    for (let y = 164; y < 400; y += 4) {
      c.beginPath();
      c.moveTo(140, y - 24); c.lineTo(256, y); c.lineTo(372, y - 24);
      c.strokeStyle = 'rgba(119,174,255,.15)'; c.stroke();
    }
    for (const side of [-1, 1]) {
      c.save(); c.translate(256, 0); c.scale(side, 1);
      c.beginPath(); c.moveTo(115, 123); c.quadraticCurveTo(81, 240, 89, 390);
      c.lineTo(220, 390); c.lineTo(220, 123); c.closePath();
      c.fillStyle = '#2388ff'; c.fill();
      c.restore();
    }
  }
  if (slate) {
    // Translucent diagonal streaks taper toward the shoulder.
    for (const [x, y, width] of [[132, 306, 18], [160, 318, 26], [186, 328, 31], [236, 355, 20], [266, 356, 13]]) {
      const ink = c.createLinearGradient(x, y, x + 125, y - 166);
      ink.addColorStop(0, '#15203c00'); ink.addColorStop(.46, '#11193385'); ink.addColorStop(1, '#19233c00');
      c.fillStyle = ink; c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + 28, y - 74, x + 126, y - 171);
      c.quadraticCurveTo(x + 32 + width, y - 76, x, y); c.fill();
    }
    for (const sign of [-1, 1]) {
      c.save(); c.translate(256, 0); c.scale(sign, 1); c.rotate(.31);
      c.fillStyle = '#f1f4ff';
      for (const x of [82, 90, 98]) c.fillRect(x, 28, x === 98 ? 22 : 5, 4);
      c.restore();
    }
  }
  // Separate collar and cuff strips. Distances are measured along the
  // undeformed shirt so the binding follows the arm through every pose.
  const binding = lagoon ? look.trim! : surge ? '#093baf' : '#111214';
  c.fillStyle = binding; c.fillRect(0, 0, 512, 15);
  for (const x of [0, 382]) {
    c.fillStyle = slate ? '#16181e' : look.shirt; c.fillRect(x, 0, 130, 420);
    if (slate) continue;
    c.fillStyle = surge ? '#101319' : binding;
    c.fillRect(x === 0 ? 0 : 472, 0, 40, 420);
    c.fillStyle = '#ffffff29'; c.fillRect(x === 0 ? 41 : 470, 0, 1, 420);
  }
  for (const y of [15, 349, 354]) {
    c.fillStyle = '#00000024'; c.fillRect(0, y, 512, 1);
    c.fillStyle = '#ffffff36'; c.fillRect(0, y + 1, 512, 1);
  }
  return finish(canvas, base, key);
}

// Every player using the same rest mesh shares the same shirt coordinates.
export const collarHeight = (z: number) => 1.563 - (z > .03 ? 3.4 : 1.15) * (z - .03) ** 2;
const shirtMaps = new WeakMap<Uint8Array, THREE.BufferAttribute>();
function shirtMap(p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, region: Uint8Array) {
  const saved = shirtMaps.get(region);
  if (saved) return saved;
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  // The mesh duplicates vertices where skin meets the shirt.
  const edge: THREE.Vector3[] = [];
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].join(',');
  const skin = new Set<string>();
  region.forEach((r, i) => { if (!r && p.getY(i) > 1.2) skin.add(key(i)); });
  region.forEach((r, i) => {
    if (r === 1 && skin.has(key(i))) edge.push(new THREE.Vector3().fromBufferAttribute(p, i));
  });
  const point = new THREE.Vector3();
  region.forEach((r, i) => {
    if (r !== 1) { uv.setXY(i, .5, .08); return; }
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    point.set(x, y, z);
    let d = .1;
    if (y > 1.2) for (const v of edge) d = Math.min(d, point.distanceTo(v));
    const sleeve = Math.abs(x) > .205;
    const u = sleeve ? Math.sign(x) * (232 - 800 * d) : x * 600;
    const neckDrop = collarHeight(z) - y;
    const v = !sleeve && y > 1.46 && Math.abs(x) < .115
      ? Math.min((1.6 - y) * 600, 3 + Math.max(0, neckDrop) * 850 + Math.max(0, Math.abs(x) - .095) * 670)
      : (1.6 - y) * 600;
    uv.setXY(i, .5 + u / 512, 1 - v / 512);
  });
  shirtMaps.set(region, uv);
  return uv;
}

const designs = ['Lagoon', 'Surge', 'Jade', 'Slate'];
export const fittedKit = (name: string) => designs.includes(name) || ['Ivory', 'Cobalt', 'Pearl'].includes(name);

// Project along the forearm in the rest pose. The sleeve uses the same skin
// weights as the arm, so flexing the elbow cannot pull the wrist seam apart.
function longSleeves(g: THREE.BufferGeometry, region: Uint8Array, skin: string) {
  const { position, normal, color, kitTrim } = g.attributes;
  const surface = g.attributes.bodyKind.clone();
  const sleeve = new THREE.Color('#16181e'), red = new THREE.Color(skin).r;
  const point = new THREE.Vector3(), n = new THREE.Vector3();
  const elbow = new THREE.Vector3(.3686, 1.255, .0198);
  const axis = new THREE.Vector3(.5144, 1.1135, .2321).sub(elbow).normalize();
  region.forEach((r, i) => {
    if (r !== 0 || Math.abs(position.getX(i)) < .2 || position.getY(i) < .88) return;
    point.fromBufferAttribute(position, i);
    point.x = Math.abs(point.x);
    const t = point.sub(elbow).dot(axis);

    const wrinkle = Math.sin(t * 146 + point.z * 23) * Math.exp(-Math.abs(t) * 10);
    const shade = color.getX(i) / red * (1 + wrinkle * .3);
    kitTrim.setXYZW(i, sleeve.r * shade, sleeve.g * shade, sleeve.b * shade, 8);
    if (t > .275) return;
    surface.setXY(i, .86, 0);
    // The split at the upper arm ends 26 mm before the elbow plane.
    // Ease out from that join and back to zero at the wrist.
    const lift = (.007 + .0025 * wrinkle) * THREE.MathUtils.smoothstep(t, -.02, .05)
      * (1 - THREE.MathUtils.smoothstep(t, .25, .275));
    n.fromBufferAttribute(normal, i).multiplyScalar(lift);
    position.setXYZ(i, position.getX(i) + n.x, position.getY(i) + n.y, position.getZ(i) + n.z);
  });
  g.setAttribute('bodyKind', surface);
}

export function tailor(mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, region: Uint8Array, look: Look) {
  if (typeof document === 'undefined') return;
  const custom = designs.includes(look.team ?? '');
  if (!fittedKit(look.team ?? '')) return;
  const material = custom ? jersey(look, mesh.material) : cloth(look, mesh.material);
  if (!material) return;
  mesh.material = material;
  const g = mesh.geometry, { position: p, color, kitTrim } = g.attributes;
  const uv = custom ? shirtMap(p, region) : new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const red = [look.skin, look.shirt, look.shorts, look.socks].map(value => new THREE.Color(value).r);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = region[i];
    if (custom) {
      kitTrim.setW(i, 0);
      if (r !== 1) continue;
    } else {
      const leg = r === 3 || (r === 0 && y < .85 && Math.abs(x) < .35);
      const row = r === 1 ? (1.6 - y) * 600 : r === 2 ? 410 + (1.03 - y) * 600 : leg ? 980 - Math.min(.61, y) * 400 : 697;
      uv.setXY(i, THREE.MathUtils.clamp(.5 + x * 600 / 512, .01, .99), 1 - row / 1024);
      kitTrim.setW(i, 0);
      if (r !== 1 && r !== 2 && !leg) continue;
    }
    const shade = color.getX(i) / red[r];
    const fold = r === 1 && y < 1.3 ? .005 * Math.sin(y * 69 + x * 9 + Math.sin(x * 14)) * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 1.025) / .275, 0, 1)) : 0;
    const light = THREE.MathUtils.clamp(shade + fold * 12, .38, 1);
    color.setXYZ(i, light, light, light);
    if (fold) p.setZ(i, z + Math.sign(z - .03) * fold);
  }
  if (look.team === 'Slate') longSleeves(g, region, look.skin);
  g.setAttribute('uv', uv);
}
