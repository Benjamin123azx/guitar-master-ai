/**
 * Tonhöjdsdetektering (portad från Guras stämapparat, testad med simulerade anslag).
 * YIN hittar perioden i tidsdomänen, sedan förfinas frekvensen med en fönstrad DTFT
 * runt grundtonen. Resultatet godtas bara när båda metoderna är överens.
 */
export interface PitchResult { f?: number; clarity?: number; rms: number }

const HANN = new Map<number, Float32Array>();
function hann(n: number) {
  let w = HANN.get(n);
  if (!w) { w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); HANN.set(n, w) }
  return w;
}
function dtft(b: Float32Array, w: Float32Array, sr: number, f: number) {
  const n = b.length, dw = (2 * Math.PI * f) / sr, cr = Math.cos(dw), ci = -Math.sin(dw);
  let zr = 1, zi = 0, re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    const v = b[i] * w[i]; re += v * zr; im += v * zi;
    const t = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = t;
    if ((i & 1023) === 1023) { const m = Math.hypot(zr, zi); zr /= m; zi /= m }
  }
  return Math.hypot(re, im);
}
function peakNear(b: Float32Array, w: Float32Array, sr: number, fc: number, span = 60) {
  let lo = fc * 2 ** (-span / 1200), hi = fc * 2 ** (span / 1200);
  const g = 0.381966;
  let x1 = lo + g * (hi - lo), x2 = hi - g * (hi - lo), f1 = dtft(b, w, sr, x1), f2 = dtft(b, w, sr, x2);
  for (let k = 0; k < 22; k++) {
    if (f1 > f2) { hi = x2; x2 = x1; f2 = f1; x1 = lo + g * (hi - lo); f1 = dtft(b, w, sr, x1) }
    else { lo = x1; x1 = x2; f1 = f2; x2 = hi - g * (hi - lo); f2 = dtft(b, w, sr, x2) }
  }
  return f1 > f2 ? { f: x1, m: f1 } : { f: x2, m: f2 };
}
/** Finjusterar en grov frekvens. Returnerar 0 om spektrum och YIN inte är överens. */
export function refine(b: Float32Array, sr: number, f: number): number {
  const w = hann(b.length);
  const p1 = peakNear(b, w, sr, f);
  const p2 = 2 * f < sr / 2 - 200 ? peakNear(b, w, sr, 2 * f) : { f: 2 * p1.f, m: 0 };
  const fr = p1.m >= 0.35 * p2.m ? p1.f : p2.f / 2;
  return Math.abs(1200 * Math.log2(fr / f)) < 30 ? fr : 0;
}

export function yin(b: Float32Array, sr: number, fmin = 62, fmax = 1000): PitchResult {
  const N = b.length;
  let rs = 0; const k0 = Math.max(0, N - 1024);
  for (let i = k0; i < N; i++) rs += b[i] * b[i];
  rs = Math.sqrt(rs / (N - k0));
  if (rs < 0.0004) return { rms: rs };
  const maxT = Math.min(Math.floor(sr / fmin), N >> 1), minT = Math.max(2, Math.floor(sr / fmax)), W = N - maxT;
  const d = new Float32Array(maxT + 2), c = new Float32Array(maxT + 2);
  for (let t = 1; t <= maxT + 1; t++) { let s = 0; for (let i = 0; i < W - 1; i++) { const x = b[i] - b[i + t]; s += x * x } d[t] = s }
  let run = 0; c[0] = 1;
  for (let t = 1; t <= maxT + 1; t++) { run += d[t]; c[t] = run ? (d[t] * t) / run : 1 }
  let gm = 1; for (let t = minT; t <= maxT; t++) if (c[t] < gm) gm = c[t];
  if (gm > 0.35) return { rms: rs };
  const th = Math.max(0.1, gm + 0.05); let tau = -1;
  for (let t = minT; t <= maxT; t++) { if (c[t] < th) { while (t + 1 <= maxT && c[t + 1] < c[t]) t++; tau = t; break } }
  if (tau < 1) return { rms: rs };
  // oktavskydd: en mycket djupare dal vid dubbla perioden betyder att tau var en halv period
  for (let k = 0; k < 2; k++) {
    const t2 = 2 * tau; if (t2 + 3 > maxT) break;
    let m = 1, mt = -1; for (let t = t2 - 3; t <= t2 + 3; t++) if (c[t] < m) { m = c[t]; mt = t }
    if (c[tau] > 0.04 && m < c[tau] * 0.4) tau = mt; else break;
  }
  const a = d[tau - 1], e = d[tau + 1], bb = d[tau], den = a + e - 2 * bb, sh = den > 0 ? (a - e) / (2 * den) : 0;
  return { f: sr / (tau + Math.max(-1, Math.min(1, sh))), clarity: 1 - c[tau], rms: rs };
}
/** YIN + förfining i ett anrop. */
export function detectPitch(b: Float32Array, sr: number, fmin = 62, fmax = 1000): PitchResult {
  const r = yin(b, sr, fmin, fmax);
  if (r.f) { const f2 = refine(b, sr, r.f); if (f2) r.f = f2 }
  return r;
}

/**
 * Stämningsföljare: väntar ut det skarpa anslaget (de första ~0,4 s låter falskt högt),
 * rapporterar sedan en stabil median och håller värdet medan strängen klingar av.
 */
export interface TrackerState { t0: number; peak: number; jmp: number; env: [number, number][]; h: [number, number][]; est: number | null; estT: number; idx: number }
export interface TrackOut { f: number; idx: number; hold: boolean; rough?: boolean }
export const newTracker = (): TrackerState => ({ t0: -9, peak: 0, jmp: 0, env: [], h: [], est: null, estT: -9, idx: -1 });

export function track(S: TrackerState, r: PitchResult, now: number, targets: number[], lock = -1): TrackOut | null {
  const rms = r.rms || 0;
  while (S.env.length && now - S.env[0][0] > 0.12) S.env.shift();
  const ref = S.env.length ? S.env[0][1] : 0; S.env.push([now, rms]);
  S.peak *= 0.985;
  if (rms > 0.004 && rms > ref * 1.8 && rms > S.peak * 0.1 && now - S.t0 > 0.15) { S.t0 = now; S.peak = rms; S.h = [] }
  if (rms > S.peak) S.peak = rms;
  const ok = !!r.f && (r.clarity ?? 0) > 0.8 && rms > Math.max(0.0005, S.peak * 0.003);
  if (ok) {
    const last = S.h.length ? S.h[S.h.length - 1][1] : 0;
    if (last && Math.abs(1200 * Math.log2(r.f! / last)) > 70) { if (++S.jmp >= 3) { S.h = []; S.jmp = 0 } } else S.jmp = 0;
    if (!S.jmp) S.h.push([now, r.f!]);
  }
  while (S.h.length && now - S.h[0][0] > 0.25) S.h.shift();
  const settled = now - S.t0 > 0.38;
  let use = S.h.filter((x) => x[0] - S.t0 > 0.38); let rough = false;
  if (!settled || use.length < 4) { use = S.h; rough = true }
  if (use.length < 3) { if (S.est && now - S.estT < 4) return { f: S.est, idx: S.idx, hold: true }; S.est = null; return null }
  const fs = use.map((x) => x[1]).sort((a, b) => a - b), fm = fs[fs.length >> 1];
  let idx = lock;
  if (idx < 0) { let best = 1e9; targets.forEach((f, i) => { const c = Math.abs(Math.log2(fm / f)); if (c < best) { best = c; idx = i } }) }
  if (!ok && !rough && S.est) return { f: S.est, idx: S.idx, hold: true };
  if (!rough) { S.est = fm; S.estT = now; S.idx = idx }
  return { f: fm, idx, hold: false, rough };
}
