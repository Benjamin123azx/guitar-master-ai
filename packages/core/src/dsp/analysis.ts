/**
 * Analys av spelat material: delar upp en tonhöjdskurva i toner, känner igen tekniker
 * (bend, vibrato, slide, hammer-on, pull-off) och mäter timing, dynamik och dämpning.
 * All analys är riktig signalbehandling på mikrofonljudet, ingen gissning.
 */
import { freqToMidi } from '../theory';

/** En analysruta, vanligen var 10:e ms. */
export interface Frame { t: number; f?: number; clarity?: number; rms: number }
export type Technique = 'pick' | 'hammer' | 'pull' | 'slide' | 'bend' | 'vibrato';
export interface NoteEvent {
  start: number; end: number; midi: number; /** medelavvikelse i cent från närmaste halvton */ cents: number;
  peakRms: number; technique: Technique[]; curve: { t: number; c: number }[]; /** cent relativt startton */
}

const MIN_RMS = 0.003;

/**
 * Steg 1: dela upp i anslag (energisprång eller tystnad).
 * Steg 2: inom varje anslag letas tonhöjdsövergångar. En snabb övergång (≤ 60 ms) till en ny stabil
 * halvton är hammer-on/pull-off, en snabb glidning över flera halvtoner är slide, en långsam stigning är bend.
 */
export function segmentNotes(frames: Frame[], a4 = 440): NoteEvent[] {
  type Pt = { t: number; m: number; rms: number };
  const runs: { pts: Pt[]; onsetTech?: Technique }[] = [];
  let cur: Pt[] | null = null; let prevRms = 0; let lastT = -1; let pending = false;
  for (const fr of frames) {
    const voiced = !!fr.f && (fr.clarity ?? 1) > 0.75 && fr.rms > MIN_RMS;
    // ett anslag kan landa i rutor utan tydlig tonhöjd; kom ihåg det till nästa tonande ruta
    if (fr.rms > MIN_RMS * 2 && fr.rms > prevRms * 1.7) pending = true;
    prevRms = fr.rms * 0.6 + prevRms * 0.4;
    if (!voiced) { if (cur && fr.t - lastT > 0.06) { runs.push({ pts: cur }); cur = null } continue }
    const onset = pending; pending = false;
    if (cur && onset) { runs.push({ pts: cur }); cur = null }
    if (!cur) cur = [];
    cur.push({ t: fr.t, m: freqToMidi(fr.f!, a4), rms: fr.rms }); lastT = fr.t;
  }
  if (cur) runs.push({ pts: cur });

  const notes: NoteEvent[] = [];
  const emit = (pts: Pt[], tech: Technique[], end: number) => {
    if (pts.length < 3) return;
    const head = pts.slice(0, Math.min(6, pts.length)).map((p) => p.m).sort((x, y) => x - y);
    const midi = Math.round(head[head.length >> 1]);
    const curve = pts.map((p) => ({ t: p.t, c: (p.m - midi) * 100 }));
    const t = [...tech];
    if (vibrato(curve).present) t.push('vibrato');
    notes.push({ start: pts[0].t, end, midi, cents: mean(pts.slice(0, 8).map((p) => (p.m - midi) * 100)), peakRms: Math.max(...pts.map((p) => p.rms)), technique: t.length ? t : ['pick'], curve });
  };
  for (const run of runs) {
    const pts = run.pts; let segStart = 0; let tech: Technique[] = [];
    let anchor = median(pts.slice(0, 3).map((p) => p.m));
    let i = 3;
    while (i < pts.length) {
      const ref = anchor;
      if (Math.abs(pts[i].m - ref) <= 0.4) { i++; continue }
      // övergång börjar vid i-1; leta upp där tonhöjden blir stabil igen
      let k0 = i - 1; while (k0 > segStart && Math.abs(pts[k0].m - ref) > 0.1) k0--;
      const ts = pts[k0].t; let j = i;
      const stableAt = (k: number) => { const w = pts.slice(k, k + 4).map((p) => p.m); return w.length === 4 && Math.max(...w) - Math.min(...w) < 0.12 };
      while (j + 3 < pts.length && !stableAt(j)) j++;
      if (j + 3 >= pts.length) { const up = pts.slice(i).some((p) => p.m - ref > 0.6); if (up && !tech.includes('bend')) tech.push('bend'); break }
      const m2 = pts[j].m, delta = m2 - ref, dur = pts[j].t - ts;
      anchor = m2;
      const nearSemi = Math.abs(m2 - Math.round(m2)) < 0.3;
      if (Math.abs(delta) >= 0.8 && nearSemi && dur <= 0.06) {
        emit(pts.slice(segStart, i), tech, pts[i - 1].t); segStart = j; tech = [delta > 0 ? 'hammer' : 'pull']; i = j + 3;
      } else if (Math.abs(delta) >= 2 && nearSemi && dur / Math.abs(delta) < 0.045) {
        emit(pts.slice(segStart, i), tech, pts[i - 1].t); segStart = j; tech = ['slide']; i = j + 3;
      } else {
        if (delta > 0.6 && !tech.includes('bend')) tech.push('bend');
        i = j + 1;
      }
    }
    emit(pts.slice(segStart), tech, pts[pts.length - 1].t);
  }
  return notes;
}

export interface VibratoInfo { present: boolean; rateHz: number; widthCents: number; regularity: number }
/** Vibrato: hastighet (svängningar per sekund) och bredd (cent topp till dal). */
export function vibrato(curve: { t: number; c: number }[]): VibratoInfo {
  const none = { present: false, rateHz: 0, widthCents: 0, regularity: 0 };
  if (curve.length < 20) return none;
  const dur = curve[curve.length - 1].t - curve[0].t; if (dur < 0.25) return none;
  // ta bort långsam trend (t.ex. en bend) med glidande medel ~0,25 s
  const win = Math.max(5, Math.round(curve.length * (0.25 / dur)));
  const det = curve.map((p, i) => {
    const a = Math.max(0, i - (win >> 1)), b = Math.min(curve.length, i + (win >> 1) + 1);
    let s = 0; for (let k = a; k < b; k++) s += curve[k].c; return p.c - s / (b - a);
  });
  const crossings: number[] = [];
  for (let i = 1; i < det.length; i++) if ((det[i - 1] < 0) !== (det[i] < 0)) crossings.push(curve[i].t);
  if (crossings.length < 6) return none;
  const periods: number[] = [];
  for (let i = 2; i < crossings.length; i++) periods.push(crossings[i] - crossings[i - 2]);
  const p = median(periods), rate = 1 / p;
  const width = 2 * Math.SQRT2 * std(det);
  const regularity = Math.max(0, 1 - std(periods) / (p || 1));
  const present = width > 15 && rate > 2 && rate < 12 && regularity > 0.3;
  return { present, rateHz: rate, widthCents: width, regularity };
}

export interface BendInfo { targetCents: number; reachedCents: number; errorCents: number; ok: boolean; riseTime: number }
/** Bend: når den målet? target i halvtoner (1 = halvt steg, 2 = helt steg). */
export function analyzeBend(n: NoteEvent, targetSemis: number): BendInfo {
  const c0 = n.curve[0]?.c ?? 0;
  const tops = n.curve.map((p) => p.c - c0);
  const peakIdx = tops.indexOf(Math.max(...tops));
  // där bendet planar ut: median av punkterna nära toppen
  const plateau = tops.filter((v) => v > tops[peakIdx] - 30);
  const reached = median(plateau);
  const target = targetSemis * 100;
  return { targetCents: target, reachedCents: reached, errorCents: reached - target, ok: Math.abs(reached - target) <= 20, riseTime: (n.curve[peakIdx]?.t ?? 0) - (n.curve[0]?.t ?? 0) };
}

export interface TimingInfo { offsetsMs: number[]; meanMs: number; stdMs: number; early: number; late: number }
/** Hur nära slagen (beat-rutnätet) anslagen ligger. subdiv 1 = fjärdedelar, 2 = åttondelar, 4 = sextondelar. */
export function timing(onsets: number[], bpm: number, startTime: number, subdiv = 1): TimingInfo {
  const step = 60 / bpm / subdiv;
  const offsetsMs = onsets.map((t) => { const k = Math.round((t - startTime) / step); return (t - (startTime + k * step)) * 1000 });
  return {
    offsetsMs, meanMs: mean(offsetsMs), stdMs: std(offsetsMs),
    early: offsetsMs.filter((x) => x < -25).length, late: offsetsMs.filter((x) => x > 25).length,
  };
}

export interface DynamicsInfo { meanDb: number; rangeDb: number; consistencyDb: number }
export function dynamics(notes: NoteEvent[]): DynamicsInfo {
  const db = notes.map((n) => 20 * Math.log10(Math.max(1e-6, n.peakRms)));
  if (!db.length) return { meanDb: -99, rangeDb: 0, consistencyDb: 0 };
  return { meanDb: mean(db), rangeDb: Math.max(...db) - Math.min(...db), consistencyDb: std(db) };
}

/** Dämpning: hur mycket ljud som ringer kvar i pauserna (0 = helt tyst, 1 = lika starkt som tonerna). */
export function muting(frames: Frame[], notes: NoteEvent[]): number {
  if (!notes.length) return 0;
  const inNote = (t: number) => notes.some((n) => t >= n.start && t <= n.end + 0.05);
  const gaps = frames.filter((f) => !inNote(f.t) && f.t > notes[0].start && f.t < notes[notes.length - 1].end);
  if (gaps.length < 5) return 0;
  const peak = mean(notes.map((n) => n.peakRms));
  return Math.min(1, mean(gaps.map((g) => g.rms)) / (peak || 1));
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const std = (xs: number[]) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) };
export const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] };

/**
 * Exakt anslagstid: rutorna är ~46 ms breda, så toners starttid finjusteras direkt i ljudet.
 * Anslaget är första samplingen efter tystnad som når 15 % av toppen, sökt från 80 ms före till 30 ms efter.
 * Hammer-ons och pull-offs har inget tydligt anslag och lämnas orörda.
 */
export function refineOnsets(samples: Float32Array, sr: number, offset: number, notes: NoteEvent[]): NoteEvent[] {
  return notes.map((n) => {
    if (n.technique.includes('hammer') || n.technique.includes('pull') || n.technique.includes('slide')) return n;
    const c = Math.round((n.start - offset) * sr);
    const a = Math.max(0, c - Math.round(0.08 * sr)), b = Math.min(samples.length, c + Math.round(0.03 * sr));
    if (b - a < 64) return n;
    // toppen i fönstret, och bakgrundsnivån som högsta utslag i en tyst bit före toppen
    let pk = a, pv = 0; for (let i = a; i < b; i++) { const v = Math.abs(samples[i]); if (v > pv) { pv = v; pk = i } }
    if (!pv) return n;
    // gå bakåt från toppen tills signalen varit under 15 % av toppen i en hel period (~6 ms)
    const thr = pv * 0.15, quiet = Math.round(0.006 * sr); let run = 0, k = pk;
    for (let i = pk; i >= a; i--) { if (Math.abs(samples[i]) < thr) { if (++run >= quiet) { k = i + run; break } } else run = 0; k = i }
    // första samplingen efter tystnaden som går över tröskeln
    while (k < pk && Math.abs(samples[k]) < thr) k++;
    return { ...n, start: offset + k / sr };
  });
}
