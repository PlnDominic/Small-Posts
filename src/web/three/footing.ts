import { MathUtils, Quaternion, Vector3, type Bone } from 'three';
import type { Person } from './people';

const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3(), target = new Vector3();
const axis = new Vector3(), pole = new Vector3(), delta = new Vector3(), from = new Vector3();
const rotation = new Quaternion(), parent = new Quaternion(), boot = new Quaternion();

function aim(bone: Bone, start: Vector3, end: Vector3, goal: Vector3) {
  bone.parent!.getWorldQuaternion(parent);
  rotation.setFromUnitVectors(from.subVectors(end, start).normalize(), delta.subVectors(goal, start).normalize());
  rotation.multiply(parent).premultiply(parent.invert());
  bone.quaternion.premultiply(rotation);
}

// Solve in the recorded bend plane and preserve the boot's pitch through toe-off.
function reach(thigh: Bone, shin: Bone, foot: Bone) {
  hip.setFromMatrixPosition(thigh.matrixWorld);
  knee.setFromMatrixPosition(shin.matrixWorld);
  const a = hip.distanceTo(knee), b = knee.distanceTo(ankle);
  axis.subVectors(target, hip);
  const d = MathUtils.clamp(axis.length(), Math.abs(a - b) + .0001, a + b - .0001);
  axis.normalize();
  const along = (a*a + d*d - b*b) / (2*d);
  from.subVectors(ankle, hip).normalize();
  pole.subVectors(knee, hip);
  pole.addScaledVector(from, -pole.dot(from));
  if (pole.lengthSq() < 1e-8) return;
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  pole.multiplyScalar(Math.sqrt(Math.max(0, a*a - along*along))).addScaledVector(axis, along).add(hip);
  foot.getWorldQuaternion(boot);
  aim(thigh, hip, knee, pole);
  foot.getWorldPosition(ankle);
  knee.setFromMatrixPosition(shin.matrixWorld);
  aim(shin, knee, ankle, target);
  foot.quaternion.copy(shin.getWorldQuaternion(parent).invert()).multiply(boot);
}

export function footing() {
  const pins = [new Vector3(), new Vector3()];
  const locked = [false, false];
  return (p: Person, j: number, enabled: boolean, ball: Vector3 | null) => {
    if (!enabled) { locked[j] = false; return; }
    const side = j ? 'R' : 'L';
    const foot = p.bones[`foot${side}`], pin = pins[j];
    foot.getWorldPosition(ankle);
    const toe = from.set(0, -.095, .17).applyMatrix4(foot.matrixWorld);
    const height = Math.min(toe.y, delta.set(0, -.095, -.05).applyMatrix4(foot.matrixWorld).y);
    const touch = ball ? 1 - MathUtils.smoothstep(toe.distanceTo(ball), .16, .38) : 0;
    if (height > .088 || touch > .1) locked[j] = false;
    else if (!locked[j] && height < .052) { pin.copy(ankle); locked[j] = true; }
    target.copy(ankle);
    if (locked[j]) {
      delta.subVectors(pin, ankle).setY(0).clampLength(0, .075);
      target.addScaledVector(delta, 1 - MathUtils.smoothstep(height, .05, .088));
    }
    if (ball && touch) {
      // Stop the toe at the near surface of the ball.
      delta.subVectors(ball, toe).setY(0);
      const distance = delta.length();
      target.addScaledVector(delta.normalize(), MathUtils.clamp(distance - .13, -.08, .105) * touch);
    }
    target.y -= MathUtils.clamp(height, -.08, locked[j] ? .045 * (1 - MathUtils.smoothstep(height, .05, .088)) : 0);
    if (target.distanceToSquared(ankle) > 1e-6) reach(p.bones[`thigh${side}`], p.bones[`shin${side}`], foot);
  };
}
