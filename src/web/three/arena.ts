// The two street games' own ground: four corners' square and its four goals, and the things of the
// neighbourhood that "stay for you" is played among. Shown only while the State says so.
import * as THREE from 'three';
import { CORNER_GOALS, CORNER_COLOURS, HALF, SQUARE } from '../../game/corners';
import { YARD_THINGS } from '../../game/stay';
import type { Arena } from '../../game/street';
import { S, wx, wz, box, cyl } from './kit';
import { makeGoal } from './goal';
import { block, kiosk, motorbike } from './street';
import { plaster } from './textures';
import { tree } from './plants';

export function arenas(scene: THREE.Scene) {
  let square: THREE.Group | null = null, yard: THREE.Group | null = null;
  let goals: ReturnType<typeof makeGoal>[] = [];

  function buildSquare() {
    const g = new THREE.Group();
    const flat = (x0: number, y0: number, x1: number, y1: number, color: string) => {
      const m = box((x1 - x0) * S, 0.006, (y1 - y0) * S, color, wx((x0 + x1) / 2), 0.012, wz((y0 + y1) / 2), false);
      m.receiveShadow = true; g.add(m);
    };
    const t = 0.4, { x0, y0, x1, y1 } = SQUARE, white = '#efe6d3';
    flat(x0, y0, x1, y0 + t, white); flat(x0, y1 - t, x1, y1, white); flat(x0, y0, x0 + t, y1, white); flat(x1 - t, y0, x1, y1, white);
    goals = CORNER_GOALS.map((goal, i) => {
      const made = makeGoal();
      made.set(HALF * S);
      made.group.position.set(wx(goal.at.x), 0, wz(goal.at.y));
      made.group.rotation.y = Math.atan2(-goal.in.x, -goal.in.y); // the net runs away from the square
      g.add(made.group);
      // a stripe of its keeper's colour in front of each goal
      const mid = { x: goal.at.x + goal.in.x * 2.5, y: goal.at.y + goal.in.y * 2.5 };
      const w = goal.in.x ? 1 : HALF * 2, d = goal.in.x ? HALF * 2 : 1;
      flat(mid.x - w / 2, mid.y - d / 2, mid.x + w / 2, mid.y + d / 2, CORNER_COLOURS[i]!);
      return made;
    });
    return g;
  }

  function buildYard() {
    const g = new THREE.Group();
    YARD_THINGS.forEach((t, i) => {
      const x = wx(t.x), z = wz(t.y), w = t.w * S, d = t.d * S;
      if (t.kind === 'wall') g.add(block(w, t.h * S, d, plaster(i % 2 ? '#d9c9a0' : '#c9a57a'), x, (t.h * S) / 2, z));
      else if (t.kind === 'kiosk') g.add(kiosk(x, z, Math.PI / 2));
      else if (t.kind === 'bike') { const b = motorbike(x, z, '#1f4c8c'); b.rotation.y = Math.PI / 2; g.add(b); }
      else if (t.kind === 'tree') g.add(tree(x, z, 4.6, 40 + i));
      else g.add(cyl(w / 2, w / 2, t.h * S, '#2f6fa8', x, (t.h * S) / 2, z, 14), cyl(w / 2 + 0.03, w / 2 + 0.03, 0.06, '#1f4c70', x, t.h * S, z, 14));
    });
    return g;
  }

  return {
    set(a: Arena | undefined, poles = 0) {
      if (a?.kind === 'corners' && !square) scene.add((square = buildSquare()));
      if (a?.kind === 'yard' && !yard) scene.add((yard = buildYard()));
      if (square) square.visible = a?.kind === 'corners';
      if (yard) yard.visible = a?.kind === 'yard';
      if (a?.kind === 'corners') goals.forEach((g, i) => { g.set(HALF * S, poles); g.group.visible = !!a.open[i]; }); // whichever poles were picked
    },
    /** The net of whichever goal the ball has gone into, and every net's sway. */
    update(dt: number, ball: THREE.Vector3, hit: number) {
      if (!square?.visible) return;
      if (hit > 0) {
        let best = goals[0]!;
        for (const g of goals) if (g.group.position.distanceTo(ball) < best.group.position.distanceTo(ball)) best = g;
        best.strike(ball, hit);
      }
      goals.forEach((g) => g.update(dt, ball));
    },
  };
}
