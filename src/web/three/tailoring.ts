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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mat = base.clone();
  mat.map = map; mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
  cache.set(key, mat);
  return mat;
}

export function tailor(mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, region: Uint8Array, look: Look) {
  if (!['Ivory', 'Cobalt', 'Pearl'].includes(look.team ?? '') || typeof document === 'undefined') return;
  const material = cloth(look, mesh.material);
  if (!material) return;
  mesh.material = material;
  const g = mesh.geometry, { position: p, color, kitTrim } = g.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const red = [look.skin, look.shirt, look.shorts, look.socks].map(value => new THREE.Color(value).r);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = region[i];
    const leg = r === 3 || (r === 0 && y < .85 && Math.abs(x) < .35);
    const row = r === 1 ? (1.6 - y) * 600 : r === 2 ? 410 + (1.03 - y) * 600 : leg ? 980 - Math.min(.61, y) * 400 : 697;
    uv.setXY(i, THREE.MathUtils.clamp(.5 + x * 600 / 512, .01, .99), 1 - row / 1024);
    kitTrim.setW(i, 0);
    if (r !== 1 && r !== 2 && !leg) continue;
    const shade = color.getX(i) / red[r];
    const fold = r === 1 && y < 1.3 ? .005 * Math.sin(y * 69 + x * 9 + Math.sin(x * 14)) * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 1) / .30, 0, 1)) : 0;
    const light = THREE.MathUtils.clamp(shade + fold * 12, .38, 1);
    color.setXYZ(i, light, light, light);
    if (fold) p.setZ(i, z + Math.sign(z - .03) * fold);
  }
  g.setAttribute('uv', uv);
}
