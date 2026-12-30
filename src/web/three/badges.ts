// What is printed on a shirt: an invented team badge on the chest, and the player's name and
// number on the back. Every emblem is drawn here; none is a real club, sponsor or flag.
import * as THREE from 'three';
import { paint } from './kit';

type Draw = (c: CanvasRenderingContext2D) => void;
const poly = (c: CanvasRenderingContext2D, pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? 'lineTo' : 'moveTo'](pts[i]!, pts[i + 1]!); c.closePath(); c.fill(); };
const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const ring = (c: CanvasRenderingContext2D, x: number, y: number, r: number, from = 0, to = Math.PI * 2) => { c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); };

/** One emblem per kit, in the order of KITS, drawn inside a 128 square. The words name the team that wears it. */
const EMBLEMS: Record<string, { team: string; draw: Draw }> = {
  Blue: { team: 'Tide', draw: (c) => { for (const y of [50, 72]) { ring(c, 48, y, 16, Math.PI, 0); ring(c, 80, y, 16, 0, Math.PI); } } },
  Red: { team: 'Gutter Kings', draw: (c) => poly(c, [34, 86, 30, 42, 50, 62, 64, 34, 78, 62, 98, 42, 94, 86]) },
  Gold: { team: 'Harmattan', draw: (c) => { for (const [y, x] of [[46, 74], [64, 88], [82, 66]]) { c.beginPath(); c.moveTo(30, y!); c.lineTo(x!, y!); c.stroke(); ring(c, x!, y! - 7, 7, -Math.PI, Math.PI / 2); } } },
  Lime: { team: 'Lagoon', draw: (c) => { c.beginPath(); c.ellipse(58, 64, 26, 16, 0, 0, Math.PI * 2); c.fill(); poly(c, [80, 64, 100, 46, 100, 82]); } },
  Purple: { team: 'Drummers', draw: (c) => { poly(c, [40, 44, 88, 44, 72, 68, 76, 92, 52, 92, 56, 68]); ring(c, 64, 42, 20, Math.PI, 0); } },
  White: { team: 'Kites', draw: (c) => { poly(c, [64, 30, 88, 60, 64, 90, 40, 60]); c.beginPath(); c.moveTo(64, 90); c.quadraticCurveTo(80, 98, 70, 108); c.stroke(); } },
  Orange: { team: 'Chale Boys', draw: (c) => poly(c, [70, 28, 42, 70, 60, 70, 52, 102, 88, 56, 68, 56, 82, 28]) },
  Teal: { team: 'Kiosk Rangers', draw: (c) => { poly(c, [30, 56, 64, 32, 98, 56]); poly(c, [40, 60, 56, 60, 56, 94, 40, 94]); poly(c, [60, 60, 88, 60, 88, 74, 60, 74]); poly(c, [72, 74, 88, 74, 88, 94, 72, 94]); } },
  Pink: { team: 'Flames', draw: (c) => { c.beginPath(); c.moveTo(66, 28); c.bezierCurveTo(104, 62, 90, 100, 62, 98); c.bezierCurveTo(32, 96, 32, 68, 50, 52); c.bezierCurveTo(52, 68, 62, 66, 62, 66); c.bezierCurveTo(56, 50, 66, 40, 66, 28); c.fill(); } },
  Black: { team: 'Trotro Athletic', draw: (c) => { ring(c, 64, 64, 28); disc(c, 64, 64, 9); for (let a = 0; a < 6; a++) { c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 28 * Math.cos((a * Math.PI) / 3), 64 + 28 * Math.sin((a * Math.PI) / 3)); c.stroke(); } } },
  Green: { team: 'Waakye United', draw: (c) => { c.beginPath(); c.moveTo(34, 92); c.bezierCurveTo(32, 46, 62, 30, 96, 34); c.bezierCurveTo(98, 70, 76, 98, 34, 92); c.fill(); } },
  Sky: { team: 'Borehole City', draw: (c) => { c.beginPath(); c.moveTo(64, 28); c.bezierCurveTo(78, 52, 90, 62, 90, 76); c.arc(64, 76, 26, 0, Math.PI); c.bezierCurveTo(38, 62, 50, 52, 64, 28); c.fill(); } },
};
export const emblem = (kit: string) => EMBLEMS[kit] ?? EMBLEMS.Blue!;

const made = new Map<string, THREE.Texture | null>();
function texture(key: string, w: number, h: number, draw: Draw) {
  if (!made.has(key)) made.set(key, paint(w, h, draw));
  return made.get(key)!;
}
const light = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6;

/** The crest: a shield in the second colour, edged, with the emblem in the shirt's colour. */
export function badge(kit: string, main: string, second: string) {
  // a second colour too close to the shirt would lose the shield, so it is edged in black or white
  const edge = light(main) ? '#14181f' : '#ffffff';
  return texture(`badge ${kit} ${main}`, 128, 128, (c) => {
    c.beginPath(); c.moveTo(14, 12); c.lineTo(114, 12); c.lineTo(114, 68); c.quadraticCurveTo(110, 100, 64, 122); c.quadraticCurveTo(18, 100, 14, 68); c.closePath();
    c.fillStyle = second; c.fill(); c.lineWidth = 8; c.strokeStyle = edge; c.stroke();
    c.fillStyle = c.strokeStyle = main; c.lineWidth = 7; c.lineCap = 'round';
    emblem(kit).draw(c);
  });
}

/** Name over number, edged so it reads on two-colour shirts. */
export function lettering(name: string, n: number, shirt: string) {
  const ink = light(shirt) ? '#111318' : '#ffffff', edge = light(shirt) ? '#ffffff' : '#111318';
  return texture(`back ${name} ${n} ${ink}`, 256, 256, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = edge; c.fillStyle = ink;
    const word = name.toUpperCase().slice(0, 12);
    c.font = '800 44px system-ui, sans-serif';
    c.lineWidth = 8; c.strokeText(word, 128, 44, 236); c.fillText(word, 128, 44, 236);
    c.font = '900 168px system-ui, sans-serif';
    c.lineWidth = 16; c.strokeText(String(n), 128, 164); c.fillText(String(n), 128, 164);
  });
}
