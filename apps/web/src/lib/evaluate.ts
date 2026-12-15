/** Gör om en analys till betyg 0–100 per område och coachens råd. */
import { align, analyzeBend, coach, dynamics, timing, vibrato, DEFAULT_VIBRATO, type Feedback, type NoteEvent } from '@gma/core';
import type { Analysis } from './analyze';
import type { MetricName } from './store';

export interface EvalOpts { bpm?: number; gridStart?: number; notesPerBeat?: number; expected?: number[]; bendTarget?: number; techniques?: string[]; metrics?: MetricName[] }
export interface Evaluation { metrics: Partial<Record<MetricName, number>>; feedback: Feedback[]; notes: NoteEvent[]; details: Record<string, number> }

const clamp = (x: number) => Math.round(Math.max(0, Math.min(100, x)));
export function evaluate(a: Analysis, o: EvalOpts): Evaluation {
  const notes = a.notes; const metrics: Partial<Record<MetricName, number>> = {}; const details: Record<string, number> = { notes: notes.length };
  const want = (m: MetricName) => !o.metrics || o.metrics.includes(m);
  const tm = o.bpm && o.gridStart !== undefined && notes.length >= 3 ? timing(notes.filter((n) => n.technique.includes('pick') || n.technique.includes('vibrato') || n.technique.includes('bend')).map((n) => n.start), o.bpm, o.gridStart, o.notesPerBeat ?? 1) : undefined;
  if (tm && want('timing')) { metrics.timing = clamp(100 - tm.stdMs * 1.5 - Math.max(0, Math.abs(tm.meanMs) - 10)); details.timingMeanMs = Math.round(tm.meanMs); details.timingStdMs = Math.round(tm.stdMs) }
  const pe = notes.map((n) => n.cents);
  if (pe.length && want('clean')) metrics.clean = clamp((pe.filter((c) => Math.abs(c) <= 25).length / pe.length) * 100);
  if (o.expected?.length && want('precision')) {
    const ref = o.expected.map((m, i) => ({ start: i, end: i + 0.5, midi: m }));
    const played = notes.map((n, i) => ({ ...n, start: i, end: i + 0.5 }));
    const hits = align(ref, played, 3).filter(([r, p]) => ref[r].midi === played[p].midi).length;
    // spelaren loopar ofta övningen; räkna träffar mot så många varv som spelats
    const laps = Math.max(1, Math.round(notes.length / o.expected.length));
    const ref2 = Array.from({ length: laps }, () => o.expected!).flat().map((m, i) => ({ start: i, end: i + 0.5, midi: m }));
    const hits2 = align(ref2, played, 3).filter(([r, p]) => ref2[r].midi === played[p].midi).length;
    metrics.precision = clamp((Math.max(hits / Math.max(ref.length, Math.min(notes.length, ref.length)), hits2 / Math.max(ref2.length, notes.length))) * 100);
  } else if (metrics.clean !== undefined && want('precision')) metrics.precision = metrics.clean;
  const dyn = dynamics(notes);
  if (notes.length >= 3 && want('dynamics')) { metrics.dynamics = clamp(100 - dyn.consistencyDb * 12); details.dynamicsSpreadDb = +dyn.consistencyDb.toFixed(1) }
  const vibs = notes.map((n) => vibrato(n.curve)).filter((v) => v.present);
  if (want('vibrato')) {
    if (vibs.length) {
      const r = vibs.reduce((a, v) => a + v.rateHz, 0) / vibs.length, w = vibs.reduce((a, v) => a + v.widthCents, 0) / vibs.length;
      const rOk = r < DEFAULT_VIBRATO.minHz ? DEFAULT_VIBRATO.minHz - r : r > DEFAULT_VIBRATO.maxHz ? r - DEFAULT_VIBRATO.maxHz : 0;
      const wOk = w < DEFAULT_VIBRATO.minWidth ? DEFAULT_VIBRATO.minWidth - w : w > DEFAULT_VIBRATO.maxWidth ? w - DEFAULT_VIBRATO.maxWidth : 0;
      metrics.vibrato = clamp(100 - rOk * 25 - wOk * 1.2); details.vibratoHz = +r.toFixed(2); details.vibratoCents = Math.round(w);
    } else if (o.metrics?.includes('vibrato')) metrics.vibrato = 0;
  }
  const bends = o.bendTarget ? notes.filter((n) => n.technique.includes('bend')).map((n) => analyzeBend(n, o.bendTarget!)) : [];
  if (bends.length && want('bending')) { metrics.bending = clamp(100 - (bends.reduce((a, b) => a + Math.abs(b.errorCents), 0) / bends.length) * 1.5); details.bendErrorCents = Math.round(bends.reduce((a, b) => a + b.errorCents, 0) / bends.length) }
  else if (o.bendTarget && want('bending')) metrics.bending = 0;
  if (want('muting')) { metrics.muting = clamp(100 - a.ring * 300); details.ring = +a.ring.toFixed(2) }
  if (o.techniques?.length && want('technique')) {
    const found = o.techniques.filter((t) => notes.some((n) => n.technique.includes(t as never))).length;
    metrics.technique = clamp((found / o.techniques.length) * 100);
  }
  const feedback = coach({ timing: tm, vibratos: vibs, bends, pitchErrorsCents: pe, ringInGaps: o.metrics && !o.metrics.includes('muting') ? undefined : a.ring, notes });
  if (notes.length && o.metrics?.includes('vibrato') && !vibs.length && !o.bendTarget) feedback.unshift({ id: 'no-vib', severity: 'fix', text: 'Jag hörde inget vibrato.', detail: 'Håll tonen minst en sekund och gunga den jämnt, ungefär 5 gånger per sekund.' });
  if (notes.length && o.bendTarget && !bends.length && o.metrics?.includes('bending')) feedback.unshift({ id: 'no-bend', severity: 'fix', text: 'Jag hörde ingen bend.', detail: 'Tryck strängen uppåt tills tonen stiger till målet.' });
  if (!notes.length) feedback.unshift({ id: 'silent', severity: 'fix', text: 'Jag hörde inga toner.', detail: 'Kontrollera att mikrofonen är på och spela lite starkare eller närmare.' });
  return { metrics, feedback, notes, details };
}
export const METRIC_SV: Record<MetricName, string> = { precision: 'Precision', clean: 'Renhet', timing: 'Timing', dynamics: 'Dynamik', technique: 'Teknikutförande', vibrato: 'Vibrato', bending: 'Bending', muting: 'Dämpning' };
