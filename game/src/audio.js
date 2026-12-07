// All sound is synthesised with WebAudio: whistle, kick thump, crowd
// roar, referee peeps. No audio files, no network requests.
export function makeAudio() {
  return { ctx: null, muted: false, crowdGain: null };
}

function ensureCtx(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    // A gentle bed of crowd noise that swells on goals.
    const len = audio.ctx.sampleRate * 2;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = audio.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 480;
    filt.Q.value = 0.6;
    audio.crowdGain = audio.ctx.createGain();
    audio.crowdGain.gain.value = 0.05;
    src.connect(filt).connect(audio.crowdGain).connect(audio.ctx.destination);
    src.start();
  } catch (e) {
    audio.ctx = null;
  }
  return audio.ctx;
}

function tone(audio, freq, dur, type, vol, when) {
  const ctx = ensureCtx(audio);
  if (!ctx || audio.muted) return;
  const t0 = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(audio, dur, vol, freq) {
  const ctx = ensureCtx(audio);
  if (!ctx || audio.muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = freq || 900;
  const g = ctx.createGain();
  g.gain.value = vol || 0.3;
  src.connect(filt).connect(g).connect(ctx.destination);
  src.start();
}

export function audioUnlock(audio) {
  const ctx = ensureCtx(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function audioWhistle(audio, long) {
  // A referee's whistle: two sharp peeps, three when long.
  tone(audio, 2350, 0.22, 'square', 0.07);
  tone(audio, 2350, 0.22, 'square', 0.07, 0.28);
  if (long) tone(audio, 2350, 0.5, 'square', 0.07, 0.56);
}

export function audioKick(audio, hard) {
  noiseBurst(audio, 0.09, hard ? 0.5 : 0.28, 700);
  tone(audio, hard ? 130 : 95, 0.1, 'sine', 0.25);
}

export function audioGoalCheer(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx || audio.muted) return;
  noiseBurst(audio, 1.6, 0.55, 1400);
  tone(audio, 660, 0.5, 'sine', 0.08, 0.05);
  tone(audio, 880, 0.5, 'sine', 0.08, 0.2);
  if (audio.crowdGain) {
    audio.crowdGain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.15);
    audio.crowdGain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2.4);
  }
}

export function audioSave(audio) {
  noiseBurst(audio, 0.5, 0.3, 1100);
  tone(audio, 520, 0.3, 'sine', 0.1, 0.05);
}

export function audioSurge(audio) {
  tone(audio, 440, 0.18, 'triangle', 0.14);
  tone(audio, 660, 0.18, 'triangle', 0.14, 0.12);
  tone(audio, 880, 0.3, 'triangle', 0.14, 0.24);
}

export function audioToggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}
