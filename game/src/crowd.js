// The crowd: a meter that fills on good play, a Surge the player can
// trigger, and the stands' reaction (a wave sweeping the stands on a goal).
import { CROWD_MAX, CROWD_PER_PASS, CROWD_PER_SHOT, SURGE_SECONDS } from './config.js';

export function makeCrowd() {
  return {
    meter: 0,
    passStreak: 0,
    surgeT: 0, // seconds of Surge left
    surgeReady: false,
    waveT: 0, // goal wave timer (0 = no wave)
    waveX: 0, // wave front position around the stands
    standing: false, // crowd on its feet during a big moment
    standT: 0,
    cheers: 0, // goals celebrated, for the scoreboard flavour
  };
}

export function crowdOnPass(crowd) {
  crowd.passStreak += 1;
  crowd.meter = Math.min(CROWD_MAX, crowd.meter + CROWD_PER_PASS);
  if (crowd.meter >= CROWD_MAX) crowd.surgeReady = true;
}

export function crowdOnShot(crowd) {
  crowd.meter = Math.min(CROWD_MAX, crowd.meter + CROWD_PER_SHOT);
  if (crowd.meter >= CROWD_MAX) crowd.surgeReady = true;
}

export function crowdOnLostBall(crowd) {
  crowd.passStreak = 0;
}

export function crowdOnGoal(crowd) {
  crowd.waveT = 3.2;
  crowd.waveX = 0;
  crowd.standing = true;
  crowd.standT = 3.2;
  crowd.cheers += 1;
}

export function crowdTriggerSurge(crowd) {
  if (!crowd.surgeReady) return false;
  crowd.surgeT = SURGE_SECONDS;
  crowd.surgeReady = false;
  crowd.meter = 0;
  crowd.standing = true;
  crowd.standT = SURGE_SECONDS;
  return true;
}

export function crowdStep(crowd, dt) {
  if (crowd.surgeT > 0) crowd.surgeT = Math.max(0, crowd.surgeT - dt);
  if (crowd.waveT > 0) {
    crowd.waveT -= dt;
    crowd.waveX += dt * 1.6; // the wave sweeps around the stands
  }
  if (crowd.standT > 0) {
    crowd.standT -= dt;
    if (crowd.standT <= 0) crowd.standing = false;
  }
}

export function crowdSurgeActive(crowd) {
  return crowd.surgeT > 0;
}
