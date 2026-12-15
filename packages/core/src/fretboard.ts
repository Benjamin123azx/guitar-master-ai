/** Greppbrädan: var tonerna ligger, och skalpositioner (lägen) över hela halsen. */
import { pc } from './theory';

export interface FretNote { string: number; fret: number; midi: number }

/** Alla platser där tonklasserna finns, sträng 0 = tjockaste. */
export function findNotes(pcs: number[], tuning: number[], maxFret = 22): FretNote[] {
  const set = new Set(pcs.map(pc));
  const out: FretNote[] = [];
  tuning.forEach((open, s) => {
    for (let f = 0; f <= maxFret; f++) if (set.has(pc(open + f))) out.push({ string: s, fret: f, midi: open + f });
  });
  return out;
}

export interface ScalePosition { index: number; startFret: number; notes: FretNote[]; span: [number, number] }

/**
 * Räknar fram skalans positioner. Pentatoniska skalor (5–6 toner) får 2 toner per sträng,
 * sju- och åttatonsskalor 3 toner per sträng. Position n börjar på skalans n:e ton på tjockaste strängen.
 */
export function scalePositions(root: number, intervals: number[], tuning: number[], maxFret = 22): ScalePosition[] {
  const ivs = [...intervals].sort((a, b) => a - b);
  const n = ivs.length;
  const perString = n <= 6 ? 2 : 3;
  const positions: ScalePosition[] = [];
  for (let k = 0; k < n; k++) {
    // första tonen: skalsteg k på tjockaste strängen, lägsta band >= 0
    let first = root + ivs[k];
    while (first - tuning[0] >= 12) first -= 12;
    while (first < tuning[0]) first += 12;
    // en lista med skaltoner uppåt från first
    const seq: number[] = [];
    for (let oct = 0; oct < 11; oct++) for (const iv of ivs) seq.push(pc(root) + iv + 12 * oct);
    const tones = seq.filter((m) => m >= first).sort((a, b) => a - b);
    const notes: FretNote[] = [];
    let ti = 0;
    tuning.forEach((open, s) => {
      for (let j = 0; j < perString && ti < tones.length; ) {
        const fret = tones[ti] - open;
        if (fret < 0) { ti++; continue }
        notes.push({ string: s, fret, midi: tones[ti] }); ti++; j++;
      }
    });
    if (notes.some((x) => x.fret > maxFret)) continue;
    const frets = notes.map((x) => x.fret);
    positions.push({ index: k + 1, startFret: first - tuning[0], notes, span: [Math.min(...frets), Math.max(...frets)] });
  }
  return positions.sort((a, b) => a.startFret - b.startFret).map((p, i) => ({ ...p, index: i + 1 }));
}

/** Toner i stigande ordning för uppspelning av en position. */
export function positionSequence(p: ScalePosition): FretNote[] {
  return [...p.notes].sort((a, b) => a.midi - b.midi || a.string - b.string);
}
/** Mönster: "upp", "ner", "upp och ner", "tretoners-sekvens" (1-2-3, 2-3-4 ...), "fyrtoners-sekvens". */
export type SequenceKind = 'up' | 'down' | 'updown' | 'threes' | 'fours' | 'thirds';
export function applySequence<T>(xs: T[], kind: SequenceKind): T[] {
  switch (kind) {
    case 'up': return [...xs];
    case 'down': return [...xs].reverse();
    case 'updown': return [...xs, ...[...xs].reverse().slice(1)];
    case 'threes': case 'fours': {
      const g = kind === 'threes' ? 3 : 4; const out: T[] = [];
      for (let i = 0; i + g <= xs.length; i++) out.push(...xs.slice(i, i + g));
      return out;
    }
    case 'thirds': {
      const out: T[] = [];
      for (let i = 0; i + 2 < xs.length; i++) out.push(xs[i], xs[i + 2]);
      return out;
    }
  }
}
