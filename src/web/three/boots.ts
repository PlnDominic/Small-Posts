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
  const upper = blue || red ? '#f8f8fa' : colour;
  const trim = blue ? '#12389a' : '#23232e';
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
  if (blue) {
    for (const x of [0, 25, 50]) {
      shape('#113c96', [[x, 69], [x + 15, 67], [x + 60, 19], [x + 42, 21]]);
      shape('#517bd5', [[x, 69], [x + 42, 21]], .9);
    }
    for (let j = 0; j < 5; j++) shape('#859bc588', [[10, j * 3], [126, 26 + j * 4], [200, 78]], .7);
  } else {
    const ink = red ? '#e11c31' : '#f3f2e9';
    shape(ink, [[-54, 78], [-33, 82], [-22, 59], [-34, 3], [-43, 2], [-43, 51]]);
    shape(ink, [[-21, 84], [-7, 85], [21, 50], [85, 73], [89, 69], [12, 12], [0, 22]]);
    shape(ink, [[40, 4], [44, 13], [96, 67], [124, 66], [147, 55], [140, 39]]);
    for (let j = 0; j < 6; j++) {
      for (const line of [[[46, 9], [93 + j * 8, 62 - j * 2]], [[16, 20 + j * 4], [77, 68]],
        [[-40 + j * 2, 66], [-37, 7]]]) {
        shape('#2a091c60', line, 1.8);
        shape('#ffffff60', line.map(([x, y]) => [x, y + .7]), .75);
      }
    }
  }
  // Mirrored halves of the angular tongue emblem.
  if (blue) {
    for (const x of [64, 68, 72]) shape('#fff', [[x, 100], [x + 2, 100], [x + 3, 94 + (x - 64) * .45], [x + 1, 94 + (x - 64) * .45]]);
  } else shape('#fff', [[65, 100], [75, 100], [67, 94], [78, 89], [62, 91], [61, 94], [69, 98]]);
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
  [-30, 43, 116, 0, 21], [-9, 46, 100, 0, 32], [15, 46, 95, 1, 35],
  [36, 45, 100, 4, 31], [53, 44, 114, 6, 21], [63, 44, 122, 7, 0],
  [80, 45, 108, 6, 0], [102, 49, 88, 3, 0], [126, 54, 70, 1, 0],
  [157, 56, 53, 0, 0], [193, 50, 43, 3, 0],
  [215, 36, 36, 9, 0], [226, 19, 29, 15, 0], [230, 0, 24, 19, 0],
];

function makeGeometry() {
  const xyz: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = [];
  function strip(rows: Point[][], ink: string, reverse = false, levels?: number[]) {
    const start = xyz.length / 3, n = rows[0].length, colour = new THREE.Color(ink);
    rows.forEach((row, j) => row.forEach(([x, y, z], i) => {
      xyz.push(x / 1000, (y - 76.1) / 1000, (z - 18.3) / 1000);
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
    ]), '#e7e8ee', side < 0);
    for (const [z, width, lift] of [[-29, 24, 0], [10, 26, 1], [116, 32, 2], [154, 35, 0], [191, 30, 3]]) {
      const x = side * width;
      const ring = (r: number, y: number): Point[] => [[x - r, y, z - 9], [x + r, y, z - 6],
        [x + r, y, z + 7], [x - r, y, z + 10], [x - r, y, z - 9]];
      const base = ring(5, lift - 19);
      strip([ring(9, lift - 7), base], '#c7d0dc');
      strip([[base[0], base[1]], [base[3], base[2]]], '#93acb7');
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
export function footballBoot(colour: string, side: number) {
  let material = materials.get(colour);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ map: fabric(colour), vertexColors: true, roughness: .62, side: THREE.DoubleSide });
    materials.set(colour, material);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.x = side * .008;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = side > 0 ? 'BootL' : 'BootR';
  return mesh;
}
