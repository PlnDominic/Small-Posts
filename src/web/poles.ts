// A little drawing of each kind of goal, for the setup row. Seen from the front.
const post = (draw: (x: number) => string) => draw(10) + draw(62);
const PICTURES = [
  // white pipes and net
  '<path d="M10 28V6H62V28" fill="none" stroke="#f4f2ec" stroke-width="3.5" stroke-linejoin="round"/><path d="M17 8V27M24 8V27M31 8V27M38 8V27M45 8V27M52 8V27M12 13H60M12 19H60M12 25H60" fill="none" stroke="#f4f2ec" stroke-width=".6" opacity=".7"/>',
  post((x) => `<path d="M${x} 29V5" stroke="#c9a04a" stroke-width="4.5" stroke-linecap="round"/><path d="M${x - 2.5} 12h5M${x - 2.5} 20h5" stroke="#7a5a20" stroke-width="1.2"/>`),
  post((x) => `<ellipse cx="${x}" cy="26" rx="8" ry="5" fill="#8d8a83"/><ellipse cx="${x + 1}" cy="20" rx="5.5" ry="4" fill="#a9a59c"/>`),
  post((x) => `<g transform="translate(${x} 29)"><path d="M-7 0L-1 -15" stroke="#1f8a5b" stroke-width="5" stroke-linecap="round"/><path d="M7 0L1 -15" stroke="#d8552f" stroke-width="5" stroke-linecap="round"/></g>`),
  post((x) => `<g fill="none" stroke="#1b1b1d" stroke-width="4.5"><ellipse cx="${x}" cy="25" rx="7" ry="3"/><ellipse cx="${x}" cy="18" rx="7" ry="3"/></g>`),
  post((x) => `<g fill="#c4512f" stroke="#f1d2bd" stroke-width=".8"><rect x="${x - 8}" y="23" width="16" height="6"/><rect x="${x - 6}" y="17" width="12" height="6"/></g>`),
];

export const goalPicture = (kind: number) => `<svg viewBox="0 0 72 32" width="54" height="24" aria-hidden="true"><rect width="72" height="32" rx="4" fill="#a4542f"/>${PICTURES[kind] ?? PICTURES[0]}</svg>`;
