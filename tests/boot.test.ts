// @vitest-environment happy-dom
// The whole page starts up: a mistake in the order things are set up in stops every button working.
import { describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

// stand in for the 3D picture, so the paths that talk to it run too
const calls: string[] = [];
vi.mock('../src/web/three/render3d', async () => {
  const { squads } = await import('../src/game/squad');
  const view: unknown = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === 'heading' ? () => -Math.PI / 2 : k === 'goalOff' ? () => null : () => { calls.push(String(k)); }) });
  return { NAMES: squads.map((t) => t.map((p) => p.name)), BALLS: [{ name: 'Ball', base: '#fff', mark: '#000' }], createView3D: () => view };
});

const click = (el: Element | null) => { expect(el).toBeTruthy(); (el as HTMLElement).click(); };
const screen = () => [...document.querySelectorAll<HTMLElement>('[data-screen]')].filter((e) => !e.hidden).map((e) => e.dataset.screen);

describe('the page', () => {
  it('starts, opens My squad and lets you pick your six', async () => {
    document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
    vi.stubGlobal('requestAnimationFrame', () => 0);
    HTMLCanvasElement.prototype.getContext = () => null;
    await import('../src/web/main');
    click(document.querySelector('[data-open="squad"]'));
    expect(screen()).toEqual(['squad']);
    click(document.querySelector('[data-look="jersey"]'));
    click(document.getElementById('pick-open'));
    expect(screen()).toEqual(['pick']);
    click(document.getElementById('pick-clear'));
    for (const i of [6, 7, 8, 9, 10, 11]) click(document.getElementById('pool')!.children[i]!.querySelector('.pool-card'));
    expect(document.querySelectorAll('#pool .upclose').length).toBe(12);
    expect(document.getElementById('closeup-open')!.textContent).toMatch(/^See .+ up close$/);
    expect((document.getElementById('pick-done') as HTMLButtonElement).disabled).toBe(false);
    click(document.getElementById('pick-done'));
    expect(screen()).toEqual(['squad']);
    expect(document.getElementById('edit-who')!.textContent).toContain('Ben');
    expect(JSON.parse(localStorage.getItem('small-poles-team')!)).toEqual([6, 7, 8, 9, 10, 11]);
    click(document.querySelector('[data-screen="squad"] [data-back]'));
    click(document.querySelector('[data-screen="home"] button'));
    expect(calls).toContain('setRoster');
    expect(calls).toContain('setOwn');
  });

  it('makes your career player and shows the first neighbourhood league', () => {
    click(document.querySelector('[data-screen="squad"] [data-back]') ?? document.body);
    click(document.getElementById('career-open'));
    expect(screen()).toEqual(['create']);
    click(document.querySelector('[data-part="beard"]'));
    click(document.getElementById('create-go'));
    expect(screen()).toEqual(['career']);
    expect(document.getElementById('career-line')!.textContent).toContain('Asawase');
    click(document.getElementById('career-play'));
    expect(screen()).toEqual([]);
    expect(document.querySelector('.score .them')!.textContent).toBe('ZONGO BOYS');
  });
});
