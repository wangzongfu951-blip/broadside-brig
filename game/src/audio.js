// Tiny WebAudio synth: cannon booms, splashes, coins, creaks. No assets.
let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function noiseBuffer(c, seconds) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function boom(big = false) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, big ? 0.7 : 0.45);
  const f = c.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(big ? 420 : 320, t);
  f.frequency.exponentialRampToValueAtTime(60, t + (big ? 0.6 : 0.4));
  const g = c.createGain();
  g.gain.setValueAtTime(big ? 0.9 : 0.6, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 0.65 : 0.42));
  src.connect(f).connect(g).connect(c.destination); src.start(t);
  const o = c.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(72, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  const og = c.createGain();
  og.gain.setValueAtTime(big ? 0.8 : 0.5, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(og).connect(c.destination); o.start(t); o.stop(t + 0.4);
}

export function splash() {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.35);
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7;
  const g = c.createGain();
  g.gain.setValueAtTime(0.28, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.33);
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}

export function coin() {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime;
  for (const [dt, fr] of [[0, 1318], [0.07, 1760]]) {
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
    const g = c.createGain();
    g.gain.setValueAtTime(0.16, t + dt);
    g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.18);
    o.connect(g).connect(c.destination); o.start(t + dt); o.stop(t + dt + 0.2);
  }
}

export function creak() {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(90 + Math.random() * 40, t);
  o.frequency.linearRampToValueAtTime(60 + Math.random() * 30, t + 0.4);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.06, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  o.connect(f).connect(g).connect(c.destination); o.start(t); o.stop(t + 0.45);
}

export function fanfare(win) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime;
  const notes = win ? [523, 659, 784, 1046] : [392, 330, 262, 196];
  notes.forEach((fr, i) => {
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
    const g = c.createGain();
    g.gain.setValueAtTime(0.2, t + i * 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.5);
    o.connect(g).connect(c.destination); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.55);
  });
}
