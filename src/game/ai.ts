// What every player you are not controlling does.
import { FIELD, GOAL, type Player, type State, type Team, type Style, goalY, isKeeper, nearest, passTo, throughTo, ratings, shoot, tackle, chip, skill, helper } from './sim';
import { difficulty, place } from './rules';
import { v, add, sub, mul, len, dist, norm, rotate, clamp, type Vec } from './vec';

const go = (p: Player, to: Vec, slow = 8) => { const d = sub(to, p.pos); p.aiMove = len(d) < 1 ? v() : mul(norm(d), Math.min(1, len(d) / slow)); };
const pressure = (s: State, p: Player) => Math.min(...s.players.filter((o) => o.team !== p.team).map((o) => dist(o.pos, p.pos)));

export function think(s: State, p: Player) {
  const lvl = difficulty[s.level];
  const ball = s.ball, owner = ball.owner;
  const attackY = goalY((1 - p.team) as Team);
  const ownY = goalY(p.team);
  const dir = p.team === 0 ? -1 : 1;
  // your tactics are yours; the computer brings its own, a friend's teammates play it balanced
  const ours = p.team === 0;
  const size = p.team === 1 ? s.rules.away ?? s.rules.teamSize : s.rules.teamSize;
  const tactics = ours ? s.rules : s.friend ? undefined : s.rules.foe;
  const role = place(size, tactics?.formation ?? 0, p.slot), guard = tactics?.defence ?? 0, plan = tactics?.attack ?? 0;

  if (owner === p) {
    const goal = v(FIELD.w / 2, attackY);
    const range = dist(p.pos, goal);
    const inFront = (attackY - p.pos.y) * dir > 3;
    const lined = Math.abs(p.pos.x - goal.x) < range * 0.75;
    if (inFront && lined && range < 48 && s.rand() < 0.75) {
      // now and then a placed or a driven one
      const pick = s.rand(), style: Style | undefined = pick < 0.15 ? 'finesse' : pick < 0.3 ? 'low' : undefined;
      shoot(s, p, rotate(norm(sub(goal, p.pos)), (s.rand() - 0.5) * 2 * lvl.aim), 0.3 + s.rand() * 0.5, style);
      return;
    }
    // a man in the road: lift it over them, or go past with a move
    const foes = s.players.filter((o) => o.team !== p.team);
    const inRoad = foes.some((o) => { const d = dist(o.pos, p.pos); return d < 17 && d > 5 && ((o.pos.x - p.pos.x) * (goal.x - p.pos.x) + (o.pos.y - p.pos.y) * (goal.y - p.pos.y)) / (d * range || 1) > 0.9; });
    const cheek = 0.12 * (p.team === 0 || s.friend ? 1 : lvl.tackle);
    if (inRoad && inFront && range > 26 && range < 56 && s.rand() < cheek) { chip(s, p, norm(sub(goal, p.pos))); return; }
    const close = foes.find((o) => dist(o.pos, p.pos) < 11);
    if (close && p.wait <= 0 && s.rand() < cheek * 1.6) {
      const away = norm(sub(p.pos, close.pos)), on = norm(sub(goal, p.pos));
      if (skill(s, p, s.rand() < 0.4 ? on : norm(add(on, mul(v(-on.y, on.x), away.x * -on.y + away.y * on.x > 0 ? 1.4 : -1.4))))) return;
    }
    const mate = nearest(s, p.team, goal, p);
    // crowded from one side: hold them off with the body
    if (close && p.guard <= 0 && s.rand() < 0.12) p.guard = 0.7;
    if (pressure(s, p) < (plan === 1 ? 19 : 11) && mate.team === p.team && mate !== p && pressure(s, mate) > 9 && s.rand() < (plan === 1 ? 0.8 : 0.55)) {
      if (plan === 2 && (mate.pos.y - p.pos.y) * dir > 6) throughTo(s, p, sub(mate.pos, p.pos), dist(mate.pos, p.pos) > 34);
      else passTo(s, p, sub(mate.pos, p.pos));
      return;
    }
    // Dribble to a shooting spot, curving away from the closest defender.
    const spot = v(clamp(p.pos.x, FIELD.w / 2 - 18, FIELD.w / 2 + 18), attackY - dir * 26);
    let move = norm(sub(spot, p.pos));
    const foe = nearest(s, (1 - p.team) as Team, p.pos);
    if (dist(foe.pos, p.pos) < 16) move = norm(add(move, mul(norm(sub(p.pos, foe.pos)), 0.9)));
    p.aiMove = move;
    return;
  }

  const post = v(FIELD.w / 2, ownY);
  if (isKeeper(s, p) && !(owner?.team === p.team)) return keep(s, p, post);
  // The keeper follows the goal-line routine above. An outfielder must
  // still chase a loose ball just beyond the keeper's reach.
  const closest = nearest(s, p.team, ball.pos);
  const chaser = isKeeper(s, closest) ? nearest(s, p.team, ball.pos, closest) : closest;
  const isBack = role.back;
  // the second presser is being steered by a button: leave them to it
  if (p === helper(s, p.team)) return;
  // A shot coming our way: step into its path.
  if (!owner && len(ball.vel) > 30 && (ownY - ball.pos.y) * ball.vel.y > 0 && (isBack || chaser === p)) {
    const path = norm(ball.vel), rel = sub(p.pos, ball.pos);
    const along = rel.x * path.x + rel.y * path.y;
    if (along > 0) { p.think = 0.05; return go(p, add(ball.pos, mul(path, along)), 1); }
  }

  // One back player on each side stays home, between the ball and our goal.
  if (isBack && !(chaser === p && dist(ball.pos, post) < 34)) {
    const soon = add(ball.pos, mul(ball.vel, 0.12));
    const off = clamp(dist(soon, post) * 0.22, s.rules.noKeeperRadius + 1.5, 24);
    p.think = 0.08;
    // two or more at the back stand side by side, not on top of each other
    return go(p, add(add(post, mul(norm(sub(soon, post)), off)), v((role.across - 0.5) * 30, 0)), 3);
  }

  if (!owner) {
    if (chaser === p) return go(p, add(ball.pos, mul(ball.vel, 0.25)), 1);
  } else if (owner.team !== p.team) {
    const lead = add(ball.pos, mul(owner.vel, 0.18));
    // sit back: nobody goes out to meet them until they are well into your half
    if (guard === 2 && chaser === p && dist(ball.pos, post) > 92) return go(p, add(post, mul(norm(sub(ball.pos, post)), 58)), 3);
    if (chaser === p) {
      // Shepherd: stay goal side and hold them up, and nip in when the touch runs long.
      const loose = dist(owner.pos, ball.pos) > 1.32 + lvl.wait * .08;
      go(p, add(lead, mul(norm(sub(post, lead)), loose || dist(p.pos, lead) < 8 ? 0.5 : 7)), 1);
      // Put a foot in when the ball is showing: run long, or on our side of them. Never through their back.
      const near = dist(p.pos, ball.pos), showing = loose || near < dist(p.pos, owner.pos) - .75;
      const through = norm(sub(owner.pos, p.pos)), behind = through.x * owner.face.x + through.y * owner.face.y > 0.5;
      if (p.team === 1 && !s.friend && showing && !behind && near < 9.5 && s.rand() < 0.3 * lvl.tackle) { p.face = norm(sub(ball.pos, p.pos)); tackle(s, p); }
      return;
    }
    // Double up: the next man closes the straight road to goal, which leaves someone free to pass to.
    const spare = s.players.filter((o) => o.team === p.team && o !== chaser && !isKeeper(s, o));
    const cover = spare.sort((x, y) => dist(x.pos, ball.pos) - dist(y.pos, ball.pos))[0];
    // high press: the second one goes for the ball too, wherever it is
    if (p === cover && guard === 1) { p.think = Math.min(p.think, 0.12); return go(p, lead, 1); }
    if (p === cover && lvl.double && dist(ball.pos, post) < 95) { p.think = Math.min(p.think, 0.15); return go(p, add(lead, mul(norm(sub(post, lead)), Math.min(15, dist(ball.pos, post) * 0.45))), 2); }
    // everyone else picks up whoever is waiting for the ball
    const free = s.players.filter((o) => o.team !== p.team && o !== owner).sort((x, y) => dist(x.pos, post) - dist(y.pos, post))[0];
    if (free) return go(p, add(free.pos, mul(norm(sub(post, free.pos)), 8)));
    return go(p, add(post, mul(norm(sub(ball.pos, post)), Math.max(s.rules.noKeeperRadius + 14, dist(ball.pos, post) * 0.6))));
  }

  // Support: spread into space ahead of or behind the ball.
  const running = s.runs[p.team] > 0 && owner?.team === p.team;
  let lane = FIELD.w * role.across;
  if (plan === 3) lane = lane < FIELD.w / 2 - 1 ? 9 : lane > FIELD.w / 2 + 1 ? FIELD.w - 9 : lane;
  const forward = owner?.team === p.team || role.front; // with the ball, make a run
  let reach = !forward ? -16 : role.front ? 26 : 10; // the middle line stays closer to the ball
  if (plan === 1) reach = forward ? 15 : -12; else if (plan === 2 && forward) reach += 20;
  if (running) reach = 48; // told to go: get in behind
  const y = clamp(ball.pos.y + dir * reach, GOAL.inset + 14, FIELD.h - GOAL.inset - 14);
  // offer a clear ball: not on top of the carrier, and away from the nearest marker
  let x = Math.abs(lane - ball.pos.x) < 18 ? ball.pos.x + (ball.pos.x > FIELD.w / 2 ? -1 : 1) * (plan === 1 ? 17 : 22) : lane;
  const marker = nearest(s, (1 - p.team) as Team, v(x, y));
  if (dist(marker.pos, v(x, y)) < 12) x += x > marker.pos.x ? 12 : -12;
  go(p, v(clamp(x, 8, FIELD.w - 8), y));
}

/** The keeper: narrow the angle, read the shot, then spring across to meet it. */
function keep(s: State, p: Player, post: Vec) {
  const ball = s.ball, out = p.team === 0 ? -1 : 1; // direction off their line, into the pitch
  const coming = !ball.owner && len(ball.vel) > 30 && ball.vel.y * out < 0;
  const hands = ratings(p).keeping;
  if (coming && Math.abs(ball.pos.y - post.y) < 55) {
    p.think = 0.03; p.react += 0.03;
    if (p.react < 0.3 - hands * 0.0022) { p.aiMove = v(); return; } // the moment it takes to read it
    const line = post.y + out * 4, t = (line - ball.pos.y) / ball.vel.y;
    const x = clamp(ball.pos.x + ball.vel.x * t, post.x - GOAL.half - 2, post.x + GOAL.half + 2);
    if (t < 0.3 && Math.abs(x - p.pos.x) > 2) { p.face = v(Math.sign(x - p.pos.x), 0); tackle(s, p); } // dive
    return go(p, v(x, line), 1);
  }
  p.react = 0; p.think = 0.1;
  // come off the line a little, more when an attacker is through alone
  const near = dist(ball.pos, post) < 34 && ball.owner !== null;
  go(p, add(post, mul(norm(sub(ball.pos, post)), near ? 9 : 5)), 3);
}
