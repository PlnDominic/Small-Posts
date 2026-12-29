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

// Slot 0 takes the kickoff, the last slot stays back.
export const squads: Ratings[][] = [
  [
    r('Kofi', 'Striker', [72, 70, 86, 62, 74, 38, 68, 66, 35], 1.0, 1.02),
    r('Ekow', 'Winger', [88, 90, 64, 76, 80, 42, 44, 78, 30], 0.95, 0.92),
    r('Yaw', 'Back', [62, 58, 52, 66, 60, 84, 86, 72, 70], 1.07, 1.1),
    r('Fiifi', 'Playmaker', [68, 72, 66, 86, 84, 50, 55, 70, 40], 0.97, 0.96),
    r('Ato', 'Defender', [66, 64, 58, 68, 66, 78, 76, 76, 62], 1.03, 1.03),
  ],
  [
    r('Kojo', 'Striker', [76, 72, 80, 60, 70, 40, 74, 62, 35], 1.02, 1.05),
    r('Kwesi', 'Winger', [85, 86, 62, 72, 76, 45, 48, 74, 30], 0.96, 0.93),
    r('Nii', 'Back', [60, 56, 55, 62, 58, 80, 88, 68, 74], 1.08, 1.12),
    r('Selorm', 'Playmaker', [70, 70, 64, 82, 80, 52, 58, 72, 40], 0.99, 0.98),
    r('Ebo', 'Defender', [68, 66, 56, 64, 64, 76, 78, 74, 64], 1.04, 1.04),
  ],
];

/** A rating as a multiplier: 50 is 1.0, 99 is about 1 + span / 2, 1 about 1 - span / 2. */
export const boost = (rating: number, span: number) => 1 + ((rating - 50) / 98) * span;
