// House rules and tuning. Every "how we played it" choice lives here.
export const rules = {
  teamSize: 3, // players per side (try 4)
  goalsToWin: 3,
  matchSeconds: 150, // until "darkness"; a draw then means next goal wins
  noKeeper: true, // nobody may camp between their own two stones
  noKeeperRadius: 10,
  goalHalf: 6.5, // half the gap between the two stones
  fouls: true,
  goalKick: true, // an attacker putting it past the goal line gives the defenders a kick
  penalty: 0, // 0: free kick only; else how far out a penalty is taken (15 feet is 15.2)
  keeper: false, // on: the back player of each side may stand in goal and dive
  gutter: true, // ball in the gutter: other side kicks it back in
  carEvery: [35, 60] as [number, number], // seconds between passing cars
  goat: true,
};
export type Rules = typeof rules;

export type Difficulty = 'small' | 'normal' | 'senior' | 'expert';
export const difficulty: Record<Difficulty, { label: string; speed: number; think: number; aim: number; tackle: number; block: number; double: boolean; wait: number }> = {
  small: { label: 'Small boys', speed: 0.82, think: 0.55, aim: 0.28, tackle: 0.55, block: 0.6, double: false, wait: 6 },
  normal: { label: 'Area boys', speed: 0.93, think: 0.32, aim: 0.15, tackle: 0.9, block: 3.5, double: true, wait: 3.2 },
  senior: { label: 'Big men', speed: 0.98, think: 0.23, aim: 0.1, tackle: 1.1, block: 4.5, double: true, wait: 2.8 },
  expert: { label: 'Legends', speed: 1.08, think: 0.11, aim: 0.035, tackle: 1.65, block: 8, double: true, wait: 1.8 },
};
