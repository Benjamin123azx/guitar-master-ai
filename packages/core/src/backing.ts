/** Backing track-generator (modul 10): ackordföljd, trummor, bas och komp per genre. Ljudet renderas i webbappen. */
import { keyName, pc } from './theory';

export type Genre = 'blues' | 'rock' | 'pop' | 'funk' | 'jazz' | 'fusion';
export const GENRE_NAMES: Record<Genre, string> = { blues: 'Blues', rock: 'Rock', pop: 'Pop', funk: 'Funk', jazz: 'Jazz', fusion: 'Fusion' };

interface Step { deg: number; q: string; beats: number }
/** deg = halvtoner från tonarten, q = ackordtyp. */
const PROGS: Record<Genre, { name: string; minor: boolean; steps: Step[] }[]> = {
  blues: [
    { name: '12-takters blues', minor: false, steps: [[0, 4], [5, 4], [0, 8], [5, 8], [0, 8], [7, 4], [5, 4], [0, 4], [7, 4]].map(([d, b]) => ({ deg: d, q: '7', beats: b })) },
    { name: 'Mollblues', minor: true, steps: [[0, 'm7', 16], [5, 'm7', 8], [0, 'm7', 8], [8, '7', 4], [7, '7', 4], [0, 'm7', 8]].map(([d, q, b]) => ({ deg: d as number, q: q as string, beats: b as number })) },
    { name: 'Slow blues i moll (Mayer-känsla)', minor: true, steps: [[0, 'm7', 8], [5, 'm7', 8], [0, 'm7', 8], [10, '', 4], [7, '7', 4]].map(([d, q, b]) => ({ deg: d as number, q: q as string, beats: b as number })) },
  ],
  rock: [
    { name: 'I–bVII–IV–I', minor: false, steps: [{ deg: 0, q: '5', beats: 4 }, { deg: 10, q: '5', beats: 4 }, { deg: 5, q: '5', beats: 4 }, { deg: 0, q: '5', beats: 4 }] },
    { name: 'Moll-rock i–bVI–bVII', minor: true, steps: [{ deg: 0, q: 'm', beats: 8 }, { deg: 8, q: '', beats: 4 }, { deg: 10, q: '', beats: 4 }] },
  ],
  pop: [
    { name: 'I–V–vi–IV', minor: false, steps: [{ deg: 0, q: '', beats: 4 }, { deg: 7, q: '', beats: 4 }, { deg: 9, q: 'm', beats: 4 }, { deg: 5, q: '', beats: 4 }] },
    { name: 'vi–IV–I–V', minor: true, steps: [{ deg: 0, q: 'm', beats: 4 }, { deg: 8, q: '', beats: 4 }, { deg: 3, q: '', beats: 4 }, { deg: 10, q: '', beats: 4 }] },
  ],
  funk: [
    { name: 'Moll 7-vamp', minor: true, steps: [{ deg: 0, q: 'm7', beats: 8 }, { deg: 5, q: '7', beats: 8 }] },
    { name: 'Dominant 9-vamp', minor: false, steps: [{ deg: 0, q: '9', beats: 16 }] },
  ],
  jazz: [
    { name: 'ii–V–I', minor: false, steps: [{ deg: 2, q: 'm7', beats: 4 }, { deg: 7, q: '7', beats: 4 }, { deg: 0, q: 'maj7', beats: 8 }] },
    { name: 'Moll ii–V–i', minor: true, steps: [{ deg: 2, q: 'm7b5', beats: 4 }, { deg: 7, q: '7b9', beats: 4 }, { deg: 0, q: 'm7', beats: 8 }] },
  ],
  fusion: [
    { name: 'Lydisk vamp', minor: false, steps: [{ deg: 0, q: 'maj7', beats: 8 }, { deg: 2, q: '', beats: 8 }] },
    { name: 'Dorisk vamp', minor: true, steps: [{ deg: 0, q: 'm9', beats: 8 }, { deg: 5, q: '9', beats: 8 }] },
  ],
};
export function progressions(g: Genre) { return PROGS[g] }

/** Trummönster i sextondelar: K = bastrumma, S = virvel, H = hi-hat. */
export const DRUMS: Record<Genre, { K: string; S: string; H: string; swing: number }> = {
  blues: { K: 'x-----x-x-------', S: '----x-------x---', H: 'x--xx--xx--xx--x', swing: 0.33 },
  rock: { K: 'x-----x-x-x-----', S: '----x-------x---', H: 'x-x-x-x-x-x-x-x-', swing: 0 },
  pop: { K: 'x-----x---x-----', S: '----x-------x---', H: 'x-x-x-x-x-x-x-x-', swing: 0 },
  funk: { K: 'x--x--x---x--x--', S: '----x--x-x--x---', H: 'xxxxxxxxxxxxxxxx', swing: 0.1 },
  jazz: { K: 'x-------x-------', S: '-------x-------x', H: 'x---x--xx---x--x', swing: 0.33 },
  fusion: { K: 'x--x----x-x--x--', S: '----x-------x--x', H: 'x-xxx-xxx-xxx-xx', swing: 0 },
};

export interface BackingEvent { time: number; kind: 'chord' | 'bass' | 'kick' | 'snare' | 'hat'; midi?: number[]; dur: number; vel: number }
export interface BackingTrack { events: BackingEvent[]; duration: number; chords: { time: number; name: string }[]; bpm: number }

const QI: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '5': [0, 7, 12], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '9': [0, 4, 10, 14], m9: [0, 3, 10, 14], m7b5: [0, 3, 6, 10], '7b9': [0, 4, 10, 13] };

export function buildBacking(genre: Genre, keyRoot: number, bpm: number, progIndex = 0, loops = 2): BackingTrack {
  const prog = PROGS[genre][progIndex] ?? PROGS[genre][0];
  const beat = 60 / bpm, six = beat / 4;
  const drum = DRUMS[genre];
  const events: BackingEvent[] = []; const chords: { time: number; name: string }[] = [];
  const swingT = (i: number) => (i % 2 === 1 ? drum.swing * six : 0);
  let t = 0;
  for (let l = 0; l < loops; l++) for (const st of prog.steps) {
    const root = pc(keyRoot + st.deg);
    const bassRoot = root > 7 ? 24 + root : 36 + root; // E1–G2
    const iv = QI[st.q] ?? QI[''];
    const chordRoot = 48 + root < 52 ? 60 + root : 48 + root; // E3–D#4
    const voicing = iv.map((x) => chordRoot + x);
    chords.push({ time: t, name: keyName(root) + st.q });
    for (let b = 0; b < st.beats; b++) {
      const bt = t + b * beat;
      // komp per genre
      if (genre === 'funk') { for (const s of [0, 3]) events.push({ time: bt + s * six + swingT(s), kind: 'chord', midi: voicing.slice(-3).map((m) => m + 12), dur: six * 0.8, vel: 0.5 }) }
      else if (genre === 'jazz') { if (b % 2 === 0) events.push({ time: bt, kind: 'chord', midi: voicing, dur: beat * 1.5, vel: 0.4 }) }
      else if (genre === 'rock') { events.push({ time: bt, kind: 'chord', midi: voicing, dur: beat * 0.45, vel: 0.6 }); events.push({ time: bt + 2 * six, kind: 'chord', midi: voicing, dur: beat * 0.45, vel: 0.5 }) }
      else if (genre === 'blues') { events.push({ time: bt, kind: 'chord', midi: voicing, dur: beat * 0.6, vel: 0.45 }); events.push({ time: bt + 2 * six + swingT(1) * 2, kind: 'chord', midi: voicing, dur: beat * 0.3, vel: 0.35 }) }
      else if (b % 2 === 0) events.push({ time: bt, kind: 'chord', midi: voicing, dur: beat * 1.9, vel: 0.45 });
      // bas
      const walk = genre === 'jazz' ? [0, 4, 7, 9][b % 4] : genre === 'blues' ? [0, 4, 7, 9][b % 4] : genre === 'funk' ? [0, 12, 0, 10][b % 4] : 0;
      events.push({ time: bt, kind: 'bass', midi: [bassRoot + walk], dur: beat * 0.9, vel: 0.7 });
      // trummor
      for (let s = 0; s < 4; s++) {
        const i = (b % 4) * 4 + s, tt = bt + s * six + swingT(s);
        if (drum.K[i] === 'x') events.push({ time: tt, kind: 'kick', dur: 0.2, vel: 0.9 });
        if (drum.S[i] === 'x') events.push({ time: tt, kind: 'snare', dur: 0.2, vel: 0.7 });
        if (drum.H[i] === 'x') events.push({ time: tt, kind: 'hat', dur: 0.05, vel: s === 0 ? 0.5 : 0.3 });
      }
    }
    t += st.beats * beat;
  }
  return { events: events.sort((a, b) => a.time - b.time), duration: t, chords, bpm };
}
/** Skalor som passar över en ackordföljd, som tips till användaren. */
export function suggestScales(genre: Genre, minor: boolean): string[] {
  const m: Record<Genre, [string[], string[]]> = {
    blues: [['dur-pentatonisk', 'moll-pentatonisk', 'mixolydisk'], ['moll-pentatonisk', 'bluesskala', 'dorisk']],
    rock: [['dur-pentatonisk', 'mixolydisk', 'jonisk'], ['moll-pentatonisk', 'eolisk', 'bluesskala']],
    pop: [['dur-pentatonisk', 'jonisk'], ['moll-pentatonisk', 'eolisk']],
    funk: [['mixolydisk', 'dur-pentatonisk'], ['dorisk', 'moll-pentatonisk']],
    jazz: [['jonisk', 'bebop-dominant', 'lydisk'], ['dorisk', 'harmonisk-moll', 'melodisk-moll']],
    fusion: [['lydisk', 'jonisk'], ['dorisk', 'melodisk-moll']],
  };
  return m[genre][minor ? 1 : 0];
}
