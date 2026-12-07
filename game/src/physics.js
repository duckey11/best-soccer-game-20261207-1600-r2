// Ball movement: friction, wind curve, goal-post bounce, rising shots.
// The ball has a height z (0 on the grass, up to ~46 at a shot's peak);
// its shadow lags behind while it rises, which reads as "rising" top-down.
import { PITCH, GOAL_MOUTH, BALL_FRICTION, BALL_FRICTION_RAIN } from './config.js';

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0, vy: 0,
    z: 0, vz: 0,
    spin: 0, // lateral curve while airborne (wind)
    owner: null, // player object carrying the ball, or null
    shot: false, // true while a shot is travelling
    shotTeam: null,
    trail: [], // fading positions for the motion trail
    shadowLagX: 0, shadowLagY: 0,
  };
}

// One physics step. `weather` is one of the WEATHERS ids; `wind` is -1..1.
export function stepBall(ball, dt, weather, wind) {
  if (ball.owner) {
    ball.x = ball.owner.x;
    ball.y = ball.owner.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.shot = false;
    pushTrail(ball);
    return;
  }
  const friction = weather === 'rain' ? BALL_FRICTION_RAIN : BALL_FRICTION;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  // Wind bends a rising shot sideways.
  if (ball.z > 4 && weather === 'wind') {
    ball.vx += ball.spin * wind * dt * 60;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: gravity pulls a rising ball back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 260 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.spin = 0;
      ball.shot = false;
    }
  }
  // Shadow lags behind a rising ball: the higher it flies, the further back.
  const lag = ball.z * 0.55;
  const sp = Math.hypot(ball.vx, ball.vy) || 1;
  ball.shadowLagX = -(ball.vx / sp) * lag;
  ball.shadowLagY = -(ball.vy / sp) * lag;
  bounceOffPosts(ball);
  pushTrail(ball);
}

function pushTrail(ball) {
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, a: 1 });
  if (ball.trail.length > 14) ball.trail.shift();
  for (const t of ball.trail) t.a *= 0.86;
}

// Posts at the four goal corners: the ball bounces off them.
export function bounceOffPosts(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  const top = cy - GOAL_MOUTH / 2;
  const bottom = cy + GOAL_MOUTH / 2;
  const posts = [
    { x: PITCH.x, y: top }, { x: PITCH.x, y: bottom },
    { x: PITCH.x + PITCH.w, y: top }, { x: PITCH.x + PITCH.w, y: bottom },
  ];
  for (const p of posts) {
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 13 && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.55;
        ball.vy *= 0.55;
        ball.x = p.x + nx * 13;
        ball.y = p.y + ny * 13;
      }
    }
  }
}

// Kick the ball toward (tx, ty) at `speed`, optionally rising (shot).
export function kickBall(ball, tx, ty, speed, rise, spin) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = rise || 0;
  ball.z = 0;
  ball.spin = spin || 0;
  ball.owner = null;
  ball.shot = rise > 0;
  ball.trail = [];
}

// Has the ball fully crossed a goal line inside the mouth?
// Only a free ball counts: a carried ball is not a goal, and a player
// cannot walk the ball over the line. Which goal belongs to whom flips
// at half-time: `homeAttacksRight` is true in the first half.
export function goalCheck(ball, homeAttacksRight = true) {
  if (ball.owner) return null;
  const cy = PITCH.y + PITCH.h / 2;
  const top = cy - GOAL_MOUTH / 2;
  const bottom = cy + GOAL_MOUTH / 2;
  if (ball.z > 30) return null; // a ball flying high over the bar is not a goal
  if (ball.x > PITCH.x + PITCH.w + 6 && ball.y > top && ball.y < bottom) return homeAttacksRight ? 'home' : 'away';
  if (ball.x < PITCH.x - 6 && ball.y > top && ball.y < bottom) return homeAttacksRight ? 'away' : 'home';
  return null;
}

// Keep the ball inside the arena: out over the touchlines comes back in
// as a throw-in spot (the nearest point on the line); behind the goal
// outside the mouth it bounces off the back netting.
export function keepBallInPlay(ball) {
  const m = 26; // margin outside the pitch where the ball may travel
  if (ball.y < PITCH.y - m) { ball.y = PITCH.y - m; ball.vy = Math.abs(ball.vy) * 0.4; }
  if (ball.y > PITCH.y + PITCH.h + m) { ball.y = PITCH.y + PITCH.h + m; ball.vy = -Math.abs(ball.vy) * 0.4; }
  if (ball.x < PITCH.x - GOAL_MOUTH * 0 && ball.x < PITCH.x - 40) { ball.x = PITCH.x - 40; ball.vx = Math.abs(ball.vx) * 0.4; }
  if (ball.x > PITCH.x + PITCH.w + 40) { ball.x = PITCH.x + PITCH.w + 40; ball.vx = -Math.abs(ball.vx) * 0.4; }
}
