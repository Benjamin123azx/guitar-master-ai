/**
 * Mayer Accuracy Score (modul 13) och jämförelse mot en referens.
 * Referensen är alltid användarens egen (importerad MIDI/tab eller egen inspelning), aldrig medföljande låtdata.
 */
import { vibrato, type NoteEvent } from './dsp/analysis';

export const MAYER_WEIGHTS = { pitch: 0.30, timing: 0.25, vibrato: 0.15, bending: 0.15, dynamics: 0.10, phrasing: 0.05 } as const;
export type ScoreParts = Record<keyof typeof MAYER_WEIGHTS, number>;
export const LEVELS = [
  { min: 96, name: 'Mayer Master' }, { min: 90, name: 'Pro' }, { min: 80, name: 'Advanced' },
  { min: 60, name: 'Intermediate' }, { min: 0, name: 'Beginner' },
] as const;
export const LEVEL_SV: Record<string, string> = { 'Mayer Master': 'Mayer-mästare', Pro: 'Proffs', Advanced: 'Avancerad', Intermediate: 'Mellannivå', Beginner: 'Nybörjare' };

export function totalScore(parts: ScoreParts): number {
  let s = 0;
  for (const k of Object.keys(MAYER_WEIGHTS) as (keyof ScoreParts)[]) s += clamp(parts[k]) * MAYER_WEIGHTS[k];
  return Math.round(s * 10) / 10;
}
export function levelFor(score: number): string {
  return LEVELS.find((l) => score >= l.min)!.name;
}

export interface RefNote { start: number; end: number; midi: number; bend?: number; vibrato?: boolean; velocity?: number }

/** Parar ihop spelade toner med referenstoner (dynamisk programmering, tillåter missade och extra toner). */
export function align(ref: RefNote[], played: NoteEvent[], tolerance = 0.35): [number, number][] {
  const n = ref.length, m = played.length;
  const INF = 1e9; const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const P = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (i && D[i - 1][j] + 1 < D[i][j]) { D[i][j] = D[i - 1][j] + 1; P[i][j] = 1 }
    if (j && D[i][j - 1] + 1 < D[i][j]) { D[i][j] = D[i][j - 1] + 1; P[i][j] = 2 }
    if (i && j) {
      const r = ref[i - 1], p = played[j - 1];
      const pitch = Math.min(1, Math.abs(r.midi - p.midi) / 2);
      const dt = Math.min(1, Math.abs(r.start - p.start) / tolerance);
      const c = D[i - 1][j - 1] + pitch * 1.2 + dt * 0.6;
      if (c < D[i][j]) { D[i][j] = c; P[i][j] = 3 }
    }
  }
  const pairs: [number, number][] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const p = P[i][j];
    if (p === 3) { pairs.push([i - 1, j - 1]); i--; j-- } else if (p === 1) i--; else j--;
  }
  return pairs.reverse();
}

/** Jämför ett framförande mot referensen och ger delbetyg 0–100 per kategori. */
export function compare(ref: RefNote[], played: NoteEvent[]): { parts: ScoreParts; total: number; level: string; matched: number } {
  if (!ref.length) throw new Error('Referensen är tom');
  // flytta det spelade så att första tonerna linjerar (användaren startar sällan exakt på 0)
  const shift = played.length ? played[0].start - ref[0].start : 0;
  const pl = played.map((p) => ({ ...p, start: p.start - shift, end: p.end - shift }));
  const pairs = align(ref, pl);
  const hits = pairs.filter(([a, b]) => ref[a].midi === pl[b].midi);
  const pitch = (hits.length / Math.max(ref.length, played.length)) * 100;
  const dts = hits.map(([a, b]) => Math.abs(ref[a].start - pl[b].start) * 1000);
  const timing = dts.length ? 100 * Math.max(0, 1 - avg(dts) / 150) * (hits.length / ref.length) : 0;
  const vibRefs = hits.filter(([a]) => ref[a].vibrato);
  const vibrato_ = vibRefs.length ? (vibRefs.filter(([, b]) => vibrato(pl[b].curve).present).length / vibRefs.length) * 100 : 100;
  const bendRefs = hits.filter(([a]) => (ref[a].bend ?? 0) > 0);
  const bending = bendRefs.length ? avg(bendRefs.map(([a, b]) => {
    const c = pl[b].curve, c0 = c[0]?.c ?? 0, top = Math.max(...c.map((x) => x.c)) - c0;
    return 100 * Math.max(0, 1 - Math.abs(top - ref[a].bend! * 100) / 100);
  })) : 100;
  const vr = hits.filter(([a]) => ref[a].velocity !== undefined);
  const dynamics = vr.length >= 3 ? 50 + 50 * corr(vr.map(([a]) => ref[a].velocity!), vr.map(([, b]) => pl[b].peakRms)) : 75;
  const durs = hits.map(([a, b]) => [ref[a].end - ref[a].start, pl[b].end - pl[b].start]);
  const phrasing = durs.length >= 3 ? 50 + 50 * corr(durs.map((d) => d[0]), durs.map((d) => d[1])) : 75;
  const parts: ScoreParts = { pitch, timing, vibrato: vibrato_, bending, dynamics, phrasing };
  for (const k of Object.keys(parts) as (keyof ScoreParts)[]) parts[k] = Math.round(clamp(parts[k]));
  const total = totalScore(parts);
  return { parts, total, level: levelFor(total), matched: hits.length };
}

const clamp = (x: number) => Math.max(0, Math.min(100, Number.isFinite(x) ? x : 0));
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
function corr(a: number[], b: number[]) {
  const ma = avg(a), mb = avg(b); let n = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2 }
  return da && db ? n / Math.sqrt(da * db) : 0;
}
