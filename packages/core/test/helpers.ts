/** Syntetiska gitarrljud för tester: grundton + övertoner med avklingning och valfri tonhöjdskurva. */
export function pluck(sr: number, dur: number, freq: (t: number) => number, amp = 0.5): Float32Array {
  const n = Math.floor(sr * dur), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; ph += (2 * Math.PI * freq(t)) / sr;
    const env = amp * Math.exp(-t * 1.5) * Math.min(1, t * 200);
    out[i] = env * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph));
  }
  return out;
}
/** Kör en tonhöjdsanalys ruta för ruta. */
import { detectPitch } from '../src/dsp/pitch';
import type { Frame } from '../src/dsp/analysis';
export function frames(sig: Float32Array, sr: number, hop = 441, win = 2048, offset = 0): Frame[] {
  const out: Frame[] = [];
  for (let i = 0; i + win <= sig.length; i += hop) {
    const r = detectPitch(sig.subarray(i, i + win), sr);
    out.push({ t: offset + (i + win / 2) / sr, f: r.f, clarity: r.clarity, rms: r.rms });
  }
  return out;
}
export function concat(...xs: Float32Array[]) { const n = xs.reduce((a, x) => a + x.length, 0); const o = new Float32Array(n); let p = 0; for (const x of xs) { o.set(x, p); p += x.length } return o }
export const silence = (sr: number, dur: number) => new Float32Array(Math.floor(sr * dur));
