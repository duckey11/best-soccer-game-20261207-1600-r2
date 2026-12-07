// Team AI: teammates hold formation and make off-ball runs, opponents
// press the carrier, the keeper guards the line and dives at shots.
// The same brain drives both teams; the home side is only overridden
// by the human-controlled player (and by autopilot in ?sim= matches).
import {
  PITCH, WALK_SPEED, SPRINT_SPEED, TIRED_BELOW, TIRED_SPEED,
  KEEPER_SPEED, KEEPER_DIVE_SPEED, SHOT_MAX_RANGE, SHOT_ERR, AI_SHOT_COOLDOWN,
} from './config.js';
import { kickBall } from './physics.js';

export function makeAiState() {
  return {
    timer: 0,
    homeShotCd: 0,
    awayShotCd: 0,
    homePassCd: 0,
    awayPassCd: 0,
    counterT: 0, // counter-lightning window after winning the ball
    counterTeam: null,
  };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return;
  const s = Math.min(speed, d / dt);
  p.x += (dx / d) * s * dt;
  p.y += (dy / d) * s * dt;
  p.face = Math.atan2(dy, dx);
  // Nobody walks behind their own goal line with the ball: carriers
  // stay inside the pitch, everyone else stays near it.
  p.x = Math.max(PITCH.x - 30, Math.min(PITCH.x + PITCH.w + 30, p.x));
  p.y = Math.max(PITCH.y - 30, Math.min(PITCH.y + PITCH.h + 30, p.y));
}

function tiredMul(p) {
  return p.stamina < TIRED_BELOW ? TIRED_SPEED : 1;
}

// The goal a team attacks: right for home in half 1, left in half 2.
export function attackGoalX(state, team) {
  const homeAttacksRight = state.half === 1;
  if (team === 'home') return homeAttacksRight ? PITCH.x + PITCH.w : PITCH.x;
  return homeAttacksRight ? PITCH.x : PITCH.x + PITCH.w;
}

export function ownGoalX(state, team) {
  return attackGoalX(state, team === 'home' ? 'away' : 'home');
}

function nearestTo(players, x, y) {
  let best = null;
  let bd = 1e9;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Choose a pass target: the teammate best aligned with `dir` and open.
export function choosePassTarget(state, carrier, dirX, dirY) {
  const team = state[carrier.team === 'home' ? 'homePlayers' : 'awayPlayers'];
  let best = null;
  let bestScore = -1e9;
  for (const mate of team) {
    if (mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 620) continue;
    const align = (dx * dirX + dy * dirY) / d;
    if (align < 0.15) continue;
    // Prefer forward, open teammates; penalise crowded ones.
    let open = 0;
    const foes = state[carrier.team === 'home' ? 'awayPlayers' : 'homePlayers'];
    for (const f of foes) if (dist(f.x, f.y, mate.x, mate.y) < 70) open -= 1;
    const forward = carrier.team === 'home'
      ? (state.half === 1 ? mate.x - carrier.x : carrier.x - mate.x)
      : (state.half === 1 ? carrier.x - mate.x : mate.x - carrier.x);
    const score = align * 100 + forward * 0.25 + open * 22 - d * 0.05;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// A player receives a pass: mark them as the next carrier target.
export function receivePass(state, target) {
  state.passTarget = target;
}

// One AI tick for a whole team. `controlled` is the human player (home
// only); autopilot passes null and the AI runs both sides.
export function stepTeamAi(state, team, dt, controlled, rng) {
  const players = team === 'home' ? state.homePlayers : state.awayPlayers;
  const foes = team === 'home' ? state.awayPlayers : state.homePlayers;
  const ball = state.ball;
  const hasBall = ball.owner && ball.owner.team === team;
  const loose = !ball.owner;
  const gx = attackGoalX(state, team);
  const gy = PITCH.y + PITCH.h / 2;
  const surge = state.crowd.surgeT > 0;
  const spark = team === 'home' ? state.draft.spark : state.awaySpark;
  const counter = state.ai.counterTeam === team && state.ai.counterT > 0;

  for (const p of players) {
    if (p === controlled) continue;
    const speedBase = (WALK_SPEED * tiredMul(p)) * (surge ? 1.16 : 1) * (counter ? 1.12 : 1);
    if (p.index === 0) {
      stepKeeper(state, p, team, dt);
      continue;
    }
    if (hasBall && ball.owner === p) {
      stepCarrier(state, p, team, dt, rng, gx, gy, speedBase);
      continue;
    }
    // A pass is coming to this player: run onto the ball.
    if (loose && state.passTarget === p) {
      moveToward(p, ball.x, ball.y, speedBase * 1.15, dt);
      continue;
    }
    if (hasBall) {
      stepOffBall(state, p, team, dt, speedBase, gx, gy);
      continue;
    }
    if (loose) {
      // Loose ball: the nearest two chase, the rest hold shape.
      const near = nearestTo(players, ball.x, ball.y);
      const second = players.filter((q) => q !== near && q.index !== 0)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      if (p === near || p === second) {
        moveToward(p, ball.x, ball.y, speedBase * 1.05, dt);
        p.pressing = true;
      } else {
        moveToward(p, p.homeX, p.homeY, speedBase * 0.6, dt);
      }
      continue;
    }
    // Defending: nearest presses the carrier, the rest fall back to shape.
    const carrier = ball.owner;
    const presser = nearestTo(players.filter((q) => q.index !== 0), carrier.x, carrier.y);
    if (p === presser) {
      moveToward(p, carrier.x, carrier.y, speedBase * 1.08, dt);
      p.pressing = true;
      drainStamina(p, dt, 10);
    } else {
      // Fall back between the ball and our own goal, near the home spot.
      const ox = ownGoalX(state, team);
      const tx = p.homeX * 0.65 + (ox + (carrier.x - ox) * 0.35) * 0.35;
      const ty = p.homeY * 0.7 + carrier.y * 0.3;
      moveToward(p, tx, ty, speedBase * 0.7, dt);
    }
  }
  void spark;
}

function stepKeeper(state, p, team, dt) {
  const ball = state.ball;
  const gx = ownGoalX(state, team);
  const gy = PITCH.y + PITCH.h / 2;
  const lineX = gx === PITCH.x ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
  if (ball.owner === p) {
    // The keeper holds the ball briefly, then distributes it to a defender.
    p.holdT = (p.holdT || 0) + dt;
    if (p.holdT > 0.8) {
      p.holdT = 0;
      // Distribute to the open man: the defender or midfielder with the
      // most space around him, so the press cannot win it straight back.
      const mates = team === 'home' ? state.homePlayers : state.awayPlayers;
      const foes = team === 'home' ? state.awayPlayers : state.homePlayers;
      let target = null;
      let bestSpace = -1;
      for (const q of mates) {
        if (q.index < 1 || q.index > 8) continue;
        let nearest = 1e9;
        for (const f of foes) nearest = Math.min(nearest, Math.hypot(f.x - q.x, f.y - q.y));
        if (nearest > bestSpace) { bestSpace = nearest; target = q; }
      }
      if (target) {
        const spark = team === 'home' ? state.draft.spark : state.awaySpark;
        passTo(state, p, target, state.rng, spark);
      }
    }
    return;
  }
  p.holdT = 0;
  // A fast loose ball heading for our goal is a threat too, not just a shot:
  // a through ball rolling at the corner must be dived at as well.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const towardUs = gx === PITCH.x ? ball.vx < -150 : ball.vx > 150;
  const nearGoal = Math.abs(ball.x - gx) < 380;
  const threatening = ball.shot && ball.shotTeam !== team;
  const looseThreat = !ball.owner && !ball.shot && ballSpeed > 150 && towardUs && nearGoal;
  if (threatening || looseThreat) {
    // A shot is coming: dive at the line where it will cross. The keeper
    // guesses, so the dive point carries an error: some shots beat him.
    const t = ball.vx !== 0 ? (lineX - ball.x) / ball.vx : 9;
    const crossY = ball.y + ball.vy * Math.max(0, Math.min(t, 1.2)) + (ball.keeperErr || 0);
    const targetY = Math.max(gy - 95, Math.min(gy + 95, crossY));
    moveToward(p, lineX, targetY, KEEPER_DIVE_SPEED, dt);
    p.diveT = 0.5;
    return;
  }
  // Otherwise shuffle along the line, tracking the ball's angle — more
  // closely when the ball is near our goal.
  const nearOwnGoal = Math.abs(ball.x - gx) < 320;
  const trackY = gy + (ball.y - gy) * (nearOwnGoal ? 0.6 : 0.35);
  const tx = lineX + (gx === PITCH.x ? 14 : -14);
  moveToward(p, tx, trackY, KEEPER_SPEED * 0.7, dt);
  if (p.diveT > 0) p.diveT -= dt;
}

function stepCarrier(state, p, team, dt, rng, gx, gy, speedBase) {
  const ball = state.ball;
  const dGoal = dist(p.x, p.y, gx, gy);
  const cdKey = team === 'home' ? 'homeShotCd' : 'awayShotCd';
  const passKey = team === 'home' ? 'homePassCd' : 'awayPassCd';
  const spark = team === 'home' ? state.draft.spark : state.awaySpark;
  // Very close to goal: shoot now, never walk the ball over the line.
  // Still respects the team's shot cooldown, so one chance per spell.
  if (dGoal < 70 && state.ai[cdKey] <= 0) {
    shootAtGoal(state, p, team, rng, spark);
    state.ai[cdKey] = AI_SHOT_COOLDOWN + rng() * 2.0;
    return;
  }
  // Shoot when close, with a cooldown so matches stay low-scoring.
  if (dGoal < SHOT_MAX_RANGE && state.ai[cdKey] <= 0 && rng() < dt * 0.28) {
    shootAtGoal(state, p, team, rng, spark);
    state.ai[cdKey] = AI_SHOT_COOLDOWN + rng() * 2.0;
    return;
  }
  // Or pass when a defender is close, or the carrier has held it long.
  const foes = team === 'home' ? state.awayPlayers : state.homePlayers;
  const nearestFoe = nearestTo(foes, p.x, p.y);
  const pressured = nearestFoe && dist(nearestFoe.x, nearestFoe.y, p.x, p.y) < 55;
  if ((pressured || rng() < dt * 0.35) && state.ai[passKey] <= 0) {
    const dirX = gx - p.x;
    const dirY = gy - p.y;
    const d = Math.hypot(dirX, dirY) || 1;
    const target = choosePassTarget(state, p, dirX / d, dirY / d);
    if (target) {
      passTo(state, p, target, rng, spark);
      state.ai[passKey] = 0.9 + rng() * 0.8;
      return;
    }
  }
  // Dribble toward goal, drifting away from the nearest defender.
  let tx = gx;
  let ty = gy + (p.y < gy ? -30 : 30);
  if (nearestFoe) {
    const away = Math.atan2(p.y - nearestFoe.y, p.x - nearestFoe.x);
    tx = p.x + Math.cos(away) * 60 + (gx - p.x) * 0.3;
    ty = p.y + Math.sin(away) * 60;
  }
  moveToward(p, tx, ty, speedBase * 0.92, dt);
  drainStamina(p, dt, 2);
  void ball;
}

function stepOffBall(state, p, team, dt, speedBase, gx, gy) {
  // Teammates hold formation but two attackers make runs toward goal.
  const isForward = p.index >= 9;
  const ball = state.ball;
  if (isForward && ball.owner) {
    const lane = p.index === 9 ? -1 : 1;
    const runX = gx + (gx > PITCH.x + PITCH.w / 2 ? -140 : 140);
    const runY = gy + lane * 95;
    const d = dist(p.x, p.y, runX, runY);
    if (d > 60) {
      moveToward(p, runX, runY, speedBase * 1.1, dt);
      return;
    }
  }
  // Midfielders push up a little toward the ball; defenders stay home.
  const push = p.index >= 6 ? 0.35 : 0.12;
  const tx = p.homeX + (ball.x - p.homeX) * push;
  const ty = p.homeY + (ball.y - p.homeY) * push;
  moveToward(p, tx, ty, speedBase * 0.7, dt);
}

export function drainStamina(p, dt, rate) {
  p.stamina = Math.max(0, p.stamina - rate * dt);
}

export function regenStamina(p, dt, rate) {
  p.stamina = Math.min(100, p.stamina + rate * dt);
}

// A pass from `from` to `target`, with aim error from stamina and spark.
export function passTo(state, from, target, rng, spark) {
  const ball = state.ball;
  const errBase = 14 * (spark ? spark.passMul : 1);
  const tired = from.stamina < TIRED_BELOW ? 26 : 0;
  const surge = state.crowd.surgeT > 0 ? 0.45 : 1;
  const err = (errBase + tired) * surge;
  const leadX = target.x + (target.vx || 0) * 0.25;
  const leadY = target.y + (target.vy || 0) * 0.25;
  const tx = leadX + (rng() * 2 - 1) * err;
  const ty = leadY + (rng() * 2 - 1) * err;
  const d = dist(from.x, from.y, tx, ty);
  const speed = Math.min(560, 330 + d * 0.55);
  kickBall(ball, tx, ty, speed, 0, 0);
  ball.shot = false;
  ball.shotTeam = null;
  state.passTarget = target;
  state.lastPasser = from;
  state.audioKick(false);
}

// A shot at the opponent's goal, with aim error and optional wind curve.
export function shootAtGoal(state, from, team, rng, spark) {
  const ball = state.ball;
  const gx = attackGoalX(state, team);
  const gy = PITCH.y + PITCH.h / 2;
  const mouth = 150;
  // About a third of shots miss the target outright: wide of the post.
  const wide = rng() < 0.35;
  const aimY = wide
    ? gy + (rng() < 0.5 ? -1 : 1) * (95 + rng() * 45)
    : gy + (rng() * 2 - 1) * (mouth / 2 - 14);
  const errBase = SHOT_ERR * (spark && spark.id === 'long-thunder' ? 0.7 : 1);
  const tired = from.stamina < TIRED_BELOW ? 22 : 0;
  const surge = state.crowd.surgeT > 0 ? 0.6 : 1;
  const err = (errBase + tired) * surge;
  const tx = gx + (rng() * 2 - 1) * err * 0.4;
  const ty = aimY + (rng() * 2 - 1) * err;
  const power = 560 * (spark && spark.id === 'long-thunder' ? 1.25 : 1);
  const rise = 55 + rng() * 40; // the shot rises: it reads as a rising shot
  const spin = state.weather === 'wind' ? (rng() * 2 - 1) * 90 : 0;
  kickBall(ball, tx, ty, power, rise, spin);
  ball.shot = true;
  ball.shotTeam = team;
  ball.keeperErr = (rng() * 2 - 1) * 40; // the keeper's guess is off by this much
  state.shots[team] += 1;
  state.audioKick(true);
}
