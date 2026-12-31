// Touch (virtual stick and three buttons) plus keyboard for laptops.
import { CHARGE_MS, LOFT_AT, type Controls } from '../game/sim';
import { v, len, norm, mul } from '../game/vec';

export interface Keys { up: string[]; down: string[]; left: string[]; right: string[]; shoot: string[]; pass: string[]; through: string[]; chip: string; skill: string; finesse: string; low: string; extra: string; sprint: string }
/** One player has the whole keyboard; two share it, left side and right side. */
export const KEYS: Record<'one' | 'left' | 'right', Keys> = {
  one: { up: ['w', 'arrowup'], down: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'], shoot: [' ', 'k'], pass: ['j', 'x'], through: ['l', 'c'], chip: 'u', skill: 'i', finesse: 'o', low: 'm', extra: 'h', sprint: 'shift' },
  left: { up: ['w'], down: ['s'], left: ['a'], right: ['d'], shoot: [' ', 'f'], pass: ['g'], through: ['h'], chip: 'r', skill: 't', finesse: 'e', low: 'c', extra: 'y', sprint: 'shift' },
  right: { up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'], shoot: ['k'], pass: ['l'], through: [';'], chip: 'o', skill: 'p', finesse: 'i', low: 'm', extra: "'", sprint: 'enter' },
};

export function createInput(pad: HTMLElement, knob: HTMLElement, shootBtn: HTMLElement, passBtn: HTMLElement, throughBtn: HTMLElement, extraBtn: HTMLElement, mine: () => Keys = () => KEYS.one) {
  let stick = v(), stickId: number | null = null, origin = v();
  let shootStart: number | null = null, shot: number | null = null, pass = false, through = false, loft = false, passStart = 0, throughStart = 0, power = 0, tackle = false, swap = false, owning = false;
  let pressing = false;
  let chip = false, chipped = false, skill = false, shootY = 0, shootX = 0, passY = 0, slid = false;
  // how the shot is to be struck: set by sliding off Shoot, or by holding it all the way
  let slide: 'finesse' | 'low' | null = null, style: Controls['style'];
  // the fourth button: shield or call runs with the ball, a second man to press without it
  let extra = false, extraSince = 0, run = false;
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
    if (len(d) > 48) {
      // the stick comes with a thumb that travels past it, so turning back is short
      const over = mul(norm(d), len(d) - 48);
      origin = v(origin.x + over.x, origin.y + over.y);
      d = mul(norm(d), 48);
    }
    stick = len(d) < 6 ? v() : mul(d, 1 / 48);
    moveKnob(d.x, d.y);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(type, (e) => { if ((e as PointerEvent).pointerId === stickId) { stickId = null; stick = v(); moveKnob(0, 0); } });

  const pressShoot = () => { if (owning) shootStart = performance.now(); else tackle = true; };
  const releaseShoot = () => { if (shootStart !== null) { shot = held(shootStart); chip = chipped; style = chipped ? undefined : slide ?? (shot >= 1 ? 'power' : undefined); shootStart = null; } chipped = false; slide = null; };
  const pressExtra = () => { extra = true; extraSince = owning ? performance.now() : 0; };
  // a quick tap with the ball sends your team-mates running
  const releaseExtra = () => { if (extra && extraSince && performance.now() - extraSince < 250) run = true; extra = false; extraSince = 0; };
  // passes go on release: a tap is a short one, a longer hold drives it, the top of the meter lofts it
  const pressPass = () => { if (owning) passStart = performance.now(); else swap = true; };
  const pressThrough = () => { if (owning) throughStart = performance.now(); else pressing = true; };
  const releasePass = () => { if (passStart) { if (slid) skill = true; else { power = held(passStart); loft = power >= LOFT_AT; pass = true; } passStart = 0; } slid = false; };
  const releaseThrough = () => { pressing = false; if (throughStart) { power = held(throughStart); loft = power >= LOFT_AT; through = true; throughStart = 0; } };

  // a finger keeps its button while it slides off the top of it
  const keep = (el: HTMLElement, e: PointerEvent) => { try { el.setPointerCapture(e.pointerId); } catch { /* fine without */ } };
  shootBtn.addEventListener('pointermove', (e) => {
    if (shootStart === null) return;
    const up = shootY - e.clientY, across = Math.abs(e.clientX - shootX);
    if (up > UP && up > across) { chipped = true; slide = null; }
    else if (across > UP && across > Math.abs(up)) { slide = 'finesse'; chipped = false; }
    else if (-up > UP) { slide = 'low'; chipped = false; }
  });
  extraBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keep(extraBtn, e); pressExtra(); });
  extraBtn.addEventListener('pointerup', releaseExtra);
  for (const type of ['pointercancel', 'lostpointercapture']) extraBtn.addEventListener(type, () => { extra = false; extraSince = 0; });
  passBtn.addEventListener('pointermove', (e) => { if (passStart && passY - e.clientY > UP) slid = true; });
  shootBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); shootY = e.clientY; shootX = e.clientX; chipped = false; slide = null; keep(shootBtn, e); pressShoot(); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) shootBtn.addEventListener(type, releaseShoot);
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
    if (k === m.finesse) { pressShoot(); slide = 'finesse'; }
    if (k === m.low) { pressShoot(); slide = 'low'; }
    if (k === m.extra) pressExtra();
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(), m = mine(); keys.delete(k); if (m.shoot.includes(k) || k === m.chip || k === m.finesse || k === m.low) releaseShoot(); if (k === m.extra) releaseExtra(); if (m.pass.includes(k)) releasePass(); if (m.through.includes(k)) releaseThrough(); });
  addEventListener('blur', () => { keys.clear(); pressing = false; chipped = slid = false; slide = null; extra = false; extraSince = 0; shootStart = null; passStart = throughStart = 0; stick = v(); stickId = null; moveKnob(0, 0); });

  const axis = (a: string[], b: string[]) => (b.some((k) => keys.has(k)) ? 1 : 0) - (a.some((k) => keys.has(k)) ? 1 : 0);
  return {
    /** The button being held and how hard the kick would be if let go now. */
    charging: (): { kind: 'shoot' | 'pass' | 'through'; power: number; move?: 'Chip' | 'Skill' | 'Finesse' | 'Low' | 'Power' } | null =>
      shootStart !== null && slide ? { kind: 'shoot', power: held(shootStart), move: slide === 'low' ? 'Low' : 'Finesse' } : shootStart !== null && !chipped && held(shootStart) >= 1 ? { kind: 'shoot', power: 1, move: 'Power' } : shootStart !== null && chipped ? { kind: 'shoot', power: held(shootStart), move: 'Chip' } : passStart && slid ? { kind: 'pass', power: held(passStart), move: 'Skill' } : shootStart !== null ? { kind: 'shoot', power: held(shootStart) } : passStart ? { kind: 'pass', power: held(passStart) } : throughStart ? { kind: 'through', power: held(throughStart) } : null,
    read(haveBall: boolean): Controls {
      if (owning && !haveBall) { shootStart = null; passStart = throughStart = 0; extraSince = 0; }
      if (haveBall) pressing = false;
      owning = haveBall;
      const m = mine(), key = v(axis(m.left, m.right), axis(m.up, m.down));
      const move = len(key) ? norm(key) : stick;
      // push the stick all the way (or hold shift) to sprint
      const c: Controls = { move, press: pressing, shoot: shot, pass, through, loft, power, tackle, swap, chip, skill, style, run, shield: extra && owning && extraSince > 0, help: extra && !owning, sprint: keys.has(m.sprint) || (!len(key) && len(move) > 0.97) };
      shot = null; pass = through = loft = tackle = swap = chip = skill = run = false; power = 0; style = undefined;
      return c;
    },
  };
}
