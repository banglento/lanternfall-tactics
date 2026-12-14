// Procedural WebAudio sound: no audio files, every blip is synthesised.
// The context is created lazily on the first user gesture (browser policy),
// and screenshot mode never touches it, so staged renders stay silent.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// One oscillator note with a soft exponential decay.
function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// Short filtered-noise burst for hits and splashes.
function noise(dur, gain = 0.1, cutoff = 900) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.07); },
  move()   { tone(330, 0.12, 'sine', 0.06, 0, 440); },
  denied() { tone(160, 0.14, 'square', 0.045); },
  shoot()  { tone(980, 0.16, 'sawtooth', 0.05, 0, 320); },
  hit()    { noise(0.14, 0.14, 700); tone(140, 0.16, 'triangle', 0.12, 0, 70); },
  splash() { noise(0.22, 0.1, 1400); tone(520, 0.2, 'sine', 0.07, 0, 180); },
  down()   { tone(420, 0.4, 'triangle', 0.1, 0, 90); noise(0.3, 0.08, 500); },
  turn()   { tone(523, 0.1, 'triangle', 0.06); tone(784, 0.12, 'triangle', 0.06, 0.09); },
  win()    { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, i * 0.13)); },
  lose()   { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, i * 0.16)); },
};
