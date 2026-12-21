// Everything is synthesised from one buffer of noise. Silent until the first tap.
import { data } from './storage.js';

let ctx = null, master, noise, scrape, wind;
const enabled = () => data.settings.sound;

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { ctx = new AC(); } catch { return; }
  master = ctx.createGain();
  master.gain.value = enabled() ? 0.8 : 0;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  scrape = voice('bandpass', 1800, 1.2);
  wind = voice('lowpass', 320, 0.6);
  const lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.frequency.value = 0.07; depth.gain.value = 140;
  lfo.connect(depth); depth.connect(wind.filter.frequency); lfo.start();
}

function voice(type, freq, q) {
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noise; src.loop = true;
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  gain.gain.value = 0;
  src.connect(filter); filter.connect(gain); gain.connect(master); src.start();
  return { filter, gain };
}

const TONE = {
  hammer: { f: 900, q: 0.8, g: 0.05 },
  scribe: { f: 3400, q: 5, g: 0.10 },
  brush: { f: 5200, q: 0.5, g: 0.045 },
};

/** Continuous sound while a tool moves. Harder rock rings higher; bone is brighter still. */
export function toolSound(tool, hardness, contact) {
  if (!ctx || !enabled()) return;
  const t = TONE[tool], now = ctx.currentTime;
  scrape.filter.Q.setTargetAtTime(t.q, now, 0.02);
  scrape.filter.frequency.setTargetAtTime(t.f * (0.8 + hardness * 0.12) * (contact ? 1.35 : 1), now, 0.03);
  scrape.gain.gain.cancelScheduledValues(now);
  scrape.gain.gain.setTargetAtTime(t.g, now, 0.012);
  scrape.gain.gain.setTargetAtTime(0, now + 0.07, 0.05);
}

function hit(freq, decay, level, type = 'bandpass', q = 2) {
  if (!ctx || !enabled()) return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(level, now); g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(now, Math.random() * 1.5, decay + 0.02);
}
function tone(freq, at, len, level) {
  const now = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(level, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + len);
  o.connect(g); g.connect(master); o.start(now); o.stop(now + len + 0.05);
}
export const chip = (hardness) => { hit(700 + hardness * 420, 0.07, 0.5, 'bandpass', 3); hit(160, 0.09, 0.5, 'lowpass', 1); };
export const crack = () => { hit(2600, 0.05, 0.4, 'highpass', 0.7); };
export const tap = () => hit(1300, 0.03, 0.12);
export const stamp = () => { hit(140, 0.14, 0.9, 'lowpass', 1); hit(900, 0.04, 0.2); };
export const chime = () => { if (ctx && enabled()) [392, 523.25, 659.25].forEach((f, i) => tone(f, i * 0.11, 0.9, 0.06)); };
export const thud = () => { hit(90, 0.5, 1, 'lowpass', 1); hit(300, 0.3, 0.3, 'lowpass', 1); };

export function setWind(on) {
  if (ctx) wind.gain.gain.setTargetAtTime(on && enabled() ? 0.045 : 0, ctx.currentTime, 0.8);
}
export function applyMute() {
  if (ctx) master.gain.setTargetAtTime(enabled() ? 0.8 : 0, ctx.currentTime, 0.03);
}
export function pause() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
