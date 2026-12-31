// One small target a day against the computer, and how many days in a row you have met it.
export const DAILY = [
  { text: 'Win a match', met: (you: number, them: number) => you > them },
  { text: 'Score 3 goals in a match', met: (you: number) => you >= 3 },
  { text: 'Win by 2 goals', met: (you: number, them: number) => you - them >= 2 },
  { text: 'Win without conceding', met: (you: number, them: number) => you > them && them === 0 },
  { text: 'Score 2 goals in a match', met: (you: number) => you >= 2 },
];
export interface Record_ { day: number; streak: number }

/** Days since 1970 by GMT, which is Ghana's clock. */
export const today = (now = Date.now()) => Math.floor(now / 86_400_000);
export const challenge = (day: number) => DAILY[day % DAILY.length]!;
/** The streak still standing: it breaks when a whole day passes without one. */
export const streak = (r: Record_, day: number) => (day - r.day <= 1 ? r.streak : 0);
export function finish(r: Record_, day: number, you: number, them: number): Record_ {
  if (r.day === day || !challenge(day).met(you, them)) return r;
  return { day, streak: streak(r, day) + 1 };
}
