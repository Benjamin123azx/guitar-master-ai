/** Grundläggande musikteori: tonnamn, MIDI-nummer och frekvenser. */
import data from './data.json';

export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
/** Tonarter som de oftast skrivs på gitarr. */
export const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const INTERVAL_LABELS = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'] as const;
export const INTERVAL_NAMES_SV = [
  'grundton', 'liten sekund', 'stor sekund', 'liten ters', 'stor ters', 'kvart',
  'tritonus', 'kvint', 'liten sext', 'stor sext', 'liten septima', 'stor septima',
] as const;

export const pc = (midi: number) => ((midi % 12) + 12) % 12;
export const midiToFreq = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
export const freqToMidi = (f: number, a4 = 440) => 69 + 12 * Math.log2(f / a4);
/** Avvikelse i cent (hundradels halvtonsteg) mellan två frekvenser. */
export const cents = (f: number, ref: number) => 1200 * Math.log2(f / ref);

export function noteName(midi: number, flats = false): string {
  return (flats ? FLATS : SHARPS)[pc(midi)];
}
export function noteNameOct(midi: number, flats = false): string {
  return noteName(midi, flats) + (Math.floor(midi / 12) - 1);
}
/** Tolkar "C#", "Db", "a" etc. till tonklass 0–11. */
export function parsePc(name: string): number {
  const m = /^([A-Ga-g])([#b]*)$/.exec(name.trim());
  if (!m) throw new Error(`Okänt tonnamn: ${name}`);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase() as 'C'];
  let p = base;
  for (const ch of m[2]) p += ch === '#' ? 1 : -1;
  return pc(p);
}
export function keyName(root: number): string {
  return KEYS[pc(root)];
}

export interface Scale {
  id: string; name: string; en: string; intervals: number[]; family: string;
  genres: string[]; chords: string; desc: string; tip: string; level: number | null;
}
export const SCALES: Scale[] = data.scales as Scale[];
export const SCALE_FAMILIES: Record<string, string> = data.families;
export const GENRES: Record<string, string> = data.genres;
export const GENRE_TIPS: Record<string, string> = data.genreTips;

/** De tio skalorna som specifikationen kräver, i den ordningen. */
export const CORE_SCALE_IDS = [
  'moll-pentatonisk', 'dur-pentatonisk', 'bluesskala', 'jonisk', 'eolisk',
  'dorisk', 'mixolydisk', 'lydisk', 'frygisk', 'lokrisk',
];
export function getScale(id: string): Scale {
  const s = SCALES.find((x) => x.id === id);
  if (!s) throw new Error(`Okänd skala: ${id}`);
  return s;
}
export function scalePcs(root: number, intervals: number[]): number[] {
  return intervals.map((i) => pc(root + i));
}
