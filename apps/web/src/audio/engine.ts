/**
 * Ljudmotorn (modul 9). Gitarrsträngar syntetiseras med Karplus-Strong (fysisk modell av en sträng):
 * ett kort brusutbrott matas runt i en fördröjningslinje med filter, precis som en vibrerande sträng.
 * Gitarrmodellerna skiljer sig i anslagsposition, mikrofonens (pickupens) klang, kropp och förstärkare.
 * Ärligt: det låter som en bra syntesgitarr, inte som en inspelad. För studiokvalitet behövs samplingar (se docs).
 */
import { midiToFreq } from '@gma/core';

export type GuitarModel = 'acoustic' | 'strat' | 'tele' | 'lespaul';
export const MODEL_NAMES: Record<GuitarModel, string> = { acoustic: 'Akustisk gitarr', strat: 'Stratocaster', tele: 'Telecaster', lespaul: 'Les Paul' };
interface ModelSpec { pickPos: number; bright: number; decay: number; pickup: { f: number; q: number; gain: number }[]; drive: number; lowpass: number; body?: boolean }
const MODELS: Record<GuitarModel, ModelSpec> = {
  acoustic: { pickPos: 0.18, bright: 0.62, decay: 0.996, pickup: [{ f: 110, q: 1.2, gain: 5 }, { f: 220, q: 1.5, gain: 3 }, { f: 3200, q: 0.8, gain: 3 }], drive: 0, lowpass: 9000, body: true },
  strat: { pickPos: 0.12, bright: 0.55, decay: 0.997, pickup: [{ f: 2800, q: 1.4, gain: 6 }, { f: 700, q: 1, gain: -3 }], drive: 0.15, lowpass: 6500 },
  tele: { pickPos: 0.08, bright: 0.68, decay: 0.996, pickup: [{ f: 3600, q: 1.6, gain: 7 }, { f: 400, q: 1, gain: -2 }], drive: 0.2, lowpass: 7500 },
  lespaul: { pickPos: 0.2, bright: 0.45, decay: 0.998, pickup: [{ f: 900, q: 0.9, gain: 5 }, { f: 3000, q: 1, gain: -3 }], drive: 0.55, lowpass: 4800 },
};

export type Articulation = 'normal' | 'palmMute' | 'harmonic' | 'dead' | 'pinch';
export interface NoteOpts {
  midi: number; time: number; dur?: number; vel?: number; art?: Articulation;
  /** bend i halvtoner, tid till toppen och om den släpps */ bend?: { semis: number; at?: number; rise?: number; release?: number };
  vibrato?: { rate: number; depthCents: number; delay?: number }; slideTo?: number; slideTime?: number; model?: GuitarModel;
}

let ctx: AudioContext | null = null;
let master: GainNode; let busses: Partial<Record<GuitarModel, AudioNode>> = {};
export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain(); master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export const now = () => audio().currentTime;
export function masterOut(): AudioNode { audio(); return master }

function shaper(c: BaseAudioContext, amount: number) {
  const ws = c.createWaveShaper(); const n = 2048; const curve = new Float32Array(n); const k = amount * 40 + 1;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k) }
  ws.curve = curve; ws.oversample = '4x'; return ws;
}
/** En förstärkar- och pickupkedja per modell, delad av alla toner. */
function bus(model: GuitarModel): AudioNode {
  if (busses[model]) return busses[model]!;
  const c = audio(); const m = MODELS[model];
  const input = c.createGain(); let node: AudioNode = input;
  for (const p of m.pickup) { const f = c.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = p.f; f.Q.value = p.q; f.gain.value = p.gain; node.connect(f); node = f }
  if (m.drive > 0) { const pre = c.createGain(); pre.gain.value = 1 + m.drive * 3; const ws = shaper(c, m.drive); const post = c.createGain(); post.gain.value = 0.7 / (1 + m.drive); node.connect(pre).connect(ws).connect(post); node = post }
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = m.lowpass; lp.Q.value = 0.7; node.connect(lp);
  lp.connect(master); busses[model] = input; return input;
}

const cache = new Map<string, AudioBuffer>();
/** Renderar en sträng med Karplus-Strong (med stämd allpass-fördröjning så tonen blir exakt). */
function renderString(freq: number, model: GuitarModel, art: Articulation, dur: number): AudioBuffer {
  const c = audio(); const sr = c.sampleRate;
  const key = `${freq.toFixed(2)}|${model}|${art}|${dur}`;
  const hit = cache.get(key); if (hit) return hit;
  const data = ksRender(freq, sr, model, art, dur);
  const buf = c.createBuffer(1, data.length, sr); buf.getChannelData(0).set(data);
  if (cache.size > 400) cache.clear();
  cache.set(key, buf); return buf;
}
/** Ren funktion (testbar utan webbläsare): renderar en sträng till samplingar. */
export function ksRender(freq: number, sr: number, model: GuitarModel, art: Articulation, dur: number): Float32Array {
  const m = MODELS[model];
  const n = Math.floor(sr * dur); const out = new Float32Array(n);
  let decay = m.decay; let damp = 0.5;
  if (art === 'palmMute') { decay = 0.965; damp = 0.35 } else if (art === 'dead') { decay = 0.8; damp = 0.2 }
  // högre toner klingar av snabbare, som på en riktig gitarr
  decay = Math.pow(decay, Math.max(0.6, freq / 196) ** 0.35);
  // loopens längd = fördröjningslinjen + medelvärdesfiltrets fördröjning (1 - damp) + allpassens bråkdel
  const period = sr / freq; const lag = 1 - damp; let N = Math.floor(period - lag - 0.1); let frac = period - lag - N;
  if (frac < 0.1) { N -= 1; frac += 1 }
  const apC = (1 - frac) / (1 + frac);
  const line = new Float32Array(N + 2);
  // excitation: brus format av anslagspositionen (kamfilter) och ljushet
  const pp = Math.max(1, Math.round(N * m.pickPos));
  let lp = 0; const soft = art === 'palmMute' ? 0.25 : art === 'dead' ? 0.1 : m.bright;
  for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; lp = lp + soft * (r - lp); line[i] = lp }
  for (let i = N - 1; i >= pp; i--) line[i] -= line[i - pp];
  let mean = 0; for (let i = 0; i < N; i++) mean += line[i]; mean /= N; for (let i = 0; i < N; i++) line[i] -= mean;
  let idx = 0, apX = 0, apY = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const cur = line[idx];
    const avg = damp * cur + (1 - damp) * prev; prev = cur;
    const y = apC * avg + apX - apC * apY; apX = avg; apY = y; // allpass för fininställning
    line[idx] = y * decay; out[i] = cur;
    idx++; if (idx >= N) idx = 0;
  }
  // flageolett: ren ton med snabb insvängning
  if (art === 'harmonic' || art === 'pinch') { for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / (sr * 0.004)) }
  let pk = 0; for (let i = 0; i < Math.min(n, sr * 0.2); i++) pk = Math.max(pk, Math.abs(out[i]));
  if (pk > 0) for (let i = 0; i < n; i++) out[i] /= pk;
  return out;
}

/** Spelar en ton med valfri teknik. Returnerar källan så att den kan stoppas. */
export function playNote(o: NoteOpts, dest?: AudioNode): AudioBufferSourceNode {
  const c = audio(); const model = o.model ?? 'strat'; const art = o.art ?? 'normal';
  let midi = o.midi; if (art === 'harmonic') midi += 12; if (art === 'pinch') midi += 19;
  const dur = art === 'dead' ? 0.25 : art === 'palmMute' ? 0.6 : Math.min(6, Math.max(1.5, (o.dur ?? 1.5) + 0.8));
  const src = c.createBufferSource(); src.buffer = renderString(midiToFreq(midi), model, art, dur);
  const g = c.createGain(); const v = (o.vel ?? 0.8) * (art === 'harmonic' ? 0.9 : art === 'pinch' ? 0.7 : 1);
  const t = o.time; g.gain.setValueAtTime(v, t);
  if (o.dur) { g.gain.setValueAtTime(v, t + o.dur); g.gain.exponentialRampToValueAtTime(0.0008, t + o.dur + 0.08) }
  let node: AudioNode = g;
  if (art === 'pinch') { const ws = shaper(c, 0.8); g.connect(ws); node = ws }
  if (art === 'palmMute') { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; node.connect(f); node = f }
  src.connect(g); node.connect(dest ?? bus(model));
  // tonhöjdsrörelser via detune (cent)
  const d = src.detune; d.setValueAtTime(0, t);
  if (o.bend) {
    const at = t + (o.bend.at ?? 0.05), top = at + (o.bend.rise ?? 0.18);
    d.setValueAtTime(0, at); d.linearRampToValueAtTime(o.bend.semis * 100, top);
    if (o.bend.release !== undefined) { d.setValueAtTime(o.bend.semis * 100, t + o.bend.release); d.linearRampToValueAtTime(0, t + o.bend.release + 0.15) }
  }
  if (o.slideTo !== undefined) {
    const st = t + Math.min(0.15, (o.dur ?? 0.4) * 0.4), len = o.slideTime ?? 0.12, steps = o.slideTo - o.midi;
    for (let k = 1; k <= Math.abs(steps); k++) d.setValueAtTime(Math.sign(steps) * k * 100, st + (len * k) / Math.abs(steps));
  }
  if (o.vibrato) {
    const lfo = c.createOscillator(); lfo.frequency.value = o.vibrato.rate; const depth = c.createGain(); depth.gain.value = 0;
    const vs = t + (o.vibrato.delay ?? 0.15); depth.gain.setValueAtTime(0, vs); depth.gain.linearRampToValueAtTime(o.vibrato.depthCents, vs + 0.25);
    lfo.connect(depth).connect(d); lfo.start(t); lfo.stop(t + dur);
  }
  src.start(t); src.stop(t + dur);
  return src;
}

export type StrumStyle = 'down' | 'up' | 'arpeggio' | 'fingerstyle';
export const STRUM_NAMES: Record<StrumStyle, string> = { down: 'Nedslag', up: 'Uppslag', arpeggio: 'Arpeggio', fingerstyle: 'Fingerstyle' };
/** Spelar ett ackord (MIDI-toner från basen och uppåt) i vald stil. */
export function playChord(midis: number[], style: StrumStyle, model: GuitarModel = 'acoustic', t0 = now() + 0.03, bpm = 80): number {
  const beat = 60 / bpm;
  if (style === 'down' || style === 'up') {
    const order = style === 'down' ? midis : [...midis].reverse();
    order.forEach((m, i) => playNote({ midi: m, time: t0 + i * 0.018, vel: 0.75 - i * 0.03, model, dur: 2.5 }));
    return t0 + 2.5;
  }
  if (style === 'arpeggio') {
    const seq = [...midis, ...[...midis].reverse().slice(1, -1)];
    seq.forEach((m, i) => playNote({ midi: m, time: t0 + (i * beat) / 2, vel: 0.7, model, dur: 2 }));
    return t0 + (seq.length * beat) / 2;
  }
  // Travis-mönster: tummen växlar bas, fingrarna spelar diskanten mellan
  const bass = midis.slice(0, Math.min(3, midis.length - 1)), treble = midis.slice(-3);
  const pat: [number, number[]][] = [[0, [bass[0]]], [0.5, [treble[2] ?? treble[0]]], [1, [bass[1] ?? bass[0]]], [1.5, [treble[1] ?? treble[0]]], [2, [bass[0]]], [2.5, [treble[0]]], [3, [bass[1] ?? bass[0]]], [3.5, [treble[2] ?? treble[0], treble[1] ?? treble[0]]]];
  for (const [b, ms] of pat) ms.forEach((m) => playNote({ midi: m, time: t0 + b * beat, vel: b % 1 ? 0.6 : 0.75, model, dur: beat * 1.8 }));
  return t0 + 4 * beat;
}

/** Trummor och bas för backing tracks, syntetiserade. */
export function drum(kind: 'kick' | 'snare' | 'hat', t: number, vel = 0.8, dest: AudioNode = masterOut()) {
  const c = audio(); const g = c.createGain(); g.connect(dest);
  if (kind === 'kick') {
    const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g); o.start(t); o.stop(t + 0.4); return;
  }
  const len = kind === 'snare' ? 0.2 : 0.05; const nb = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
  const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = nb; const f = c.createBiquadFilter();
  f.type = kind === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'snare' ? 1800 : 7000;
  g.gain.setValueAtTime(vel * (kind === 'snare' ? 0.7 : 0.25), t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g); s.start(t);
  if (kind === 'snare') { const o = c.createOscillator(); const og = c.createGain(); o.frequency.value = 190; og.gain.setValueAtTime(vel * 0.4, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(og).connect(dest); o.start(t); o.stop(t + 0.12) }
}
export function bassNote(midi: number, t: number, dur: number, vel = 0.7) {
  playNote({ midi, time: t, dur, vel, model: 'lespaul', art: 'normal' }, bassBus());
}
let bb: AudioNode | null = null;
function bassBus() { if (bb) return bb; const c = audio(); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = c.createGain(); g.gain.value = 1.2; f.connect(g).connect(masterOut()); bb = f; return f }

/** Klick för metronomen: högre ton på taktens första slag. */
export function click(t: number, accent: boolean, vol = 0.6) {
  const c = audio(); const o = c.createOscillator(); const g = c.createGain();
  o.frequency.value = accent ? 1760 : 1100; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  o.connect(g).connect(masterOut()); o.start(t); o.stop(t + 0.06);
}
