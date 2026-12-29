// Touch (virtual stick and three buttons) plus keyboard for laptops.
import type { Controls } from '../game/sim';
import { v, len, norm, mul } from '../game/vec';

export function createInput(pad: HTMLElement, knob: HTMLElement, shootBtn: HTMLElement, passBtn: HTMLElement, throughBtn: HTMLElement) {
  let stick = v(), stickId: number | null = null, origin = v();
  let shootStart: number | null = null, shot: number | null = null, pass = false, through = false, tackle = false, swap = false, owning = false;
  const keys = new Set<string>();

  const moveKnob = (dx: number, dy: number) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  pad.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId; origin = v(e.clientX, e.clientY);
    try { pad.setPointerCapture(e.pointerId); } catch { /* fine without capture */ }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let d = v(e.clientX - origin.x, e.clientY - origin.y);
    if (len(d) > 48) d = mul(norm(d), 48);
    stick = len(d) < 6 ? v() : mul(d, 1 / 48);
    moveKnob(d.x, d.y);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(type, (e) => { if ((e as PointerEvent).pointerId === stickId) { stickId = null; stick = v(); moveKnob(0, 0); } });

  const pressShoot = () => { if (owning) shootStart = performance.now(); else tackle = true; };
  const releaseShoot = () => { if (shootStart !== null) { shot = Math.min(1, (performance.now() - shootStart) / 600); shootStart = null; } };
  const pressPass = () => { if (owning) pass = true; else swap = true; };
  const pressThrough = () => { if (owning) through = true; else swap = true; };

  shootBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressShoot(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) shootBtn.addEventListener(type, releaseShoot);
  passBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressPass(); });
  throughBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressThrough(); });

  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'k') pressShoot();
    if (k === 'j' || k === 'x') pressPass();
    if (k === 'l' || k === 'c') pressThrough();
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ' || k === 'k') releaseShoot(); });
  addEventListener('blur', () => { keys.clear(); shootStart = null; stick = v(); stickId = null; moveKnob(0, 0); });

  const axis = (a: string[], b: string[]) => (b.some((k) => keys.has(k)) ? 1 : 0) - (a.some((k) => keys.has(k)) ? 1 : 0);
  return {
    charge: () => (shootStart === null ? 0 : Math.min(1, (performance.now() - shootStart) / 600)),
    read(haveBall: boolean): Controls {
      if (owning && !haveBall) shootStart = null;
      owning = haveBall;
      const key = v(axis(['a', 'arrowleft'], ['d', 'arrowright']), axis(['w', 'arrowup'], ['s', 'arrowdown']));
      const move = len(key) ? norm(key) : stick;
      // push the stick all the way (or hold shift) to sprint
      const c: Controls = { move, shoot: shot, pass, through, tackle, swap, sprint: keys.has('shift') || (!len(key) && len(move) > 0.97) };
      shot = null; pass = through = tackle = swap = false;
      return c;
    },
  };
}
