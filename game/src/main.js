// Emberline Cup: game loop and wiring. Menus, draft, the match, the
// cup ladder, the shootout, screenshot presets (?shot=) and headless
// simulation (?sim=) all start here.
import { CANVAS_W, CANVAS_H } from './config.js';
import { CLUBS, FORMATIONS } from './teams.js';
import { makeDraft, draftNextFormation, draftPrevFormation, draftNextSpark, draftPrevSpark, applyFormationTo, SPARKS } from './tactics.js';
import { createMatch, stepMatch, resumeSecondHalf, runSimulatedMatch } from './match.js';
import { drawScreen } from './render.js';
import { makeInput, bindInput, inputEndFrame } from './input.js';
import { makeAudio, audioUnlock, audioWhistle, audioKick, audioGoalCheer, audioSave, audioSurge, audioToggleMute } from './audio.js';
import { applyShotPreset, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '1', 10) || 1;

const audio = makeAudio();
const input = makeInput();
const ui = {
  screen: 'title', // title | club | draft
  modeIndex: 0,
  mode: 'quick',
  clubIndex: 0,
  clubs: CLUBS,
  homeClub: CLUBS[0],
  awayClub: CLUBS[1],
  draft: makeDraft(),
  weather: 'clear',
  time: 12.5,
};

let state = null;
let lastT = 0;

function audioHooks() {
  return {
    audioKick: (hard) => audioKick(audio, hard),
    audioWhistle: (long) => audioWhistle(audio, long),
    audioCheer: () => audioGoalCheer(audio),
    audioSave: () => audioSave(audio),
    audioSurge: () => audioSurge(audio),
  };
}

function pickAwayClub(homeIndex) {
  // The first rival is always Tide; the cup walks through the rest.
  const others = CLUBS.filter((_, i) => i !== homeIndex);
  return others[0];
}

function startMatch(mode, cupRound) {
  const away = mode === 'cup' && cupRound
    ? CLUBS.filter((_, i) => i !== ui.clubIndex)[(cupRound - 1) % 7]
    : pickAwayClub(ui.clubIndex);
  ui.awayClub = away;
  state = createMatch({
    seed: seed + (cupRound || 0) * 97,
    mode,
    homeClub: ui.homeClub,
    awayClub: away,
    weather: ui.weather,
    draft: ui.draft,
    cupRound: cupRound || 1,
    cupWins: state && state.mode === 'cup' ? state.cupWins : 0,
    autopilot: params.get('autoplay') === '1',
    timeScale: parseFloat(params.get('speed') || '1') || 1,
    ...audioHooks(),
  });
  if (mode === 'shootout') state.clockMin = 90;
  audioWhistle(audio, false);
}

function startShootout() {
  ui.mode = 'shootout';
  startMatch('shootout', 0);
}

// ------------------------------------------------------------- menus

function menuKey(k) {
  if (k === 'm') {
    audioToggleMute(audio);
    return;
  }
  if (ui.screen === 'title') {
    if (k === 'ArrowDown') ui.modeIndex = (ui.modeIndex + 1) % 3;
    if (k === 'ArrowUp') ui.modeIndex = (ui.modeIndex + 2) % 3;
    if (k === 'Enter') {
      ui.mode = ['quick', 'cup', 'shootout'][ui.modeIndex];
      if (ui.mode === 'shootout') { startShootout(); return; }
      ui.screen = 'club';
    }
  } else if (ui.screen === 'club') {
    if (k === 'ArrowRight') ui.clubIndex = (ui.clubIndex + 1) % CLUBS.length;
    if (k === 'ArrowLeft') ui.clubIndex = (ui.clubIndex + CLUBS.length - 1) % CLUBS.length;
    if (k === 'Escape') ui.screen = 'title';
    if (k === 'Enter') {
      ui.homeClub = CLUBS[ui.clubIndex];
      ui.screen = 'draft';
    }
  } else if (ui.screen === 'draft') {
    if (k === 'ArrowDown') draftNextFormation(ui.draft);
    if (k === 'ArrowUp') draftPrevFormation(ui.draft);
    if (k === 'ArrowRight') draftNextSpark(ui.draft);
    if (k === 'ArrowLeft') draftPrevSpark(ui.draft);
    if (k === 'Escape') ui.screen = 'club';
    if (k === 'Enter') {
      // Weather is drawn for the day: seeded, so replays match.
      const weathers = ['clear', 'rain', 'wind', 'night', 'snow', 'fog'];
      ui.weather = weathers[(seed + ui.clubIndex) % weathers.length];
      startMatch(ui.mode, ui.mode === 'cup' ? 1 : 0);
    }
  }
}

function matchKey(k) {
  if (!state) return;
  if (k === 'm') {
    audioToggleMute(audio);
    return;
  }
  if (state.phase === 'halftime') {
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      if (!state.draft.halftimeSwitchUsed) {
        if (k === 'ArrowDown') draftNextFormation(state.draft);
        else draftPrevFormation(state.draft);
        applyFormationTo(state.homePlayers, FORMATIONS[state.draft.formation].spots, state.half === 1, { x: 90, y: 110, w: 1100, h: 620 });
        state.draft.halftimeSwitchUsed = true;
      }
    }
    if (k === 'Enter') resumeSecondHalf(state);
    return;
  }
  if (state.phase === 'fulltime') {
    if (k === 'Enter') {
      if (state.mode === 'cup' && state.score.home > state.score.away && state.cupRound < 7 && !state.trophy) {
        startMatch('cup', state.cupRound + 1);
      } else if (state.mode === 'cup' && state.trophy) {
        ui.screen = 'title';
        state = null;
      } else if (state.mode === 'shootout') {
        startShootout();
      } else {
        startMatch(state.mode, state.mode === 'cup' ? 1 : 0);
      }
    }
    if (k === 'Escape') {
      ui.screen = 'title';
      state = null;
    }
  }
}

bindInput(input, canvas, (k) => {
  audioUnlock(audio);
  if (!state) menuKey(k);
  else matchKey(k);
});

// ------------------------------------------------------------- sim & shots

// Headless balance check: ?sim=1 runs five seeded full matches and
// reports the scores on window.__EMBERLINE__ for the play-tester.
window.__emberSim = (s, opts) => runSimulatedMatch({ seed: s, homeClub: CLUBS[0], awayClub: CLUBS[1], ...(opts || {}) });
window.__emberSimMany = (seeds) => seeds.map((s) => runSimulatedMatch({ seed: s, homeClub: CLUBS[0], awayClub: CLUBS[1] }));

if (params.get('sim') === '1') {
  const results = window.__emberSimMany([1, 2, 3, 4, 5]);
  window.__EMBERLINE__ = { sim: results };
  document.title = 'SIM ' + results.map((r) => r.scoreHome + '-' + r.scoreAway).join(' ');
}

if (params.get('shot')) {
  const shotName = params.get('shot');
  if (SHOT_NAMES.includes(shotName)) {
    state = applyShotPreset(shotName, seed);
    // One deterministic frame: fixed time, no loop, so the screenshot
    // is identical every time it is taken.
    drawScreen(ctx, state, ui, 12.5);
    window.__EMBERLINE__ = { shot: shotName, seed };
  }
}

// ------------------------------------------------------------- loop

function frame(t) {
  const dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 1 / 60);
  lastT = t;
  ui.time = t / 1000;
  if (state) {
    window.__emberState = state;
    stepMatch(state, input, dt);
    if (state.simDone && state.result && !window.__EMBERLINE__) {
      window.__EMBERLINE__ = { result: state.result };
      document.title = 'FT ' + state.result.scoreHome + '-' + state.result.scoreAway;
    }
  }
  drawScreen(ctx, state, ui, ui.time);
  inputEndFrame(input);
  requestAnimationFrame(frame);
}

if (!params.get('shot')) {
  requestAnimationFrame(frame);
}
