// Subdivision: split each picked triangle into four and bow the new points out along the
// normals (Phong tessellation), so silhouettes turn round instead of faceted.

export interface Mesh { position: number[]; normal: number[]; bone: number[]; weight: number[]; region: number[]; ao: number[]; index: number[] }

export function subdivide(m: Mesh, pick: (a: number, b: number, c: number) => boolean, bulge = 0.6): Mesh {
  const out: Mesh = { position: [...m.position], normal: [...m.normal], bone: [...m.bone], weight: [...m.weight], region: [...m.region], ao: [...m.ao], index: [] };
  const at = (v: number) => m.position.slice(v * 3, v * 3 + 3);
  const where = (v: number) => at(v).map((x) => x.toFixed(4)).join();
  const edge = (a: number, b: number) => { const p = where(a), q = where(b); return p < q ? p + '|' + q : q + '|' + p; };
  const picked: boolean[] = [];
  const flat = new Set<string>(); // edges shared with an unpicked triangle must stay straight, or they gap
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = m.index.slice(i, i + 3);
    picked.push(pick(a, b, c));
    if (!picked[i / 3]) for (const k of [edge(a, b), edge(b, c), edge(c, a)]) flat.add(k);
  }
  const made = new Map<string, number>();
  const middle = (a: number, b: number) => {
    const key = a < b ? a + ',' + b : b + ',' + a;
    let v = made.get(key);
    if (v !== undefined) return v;
    const p = at(a), q = at(b), mid = p.map((x, k) => (x + q[k]) / 2);
    if (!flat.has(edge(a, b))) {
      // average of the midpoint projected onto the two end tangent planes
      const onto = (end: number[], v2: number) => { const n = m.normal.slice(v2 * 3, v2 * 3 + 3), d = n.reduce((s, x, k) => s + x * (mid[k] - end[k]), 0); return mid.map((x, k) => x - d * n[k]); };
      const pa = onto(p, a), pb = onto(q, b);
      mid.forEach((x, k) => (mid[k] = x + bulge * ((pa[k] + pb[k]) / 2 - x)));
    }
    v = out.region.length;
    out.position.push(...mid);
    const n = [0, 1, 2].map((k) => m.normal[a * 3 + k] + m.normal[b * 3 + k]), len = Math.hypot(...n) || 1;
    out.normal.push(...n.map((x) => x / len));
    const share = new Map<number, number>();
    for (const end of [a, b]) for (let k = 0; k < 4; k++) share.set(m.bone[end * 4 + k], (share.get(m.bone[end * 4 + k]) ?? 0) + m.weight[end * 4 + k] / 2);
    const top = [...share].sort((x, y) => y[1] - x[1]).slice(0, 4), total = top.reduce((s, x) => s + x[1], 0) || 1;
    for (let k = 0; k < 4; k++) { out.bone.push(top[k]?.[0] ?? 0); out.weight.push(top[k] ? top[k][1] / total : 0); }
    out.region.push(m.region[a]);
    out.ao.push((m.ao[a] + m.ao[b]) / 2);
    made.set(key, v);
    return v;
  };
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = m.index.slice(i, i + 3);
    if (!picked[i / 3]) { out.index.push(a, b, c); continue; }
    const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
    out.index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return out;
}
