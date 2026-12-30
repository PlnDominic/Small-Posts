// The street career screens: make your player, spend your upgrades, see the neighbourhood league.
import { newCareer, readCareer, upgrade, points, table, opponent, stage, title, legend, record, STAGES, SKILLS, DAYS, MAX_LEVEL, XP_PER_POINT, playerRatings, type Career, type Report } from '../game/career';
import { AVATARS, BEARDS, BOOTS, BUILDS, EXTRAS, FACES, HAIR, SKIN_TONES, clean, defaults, type Custom } from './three/look';
import { KITS, cloth } from './kits';

const KEY = 'small-poles-career';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);

type Part = 'number' | 'face' | 'skin' | 'hair' | 'beard' | 'build' | 'boots' | 'extra' | 'jersey';
const PARTS: [Part, string, number, (n: number) => string][] = [
  ['face', 'Face shape', FACES.length, (n) => FACES[n]!], ['skin', 'Skin', SKIN_TONES.length, (n) => `Tone ${n + 1}`],
  ['hair', 'Hairstyle', HAIR.length, (n) => HAIR[n]!], ['beard', 'Beard', BEARDS.length, (n) => BEARDS[n]!],
  ['build', 'Body shape', BUILDS.length, (n) => BUILDS[n]!], ['boots', 'Boots', BOOTS.length, () => ''],
  ['extra', 'Accessory', EXTRAS.length, (n) => EXTRAS[n]!], ['jersey', 'Jersey', KITS.length, (n) => KITS[n]!.name],
  ['number', 'Number', 100, String],
];
const SKILL_NAMES = { speed: 'Speed', strength: 'Strength', shooting: 'Shooting', control: 'Ball control' };

/** A new player: an ordinary start, with a body shape set so every choice shows. */
const fresh = (): Custom => ({ ...defaults(0), ...AVATARS[0], name: 'Chale', number: 10 });

export function createCareerUI(menu: { open: (s: 'career' | 'create') => void; go: (s: 'home' | null) => void; back: () => void }, preview: (c: Custom) => void, kickOff: () => void) {
  let career: Career | null = null, look = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { career?: unknown; look?: unknown } | null;
    if (saved) { career = readCareer(saved.career); if (saved.look) look = clean(saved.look, 0); }
  } catch { /* none saved */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ career, look })); } catch { /* kept for this visit only */ } };

  function showCreate() {
    $('create-go').textContent = career ? 'Done' : 'Start career';
    $<HTMLInputElement>('create-name').value = look.name;
    for (const row of $('create-rows').querySelectorAll<HTMLElement>('[data-part]')) {
      const [key, label, , word] = PARTS.find(([k]) => k === row.dataset.part)!, value = look[key], out = row.querySelector('b')!;
      out.textContent = word(value);
      out.style.background = key === 'boots' ? BOOTS[value]! : key === 'skin' ? SKIN_TONES[value]! : '';
      out.classList.toggle('swatch', key === 'boots' || key === 'skin');
      row.setAttribute('aria-label', `${label}: ${key === 'boots' || key === 'skin' ? value + 1 : word(value)}. Tap to change`);
      const shirt = row.querySelector<HTMLElement>('.shirt');
      if (shirt) shirt.style.background = cloth(KITS[look.jersey]!);
    }
  }
  for (const [key, label, size] of PARTS) {
    const row = el('div', { className: 'row' }), b = el('button', { type: 'button', className: 'pick' });
    b.dataset.part = key;
    b.append(el('span', { textContent: label }));
    if (key === 'jersey') b.append(el('i', { className: 'shirt' }));
    b.append(el('b'));
    b.addEventListener('click', () => {
      const next = key === 'number' ? (look.number % 99) + 1 : (look[key] + 1) % size;
      look = clean({ ...look, [key]: next }, 0);
      keep(); preview(look); showCreate();
    });
    row.append(b); $('create-rows').append(row);
  }
  $<HTMLInputElement>('create-name').addEventListener('change', (e) => { look = clean({ ...look, name: (e.target as HTMLInputElement).value }, 0); keep(); showCreate(); });
  $('create-go').addEventListener('click', () => {
    const first = !career;
    career ??= newCareer();
    keep(); menu.back(); show();
    if (first) menu.open('career');
  });

  let sure = 0;
  function show() {
    if (!career) return;
    const c = career, here = stage(c), rows = table(c);
    $('career-name').textContent = `${look.number} ${look.name} · ${title(c)}`;
    $('career-line').textContent = legend(c)
      ? 'You won every league. The streets know your name. Keep playing the finals if you like.'
      : `League ${c.stage + 1} of ${STAGES.length}: ${here.area}, ${here.city}. Match ${c.days.length + 1} of ${DAYS}: you meet ${opponent(c).name}. Finish top to move on.`;
    const free = points(c);
    $('career-xp').textContent = `${c.xp} XP · ${free ? `${free} upgrade${free > 1 ? 's' : ''} to spend` : `${XP_PER_POINT - (c.xp % XP_PER_POINT)} XP to the next upgrade`} · ${c.wins} won of ${c.matches} · ${c.goals} goals`;
    const can = playerRatings(c, look.name), mark = { speed: can.pace, strength: can.strength, shooting: can.shot, control: can.control };
    $('career-skills').replaceChildren(...SKILLS.map((k) => {
      const row = el('div', { className: 'row skill' });
      const bar = el('i'); bar.style.setProperty('--v', String(mark[k]));
      const add = el('button', { type: 'button', className: 'step', textContent: '+', disabled: !free || c.up[k] >= MAX_LEVEL });
      add.setAttribute('aria-label', `Upgrade ${SKILL_NAMES[k]}, now ${mark[k]}`);
      add.addEventListener('click', () => { career = upgrade(career!, k); keep(); show(); });
      row.append(el('span', { textContent: SKILL_NAMES[k] }), bar, el('b', { textContent: String(mark[k]) }), add);
      return row;
    }));
    $('career-table').querySelector('tbody')!.replaceChildren(...rows.map((r, i) => {
      const tr = el('tr');
      for (const text of [i + 1, r.name, r.played, `${r.for}-${r.against}`, r.points]) tr.append(el('td', { textContent: String(text) }));
      if (r.you) tr.className = 'you';
      return tr;
    }));
    $('career-new').textContent = 'Start over';
    sure = 0;
  }
  $('career-open').addEventListener('click', () => {
    if (career) { show(); menu.open('career'); }
    else { showCreate(); menu.open('create'); }
  });
  $('career-edit').addEventListener('click', () => { showCreate(); menu.open('create'); });
  $('career-new').addEventListener('click', () => {
    // twice, so one stray tap does not lose a career
    if (!sure) { sure = 1; $('career-new').textContent = 'Tap again to lose this career'; return; }
    career = null; look = fresh(); keep(); menu.go('home');
  });
  $('career-play').addEventListener('click', () => kickOff());

  return {
    look: () => look,
    ratings: () => (career ? playerRatings(career, look.name) : null),
    stage: () => stage(career ?? newCareer()),
    rival: () => opponent(career ?? newCareer()),
    ready: () => !!career,
    show,
    /** The match is over: bank it and say what came of it. */
    finish(mine: number, theirs: number, own: number, goals: number): Report {
      const r = record(career!, mine, theirs, own, Math.random, goals);
      career = r.career; keep();
      return r;
    },
  };
}
