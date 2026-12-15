/** Ljud till tab: toner från analysen läggs ut på greppbrädan med så lite handrörelse som möjligt. */
import type { NoteEvent } from './dsp/analysis';
import { writeTab } from './tab';

export interface Placed { string: number; fret: number; midi: number; start: number; end: number; technique: string[] }

/** Viterbi-sökning: billigast väg genom alla möjliga sträng/band-val. */
export function placeOnFretboard(notes: { midi: number; start: number; end: number; technique?: string[] }[], tuning: number[], maxFret = 22): Placed[] {
  if (!notes.length) return [];
  const cands = notes.map((n) => tuning.map((o, s) => ({ s, f: n.midi - o })).filter((c) => c.f >= 0 && c.f <= maxFret));
  const cost: number[][] = []; const back: number[][] = [];
  cands.forEach((cs, i) => {
    cost[i] = []; back[i] = [];
    cs.forEach((c, k) => {
      const own = c.f * 0.05 + (c.f === 0 ? 0.2 : 0);
      if (i === 0) { cost[i][k] = own; back[i][k] = -1; return }
      let best = Infinity, bi = 0;
      cands[i - 1].forEach((p, j) => {
        const move = Math.abs(c.f - p.f) + (c.f && p.f ? 0 : 0) + Math.abs(c.s - p.s) * 0.3 + (Math.abs(c.f - p.f) > 4 ? 3 : 0);
        const v = cost[i - 1][j] + move; if (v < best) { best = v; bi = j }
      });
      cost[i][k] = best + own; back[i][k] = bi;
    });
  });
  const last = cost.length - 1; let k = cost[last].indexOf(Math.min(...cost[last]));
  const out: Placed[] = [];
  for (let i = last; i >= 0; i--) { const c = cands[i][k]; const n = notes[i]; out.unshift({ string: c.s, fret: c.f, midi: n.midi, start: n.start, end: n.end, technique: n.technique ?? [] }); k = back[i][k] }
  return out;
}
export function transcribeToTab(notes: NoteEvent[], tuning: number[], names?: string[]) {
  const placed = placeOnFretboard(notes.filter((n) => n.midi >= tuning[0]), tuning);
  return { placed, text: writeTab(placed, tuning.length, names) };
}
