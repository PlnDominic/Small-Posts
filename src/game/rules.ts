// House rules and tuning. Every "how we played it" choice lives here.
/** A goal target nobody reaches: the clock alone decides. */
export const TIMED = 99;
export const rules = {
  teamSize: 3, // players per side (try 4)
  away: undefined as number | undefined, // how many of the other side, if not the same (practice)
  goalsToWin: 3,
  matchSeconds: 150, // until "darkness"; a draw then means next goal wins
  noKeeper: true, // nobody may camp in their own goal mouth
  noKeeperRadius: 10,
  goalHalf: 5.6, // half the width of the goal
  pitch: 1, // which of the pitch sizes: 0 small, 1 medium, 2 big, 3 very big
  poles: 0, // what the goals are made of: 0 pipes and net, 1 bamboo sticks, 2 stones, 3 sandals, 4 old tyres, 5 bricks
  fouls: true,
  goalKick: true, // an attacker putting it past the goal line gives the defenders a kick
  penalty: 0, // 0: free kick only; else how far out a penalty is taken (15 feet is 15.2)
  keeper: false, // on: the back player of each side may stand in goal and dive
  gutter: true, // ball in the gutter: other side kicks it back in
  assist: false, // passes, control and shots helped along for people (the game turns it on unless you choose Manual)
  halfTime: true, // a break when half the time is gone, to rest and change players
  // your side's tactics
  formation: 0, // which of FORMATIONS for this many a side
  defence: 0, // 0 balanced, 1 high press, 2 sit back
  attack: 0, // 0 balanced, 1 short passing, 2 long balls, 3 down the wings
  foe: undefined as { formation: number; defence: number; attack: number } | undefined, // the computer's tactics
};
export type Rules = typeof rules;

export type Difficulty = 'small' | 'normal' | 'senior' | 'expert';
export const difficulty: Record<Difficulty, { label: string; speed: number; think: number; aim: number; tackle: number; block: number; double: boolean; wait: number }> = {
  small: { label: 'Small boys', speed: 0.82, think: 0.55, aim: 0.28, tackle: 0.55, block: 0.6, double: false, wait: 6 },
  normal: { label: 'Area boys', speed: 0.98, think: 0.28, aim: 0.15, tackle: 1.2, block: 3.5, double: true, wait: 3.2 },
  senior: { label: 'Big men', speed: 1.04, think: 0.19, aim: 0.09, tackle: 1.5, block: 4.5, double: true, wait: 2.8 },
  expert: { label: 'Legends', speed: 1.05, think: 0.11, aim: 0.035, tackle: 1.65, block: 8, double: true, wait: 1.8 },
};

/** The shapes on offer for each number a side, counted from the back. The first is what the computer plays. */
export const FORMATIONS: Record<number, readonly string[]> = {
  1: ['1'],
  2: ['1-1', '2-0', '0-2'],
  3: ['1-1-1', '1-2', '2-1'],
  4: ['1-2-1', '2-2', '3-1', '1-3'],
  5: ['2-1-2', '2-2-1', '1-3-1', '3-2'],
};
/** A player's place in the shape. Slot 0 is the furthest forward, the last slot the deepest. */
export function place(size: number, formation: number, slot: number) {
  const list = FORMATIONS[size] ?? FORMATIONS[5]!;
  const rows = list[formation % list.length]!.split('-').map(Number); // back first
  let left = size - 1 - slot, row = 0;
  while (row < rows.length - 1 && left >= rows[row]!) left -= rows[row++]!;
  return {
    back: rows.length > 1 && row === 0, front: rows.length > 1 && row === rows.length - 1,
    depth: rows.length > 1 ? row / (rows.length - 1) : 0.6, // 0 the back line, 1 the front
    across: (left + 0.5) / rows[row]!,
  };
}
