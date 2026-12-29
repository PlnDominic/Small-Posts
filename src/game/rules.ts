// House rules and tuning. Every "how we played it" choice lives here.
export const rules = {
  teamSize: 3, // players per side (try 4)
  goalsToWin: 3,
  matchSeconds: 150, // until "darkness"; a draw then means next goal wins
  noKeeper: true, // nobody may camp between their own two stones
  noKeeperRadius: 10,
  keeper: false, // on: the back player of each side may stand in goal and dive
  gutter: true, // ball in the gutter: other side kicks it back in
  carEvery: [35, 60] as [number, number], // seconds between passing cars
  goat: true,
};
export type Rules = typeof rules;

export type Difficulty = 'small' | 'normal' | 'senior';
export const difficulty: Record<Difficulty, { label: string; speed: number; think: number; aim: number; tackle: number; block: number }> = {
  small: { label: 'Small boys', speed: 0.82, think: 0.55, aim: 0.28, tackle: 0.55, block: 0.6 },
  normal: { label: 'Area boys', speed: 0.93, think: 0.32, aim: 0.15, tackle: 0.9, block: 3.5 },
  senior: { label: 'Big men', speed: 1.02, think: 0.18, aim: 0.07, tackle: 1.3, block: 6 },
};
