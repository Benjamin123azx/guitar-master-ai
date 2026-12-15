/** Stämningar. Strängarna listas från tjockaste (6:e, låga E) till tunnaste (1:a, höga e) som MIDI-nummer. */
export interface Tuning { id: string; name: string; notes: number[]; desc: string; custom?: boolean }

export const TUNINGS: Tuning[] = [
  { id: 'standard', name: 'Standard (E A D G B E)', notes: [40, 45, 50, 55, 59, 64], desc: 'Den vanliga stämningen. Nästan all undervisning utgår från den.' },
  { id: 'drop-d', name: 'Drop D (D A D G B E)', notes: [38, 45, 50, 55, 59, 64], desc: 'Bara låga E-strängen sänks ett helt tonsteg till D. Tunga riff och powerackord med ett finger.' },
  { id: 'drop-c', name: 'Drop C (C G C F A D)', notes: [36, 43, 48, 53, 57, 62], desc: 'Drop D sänkt ytterligare ett helt tonsteg. Metal och modern rock.' },
  { id: 'eb-standard', name: 'Eb Standard (Eb Ab Db Gb Bb Eb)', notes: [39, 44, 49, 54, 58, 63], desc: 'Alla strängar ett halvt tonsteg ner. Hendrix, Stevie Ray Vaughan, Guns N\' Roses och ofta John Mayer live.' },
  { id: 'd-standard', name: 'D Standard (D G C F A D)', notes: [38, 43, 48, 53, 57, 62], desc: 'Alla strängar ett helt tonsteg ner.' },
  { id: 'open-g', name: 'Open G (D G D G B D)', notes: [38, 43, 50, 55, 59, 62], desc: 'Öppna strängar bildar ett G-ackord. Slide och Keith Richards-riff.' },
  { id: 'open-d', name: 'Open D (D A D F# A D)', notes: [38, 45, 50, 54, 57, 62], desc: 'Öppna strängar bildar ett D-ackord. Slide, folk och fingerstyle.' },
  { id: 'dadgad', name: 'DADGAD', notes: [38, 45, 50, 55, 57, 62], desc: 'Keltisk och modal stämning, varken dur eller moll.' },
];
export const STANDARD = TUNINGS[0].notes;
export const STRING_LABELS = ['6 (låga E)', '5 (A)', '4 (D)', '3 (G)', '2 (B)', '1 (höga e)'];

/** Hittar den sträng vars stämda ton ligger närmast frekvensen (i halvtoner). */
export function nearestString(midiFloat: number, notes: number[]): number {
  let best = 0, bd = Infinity;
  notes.forEach((m, i) => { const d = Math.abs(midiFloat - m); if (d < bd) { bd = d; best = i } });
  return best;
}
export function validateTuning(notes: number[]): string | null {
  if (notes.length < 4 || notes.length > 8) return 'En stämning behöver 4–8 strängar.';
  if (notes.some((n) => !Number.isInteger(n) || n < 23 || n > 76)) return 'Tonerna måste ligga mellan B0 och E5.';
  return null;
}
