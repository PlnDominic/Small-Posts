// Touch (virtual stick and three buttons) plus keyboard for laptops.
import { CHARGE_MS, LOFT_AT, type Controls } from '../game/sim';
import { v, len, norm, mul } from '../game/vec';

export interface Keys { up: string[]; down: string[]; left: string[]; right: string[]; shoot: string[]; pass: string[]; through: string[]; chip: string; skill: string; sprint: string }
/** One player has the whole keyboard; two share it, left side and right side. */
export const KEYS: Record<'one' | 'left' | 'right', Keys> = {
  one: { up: ['w', 'arrowup'], down: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'], shoot: [' ', 'k'], pass: ['j', 'x'], through: ['l', 'c'], chip: 'u', skill: 'i', sprint: 'shift' },
  left: { up: ['w'], down: ['s'], left: ['a'], right: ['d'], shoot: [' ', 'f'], pass: ['g'], through: ['h'], chip: 'r', skill: 't', sprint: 'shift' },
  right: { up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'], shoot: ['k'], pass: ['l'], through: [';'], chip: 'o', skill: 'p', sprint: 'enter' },
};

export function createInput(pad: HTMLElement, knob: HTMLElement, shootBtn: HTMLElement, passBtn: HTMLElement, throughBtn: HTMLElement, mine: () => Keys = () => KEYS.one) {
  let stick = v(), stickId: number | null = null, origin = v();
  let shootStart: number | null = null, shot: number | null = null, pass = false, through = false, loft = false, passStart = 0, throughStart = 0, power = 0, tackle = false, swap = false, owning = false;
  let pressing = false;
  let chip = false, chipped = false, skill = false, shootY = 0, passY = 0, slid = false;
  const UP = 28; // pixels of slide that turn Shoot into a chip and Pass into a skill move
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
  const releaseShoot = () => { if (shootStart !== null) { shot = held(shootStart); chip = chipped; shootStart = null; } chipped = false; };
  // passes go on release: a tap is a short one, a longer hold drives it, the top of the meter lofts it
  const pressPass = () => { if (owning) passStart = performance.now(); else swap = true; };
  const pressThrough = () => { if (owning) throughStart = performance.now(); else pressing = true; };
  const releasePass = () => { if (passStart) { if (slid) skill = true; else { power = held(passStart); loft = power >= LOFT_AT; pass = true; } passStart = 0; } slid = false; };
  const releaseThrough = () => { pressing = false; if (throughStart) { power = held(throughStart); loft = power >= LOFT_AT; through = true; throughStart = 0; } };

  // a finger keeps its button while it slides off the top of it
  const keep = (el: HTMLElement, e: PointerEvent) => { try { el.setPointerCapture(e.pointerId); } catch { /* fine without */ } };
  shootBtn.addEventListener('pointermove', (e) => { if (shootStart !== null && shootY - e.clientY > UP) chipped = true; });
  passBtn.addEventListener('pointermove', (e) => { if (passStart && passY - e.clientY > UP) slid = true; });
  shootBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); shootY = e.clientY; chipped = false; keep(shootBtn, e); pressShoot(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) shootBtn.addEventListener(type, releaseShoot);
  passBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); passY = e.clientY; slid = false; keep(passBtn, e); pressPass(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) passBtn.addEventListener(type, releasePass);
  throughBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    keep(throughBtn, e);
    pressThrough();
  });
  throughBtn.addEventListener('pointerup', releaseThrough);
  for (const type of ['pointercancel', 'lostpointercapture']) {
    throughBtn.addEventListener(type, () => { pressing = false; throughStart = 0; });
  }

  addEventListener('keydown', (e) => {
    if (document.getElementById('menu')?.hidden === false) return; // the menus keep their keys
    const k = e.key.toLowerCase(), m = mine();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (m.shoot.includes(k)) pressShoot();
    if (m.pass.includes(k)) pressPass();
    if (m.through.includes(k)) pressThrough();
    if (k === m.chip) { pressShoot(); chipped = true; }
    if (k === m.skill) skill = true;
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(), m = mine(); keys.delete(k); if (m.shoot.includes(k) || k === m.chip) releaseShoot(); if (m.pass.includes(k)) releasePass(); if (m.through.includes(k)) releaseThrough(); });
  addEventListener('blur', () => { keys.clear(); pressing = false; chipped = slid = false; shootStart = null; passStart = throughStart = 0; stick = v(); stickId = null; moveKnob(0, 0); });

  const axis = (a: string[], b: string[]) => (b.some((k) => keys.has(k)) ? 1 : 0) - (a.some((k) => keys.has(k)) ? 1 : 0);
  return {
    /** The button being held and how hard the kick would be if let go now. */
    charging: (): { kind: 'shoot' | 'pass' | 'through'; power: number; move?: 'Chip' | 'Skill' } | null =>
      shootStart !== null && chipped ? { kind: 'shoot', power: held(shootStart), move: 'Chip' } : passStart && slid ? { kind: 'pass', power: held(passStart), move: 'Skill' } : shootStart !== null ? { kind: 'shoot', power: held(shootStart) } : passStart ? { kind: 'pass', power: held(passStart) } : throughStart ? { kind: 'through', power: held(throughStart) } : null,
    read(haveBall: boolean): Controls {
      if (owning && !haveBall) { shootStart = null; passStart = throughStart = 0; }
      if (haveBall) pressing = false;
      owning = haveBall;
      const m = mine(), key = v(axis(m.left, m.right), axis(m.up, m.down));
      const move = len(key) ? norm(key) : stick;
      // push the stick all the way (or hold shift) to sprint
      const c: Controls = { move, press: pressing, shoot: shot, pass, through, loft, power, tackle, swap, chip, skill, sprint: keys.has(m.sprint) || (!len(key) && len(move) > 0.97) };
      shot = null; pass = through = loft = tackle = swap = chip = skill = false; power = 0;
      return c;
    },
  };
}
