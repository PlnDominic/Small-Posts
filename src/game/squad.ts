// Who plays, and what they are good at. Ratings run 1 to 99 and change how the game plays.
export interface Ratings {
  name: string; role: string;
  pace: number; accel: number; shot: number; pass: number; control: number;
  tackle: number; strength: number; stamina: number; keeping: number;
  height: number; width: number; // build, against an average of 1
}

const r = (name: string, role: string, n: number[], height: number, width: number): Ratings => {
  const [pace, accel, shot, pass, control, tackle, strength, stamina, keeping] = n;
  return { name, role, pace, accel, shot, pass, control, tackle, strength, stamina, keeping, height, width };
};

// Six to a side. Slot 0 takes the kickoff; at five a side the fifth stays back and the sixth sits out.
export const squads: Ratings[][] = [
  [
    r('Kudom', 'Striker', [72, 70, 86, 62, 74, 38, 68, 66, 35], 1.0, 1.02),
    r('Kwesi Smith', 'Winger', [88, 90, 64, 76, 80, 42, 44, 78, 30], 0.95, 0.92),
    r('Lidin', 'Back', [62, 58, 52, 66, 60, 84, 86, 72, 70], 1.07, 1.1),
    r('Farbeng', 'Playmaker', [68, 72, 66, 86, 84, 50, 55, 70, 40], 0.97, 0.96),
    r('Mawuli', 'Defender', [66, 64, 58, 68, 66, 78, 76, 76, 62], 1.03, 1.03),
    r('Speezy', 'Winger', [90, 88, 66, 68, 74, 40, 42, 70, 30], 0.96, 0.91),
  ],
  [
    r('Ben', 'Striker', [76, 72, 80, 60, 70, 40, 74, 62, 35], 1.02, 1.05),
    r('Cyrus', 'Winger', [85, 86, 62, 72, 76, 45, 48, 74, 30], 0.96, 0.93),
    r('Suncity', 'Back', [60, 56, 55, 62, 58, 80, 88, 68, 74], 1.08, 1.12),
    r('Richie', 'Playmaker', [70, 70, 64, 82, 80, 52, 58, 72, 40], 0.99, 0.98),
    r('Anokye', 'Defender', [68, 66, 56, 64, 64, 76, 78, 74, 64], 1.04, 1.04),
    r('Damptey', 'Midfielder', [72, 72, 68, 74, 70, 62, 66, 80, 45], 1.01, 1.0),
  ],
];

/** A rating as a multiplier: 50 is 1.0, 99 is about 1 + span / 2, 1 about 1 - span / 2. */
export const boost = (rating: number, span: number) => 1 + ((rating - 50) / 98) * span;

/** All twelve, in the order above. A player's number here is his for good, whichever side he is picked for. */
export const ROSTER: readonly Ratings[] = squads.flat();
export const SIDE = squads[0]!.length;
/** A choice of six that makes sense: six different people who exist. */
export const picked = (raw: unknown): raw is number[] => Array.isArray(raw) && raw.length === SIDE && new Set(raw).size === SIDE && raw.every((i) => Number.isInteger(i) && i >= 0 && i < ROSTER.length);
/** Put your six on your side and everyone else on theirs. Returns who now stands in each of the twelve places. */
export function arrange(mine: readonly number[]): number[] {
  const order = [...mine, ...ROSTER.map((_, i) => i).filter((i) => !mine.includes(i))];
  squads[0]!.splice(0, SIDE, ...order.slice(0, SIDE).map((i) => ROSTER[i]!));
  squads[1]!.splice(0, SIDE, ...order.slice(SIDE).map((i) => ROSTER[i]!));
  return order;
}
