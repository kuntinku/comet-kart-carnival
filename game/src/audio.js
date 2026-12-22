// All sound is synthesized with WebAudio: engine hum, drift squeal, item
// jingles and a little carnival bassline. No audio files, works offline.

let ctx = null, master = null, engineOsc = null, engineGain = null, muted = false, musicTimer = 0, noteIdx = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
  } catch { ctx = null; }
}

export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export function sfx(name) {
  if (!ctx || muted) return;
  if (name === 'count') tone(440, 0.16, 'square', 0.2);
  else if (name === 'go') { tone(880, 0.42, 'square', 0.24); tone(1320, 0.42, 'triangle', 0.14); }
  else if (name === 'item') { tone(660, 0.1, 'triangle', 0.2); tone(880, 0.1, 'triangle', 0.2, null, 0.09); tone(1180, 0.16, 'triangle', 0.2, null, 0.18); }
  else if (name === 'boost') tone(300, 0.5, 'sawtooth', 0.16, 980);
  else if (name === 'rocket') tone(900, 0.55, 'sawtooth', 0.13, 240);
  else if (name === 'hit') { tone(190, 0.3, 'square', 0.24, 70); tone(120, 0.36, 'triangle', 0.2, 50, 0.03); }
  else if (name === 'shieldPop') tone(1200, 0.22, 'sine', 0.22, 300);
  else if (name === 'lap') { tone(784, 0.14, 'triangle', 0.2); tone(1046, 0.22, 'triangle', 0.2, null, 0.13); }
  else if (name === 'finish') [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.22, null, i * 0.15));
  else if (name === 'click') tone(700, 0.06, 'triangle', 0.14);
  else if (name === 'driftBoost') tone(500, 0.34, 'sawtooth', 0.13, 1400);
}

// Engine pitch follows speed; called every frame while racing.
export function engineSound(speedRatio, drifting, racing) {
  if (!ctx || !engineOsc) return;
  const target = racing && !muted ? 0.045 + speedRatio * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(65 + speedRatio * 190 + (drifting ? 26 : 0), ctx.currentTime, 0.06);
}

// A cheerful four-bar bassline loop under the race (C major carnival bounce).
const BASSLINE = [131, 196, 165, 196, 147, 220, 196, 220, 131, 196, 165, 196, 175, 147, 131, 98];
export function musicTick(dt, racing) {
  if (!ctx || muted || !racing) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.21;
    tone(BASSLINE[noteIdx % BASSLINE.length], 0.19, 'triangle', 0.075);
    if (noteIdx % 4 === 0) tone(BASSLINE[noteIdx % BASSLINE.length] * 4, 0.12, 'sine', 0.03);
    noteIdx++;
  }
}
