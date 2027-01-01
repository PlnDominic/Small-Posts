// @vitest-environment happy-dom
// A fault while a match is running must not freeze the game.
import { expect, it, vi } from 'vitest';
import html from '../index.html?raw';

let faulty = false, drawn = 0;
vi.mock('../src/web/three/render3d', async () => {
  const { squads } = await import('../src/game/squad');
  const view: unknown = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === 'heading' ? () => -Math.PI / 2 : k === 'goalOff' ? () => null : k === 'gap' ? () => 10
    : k === 'draw' ? () => { if (faulty) throw new Error('broken picture'); drawn++; } : () => {}) });
  return { NAMES: squads.map((t) => t.map((p) => p.name)), BALLS: [{ name: 'Ball', base: '#fff', mark: '#000' }], createView3D: () => view };
});

it('rides over one slip, tells the player after three, and lets them carry on', async () => {
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  let next: (t: number) => void = () => {}, now = 0;
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { next = f; return 0; });
  HTMLCanvasElement.prototype.getContext = () => null;
  localStorage.setItem('small-poles-lesson', '1');
  await import('../src/web/main');
  const run = (n: number) => { for (let i = 0; i < n; i++) next((now += 17)); };
  const box = document.getElementById('broke')!, click = (id: string) => document.getElementById(id)!.click();
  run(3); click('play'); click('kickoff'); run(3);
  faulty = true; run(1); faulty = false;
  const before = drawn; run(3);
  expect(drawn).toBeGreaterThan(before);
  expect(box.hidden).toBe(true);
  run(200); faulty = true; run(4);
  expect(box.hidden).toBe(false);
  faulty = false; click('broke-on');
  expect(box.hidden).toBe(true);
  const again = drawn; run(3);
  expect(drawn).toBeGreaterThan(again);
  faulty = true; run(4); faulty = false; click('broke-menu');
  expect([...document.querySelectorAll<HTMLElement>('[data-screen]')].filter((e) => !e.hidden).map((e) => e.dataset.screen)).toEqual(['home']);
});
