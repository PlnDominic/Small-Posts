// Touch (virtual stick and three buttons) plus keyboard for laptops.
import { CHARGE_MS, LOFT_AT, type Controls } from '../game/sim';
import { v, len, norm, mul } from '../game/vec';

export function createInput(pad: HTMLElement, knob: HTMLElement, shootBtn: HTMLElement, passBtn: HTMLElement, throughBtn: HTMLElement) {
  let stick = v(), stickId: number | null = null, origin = v();
  let shootStart: number | null = null, shot: number | null = null, pass = false, through = false, loft = false, passStart = 0, throughStart = 0, power = 0, tackle = false, swap = false, owning = false;
  const keys = new Set<string>();
  // one reading of the hold, used by both the meter and the kick itself
  const held = (since: number) => Math.min(1, (performance.now() - since) / CHARGE_MS);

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
  const releaseShoot = () => { if (shootStart !== null) { shot = held(shootStart); shootStart = null; } };
  // passes go on release: a tap is a short one, a longer hold drives it, the top of the meter lofts it
  const pressPass = () => { if (owning) passStart = performance.now(); else swap = true; };
  const pressThrough = () => { if (owning) throughStart = performance.now(); else swap = true; };
  const releasePass = () => { if (passStart) { power = held(passStart); loft = power >= LOFT_AT; pass = true; passStart = 0; } };
  const releaseThrough = () => { if (throughStart) { power = held(throughStart); loft = power >= LOFT_AT; through = true; throughStart = 0; } };

  shootBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressShoot(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) shootBtn.addEventListener(type, releaseShoot);
  passBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressPass(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) passBtn.addEventListener(type, releasePass);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) throughBtn.addEventListener(type, releaseThrough);
  throughBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressThrough(); });

  addEventListener('keydown', (e) => {
    if (document.getElementById('menu')?.hidden === false) return; // the menus keep their keys
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'k') pressShoot();
    if (k === 'j' || k === 'x') pressPass();
    if (k === 'l' || k === 'c') pressThrough();
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ' || k === 'k') releaseShoot(); if (k === 'j' || k === 'x') releasePass(); if (k === 'l' || k === 'c') releaseThrough(); });
  addEventListener('blur', () => { keys.clear(); shootStart = null; passStart = throughStart = 0; stick = v(); stickId = null; moveKnob(0, 0); });

  const axis = (a: string[], b: string[]) => (b.some((k) => keys.has(k)) ? 1 : 0) - (a.some((k) => keys.has(k)) ? 1 : 0);
  return {
    /** The button being held and how hard the kick would be if let go now. */
    charging: (): { kind: 'shoot' | 'pass' | 'through'; power: number } | null =>
      shootStart !== null ? { kind: 'shoot', power: held(shootStart) } : passStart ? { kind: 'pass', power: held(passStart) } : throughStart ? { kind: 'through', power: held(throughStart) } : null,
    read(haveBall: boolean): Controls {
      if (owning && !haveBall) { shootStart = null; passStart = throughStart = 0; }
      owning = haveBall;
      const key = v(axis(['a', 'arrowleft'], ['d', 'arrowright']), axis(['w', 'arrowup'], ['s', 'arrowdown']));
      const move = len(key) ? norm(key) : stick;
      // push the stick all the way (or hold shift) to sprint
      const c: Controls = { move, shoot: shot, pass, through, loft, power, tackle, swap, sprint: keys.has('shift') || (!len(key) && len(move) > 0.97) };
      shot = null; pass = through = loft = tackle = swap = false; power = 0;
      return c;
    },
  };
}
