import * as THREE from 'three';

// One shared mesh per colour. Coordinates in millimetres from the player's ankle,
// with the toe pointing along +Z. The underlying foot fills the ankle opening.
const boots = new Map<string, THREE.BufferGeometry>();
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });

function upper(colour: string) {
  const cached = boots.get(colour);
  if (cached) return cached;
  const main = new THREE.Color(colour), dark = new THREE.Color('#11192a'), light = new THREE.Color('#fff9dc');
  const accent = main.r + main.g + main.b > 1.25 ? dark : light;
  const panel = main.clone().lerp(dark, 0.42);
  const xyz: number[] = [], rgb: number[] = [], indices: number[] = [];
  type Point = [number, number, number];
  function strip(rows: Point[][], ink: THREE.Color, closed = false) {
    const start = xyz.length / 3, n = rows[0].length;
    rows.forEach((row, j) => row.forEach(([x, y, z], i) => {
      xyz.push(x / 1000, (y - 76) / 1000, (z - 18) / 1000);
      rgb.push(ink.r, ink.g, ink.b);
      if (!j || (!closed && i === n - 1)) return;
      const a = start + (j - 1) * n + i, b = a + 1 - (i === n - 1 ? n : 0);
      indices.push(a, a + n, b, b, a + n, b + n);
    }));
  }
  // Heel, arch, ball and tapered toe. Each station gives depth, half-width and height.
  const sections = [[-73, 0, 53], [-62, 39, 98], [-35, 54, 109], [23, 58, 118],
    [60, 57, 133], [85, 62, 121], [110, 65, 110], [135, 68, 98],
    [160, 70, 87], [185, 69, 79], [212, 60, 68], [234, 41, 54], [246, 0, 48]];
  const shell = sections.map(([z, w, h]): Point[] => [
    [-w * .91, 6, z], [-w, 24, z], [-w * .87, h * .68, z], [-w * .46, h - 6, z],
    [0, h, z], [w * .46, h - 6, z], [w * .87, h * .68, z], [w, 24, z], [w * .91, 6, z],
  ]);
  strip(shell.slice(0, 3), panel);
  strip(shell.slice(2, 9), main);
  strip(shell.slice(8), panel);
  strip(sections.map(([z, w]) => [[-w, 10, z], [w, 10, z], [w * .95, -12, z], [-w * .95, -12, z]]), dark, true);
  // Contrasting welt, swept inserts on both quarters and studs under the plate.
  for (const side of [-1, 1]) {
    strip(sections.map(([z, w]) => [[side * w, 10, z], [side * w, 16, z]]), accent);
    strip(sections.slice(2, 10).map(([z, w, h], i) => {
      const y = 28 + i * 2.5, rise = [0, 13, 28, 24, 17, 10, 5, 0][i];
      const edge = (v: number): Point => [side * (w + 1 - .13 * w * Math.max(0, v - 24) / (.68 * h - 24)), v, z];
      return [edge(y), edge(y + rise)];
    }), accent);
    for (const z of [-36, 12, 114, 158, 204]) {
      const x = side * (z < 50 ? 28 : 37);
      strip([-12, -23, -23].map((y, j) => Array.from({ length: 6 }, (_, i): Point => {
        const a = i * Math.PI / 3, r = [10, 7, 0][j];
        return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
      })), panel, true);
    }
  }
  const instep = sections.slice(4, 9);
  strip(instep.map(([z, , h]) => [[-24, h - 3, z], [0, h + 2, z], [24, h - 3, z]]), dark);
  for (const [z, , h] of instep) {
    strip([-4, 4].map(d => [[-31, h - 3 - d * .45, z + d], [0, h + 5 - d * .45, z + d], [31, h - 3 - d * .45, z + d]]), light);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  boots.set(colour, geometry);
  return geometry;
}

export function footballBoot(colour: string, side: number) {
  const mesh = new THREE.Mesh(upper(colour), material);
  mesh.position.x = side * 0.008;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = side > 0 ? 'BootL' : 'BootR';
  return mesh;
}
