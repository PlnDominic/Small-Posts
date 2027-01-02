// Nii, the close-up player, shown from team selection in the full skin detail. He is drawn by the
// skin test's renderer on a canvas of his own, fetched only when asked for, and freed on closing.
// He is for looking at only: the people who play matches are the lighter figures.
import type { CloseUp } from './skin/viewer';

/** The single-file build (the phone app) does not carry the player's shapes, so it offers no close-up. */
export const hasCloseUp = import.meta.env.MODE !== 'single';

let shut: (() => void) | null = null;
export const closeUpOpen = () => shut !== null;

export function openCloseUp(behind: HTMLElement) {
  if (!hasCloseUp || shut) return;
  const from = document.activeElement as HTMLElement | null;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);
  const box = el('div', { id: 'closeup' });
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Nii up close');
  const canvas = el('canvas');
  canvas.setAttribute('aria-label', '3D player. Drag to turn him.');
  const state = el('p', { textContent: 'Painting Nii…' });
  state.setAttribute('role', 'status');
  const back = el('button', { type: 'button', className: 'back', textContent: '‹ Back' });
  const face = el('button', { type: 'button', textContent: 'Face' }), body = el('button', { type: 'button', textContent: 'Full body' });
  const bar = el('div');
  bar.append(back, el('b', { textContent: 'Nii' }), face, body);
  box.append(bar, canvas, state, el('small', { textContent: 'Drag to turn him. A preview: he cannot be picked for a match yet.' }));
  document.body.append(box);
  behind.inert = true;

  let view: CloseUp | undefined, gone = false, shot: 'face' | 'body' = 'face';
  const show = (next: 'face' | 'body') => { shot = next; face.setAttribute('aria-pressed', String(next === 'face')); body.setAttribute('aria-pressed', String(next === 'body')); view?.shot(next); };
  face.addEventListener('click', () => show('face'));
  body.addEventListener('click', () => show('body'));
  show('face');
  // Escape closes this, and must not reach the game behind it
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key.toLowerCase() === 'p') { e.stopPropagation(); if (e.key === 'Escape') shut?.(); } };
  addEventListener('keydown', key, true);
  shut = () => {
    shut = null; gone = true;
    removeEventListener('keydown', key, true);
    view?.close();
    box.remove();
    behind.inert = false;
    from?.focus();
  };
  back.addEventListener('click', () => shut?.());
  back.focus();

  // one frame first, so the words are on screen before the painting holds the phone up
  requestAnimationFrame(() => setTimeout(async () => {
    try {
      const { start } = await import('./skin/viewer');
      if (gone) return;
      const made = await start({ canvas, say: (text) => { state.textContent = text; } });
      if (gone) { made?.close(); return; }
      view = made;
      view?.shot(shot);
    } catch (e) {
      console.error(e);
      state.textContent = 'Nii could not be shown. Check your connection and try again.';
    }
  }, 30));
}
