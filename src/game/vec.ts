export interface Vec { x: number; y: number }
export const v = (x = 0, y = 0): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => v(a.x + b.x, a.y + b.y);
export const sub = (a: Vec, b: Vec): Vec => v(a.x - b.x, a.y - b.y);
export const mul = (a: Vec, s: number): Vec => v(a.x * s, a.y * s);
export const len = (a: Vec) => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: Vec): Vec => { const l = len(a); return l > 1e-6 ? v(a.x / l, a.y / l) : v(); };
export const rotate = (a: Vec, r: number): Vec => v(a.x * Math.cos(r) - a.y * Math.sin(r), a.x * Math.sin(r) + a.y * Math.cos(r));
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
