// Tumbleworks — audio.js
// All sound is synthesised with WebAudio: no audio files, no network. The
// context is created lazily on the first user gesture (browsers block audio
// before that), and every effect is a short oscillator or filtered-noise burst.
// The module is silent when the context cannot be created, and the game never
// depends on it.

let ctx = null;
let master = null;
let noiseBuffer = null;
let lastThud = 0;
let lastCreak = 0;
let rocketNodes = null;

/** Create the context on a user gesture; safe to call repeatedly. */
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  }
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    const len = ctx.sampleRate;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return true;
  } catch {
    ctx = null;
    return false;
  }
}

function now() {
  return ctx ? ctx.currentTime : 0;
}

/** A short filtered noise burst: the basis of thuds, pops and shatters. */
function noiseBurst(duration, filterFreq, gainValue, type = 'lowpass') {
  if (!ctx) return;
  const t = now();
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(t);
  source.stop(t + duration + 0.05);
}

/** A short tone with a pitch slide, for clicks, pops and chimes. */
function tone(freqFrom, freqTo, duration, gainValue, type = 'sine') {
  if (!ctx) return;
  const t = now();
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freqFrom), t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

/** A UI click when a part is picked up or a button is pressed. */
export function sfxClick() {
  tone(620, 440, 0.07, 0.25, 'triangle');
}

/** A soft wooden knock when a part is placed. */
export function sfxPlace() {
  tone(220, 140, 0.09, 0.3, 'triangle');
  noiseBurst(0.06, 900, 0.12);
}

/** A thud scaled to the impact; throttled so a pile-up does not roar. */
export function sfxThud(strength) {
  if (!ctx) return;
  const t = performance.now();
  if (t - lastThud < 70) return;
  lastThud = t;
  const s = Math.min(1, strength / 900);
  noiseBurst(0.14 + s * 0.1, 220 + s * 180, 0.25 + s * 0.5);
  tone(90 + s * 40, 55, 0.16, 0.3 + s * 0.3, 'sine');
}

/** A wooden creak when a weld joint is under heavy load. */
export function sfxCreak() {
  if (!ctx) return;
  const t = performance.now();
  if (t - lastCreak < 240) return;
  lastCreak = t;
  tone(140, 95, 0.22, 0.12, 'sawtooth');
}

/** The snap of a weld joint breaking. */
export function sfxBreak() {
  noiseBurst(0.12, 1400, 0.3, 'bandpass');
  tone(320, 130, 0.12, 0.2, 'square');
}

/** A balloon popping. */
export function sfxPop() {
  noiseBurst(0.09, 2400, 0.5, 'highpass');
  tone(500, 90, 0.1, 0.35, 'sine');
}

/** Glass shattering: bright noise with a high ringing tone. */
export function sfxShatter() {
  noiseBurst(0.35, 5200, 0.4, 'highpass');
  tone(2100, 1500, 0.3, 0.12, 'sine');
}

/** A rising rocket loop while any rocket burns; call every frame with a flag. */
export function sfxRocket(on) {
  if (!ctx) return;
  if (on && !rocketNodes) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 800;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now());
    gain.gain.exponentialRampToValueAtTime(0.16, now() + 0.15);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    rocketNodes = { source, gain };
  } else if (!on && rocketNodes) {
    const { source, gain } = rocketNodes;
    rocketNodes = null;
    gain.gain.exponentialRampToValueAtTime(0.0001, now() + 0.2);
    source.stop(now() + 0.25);
  }
}

/** A little arpeggio when a level is won. */
export function sfxWin() {
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    setTimeout(() => tone(freq, freq, 0.35, 0.28, 'triangle'), i * 110);
  });
}

/** Stop any looping rocket sound (leaving the page, pausing). */
export function sfxStopAll() {
  sfxRocket(false);
}
