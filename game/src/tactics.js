// Pre-match draft: one formation, one captain spark.
// Sparks change how the team plays for the whole match, and the player
// may switch formation once, at half-time.
import { FORMATION_IDS } from './teams.js';

export const SPARKS = [
  {
    id: 'iron-wall', name: 'Iron Wall', icon: 'SHIELD',
    blurb: 'Tackles bite harder and fouls are rarer.',
    tackleMul: 1.2, foulMul: 0.55, passMul: 1, shotMul: 1, speedMul: 1,
  },
  {
    id: 'counter-lightning', name: 'Counter Lightning', icon: 'BOLT',
    blurb: 'After winning the ball, the whole team sprints forward.',
    tackleMul: 1, foulMul: 1, passMul: 1, shotMul: 1, speedMul: 1.12,
  },
  {
    id: 'tiki-thread', name: 'Tiki Thread', icon: 'THREAD',
    blurb: 'Short passes land softer and straighter.',
    tackleMul: 1, foulMul: 1, passMul: 0.45, shotMul: 1, speedMul: 1,
  },
  {
    id: 'long-thunder', name: 'Long Thunder', icon: 'THUNDER',
    blurb: 'Shots from distance fly harder and truer.',
    tackleMul: 1, foulMul: 1, passMul: 1, shotMul: 1.25, speedMul: 1,
  },
];

export function makeDraft() {
  return {
    formation: '4-4-2',
    spark: SPARKS[0],
    formationIndex: 0,
    sparkIndex: 0,
    halftimeSwitchUsed: false,
  };
}

export function draftNextFormation(draft) {
  draft.formationIndex = (draft.formationIndex + 1) % FORMATION_IDS.length;
  draft.formation = FORMATION_IDS[draft.formationIndex];
}

export function draftPrevFormation(draft) {
  draft.formationIndex = (draft.formationIndex - 1 + FORMATION_IDS.length) % FORMATION_IDS.length;
  draft.formation = FORMATION_IDS[draft.formationIndex];
}

export function draftNextSpark(draft) {
  draft.sparkIndex = (draft.sparkIndex + 1) % SPARKS.length;
  draft.spark = SPARKS[draft.sparkIndex];
}

export function draftPrevSpark(draft) {
  draft.sparkIndex = (draft.sparkIndex - 1 + SPARKS.length) % SPARKS.length;
  draft.spark = SPARKS[draft.sparkIndex];
}

// Apply a formation to a live team: move each player's home spot.
export function applyFormationTo(players, spots, attackRight, pitch) {
  players.forEach((p, i) => {
    const s = spots[i];
    const fx = attackRight ? s[0] : 1 - s[0];
    p.homeX = pitch.x + fx * pitch.w;
    p.homeY = pitch.y + s[1] * pitch.h;
  });
}

// Spark multipliers used by the match engine.
export function sparkOf(draft) {
  return draft.spark;
}
