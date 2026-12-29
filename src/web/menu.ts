// The screens outside the match: which one is up, and their rows of choices.
import { OPTIONS, SECTIONS, label, cycle, type Key } from './settings';

export type Screen = 'home' | 'setup' | 'settings' | 'squad' | 'pause' | 'full';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const all = <T extends HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)];

export function createMenu(changed: (k: Key | null) => void, shown: (s: Screen | null) => void) {
  let current: Screen | null = null;
  const behind: Screen[] = [];
  const help = (text: string) => all('[data-help]').forEach((e) => (e.textContent = text));

  function refresh() {
    for (const row of all('[data-option]')) row.querySelector('b')!.textContent = String(label(row.dataset.option as Key));
  }
  // one row per choice: tap it (or ›) for the next value, ‹ for the one before
  for (const list of all('[data-rows]'))
    for (const key of SECTIONS[list.dataset.rows as keyof typeof SECTIONS] as Key[]) {
      const row = document.createElement('div');
      row.className = 'row'; row.dataset.option = key;
      row.innerHTML = `<button type="button" class="pick"><span>${OPTIONS[key].label}</span><b></b></button><button type="button" class="step" aria-label="Previous ${OPTIONS[key].label}">‹</button><button type="button" class="step" aria-label="Next ${OPTIONS[key].label}">›</button>`;
      const [main, back, on] = [...row.querySelectorAll('button')];
      const go = (by: number) => { cycle(key, by); refresh(); help(OPTIONS[key].help); changed(key); };
      main.addEventListener('click', () => go(1));
      back.addEventListener('click', () => go(-1));
      on.addEventListener('click', () => go(1));
      row.addEventListener('pointerenter', () => help(OPTIONS[key].help));
      row.addEventListener('focusin', () => help(OPTIONS[key].help));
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
      help('');
    });
  return { go, open, back, refresh, on: () => current };
}
