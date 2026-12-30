/**
 * Watches how long each picture takes and says when to draw less.
 * A screen that shows 120 or 144 pictures a second is held to about 60 or 72; one that shows 90 is left alone.
 */
export const tooSoon = (sinceLast: number) => sinceLast < 10; // milliseconds

export function pacer(settle = 30, window = 60) {
  let frames = 0, spent = 0, rest = settle;
  return {
    /** Start again: after a change, the first pictures are slow whatever the phone. */
    restart() { frames = 0; spent = 0; rest = settle; },
    /** Give it the seconds since the last picture. True means: slower than about 48 a second, step down. */
    tick(took: number): boolean {
      if (took <= 0 || took > 1) return false; // paused, or the game was out of sight
      if (rest > 0) { rest--; return false; }
      spent += took; frames++;
      if (frames < window) return false;
      const slow = spent / frames > 1 / 48;
      frames = 0; spent = 0;
      return slow;
    },
  };
}
