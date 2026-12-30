import { MathUtils, Vector3 } from 'three';
import { FIELD, PLAYER_R, type State } from '../../game/sim';
import { wx, wz } from './kit';
import { pose, type Person } from './people';

// Only the displayed ball moves during the dead ball. A quick restart can
// interrupt any stage and the spectator still walks back to their spot.
export function ballReturn() {
  let fan: Person | undefined, facing = 0;
  const home = new Vector3(), stop = new Vector3();
  const reset = () => {
    if (!fan) return;
    fan.root.position.copy(home);
    fan.root.rotation.y = facing;
    pose(fan, {});
    fan = undefined;
  };
  function update(crowd: Person[], s: State, ball: Vector3, dt: number) {
    if (s.phase !== 'gutter') {
      if (!fan) return;
      const at = fan.root.position, remaining = at.distanceTo(home);
      if (remaining <= .02) return reset();
      at.lerp(home, Math.min(1, dt * 3 / remaining));
      pose(fan, { speed: 3, stride: -remaining * 4 });
      return fan;
    }
    if (!fan) {
      let distance = Infinity;
      for (const p of crowd) {
        if (p.root.userData.sitting || p.root.position.x >= wx(0)) continue;
        const d = p.root.position.distanceToSquared(ball);
        if (d < distance) { distance = d; fan = p; }
      }
      if (!fan) return;
      home.copy(fan.root.position);
      facing = fan.root.rotation.y;
      stop.set(ball.x - .48, 0, ball.z - .12);
    }
    const t = 1 - s.timer / (s.kickoff === 0 ? 1.8 : 1);
    const travel = MathUtils.smoothstep(t, 0, .48);
    const back = MathUtils.smoothstep(t, .72, 1);
    const stride = (travel - back) * home.distanceTo(stop);
    fan.root.position.lerpVectors(home, stop, travel - back);
    fan.root.rotation.y = MathUtils.lerp(facing, Math.PI / 2, travel - back);
    const kick = MathUtils.clamp((t - .36) / .4, 0, 1);
    pose(fan, { speed: 3 * Math.sin(Math.PI * (travel - back)), stride: stride * 4, kick });
    const flight = MathUtils.clamp((t - .6) / .4, 0, 1);
    ball.x = MathUtils.lerp(ball.x, wx(PLAYER_R + 1.2), flight);
    ball.y = .13 + .34 * 4 * flight * (1 - flight);
    ball.z = MathUtils.lerp(ball.z, wz(MathUtils.clamp(s.ball.pos.y, 8, FIELD.h - 8)), flight);
    return fan;
  }
  return { reset, update };
}
