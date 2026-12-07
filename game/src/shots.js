// Deterministic screenshot states: ?shot=kickoff|pass|shot|fulltime&seed=1
// sets the match to one exact, repeatable moment, so the four entry
// screenshots can be retaken byte-for-byte identical in framing.
import { PITCH } from './config.js';
import { createMatch } from './match.js';
import { CLUBS } from './teams.js';
import { SPARKS } from './tactics.js';

export const SHOT_NAMES = ['kickoff', 'pass', 'shot', 'fulltime'];

function baseMatch(seed, weather) {
  const state = createMatch({
    seed,
    mode: 'quick',
    homeClub: CLUBS[0], // Ember FC, red-orange
    awayClub: CLUBS[1], // Tide Rovers, teal-white
    weather,
    draft: { formation: '4-4-2', spark: SPARKS[2], halftimeSwitchUsed: false },
    autopilot: true,
    silent: true,
  });
  return state;
}

// Place every outfield player near their home spot with a little
// seeded jitter, so the scene reads as a live match, not a diagram.
function scatter(state, rng) {
  for (const p of [...state.homePlayers, ...state.awayPlayers]) {
    if (p.index === 0) continue;
    p.x = p.homeX + (rng() * 2 - 1) * 26;
    p.y = p.homeY + (rng() * 2 - 1) * 26;
  }
}

export function applyShotPreset(name, seed) {
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  if (name === 'kickoff') {
    const state = baseMatch(seed, 'rain');
    state.clockMin = 0;
    state.half = 1;
    state.phase = 'kickoff';
    state.phaseT = 0.4;
    state.message = '';
    state.messageT = 0;
    return state;
  }
  if (name === 'pass') {
    const state = baseMatch(seed, 'clear');
    state.clockMin = 23.4;
    state.half = 1;
    state.phase = 'play';
    scatter(state, rng);
    const passer = state.homePlayers[7];
    const target = state.homePlayers[9];
    passer.x = PITCH.x + PITCH.w * 0.42;
    passer.y = PITCH.y + PITCH.h * 0.62;
    target.x = PITCH.x + PITCH.w * 0.68;
    target.y = PITCH.y + PITCH.h * 0.3;
    passer.stamina = 62;
    state.controlled = passer;
    state.crowd.meter = 55;
    state.crowd.passStreak = 4;
    // A through ball, mid-flight, with its trail behind it.
    const ball = state.ball;
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w * 0.52;
    ball.y = PITCH.y + PITCH.h * 0.5;
    ball.vx = 380;
    ball.vy = -140;
    ball.trail = [];
    for (let i = 0; i < 12; i++) {
      ball.trail.push({ x: ball.x - ball.vx * 0.016 * i, y: ball.y - ball.vy * 0.016 * i, z: 0, a: 1 - i * 0.08 });
    }
    state.passTarget = target;
    state.lastPasser = passer;
    state.shots = { home: 2, away: 1 };
    return state;
  }
  if (name === 'shot') {
    const state = baseMatch(seed, 'night');
    state.clockMin = 67.2;
    state.half = 2;
    state.phase = 'play';
    state.score = { home: 1, away: 0 };
    scatter(state, rng);
    const shooter = state.homePlayers[10];
    shooter.x = PITCH.x + PITCH.w * 0.78;
    shooter.y = PITCH.y + PITCH.h * 0.42;
    state.controlled = shooter;
    shooter.stamina = 48;
    // The shot: rising, growing, its shadow lagging behind it.
    const ball = state.ball;
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w * 0.86;
    ball.y = PITCH.y + PITCH.h * 0.44;
    ball.vx = 520;
    ball.vy = -60;
    ball.vz = 60;
    ball.z = 26;
    ball.spin = 0;
    ball.shot = true;
    ball.shotTeam = 'home';
    ball.shadowLagX = -38;
    ball.shadowLagY = 5;
    ball.trail = [];
    for (let i = 0; i < 12; i++) {
      ball.trail.push({ x: ball.x - 34 * i * 0.5, y: ball.y + 4 * i * 0.5, z: 26 - i * 2, a: 1 - i * 0.08 });
    }
    // The keeper dives at the ball.
    const keeper = state.awayPlayers[0];
    keeper.x = PITCH.x + PITCH.w - 40;
    keeper.y = PITCH.y + PITCH.h / 2 - 52;
    keeper.diveT = 0.5;
    keeper.face = Math.PI;
    state.crowd.standing = true;
    state.crowd.standT = 3;
    state.crowd.meter = 82;
    state.crowd.passStreak = 6;
    state.shots = { home: 7, away: 4 };
    state.saves = { home: 2, away: 1 };
    return state;
  }
  if (name === 'fulltime') {
    const state = baseMatch(seed, 'clear');
    state.clockMin = 90;
    state.half = 2;
    state.phase = 'fulltime';
    state.phaseT = 1.5;
    state.score = { home: 2, away: 1 };
    state.shots = { home: 11, away: 8 };
    state.fouls = { home: 3, away: 5 };
    state.saves = { home: 3, away: 4 };
    state.passes = { home: 214, away: 188 };
    scatter(state, rng);
    // Celebration: the home side gathers around the ball at the centre.
    const ball = state.ball;
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w / 2;
    ball.y = PITCH.y + PITCH.h / 2;
    state.homePlayers.forEach((p, i) => {
      if (p.index === 0) return;
      const a = (i / 10) * Math.PI * 2;
      p.x = ball.x + Math.cos(a) * 70;
      p.y = ball.y + Math.sin(a) * 55;
    });
    state.crowd.waveT = 2.4;
    state.crowd.waveX = 1.2;
    state.crowd.standing = true;
    state.crowd.standT = 3;
    state.message = 'Full time: 2 - 1. Ember FC win!';
    state.messageT = 999;
    return state;
  }
  return baseMatch(seed, 'clear');
}
