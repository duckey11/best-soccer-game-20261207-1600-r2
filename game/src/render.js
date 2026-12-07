// Canvas painting: the pitch, the stands full of little supporters,
// goals with nets, players drawn as people, the rising ball, the
// scoreboard, the HUD, the weather, and every menu screen.
import { CANVAS_W, CANVAS_H, PITCH, GOAL_MOUTH, GOAL_DEPTH, PLAYER_R, BALL_R, WEATHER_LABEL } from './config.js';
import { FORMATIONS } from './teams.js';
import { SPARKS } from './tactics.js';

// Deterministic hash for seat colours and weather particles.
function hash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = (x * 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

const SHIRT_COLORS = ['#e8491d', '#0e7c7b', '#f2c14e', '#2e7d32', '#ffffff', '#6c3fb5', '#d9a404', '#e8b07d', '#7ec8e3', '#c9ada7', '#f5f0dc', '#123a5c'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// ------------------------------------------------------------------ stands

function drawSupporter(ctx, x, y, seat, wave, standing, night) {
  const c = SHIRT_COLORS[Math.floor(hash(seat) * SHIRT_COLORS.length)];
  const jump = wave ? -6 : 0;
  const h = standing || wave ? 13 : 9;
  ctx.fillStyle = night ? shade(c, 0.45) : c;
  ctx.fillRect(x - 3, y - h + jump, 6, h); // body
  ctx.fillStyle = night ? '#8a6f5c' : '#e8b98d';
  ctx.beginPath();
  ctx.arc(x, y - h - 3 + jump, 3, 0, Math.PI * 2);
  ctx.fill(); // head
}

function drawStands(ctx, state, time) {
  const crowd = state.crowd;
  const night = state.weather === 'night';
  // Stand base: dark bands around the pitch.
  ctx.fillStyle = night ? '#141a26' : '#2b3a4a';
  ctx.fillRect(0, 60, CANVAS_W, PITCH.y - 60); // top
  ctx.fillRect(0, PITCH.y + PITCH.h, CANVAS_W, CANVAS_H - (PITCH.y + PITCH.h) - 6); // bottom
  ctx.fillRect(0, PITCH.y, PITCH.x - 4, PITCH.h); // left
  ctx.fillRect(PITCH.x + PITCH.w + 4, PITCH.y, CANVAS_W - (PITCH.x + PITCH.w) - 4, PITCH.h); // right

  const waveOn = crowd.waveT > 0;
  const wavePos = crowd.waveX; // 0..~5 sweeps the perimeter
  // Top and bottom rows.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 96; i++) {
      const x = 14 + i * 13.2;
      const seat = row * 1000 + i;
      const per = (i / 96 + row * 0.33) % 1;
      const wave = waveOn && Math.abs(((per - wavePos * 0.2) % 1 + 1) % 1) < 0.06;
      drawSupporter(ctx, x, 82 + row * 9, seat, wave, crowd.standing, night);
      drawSupporter(ctx, x, 752 + row * 9, seat + 5000, wave, crowd.standing, night);
    }
  }
  // Left and right columns.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 46; i++) {
      const y = PITCH.y + 12 + i * 13.4;
      const seat = row * 1000 + i + 9000;
      const per = (i / 46 + row * 0.5) % 1;
      const wave = waveOn && Math.abs(((per - wavePos * 0.2) % 1 + 1) % 1) < 0.06;
      drawSupporter(ctx, 26 + row * 24, y, seat, wave, crowd.standing, night);
      drawSupporter(ctx, CANVAS_W - 26 - row * 24, y, seat + 7000, wave, crowd.standing, night);
    }
  }
  void time;
}

// ------------------------------------------------------------------ pitch

function drawPitch(ctx, state) {
  const night = state.weather === 'night';
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? (night ? '#2c6b34' : '#3f9e4d') : (night ? '#27602f' : '#379245');
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10, PITCH.h);
  }
  // Outer line.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, arcs, spots — both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    // Penalty box 150 deep, 340 tall.
    ctx.strokeRect(Math.min(gx, gx + dir * 150), cy - 170, 150, 340);
    // Six-yard box.
    ctx.strokeRect(Math.min(gx, gx + dir * 62), cy - 105, 62, 210);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(gx + dir * 108, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(gx + dir * 108, cy, 78, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs.
    for (const top of [0, 1]) {
      const cornerY = top === 0 ? PITCH.y : PITCH.y + PITCH.h;
      ctx.beginPath();
      ctx.arc(gx, cornerY, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  const top = cy - GOAL_MOUTH / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const nx = side === 0 ? gx - GOAL_DEPTH : gx;
    // Net: pale box with fine mesh lines, just outside the pitch.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(nx, top, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(nx + (i * GOAL_DEPTH) / 6, top);
      ctx.lineTo(nx + (i * GOAL_DEPTH) / 6, top + GOAL_MOUTH);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(nx, top + (i * GOAL_MOUTH) / 8);
      ctx.lineTo(nx + GOAL_DEPTH, top + (i * GOAL_MOUTH) / 8);
      ctx.stroke();
    }
    // Posts and crossbar: thick white.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + GOAL_MOUTH);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(nx + (side === 0 ? 0 : GOAL_DEPTH), top);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx, top + GOAL_MOUTH);
    ctx.lineTo(nx + (side === 0 ? 0 : GOAL_DEPTH), top + GOAL_MOUTH);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ players & ball

function drawPlayer(ctx, p, club, controlled, state) {
  // Soft ellipse shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 13, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const isKeeper = p.index === 0;
  const shirt = isKeeper ? '#ffd60a' : club.shirt;
  const trim = isKeeper ? '#222222' : shade(club.shirt, 0.62);
  // Body: a round torso in the kit colour with a darker ring.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Head.
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 9, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 11, 6.5, Math.PI, 0);
  ctx.fill();
  // Shirt number, readable white.
  ctx.fillStyle = isKeeper ? '#222' : '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 2);
  // Facing tick: a short line showing where the player looks.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * 15, p.y + Math.sin(p.face) * 15);
  ctx.lineTo(p.x + Math.cos(p.face) * 22, p.y + Math.sin(p.face) * 22);
  ctx.stroke();
  // Controlled player: bright ring + name label.
  if (controlled === p) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 12px sans-serif';
    const w = ctx.measureText(p.name).width + 12;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundRect(ctx, p.x - w / 2, p.y - 40, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(p.name, p.x, p.y - 31);
    // Stamina bar under the controlled player.
    const bw = 46;
    const frac = p.stamina / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - bw / 2, p.y + 22, bw, 6);
    ctx.fillStyle = frac > 50 ? '#37d67a' : frac > 25 ? '#ffb020' : '#e8491d';
    ctx.fillRect(p.x - bw / 2, p.y + 22, bw * frac, 6);
  }
  void state;
}

function drawBall(ctx, ball) {
  // Fading motion trail.
  for (const t of ball.trail) {
    if (t.a < 0.08) continue;
    ctx.fillStyle = 'rgba(255,255,255,' + (t.a * 0.35).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R * (0.7 + t.z / 120), 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow lags behind while the ball rises.
  const sx = ball.x + (ball.shadowLagX || 0);
  const sy = ball.y + 7 + (ball.shadowLagY || 0);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.35 - Math.min(0.2, ball.z * 0.002)).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball grows as it rises: a shot visibly lifts off the grass.
  const r = BALL_R + ball.z * 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Black patches.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(ball.x - r * 0.3, ball.y - r * 0.25, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + r * 0.35, ball.y + r * 0.3, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + r * 0.1, ball.y - r * 0.5, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

// ------------------------------------------------------------------ scoreboard & HUD

function clockText(min) {
  const m = Math.floor(min);
  const s = Math.floor((min - m) * 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, CANVAS_W, 56);
  ctx.fillStyle = state.homeClub.shirt;
  ctx.fillRect(0, 52, CANVAS_W, 4);
  ctx.textBaseline = 'middle';
  // Home club.
  ctx.fillStyle = state.homeClub.shirt;
  roundRect(ctx, 24, 10, 30, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state.homeClub.name, 64, 26);
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(state.score.home), 300, 28);
  ctx.fillText('-', 340, 28);
  ctx.fillText(String(state.score.away), 380, 28);
  // Away club.
  ctx.textAlign = 'right';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(state.awayClub.name, 656, 26);
  ctx.fillStyle = state.awayClub.shirt;
  roundRect(ctx, 666, 10, 30, 30, 6);
  ctx.fill();
  // Clock + half.
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(state.clockMin), 492, 24);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '13px sans-serif';
  ctx.fillText(state.phase === 'halftime' ? 'HALF-TIME' : state.half === 1 ? '1ST HALF' : state.phase === 'fulltime' ? 'FULL-TIME' : '2ND HALF', 492, 46);
  // Weather + mode.
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Weather: ' + WEATHER_LABEL[state.weather], 730, 22);
  ctx.fillText('Shots ' + state.shots.home + '-' + state.shots.away + '   Fouls ' + state.fouls.home + '-' + state.fouls.away + '   Saves ' + state.saves.home + '-' + state.saves.away, 730, 42);
  // Formation + spark.
  ctx.textAlign = 'right';
  ctx.fillText(state.draft.formation + ' · ' + state.draft.spark.name, 1256, 15);
  // Crowd meter.
  const meter = state.crowd.meter;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(1030, 38, 226, 10);
  ctx.fillStyle = state.crowd.surgeReady ? '#ffd60a' : '#37d67a';
  ctx.fillRect(1030, 38, 226 * (meter / 100), 10);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state.crowd.surgeReady ? 'CROWD FULL — press C for SURGE!' : 'CROWD ' + Math.round(meter) + '%', 1030, 34);
  if (state.crowd.surgeT > 0) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('SURGE ' + Math.ceil(state.crowd.surgeT) + 's', 1030, 14);
  }
  // Cup progress.
  if (state.mode === 'cup') {
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CUP RUN — Round ' + state.cupRound + ' of 7', 850, 14);
  }
}

function drawHud(ctx, state) {
  const p = state.controlled;
  // Bottom-left panel: who you are, stamina, spark.
  ctx.fillStyle = 'rgba(10,16,28,0.82)';
  roundRect(ctx, 12, CANVAS_H - 92, 330, 80, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(p ? p.name + '  #' + p.num + '  ' + p.role : '', 26, CANVAS_H - 74);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '13px sans-serif';
  ctx.fillText(state.draft.formation + ' · ' + state.draft.spark.name + ' · Pass streak ' + state.crowd.passStreak, 26, CANVAS_H - 52);
  const frac = p ? p.stamina / 100 : 1;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(26, CANVAS_H - 36, 200, 9);
  ctx.fillStyle = frac > 50 ? '#37d67a' : frac > 25 ? '#ffb020' : '#e8491d';
  ctx.fillRect(26, CANVAS_H - 36, 200 * frac, 9);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '12px sans-serif';
  ctx.fillText('STAMINA ' + Math.round(frac * 100) + '%', 232, CANVAS_H - 31);
  // Controls hint.
  ctx.fillStyle = 'rgba(10,16,28,0.82)';
  const hint = 'Arrows / WASD move · SPACE pass · SHIFT shoot · S sprint · C Surge · Click: pass to a mate, click the goal to shoot';
  ctx.font = '13px sans-serif';
  const w = ctx.measureText(hint).width + 24;
  roundRect(ctx, (CANVAS_W - w) / 2, CANVAS_H - 30, w, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#d7e3ee';
  ctx.textAlign = 'center';
  ctx.fillText(hint, CANVAS_W / 2, CANVAS_H - 19);
  // Big centre message (GOAL, fouls, half-time).
  if (state.messageT > 0 && state.message) {
    ctx.font = 'bold 30px sans-serif';
    const mw = ctx.measureText(state.message).width + 40;
    ctx.fillStyle = 'rgba(10,16,28,0.85)';
    roundRect(ctx, (CANVAS_W - mw) / 2, 78, mw, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, CANVAS_W / 2, 103);
  }
}

// ------------------------------------------------------------------ weather

function drawWeather(ctx, state, time) {
  const w = state.weather;
  if (w === 'rain') {
    ctx.strokeStyle = 'rgba(174,194,224,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i++) {
      const x = (hash(i) * CANVAS_W + time * 260) % CANVAS_W;
      const y = (hash(i * 3 + 1) * CANVAS_H + time * 720) % CANVAS_H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 16);
      ctx.stroke();
    }
  } else if (w === 'wind') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const y = 120 + hash(i * 5) * 560;
      const x0 = (hash(i) * CANVAS_W + time * (140 + i * 8)) % (CANVAS_W + 200) - 100;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.quadraticCurveTo(x0 + 60, y - 18, x0 + 130, y + 6);
      ctx.stroke();
    }
  } else if (w === 'night') {
    // Floodlight cones from the corners.
    const grad = ctx.createRadialGradient(120, 70, 20, 120, 70, 420);
    grad.addColorStop(0, 'rgba(255,244,200,0.20)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const grad2 = ctx.createRadialGradient(1160, 70, 20, 1160, 70, 420);
    grad2.addColorStop(0, 'rgba(255,244,200,0.20)');
    grad2.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = 'rgba(8,12,24,0.18)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  } else if (w === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 70; i++) {
      const x = (hash(i) * CANVAS_W + time * 24) % CANVAS_W;
      const y = (hash(i * 7 + 2) * CANVAS_H + time * 55) % CANVAS_H;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (w === 'fog') {
    ctx.fillStyle = 'rgba(210,220,228,0.14)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = 'rgba(210,220,228,0.10)';
    ctx.fillRect(0, 300, CANVAS_W, 200);
  }
}

// ------------------------------------------------------------------ scenes

export function drawMatchScene(ctx, state, time) {
  ctx.fillStyle = '#0e1520';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawStands(ctx, state, time);
  drawPitch(ctx, state);
  drawGoals(ctx);
  // Players, away first so the home side draws on top.
  for (const p of state.awayPlayers) drawPlayer(ctx, p, state.awayClub, state.controlled, state);
  for (const p of state.homePlayers) drawPlayer(ctx, p, state.homeClub, state.controlled, state);
  drawBall(ctx, state.ball);
  drawWeather(ctx, state, time);
  drawScoreboard(ctx, state);
  drawHud(ctx, state);
  if (state.phase === 'shootout' && state.shoot) drawShootoutOverlay(ctx, state);
}

function drawShootoutOverlay(ctx, state) {
  const s = state.shoot;
  ctx.fillStyle = 'rgba(10,16,28,0.85)';
  roundRect(ctx, 380, 620, 520, 120, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PENALTY SHOOTOUT — Round ' + Math.min(s.round, 5) + ' of 5', 640, 648);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText('You ' + s.scored.home + ' - ' + s.scored.away + ' ' + state.awayClub.short + '   (' + (s.turn === 'home' ? 'your kick' : state.awayClub.short + ' kicks') + ')', 640, 676);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '14px sans-serif';
  ctx.fillText(s.resultText, 640, 706);
}

// ------------------------------------------------------------------ menus

function drawTitle(ctx, ui, time) {
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#e8491d';
  ctx.fillRect(0, 0, CANVAS_W, 8);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBERLINE CUP', CANVAS_W / 2, 130);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText('8 clubs, 4 formations, 4 captain sparks, 90 minutes, one golden boot', CANVAS_W / 2, 180);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '16px sans-serif';
  ctx.fillText('You are the player who glows. Pass with SPACE, shoot with SHIFT, sprint with S.', CANVAS_W / 2, 212);
  const modes = ['Quick Match — one full match', 'Cup Run — beat all 7 rivals and lift the cup', 'Shootout Practice — 5 penalties each'];
  modes.forEach((m, i) => {
    const y = 300 + i * 64;
    const sel = ui.modeIndex === i;
    ctx.fillStyle = sel ? '#e8491d' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, 340, y - 24, 600, 48, 10);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      roundRect(ctx, 340, y - 24, 600, 48, 10);
      ctx.stroke();
    }
    ctx.fillStyle = sel ? '#fff' : '#d7e3ee';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText((sel ? '> ' : '  ') + m, CANVAS_W / 2, y);
  });
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('Up / Down to choose, Enter to start. M mutes the crowd.', CANVAS_W / 2, 520);
  ctx.fillStyle = '#5b7186';
  ctx.font = '13px sans-serif';
  ctx.fillText('An original game: invented clubs, invented players, sounds made in code.', CANVAS_W / 2, 760);
  void time;
}

function drawClubSelect(ctx, ui) {
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PICK YOUR CLUB', CANVAS_W / 2, 90);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '17px sans-serif';
  ctx.fillText('Eight invented clubs, eight ways to play. Your rivals are drawn from the other seven.', CANVAS_W / 2, 132);
  ui.clubs.forEach((c, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 120 + col * 280;
    const y = 200 + row * 220;
    const sel = ui.clubIndex === i;
    ctx.fillStyle = sel ? c.shirt : 'rgba(255,255,255,0.07)';
    roundRect(ctx, x, y, 250, 180, 12);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 4;
      roundRect(ctx, x, y, 250, 180, 12);
      ctx.stroke();
    }
    // Kit swatch: a little shirt.
    ctx.fillStyle = c.shirt;
    ctx.beginPath();
    ctx.arc(x + 125, y + 52, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.trim;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(c.short, x + 125, y + 52);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(c.name, x + 125, y + 112);
    ctx.fillStyle = '#d7e3ee';
    ctx.font = '14px sans-serif';
    ctx.fillText(c.traitLabel, x + 125, y + 142);
    ctx.font = '12px sans-serif';
    ctx.fillText(c.blurb.slice(0, 34), x + 125, y + 164);
  });
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('Left / Right to choose, Enter to draft your team.', CANVAS_W / 2, 680);
}

function drawDraft(ctx, ui) {
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MATCHDAY DRAFT', CANVAS_W / 2, 80);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '17px sans-serif';
  ctx.fillText(ui.homeClub.name + ' vs ' + ui.awayClub.name + ' — pick one formation and one captain spark', CANVAS_W / 2, 120);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FORMATION', 120, 180);
  Object.keys(FORMATIONS).forEach((id, i) => {
    const y = 210 + i * 62;
    const sel = ui.draft.formation === id;
    ctx.fillStyle = sel ? '#e8491d' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, 120, y, 480, 50, 10);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      roundRect(ctx, 120, y, 480, 50, 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(FORMATIONS[id].label, 140, y + 25);
    ctx.fillStyle = '#d7e3ee';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(FORMATIONS[id].blurb, 580, y + 25);
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CAPTAIN SPARK', 680, 180);
  SPARKS.forEach((s, i) => {
    const y = 210 + i * 62;
    const sel = ui.draft.spark.id === s.id;
    ctx.fillStyle = sel ? '#0e7c7b' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, 680, y, 480, 50, 10);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      roundRect(ctx, 680, y, 480, 50, 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(s.name, 700, y + 25);
    ctx.fillStyle = '#d7e3ee';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(s.blurb, 1140, y + 25);
  });
  // Mini formation diagram.
  ctx.fillStyle = 'rgba(63,158,77,0.9)';
  roundRect(ctx, 440, 500, 400, 210, 12);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(460, 520, 360, 170);
  const spots = FORMATIONS[ui.draft.formation].spots;
  spots.forEach((s) => {
    ctx.fillStyle = ui.homeClub.shirt;
    ctx.beginPath();
    ctx.arc(460 + s[0] * 360, 520 + s[1] * 170, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  });
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Up / Down: formation · Left / Right: spark · Enter: kick off · Weather today: ' + WEATHER_LABEL[ui.weather], CANVAS_W / 2, 750);
}

function drawHalftime(ctx, state, ui) {
  const savedMessageT = state.messageT;
  state.messageT = 0; // the overlay carries the half-time text itself
  drawMatchScene(ctx, state, ui.time);
  state.messageT = savedMessageT;
  ctx.fillStyle = 'rgba(8,12,20,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HALF-TIME', CANVAS_W / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(state.homeClub.name + ' ' + state.score.home + ' - ' + state.score.away + ' ' + state.awayClub.name, CANVAS_W / 2, 205);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '17px sans-serif';
  ctx.fillText('Shots ' + state.shots.home + '-' + state.shots.away + ' · Fouls ' + state.fouls.home + '-' + state.fouls.away + ' · Saves ' + state.saves.home + '-' + state.saves.away, CANVAS_W / 2, 245);
  if (!state.draft.halftimeSwitchUsed) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('One tactical switch allowed — pick a new formation:', CANVAS_W / 2, 300);
    Object.keys(FORMATIONS).forEach((id, i) => {
      const y = 330 + i * 56;
      const sel = ui.draft.formation === id;
      ctx.fillStyle = sel ? '#e8491d' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, 440, y, 400, 44, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(FORMATIONS[id].label, CANVAS_W / 2, y + 22);
    });
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Up / Down to change, Enter to start the second half.', CANVAS_W / 2, 580);
  } else {
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '17px sans-serif';
    ctx.fillText('Tactical switch already used. Press Enter for the second half.', CANVAS_W / 2, 330);
  }
}

function drawFulltime(ctx, state, ui) {
  const savedMessageT = state.messageT;
  state.messageT = 0; // the overlay carries the full-time text itself
  drawMatchScene(ctx, state, ui.time);
  state.messageT = savedMessageT;
  ctx.fillStyle = 'rgba(8,12,20,0.8)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const { home, away } = state.score;
  const won = home > away;
  const drawn = home === away;
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.trophy ? 'CHAMPIONS!' : 'FULL-TIME', CANVAS_W / 2, 140);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(state.homeClub.name + ' ' + home + ' - ' + away + ' ' + state.awayClub.name, CANVAS_W / 2, 200);
  ctx.fillStyle = '#d7e3ee';
  ctx.font = '20px sans-serif';
  ctx.fillText(won ? state.homeClub.name + ' take the win!' : drawn ? 'Honours even after ninety minutes.' : state.awayClub.name + ' take it this time.', CANVAS_W / 2, 245);
  ctx.font = '17px sans-serif';
  ctx.fillText('Shots ' + state.shots.home + '-' + state.shots.away + ' · Fouls ' + state.fouls.home + '-' + state.fouls.away + ' · Saves ' + state.saves.home + '-' + state.saves.away + ' · Passes ' + state.passes.home + '-' + state.passes.away, CANVAS_W / 2, 285);
  if (state.trophy) {
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('THE EMBERLINE CUP IS YOURS — seven rivals beaten, one golden boot.', CANVAS_W / 2, 330);
  } else if (state.mode === 'cup') {
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#d7e3ee';
    ctx.fillText(won ? 'Round ' + state.cupRound + ' won — press Enter for the next rival.' : 'Cup run over at round ' + state.cupRound + '. Press Enter to try again.', CANVAS_W / 2, 330);
  }
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '16px sans-serif';
  ctx.fillText('Enter: play again · Esc: back to the menu', CANVAS_W / 2, 420);
  void ui;
}

export function drawScreen(ctx, state, ui, time) {
  if (!state) {
    if (ui.screen === 'club') drawClubSelect(ctx, ui);
    else if (ui.screen === 'draft') drawDraft(ctx, ui);
    else drawTitle(ctx, ui, time);
    return;
  }
  if (state.phase === 'halftime') drawHalftime(ctx, state, ui);
  else if (state.phase === 'fulltime') drawFulltime(ctx, state, ui);
  else drawMatchScene(ctx, state, time);
}
