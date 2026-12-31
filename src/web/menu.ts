// The screens outside the match: which one is up, and their rows of choices.
import { OPTIONS, SECTIONS, label, cycle, choose, at, value, type Key } from './settings';
import { KITS, cloth } from './kits';
import { goalPicture } from './poles';

export type Screen = 'home' | 'setup' | 'settings' | 'squad' | 'pause' | 'full' | 'subs' | 'pick' | 'tactics' | 'career' | 'create' | 'highlights' | 'modes' | 'corners' | 'cup' | 'league' | 'online' | 'account';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const all = <T extends HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)];

export function createMenu(changed: (k: Key | null) => void, shown: (s: Screen | null) => void) {
  let current: Screen | null = null;
  const behind: Screen[] = [];
  const help = (text: string) => all('[data-help]').forEach((e) => (e.textContent = text));

  function refresh() {
    for (const row of all('[data-option]')) {
      const key = row.dataset.option as Key, as = OPTIONS[key].as;
      if (as === 'switch') row.querySelector('[role=switch]')!.setAttribute('aria-checked', String(value(key) === 1));
      else if (as === 'choices') row.querySelectorAll('.choice').forEach((b, i) => b.setAttribute('aria-pressed', String(i === at(key))));
      else {
        row.querySelector('b')!.textContent = String(label(key));
        const swatch = row.querySelector<HTMLElement>('.shirt');
        if (swatch) { const kit = KITS[value(key) as number]; swatch.style.background = kit ? cloth(kit) : 'conic-gradient(#d22f27, #f2b705, #14804a, #1668d8, #6c2d91, #d22f27)'; }
        const picture = row.querySelector('.goal-pic');
        if (picture) picture.innerHTML = goalPicture(value(key) as number);
        const range = row.querySelector('input');
        if (range) { range.value = String(at(key)); range.style.setProperty('--full', `${(at(key) / Number(range.max)) * 100}%`); }
      }
    }
  }
  // one row per setting, with whatever control suits it
  for (const list of all('[data-rows]'))
    for (const key of SECTIONS[list.dataset.rows as keyof typeof SECTIONS] as Key[]) {
      const { as, list: values, help: text, label: name } = OPTIONS[key];
      const row = document.createElement('div');
      row.className = `row ${as}`; row.dataset.option = key;
      const done = () => { refresh(); help(text); changed(key); };
      const go = (by: number) => () => { cycle(key, by); done(); };
      if (as === 'switch') {
        row.innerHTML = `<button type="button" class="pick" role="switch"><span>${name}</span><i></i></button>`;
        row.querySelector('button')!.addEventListener('click', go(1));
      } else if (as === 'choices') {
        row.innerHTML = `<span>${name}</span>` + values.map(([, l]) => `<button type="button" class="choice">${l}</button>`).join('');
        row.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { choose(key, i); done(); }));
      } else if (as === 'slider') {
        row.innerHTML = `<span>${name}</span><input type="range" min="0" max="${values.length - 1}" step="1" aria-label="${name}"><b></b>`;
        const range = row.querySelector('input')!;
        range.addEventListener('input', () => { choose(key, Number(range.value)); done(); });
      } else {
        row.innerHTML = `<button type="button" class="pick"><span>${name}</span>${key === 'kit' || key === 'rival' ? '<i class="shirt"></i>' : key === 'poles' ? '<i class="goal-pic"></i>' : ''}<b></b></button><button type="button" class="step" aria-label="Previous ${name}">‹</button><button type="button" class="step" aria-label="Next ${name}">›</button>`;
        const [main, back, on] = [...row.querySelectorAll('button')];
        main.addEventListener('click', go(1)); back.addEventListener('click', go(-1)); on.addEventListener('click', go(1));
      }
      row.addEventListener('pointerenter', () => help(text));
      row.addEventListener('focusin', () => help(text));
      list.append(row);
    }

  function show(next: Screen | null) {
    current = next;
    $('menu').hidden = !next;
    $('menu').dataset.on = next ?? '';
    for (const s of all('[data-screen]')) s.hidden = s.dataset.screen !== next;
    help('');
    refresh();
    shown(next);
    // tell a screen reader, and the keyboard, where they now are
    const title = next ? document.querySelector<HTMLElement>(`[data-screen="${next}"] :is(h1, h2)`) : null;
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
  /** Open a screen on top of this one, so that Back returns here. */
  const open = (s: Screen) => { if (current) behind.push(current); show(s); };
  /** Start afresh on a screen (or none, for the match). */
  const go = (s: Screen | null) => { behind.length = 0; show(s); };
  const back = () => show(behind.pop() ?? 'home');

  for (const b of all('[data-open]')) b.addEventListener('click', () => open(b.dataset.open as Screen));
  for (const b of all('[data-back]')) b.addEventListener('click', back);
  for (const tab of all('[data-tab]'))
    tab.addEventListener('click', () => {
      const screen = tab.closest('[data-screen]')!;
      for (const t of screen.querySelectorAll<HTMLElement>('[data-tab]')) t.setAttribute('aria-selected', String(t === tab));
      for (const p of screen.querySelectorAll<HTMLElement>('[data-panel]')) p.hidden = p.dataset.panel !== tab.dataset.tab;
      screen.setAttribute('data-shown', tab.dataset.tab!);
      help('');
    });
  return { go, open, back, refresh, on: () => current };
}
