// Match state: clock, score, halves, kickoff, goals, free kicks,
// the penalty shootout, the cup ladder, and the full-time whistle.
// The engine is pure logic over the state object: it can run at 60 Hz
// on screen, or thousands of steps a second inside a simulation.
import {
  PITCH, GAME_MIN_PER_SEC, HALF_MIN, FULL_MIN, GOAL_MOUTH,
  WALK_SPEED, SPRINT_SPEED, SPRINT_DRAIN, PRESS_DRAIN, REST_REGEN,
  TIRED_BELOW, TIRED_SPEED, TACKLE_RADIUS, TACKLE_RATE, FOUL_RATE,
  GOAL_CELEBRATE, FULLTIME_HOLD, SURGE_SPEED, KEEPER_SAVE_REACH,
} from './config.js';
import { makeRng, pick, range } from './random.js';
import { makeBall, stepBall, goalCheck, keepBallInPlay } from './physics.js';
import { CLUBS, FORMATIONS, buildTeam } from './teams.js';
import { SPARKS } from './tactics.js';
import { makeAiState, stepTeamAi, choosePassTarget, passTo, shootAtGoal, attackGoalX, ownGoalX, drainStamina, regenStamina } from './ai.js';
import { makeCrowd, crowdOnPass, crowdOnShot, crowdOnLostBall, crowdOnGoal, crowdTriggerSurge, crowdStep, crowdSurgeActive } from './crowd.js';
import { moveVector, inputSprinting, inputPassPressed, inputShootPressed, inputSurgePressed } from './input.js';

const noop = () => {};

export function createMatch(opts) {
  const seed = opts.seed || 1;
  const rng = makeRng(seed);
  const homeClub = opts.homeClub || CLUBS[0];
  const awayClub = opts.awayClub || CLUBS[1];
  const weather = opts.weather || pick(rng, ['clear', 'rain', 'wind', 'night', 'snow', 'fog']);
  const wind = weather === 'wind' ? range(rng, -1, 1) : 0;
  const draft = opts.draft || { formation: '4-4-2', spark: SPARKS[0], halftimeSwitchUsed: false };
  const awaySpark = pick(rng, SPARKS);
  const awayFormation = pick(rng, Object.keys(FORMATIONS));
  const homePlayers = buildTeam(homeClub, draft.formation, true, rng);
  const awayPlayers = buildTeam(awayClub, awayFormation, false, rng);
  for (const p of homePlayers) p.team = 'home';
  for (const p of awayPlayers) p.team = 'away';

  const state = {
    seed, rng,
    mode: opts.mode || 'quick', // 'quick' | 'cup' | 'shootout'
    homeClub, awayClub,
    homePlayers, awayPlayers,
    draft, awaySpark, awayFormation,
    weather, wind,
    ball: makeBall(),
    crowd: makeCrowd(),
    ai: makeAiState(),
    clockMin: 0,
    half: 1,
    phase: 'kickoff', // kickoff | play | goal | halftime | freekick | fulltime | shootout
    phaseT: 0,
    score: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    fouls: { home: 0, away: 0 },
    saves: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    controlled: null,
    kickoffTeam: 'home',
    message: '',
    messageT: 0,
    goalScorer: null,
    foulSpot: null,
    foulTeam: null, // team that takes the free kick
    cupRound: opts.cupRound || 1,
    cupWins: opts.cupWins || 0,
    trophy: false,
    timeScale: opts.timeScale || 1,
    autopilot: !!opts.autopilot,
    silent: !!opts.silent,
    // Shootout state.
    shoot: null,
    // Audio hooks (wired by main.js; no-ops in simulation).
    audioKick: opts.audioKick || noop,
    audioWhistle: opts.audioWhistle || noop,
    audioCheer: opts.audioCheer || noop,
    audioSave: opts.audioSave || noop,
    audioSurge: opts.audioSurge || noop,
    passTarget: null,
    lastPasser: null,
    lastTouch: null,
    simDone: false,
    result: null,
  };
  state.controlled = homePlayers[9];
  if (state.mode === 'shootout') startShootout(state);
  else resetKickoff(state, 'home');
  return state;
}

export function resetKickoff(state, teamWithBall) {
  const spotsHome = FORMATIONS[state.draft.formation].spots;
  const spotsAway = FORMATIONS[state.awayFormation].spots;
  placeTeam(state.homePlayers, spotsHome, state.half === 1);
  placeTeam(state.awayPlayers, spotsAway, state.half === 2);
  const ball = state.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.trail = [];
  ball.shot = false;
  const takerTeam = teamWithBall === 'home' ? state.homePlayers : state.awayPlayers;
  const taker = takerTeam[9];
  taker.x = ball.x - 24;
  taker.y = ball.y;
  const mate = takerTeam[10];
  mate.x = ball.x + 24;
  mate.y = ball.y + 10;
  ball.owner = taker;
  taker.hasBall = true;
  state.passTarget = null;
  state.phase = 'kickoff';
  state.phaseT = 0;
  state.kickoffTeam = teamWithBall;
  updateControlled(state);
}

function placeTeam(players, spots, attackRight) {
  players.forEach((p, i) => {
    const s = spots[i];
    const fx = attackRight ? s[0] : 1 - s[0];
    p.homeX = PITCH.x + fx * PITCH.w;
    p.homeY = PITCH.y + s[1] * PITCH.h;
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0; p.vy = 0;
    p.hasBall = false;
    p.runTarget = null;
    p.diveT = 0;
    p.face = attackRight ? 0 : Math.PI;
  });
}

// The controlled player follows the ball: the carrier when we have it,
// the nearest player to the ball when it is loose or theirs.
export function updateControlled(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 'home') {
    state.controlled = ball.owner;
    return;
  }
  let best = null;
  let bd = 1e9;
  const tx = ball.owner ? ball.owner.x : ball.x;
  const ty = ball.owner ? ball.owner.y : ball.y;
  for (const p of state.homePlayers) {
    if (p.index === 0) continue;
    const d = Math.hypot(p.x - tx, p.y - ty);
    if (d < bd) { bd = d; best = p; }
  }
  state.controlled = best || state.homePlayers[9];
}

function setMessage(state, text, seconds) {
  state.message = text;
  state.messageT = seconds || 2.5;
}

// ------------------------------------------------------------------ play

export function stepMatch(state, input, dt) {
  const sdt = dt * state.timeScale;
  if (state.messageT > 0) state.messageT -= sdt;
  crowdStep(state.crowd, sdt);
  state.ai.timer += sdt;
  state.ai.homeShotCd = Math.max(0, state.ai.homeShotCd - sdt);
  state.ai.awayShotCd = Math.max(0, state.ai.awayShotCd - sdt);
  state.ai.homePassCd = Math.max(0, state.ai.homePassCd - sdt);
  state.ai.awayPassCd = Math.max(0, state.ai.awayPassCd - sdt);
  if (state.ai.counterT > 0) state.ai.counterT -= sdt;

  switch (state.phase) {
    case 'kickoff':
      state.phaseT += sdt;
      if (state.phaseT > 0.9) { state.phase = 'play'; state.phaseT = 0; }
      break;
    case 'play':
      stepPlay(state, input, sdt);
      break;
    case 'goal':
      state.phaseT += sdt;
      stepBall(state.ball, sdt, state.weather, state.wind);
      idlePlayers(state, sdt);
      if (state.phaseT > GOAL_CELEBRATE) {
        resetKickoff(state, state.lastConceded || 'away');
      }
      break;
    case 'freekick':
      state.phaseT += sdt;
      if (state.phaseT > 1.1) { state.phase = 'play'; state.phaseT = 0; }
      break;
    case 'halftime':
      // Waits for the player (Enter) or autopilot.
      if (state.autopilot) {
        state.phaseT += sdt;
        if (state.phaseT > 1.2) resumeSecondHalf(state);
      }
      break;
    case 'fulltime':
      state.phaseT += sdt;
      idlePlayers(state, sdt);
      if (state.phaseT > FULLTIME_HOLD && !state.simDone) {
        state.simDone = true;
        state.result = finalResult(state);
      }
      break;
    case 'shootout':
      stepShootout(state, input, sdt);
      break;
  }
}

function idlePlayers(state, dt) {
  for (const p of [...state.homePlayers, ...state.awayPlayers]) {
    const dx = p.homeX - p.x;
    const dy = p.homeY - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      p.x += (dx / d) * Math.min(60, d / dt) * dt;
      p.y += (dy / d) * Math.min(60, d / dt) * dt;
    }
  }
}

function stepPlay(state, input, dt) {
  // Clock.
  state.clockMin += GAME_MIN_PER_SEC * dt;
  if (state.half === 1 && state.clockMin >= HALF_MIN) {
    state.clockMin = HALF_MIN;
    state.phase = 'halftime';
    state.phaseT = 0;
    state.audioWhistle(true);
    setMessage(state, 'Half-time — change formation once, then press Enter', 999);
    return;
  }
  if (state.half === 2 && state.clockMin >= FULL_MIN) {
    state.clockMin = FULL_MIN;
    endMatch(state);
    return;
  }

  // Human control (skipped in autopilot: the AI runs the home side too).
  const ctrl = state.autopilot ? null : state.controlled;
  if (ctrl && state.ball.owner === ctrl) {
    stepHumanCarrier(state, ctrl, input, dt);
  } else if (ctrl) {
    stepHumanDefender(state, ctrl, input, dt);
  }
  if (input && inputSurgePressed(input)) {
    if (crowdTriggerSurge(state.crowd)) {
      state.audioSurge();
      setMessage(state, 'SURGE! The crowd lifts Ember for 10 seconds', 3);
    }
  }
  if (input && input.mouse && input.mouse.clicked) handleClick(state, input);

  // AI for both teams (home AI skips the controlled player).
  stepTeamAi(state, 'home', dt, ctrl, state.rng);
  stepTeamAi(state, 'away', dt, null, state.rng);

  // Ball physics and capture.
  stepBall(state.ball, dt, state.weather, state.wind);
  keepBallInPlay(state.ball);
  captureBall(state);
  tackleCheck(state, dt);

  // Goals.
  const goal = goalCheck(state.ball, state.half === 1);
  if (goal) {
    onGoal(state, goal);
    return;
  }
  // Ball out over the goal line but outside the mouth: goal kick.
  const ball = state.ball;
  if (!ball.owner && (ball.x < PITCH.x - 38 || ball.x > PITCH.x + PITCH.w + 38)) {
    goalKick(state);
    return;
  }
  if (!ball.owner && (ball.y < PITCH.y - 24 || ball.y > PITCH.y + PITCH.h + 24)) {
    throwIn(state);
  }
  updateControlled(state);
}

function stepHumanCarrier(state, p, input, dt) {
  const mv = moveVector(input);
  const sprint = inputSprinting(input);
  const surge = crowdSurgeActive(state.crowd) ? SURGE_SPEED : 1;
  let speed = WALK_SPEED * 0.92 * surge;
  if (p.stamina < TIRED_BELOW) speed *= TIRED_SPEED;
  if (sprint && p.stamina > 0) {
    speed = SPRINT_SPEED * surge;
    drainStamina(p, dt, SPRINT_DRAIN);
  } else {
    regenStamina(p, dt, REST_REGEN);
  }
  if (mv) {
    p.x += mv[0] * speed * dt;
    p.y += mv[1] * speed * dt;
    p.face = Math.atan2(mv[1], mv[0]);
    p.sprinting = sprint;
  } else {
    p.sprinting = false;
  }
  clampToPitch(p);
  if (inputPassPressed(input)) {
    const dir = mv || [Math.cos(p.face), Math.sin(p.face)];
    const target = choosePassTarget(state, p, dir[0], dir[1]);
    if (target) {
      passTo(state, p, target, state.rng, state.draft.spark);
      state.passes.home += 1;
    }
  }
  if (inputShootPressed(input)) {
    shootAtGoal(state, p, 'home', state.rng, state.draft.spark);
    crowdOnShot(state.crowd);
  }
}

function stepHumanDefender(state, p, input, dt) {
  const mv = moveVector(input);
  const sprint = inputSprinting(input);
  let speed = WALK_SPEED;
  if (p.stamina < TIRED_BELOW) speed *= TIRED_SPEED;
  if (sprint && p.stamina > 0) {
    speed = SPRINT_SPEED;
    drainStamina(p, dt, SPRINT_DRAIN);
    p.sprinting = true;
  } else {
    p.sprinting = false;
    regenStamina(p, dt, REST_REGEN * 0.7);
  }
  if (mv) {
    p.x += mv[0] * speed * dt;
    p.y += mv[1] * speed * dt;
    p.face = Math.atan2(mv[1], mv[0]);
    p.pressing = true;
  } else {
    p.pressing = false;
  }
  clampToPitch(p);
}

function clampToPitch(p) {
  p.x = Math.max(PITCH.x - 30, Math.min(PITCH.x + PITCH.w + 30, p.x));
  p.y = Math.max(PITCH.y - 30, Math.min(PITCH.y + PITCH.h + 30, p.y));
}

function handleClick(state, input) {
  const { clickX, clickY } = input.mouse;
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 'home') {
    const gx = attackGoalX(state, 'home');
    const gy = PITCH.y + PITCH.h / 2;
    const nearGoal = Math.abs(clickX - gx) < 90 && Math.abs(clickY - gy) < 130;
    if (nearGoal) {
      shootAtGoal(state, ball.owner, 'home', state.rng, state.draft.spark);
      crowdOnShot(state.crowd);
      return;
    }
    // Pass toward the click: the teammate nearest the click point.
    let best = null;
    let bd = 1e9;
    for (const mate of state.homePlayers) {
      if (mate === ball.owner) continue;
      const d = Math.hypot(mate.x - clickX, mate.y - clickY);
      if (d < bd) { bd = d; best = mate; }
    }
    if (best) {
      passTo(state, ball.owner, best, state.rng, state.draft.spark);
      state.passes.home += 1;
    }
  }
}

// A loose ball is collected by the nearest player who reaches it.
// A pass goes to its target first; a shot can be caught by the keeper.
function captureBall(state) {
  const ball = state.ball;
  if (ball.owner || ball.z > 26) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const players = [...state.homePlayers, ...state.awayPlayers];
  let best = null;
  let bd = 1e9;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const reach = p.index === 0 ? KEEPER_SAVE_REACH : 19;
    if (d < reach && d < bd) {
      // A fast ball only sticks to its intended target or a keeper.
      if (speed > 430 && p !== state.passTarget && p.index !== 0) continue;
      bd = d; best = p;
    }
  }
  if (!best) return;
  // Keeper save on a shot.
  if (ball.shot && best.index === 0 && ball.shotTeam !== best.team) {
    state.saves[best.team] += 1;
    state.audioSave();
    setMessage(state, 'Saved by ' + best.name + '!', 2);
    crowdOnLostBall(state.crowd);
  } else if (state.lastPasser && best.team === state.lastPasser.team && best === state.passTarget) {
    crowdOnPass(state.crowd);
    state.passes[best.team] += 1;
  } else if (ball.shot) {
    // A shot that hits a defender dies at their feet.
    crowdOnLostBall(state.crowd);
  }
  if (state.lastPasser && best.team !== state.lastPasser.team) {
    // Turnover: the other team wins it. Counter-lightning spark fires.
    if (best.team === 'home' && state.draft.spark.id === 'counter-lightning') {
      state.ai.counterT = 4;
      state.ai.counterTeam = 'home';
    }
    crowdOnLostBall(state.crowd);
  }
  ball.owner = best;
  best.hasBall = true;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.shot = false;
  state.lastTouch = best.team;
  state.passTarget = null;
  state.lastPasser = null;
}

// Defenders touching the carrier win the ball; sometimes it is a foul.
function tackleCheck(state, dt) {
  const ball = state.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  const foes = carrier.team === 'home' ? state.awayPlayers : state.homePlayers;
  for (const f of foes) {
    if (f.index === 0) continue; // keepers do not slide in
    const d = Math.hypot(f.x - carrier.x, f.y - carrier.y);
    if (d > TACKLE_RADIUS) continue;
    const spark = f.team === 'home' ? state.draft.spark : state.awaySpark;
    const rate = TACKLE_RATE * (spark ? spark.tackleMul : 1);
    if (state.rng() < rate * dt) {
      if (state.rng() < FOUL_RATE * (spark ? spark.foulMul : 1)) {
        onFoul(state, carrier, f);
        return;
      }
      // Clean tackle: the defender takes the ball.
      carrier.hasBall = false;
      ball.owner = f;
      f.hasBall = true;
      ball.vx = 0; ball.vy = 0;
      state.lastTouch = f.team;
      crowdOnLostBall(state.crowd);
      if (f.team === 'home' && state.draft.spark.id === 'counter-lightning') {
        state.ai.counterT = 4;
        state.ai.counterTeam = 'home';
      }
      return;
    }
  }
}

function onFoul(state, carrier, tackler) {
  const team = carrier.team;
  state.fouls[tackler.team] += 1;
  state.foulSpot = { x: carrier.x, y: carrier.y };
  state.foulTeam = team;
  state.phase = 'freekick';
  state.phaseT = 0;
  state.audioWhistle(false);
  setMessage(state, 'Foul! Free kick for ' + (team === 'home' ? state.homeClub.short : state.awayClub.short), 2.5);
  // The fouled team restarts: ball at the spot, nearest player takes it.
  const ball = state.ball;
  carrier.hasBall = false;
  ball.owner = null;
  ball.x = carrier.x;
  ball.y = carrier.y;
  ball.vx = 0; ball.vy = 0; ball.z = 0;
  const takers = team === 'home' ? state.homePlayers : state.awayPlayers;
  let best = takers[0];
  let bd = 1e9;
  for (const p of takers) {
    if (p.index === 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  best.x = ball.x - 20;
  best.y = ball.y;
  ball.owner = best;
  best.hasBall = true;
  // Push the other team back a little.
  const foes = team === 'home' ? state.awayPlayers : state.homePlayers;
  for (const f of foes) {
    const d = Math.hypot(f.x - ball.x, f.y - ball.y);
    if (d < 90) {
      const a = Math.atan2(f.y - ball.y, f.x - ball.x);
      f.x = ball.x + Math.cos(a) * 95;
      f.y = ball.y + Math.sin(a) * 95;
    }
  }
}

function onGoal(state, team) {
  state.score[team] += 1;
  state.lastConceded = team === 'home' ? 'away' : 'home';
  const scorer = state.ball.shotTeam === team ? state.lastTouch : team;
  void scorer;
  state.goalScorer = state.ball.owner ? state.ball.owner.name : (team === 'home' ? state.homeClub.name : state.awayClub.name);
  state.phase = 'goal';
  state.phaseT = 0;
  state.audioCheer();
  state.audioWhistle(false);
  crowdOnGoal(state.crowd);
  setMessage(state, 'GOAL! ' + (team === 'home' ? state.homeClub.name : state.awayClub.name) + ' score — ' + state.score.home + ' - ' + state.score.away, 3);
}

function goalKick(state) {
  const last = state.lastTouch || 'away';
  const defending = last === 'home' ? 'away' : 'home';
  const keepers = defending === 'home' ? state.homePlayers : state.awayPlayers;
  const keeper = keepers[0];
  const ball = state.ball;
  const gx = ownGoalX(state, defending);
  ball.x = gx === PITCH.x ? PITCH.x + 60 : PITCH.x + PITCH.w - 60;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0; ball.vy = 0; ball.z = 0;
  keeper.x = ball.x;
  keeper.y = ball.y;
  ball.owner = keeper;
  keeper.hasBall = true;
  state.passTarget = null;
}

function throwIn(state) {
  const ball = state.ball;
  const last = state.lastTouch || 'home';
  const team = last === 'home' ? 'away' : 'home';
  const takers = team === 'home' ? state.homePlayers : state.awayPlayers;
  ball.y = ball.y < PITCH.y ? PITCH.y + 8 : PITCH.y + PITCH.h - 8;
  ball.x = Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.w - 40, ball.x));
  ball.vx = 0; ball.vy = 0; ball.z = 0;
  let best = takers[0];
  let bd = 1e9;
  for (const p of takers) {
    if (p.index === 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  best.x = ball.x;
  best.y = ball.y;
  ball.owner = best;
  best.hasBall = true;
  state.passTarget = null;
}

export function resumeSecondHalf(state) {
  state.half = 2;
  state.clockMin = HALF_MIN;
  state.phase = 'kickoff';
  state.phaseT = 0;
  resetKickoff(state, state.kickoffTeam === 'home' ? 'away' : 'home');
  setMessage(state, 'Second half — ' + state.homeClub.short + ' ' + state.score.home + ' - ' + state.score.away + ' ' + state.awayClub.short, 3);
}

function endMatch(state) {
  state.phase = 'fulltime';
  state.phaseT = 0;
  state.audioWhistle(true);
  const { home, away } = state.score;
  let text = 'Full time: ' + home + ' - ' + away + '. ';
  if (home > away) text += state.homeClub.name + ' win!';
  else if (away > home) text += state.awayClub.name + ' win.';
  else text += 'A draw.';
  setMessage(state, text, 999);
  if (state.mode === 'cup') {
    if (home > away) {
      state.cupWins += 1;
      if (state.cupRound >= 7) state.trophy = true;
    }
  }
}

// ---------------------------------------------------------------- shootout

function startShootout(state) {
  state.shoot = {
    round: 1, // 1..5
    turn: 'home', // who kicks now
    kicks: { home: 0, away: 0 },
    scored: { home: 0, away: 0 },
    stage: 'aim', // aim | flying | done
    stageT: 0,
    aimX: 0.5, // 0..1 across the goal mouth
    keeperX: 0.5,
    resultText: 'Shootout! Click a spot in the goal to shoot.',
    done: false,
  };
  state.phase = 'shootout';
  state.phaseT = 0;
  state.clockMin = 90;
  // Place the ball on the spot, keeper on the line.
  const ball = state.ball;
  ball.x = PITCH.x + PITCH.w - 190;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.owner = null;
  state.homePlayers[0].x = PITCH.x + PITCH.w - 24;
  state.homePlayers[0].y = PITCH.y + PITCH.h / 2;
  state.awayPlayers[0].x = PITCH.x + PITCH.w - 24;
  state.awayPlayers[0].y = PITCH.y + PITCH.h / 2;
}

function stepShootout(state, input, dt) {
  const s = state.shoot;
  if (!s || s.done) return;
  const gy = PITCH.y + PITCH.h / 2;
  const gx = PITCH.x + PITCH.w;
  const ball = state.ball;
  if (s.stage === 'aim') {
    s.stageT += dt;
    if (s.turn === 'home') {
      if (input && input.mouse.clicked) {
        const frac = Math.max(0, Math.min(1, (input.mouse.clickY - (gy - GOAL_MOUTH / 2)) / GOAL_MOUTH));
        takeShootoutKick(state, frac, true);
      } else if (input && inputPassPressed(input)) {
        takeShootoutKick(state, 0.5 + (state.rng() - 0.5) * 0.6, true);
      } else if (state.autopilot && s.stageT > 0.8) {
        takeShootoutKick(state, state.rng(), true);
      }
    } else if (s.stageT > 1.0) {
      // The away AI kicks at our keeper.
      takeShootoutKick(state, state.rng(), false);
    }
  } else if (s.stage === 'flying') {
    s.stageT += dt;
    stepBall(ball, dt, state.weather, state.wind);
    if (s.stageT > 1.1) {
      nextShootoutTurn(state);
    }
  }
}

function takeShootoutKick(state, frac, isHome) {
  const s = state.shoot;
  const gy = PITCH.y + PITCH.h / 2;
  const gx = PITCH.x + PITCH.w;
  const ball = state.ball;
  // The keeper guesses a spot: seeded, right about 35% of the time.
  const keeperGuess = state.rng();
  const keeperX = 0.15 + keeperGuess * 0.7;
  s.keeperX = keeperX;
  const save = Math.abs(keeperX - frac) < 0.16;
  const aimY = gy - GOAL_MOUTH / 2 + frac * GOAL_MOUTH;
  // Place the ball for the kick and fire it.
  ball.x = gx - 190;
  ball.y = gy;
  ball.owner = null;
  // Fire a straight kick toward the chosen spot.
  const dx = gx - ball.x;
  const dy = aimY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * 620;
  ball.vy = (dy / d) * 620;
  ball.vz = 30;
  ball.z = 0;
  ball.shot = true;
  ball.shotTeam = isHome ? 'home' : 'away';
  s.stage = 'flying';
  s.stageT = 0;
  s.kicks[isHome ? 'home' : 'away'] += 1;
  if (save) {
    s.resultText = (isHome ? 'You' : state.awayClub.short) + ' shot — SAVED by the keeper!';
    state.audioSave();
    if (isHome) state.saves.away += 1;
    else state.saves.home += 1;
  } else {
    s.scored[isHome ? 'home' : 'away'] += 1;
    s.resultText = 'GOAL! ' + (isHome ? 'You score!' : state.awayClub.short + ' scores.');
    state.audioCheer();
    crowdOnGoal(state.crowd);
  }
  state.audioKick(true);
}

function nextShootoutTurn(state) {
  const s = state.shoot;
  const ball = state.ball;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.x = PITCH.x + PITCH.w - 190;
  ball.y = PITCH.y + PITCH.h / 2;
  if (s.turn === 'home') {
    s.turn = 'away';
  } else {
    s.turn = 'home';
    s.round += 1;
  }
  if (s.round > 5) {
    s.done = true;
    s.stage = 'done';
    const h = s.scored.home;
    const a = s.scored.away;
    s.resultText = h > a ? 'You win the shootout ' + h + ' - ' + a + '!' : h < a ? state.awayClub.short + ' win the shootout ' + a + ' - ' + h + '.' : 'Shootout drawn ' + h + ' - ' + a + '.';
    state.score.home = h;
    state.score.away = a;
    state.phase = 'fulltime';
    state.phaseT = 0;
    state.simDone = true;
    state.result = finalResult(state);
    return;
  }
  s.stage = 'aim';
  s.stageT = 0;
}

function finalResult(state) {
  return {
    mode: state.mode,
    home: state.homeClub.short,
    away: state.awayClub.short,
    scoreHome: state.score.home,
    scoreAway: state.score.away,
    shots: { ...state.shots },
    fouls: { ...state.fouls },
    saves: { ...state.saves },
    passes: { ...state.passes },
    weather: state.weather,
    trophy: state.trophy,
    cupRound: state.cupRound,
  };
}

// Run a whole match headlessly (used by ?sim=): step until full time.
export function runSimulatedMatch(opts) {
  const state = createMatch({ ...opts, autopilot: true, silent: true, timeScale: 1 });
  const dummyInput = { keys: new Set(), pressed: new Set(), mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 } };
  let steps = 0;
  while (!state.simDone && steps < 60000) {
    // Halftime waits for a human: auto-resume in simulation.
    if (state.phase === 'halftime') resumeSecondHalf(state);
    stepMatch(state, dummyInput, 1 / 60);
    steps += 1;
  }
  return { ...finalResult(state), steps, seed: state.seed };
}
