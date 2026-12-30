import * as THREE from 'three';

export const RED_KNIT = '#dc2135', BLUE_KNIT = '#1849bf';
const materials = new Map<string, THREE.MeshStandardMaterial>();

// Both sides use the same half-pattern. Horizontal coordinates run heel to toe
// in mm, vertical coordinates run from the plate (0) to the instep (100).
function fabric(colour: string) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 320;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const blue = colour === BLUE_KNIT, red = colour === RED_KNIT;
  const scarlet = colour === '#f33234', lime = colour === '#ebff30', orange = colour === '#ff9912';
  const ice = colour === '#b7eafa', speed = scarlet || lime || orange || ice || colour === '#ff316b';
  const upper = blue || red || scarlet ? '#f8f8fa' : colour; // white knit on the red and blue pairs
  const trim = speed ? colour : blue ? '#12389a' : '#23232e';
  c.fillStyle = upper; c.fillRect(0, 0, 768, 320);
  c.setTransform(2.4, 0, 0, -2.8, 168, 300);
  const shape = (ink: string, points: number[][], width = 0) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (width) { c.lineWidth = width; c.strokeStyle = ink; c.stroke(); }
    else { c.closePath(); c.fillStyle = ink; c.fill(); }
  };
  // Laceless stretch insert and the rolled edge of the opening.
  shape(trim, [[-70, 73], [-50, 76], [-22, 85], [12, 87], [37, 79], [62, 67],
    [93, 73], [124, 77], ...(blue ? [[204, 83], [240, 77]] : [[153, 88], [159, 102]]),
    [240, 110], [-70, 110]]);
  for (let j = 0; j < 56; j++) {
    for (let i = 0; i < 135; i++) {
      const x = -64 + i * 2.25 + j % 2, y = j * 1.9 + Math.sin(x * .053) * .7;
      shape('#0c0d214a', [[x, y], [x + .7, y + .95], [x + 1.4, y]], .52);
      shape('#ffffff33', [[x, y + .5], [x + .65, y + 1.5]], .48);
    }
  }
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 14; j++) {
      const x = 142 + 10 * i + j * 1.6, y = 12 + j * 4.8;
      shape('#14183655', [[x, y], [x + 6, y + .8]], 1.3);
    }
  }
  // No maker's marks or stripes: plain knit, with a colour fade on the lime pair.
  if (lime) {
    const fade = c.createLinearGradient(0, 0, 204, 42);
    fade.addColorStop(0, '#efff0a'); fade.addColorStop(.86, '#fff');
    c.fillStyle = fade; c.fillRect(-65, -2, 300, 106);
  } else if (orange) {
    shape('#c9d2d6', [[-62, 55], [-22, 14], [27, 0], [-62, 0]]);
  } else if (red || scarlet || blue) {
    shape(red || scarlet ? '#e11c31' : '#113c96', [[-62, 30], [-30, 14], [-22, 0], [-62, 0]]);
  }
  c.resetTransform();
  c.fillStyle = '#fff'; c.fillRect(735, 0, 33, 320);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

type Point = [number, number, number];
// Each cross section specifies depth, half-width, crown height, sole rise
// and half the width of the ankle opening. The two sides meet over the toes.
const profile = [
  [-62, 0, 78, 5, 0], [-56, 23, 106, 2, 0], [-44, 36, 124, 1, 0],
  [-30, 43, 116, 0, 12], [-9, 46, 100, 0, 22], [15, 46, 95, 1, 25],
  [36, 45, 100, 4, 20], [53, 44, 114, 6, 10], [63, 44, 122, 7, 0],
  [80, 45, 108, 6, 0], [102, 49, 88, 3, 0], [126, 54, 70, 1, 0],
  [157, 56, 53, 0, 0], [193, 50, 43, 3, 0],
  [215, 36, 36, 9, 0], [226, 19, 29, 15, 0], [230, 0, 24, 19, 0],
];

function makeGeometry(colour = '') {
  const lace = colour === '#b7eafa' ? '#e6ffff' : colour === '#ff9912' ? '#ffc33c' : colour === '#f33234' ? '#dd1527' : '';
  const plate = colour === '#ff316b' ? '#fa2858' : colour === '#ff9912' ? '#b7c5cd' : '#e7e8ee';
  const xyz: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  function strip(rows: Point[][], ink: string, reverse = false, levels?: number[]) {
    const start = xyz.length / 3, n = rows[0].length, colour = new THREE.Color(ink);
    rows.forEach((row, j) => row.forEach(([x, y, z], i) => {
      // Keep the plate and studs at ground level. Shorten the heel more
      // than the toe so the collar wraps the ankle at the foot pivot.
      const depth = z - 18.3;
      const heel = 9 * THREE.MathUtils.smoothstep(y, 60, 116) * (1 - THREE.MathUtils.smoothstep(z, -40, 4));
      xyz.push(x * .85 / 1000, (Math.min(y, 0) + Math.max(y, 0) * .82 - 76.1) / 1000,
        (depth * (depth < 0 ? .65 : .93) + heel) / 1000);
      rgb.push(colour.r, colour.g, colour.b);
      if (levels) uv.push((z + 70) / 320, (20 + levels[i] * 2.8) / 320);
      else uv.push(.98, .5);
      if (!j || i === n - 1) return;
      const a = start + (j - 1) * n + i, b = a + 1;
      if (reverse) indices.push(a, b, a + n, b, b + n, a + n);
      else indices.push(a, a + n, b, b, a + n, b + n);
    }));
  }
  for (const side of [-1, 1]) {
    strip(profile.map(([z, w, h, y, gap]) => {
      const top = h - y;
      return [[side * w * .95, y, z], [side * w, y + top * .23, z],
        [side * w * .97, y + top * .5, z], [side * (w * .83 + gap * .17), y + top * .77, z],
        [side * (w * .49 + gap * .51), y + top * .944, z], [side * gap, h, z]];
    }), '#ffffff', side > 0, [0, 22, 44, 65, 84, 100]);
    strip(profile.slice(2, 9).map(([z, , h, , gap]) => [
      [side * gap, h, z], [side * gap * .92, h - 5, z], [side * gap * .85, 28, z], [0, 23, z],
    ]), '#181825', side > 0);
    // Thin curved plate with a recessed waist and a raised toe.
    strip(profile.map(([z, w, , y]) => [
      [side * w * .95, y, z], [side * w * .96, y - 4, z], [side * w * .87, y - 9, z], [0, y - 9, z],
    ]), plate, side < 0);
    for (const [z, width, lift] of [[-29, 24, 0], [10, 26, 1], [116, 32, 2], [154, 35, 0], [191, 30, 3]]) {
      const x = side * width;
      const ring = (r: number, y: number): Point[] => [[x - r, y, z - 9], [x + r, y, z - 6],
        [x + r, y, z + 7], [x - r, y, z + 10], [x - r, y, z - 9]];
      const base = ring(5, lift - 19);
      strip([ring(9, lift - 7), base], '#c7d0dc');
      strip([[base[0], base[1]], [base[3], base[2]]], '#93acb7');
    }
  }
  if (lace) {
    // Follow the curved tongue between successive pairs of eyelets.
    for (let i = 0; i < 6; i++) {
      const z = 74 + i * 13;
      strip([-2, 2].map(d => [-1, -.5, 0, .5, 1].map(t => {
        const depth = z + d + t * (i % 2 ? 5 : -5);
        const j = profile.findIndex(row => row[0] >= depth), a = profile[j - 1], b = profile[j];
        const height = THREE.MathUtils.lerp(a[2], b[2], (depth - a[0]) / (b[0] - a[0]));
        return [t * 25, height + 3 - Math.abs(t) * height * .075, depth];
      })), lace);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  // The pattern is mirrored along the centre seam. Smooth its duplicated vertices
  // without joining UVs or rounding the edge of the sole.
  const normal = g.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) {
    if (xyz[3 * i] !== 0) continue;
    const y = normal.getY(i), z = normal.getZ(i), length = Math.hypot(y, z);
    if (length > .0001) normal.setXYZ(i, 0, y / length, z / length);
  }
  return g;
}

const geometry = makeGeometry();
const variants = new Map(['#ff316b', '#b7eafa', '#ff9912', '#f33234'].map(c => [c, makeGeometry(c)]));
export function footballBoot(colour: string, side: number) {
  let material = materials.get(colour);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ map: fabric(colour), vertexColors: true, roughness: .62, side: THREE.DoubleSide });
    materials.set(colour, material);
  }
  const mesh = new THREE.Mesh(variants.get(colour) ?? geometry, material);
  mesh.position.x = side * .008;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = side > 0 ? 'BootL' : 'BootR';
  return mesh;
}
