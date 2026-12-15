/** Ackordbibliotek: ackordtyper, grepp som räknas fram för valfri stämning, fingersättning och teori. */
import data from './data.json';
import { INTERVAL_LABELS, INTERVAL_NAMES_SV, SCALES, keyName, pc } from './theory';

export type ChordCategory = 'dur' | 'moll' | 'dominant' | 'maj7' | 'min7' | 'sus' | 'add9' | 'jazz' | 'special';
export const CATEGORY_NAMES: Record<ChordCategory, string> = {
  dur: 'Dur', moll: 'Moll', dominant: 'Dominant', maj7: 'Maj7', min7: 'Moll 7 (m7)',
  sus: 'Sus', add9: 'Add9', jazz: 'Jazzackord', special: 'Specialackord',
};
export interface ChordQuality {
  sym: string; name: string; intervals: number[]; required: number[]; formula: string; mood: string; category: ChordCategory;
}
const CAT: Record<string, ChordCategory> = {
  '': 'dur', '6': 'dur', '5': 'special', m: 'moll', m6: 'moll', '7': 'dominant', '9': 'dominant', '13': 'jazz',
  maj7: 'maj7', maj9: 'jazz', m7: 'min7', m9: 'jazz', sus2: 'sus', sus4: 'sus', '7sus4': 'sus', add9: 'add9',
  '7#9': 'special', '7b9': 'jazz', dim: 'special', dim7: 'jazz', m7b5: 'jazz', aug: 'special', 'm(maj7)': 'special', '7#5': 'jazz',
};
export const QUALITIES: ChordQuality[] = data.qualities.map((q) => ({ ...q, category: CAT[q.sym] ?? 'special' }));
export function getQuality(sym: string): ChordQuality {
  const q = QUALITIES.find((x) => x.sym === sym);
  if (!q) throw new Error(`Okänd ackordtyp: ${sym}`);
  return q;
}

/** Ett grepp: band per sträng (-1 = spelas inte, 0 = öppen), finger per sträng (0 = inget, 1 = pekfinger … 4 = lillfinger, T = tumme ej använd). */
export interface Voicing { frets: number[]; fingers: number[]; barre: number; position: number; score: number }

/**
 * Räknar fram spelbara grepp (port av Guras ackordfinnare): max 4 fingrar, max 4 bands spännvidd,
 * grundtonen i basen, alla nödvändiga toner med.
 */
export function voicings(root: number, q: ChordQuality, tuning: number[], max = 8): Voicing[] {
  const pcs = new Set(q.intervals.map((i) => pc(i + root)));
  const need = q.required.map((i) => pc(i + root));
  const S = tuning.length;
  const out: Voicing[] = []; const seen = new Set<string>();
  for (let p = 0; p <= 12; p++) {
    const opts: number[][] = [];
    for (let s = 0; s < S; s++) {
      const o = [-1];
      if (p <= 3 && pcs.has(pc(tuning[s]))) o.push(0);
      for (let f = Math.max(1, p); f <= p + 3; f++) if (pcs.has(pc(tuning[s] + f))) o.push(f);
      opts.push(o);
    }
    const cur: number[] = [];
    const rec = (s: number) => {
      if (s === S) {
        const pl = cur.map((f, i) => (f >= 0 ? i : -1)).filter((i) => i >= 0);
        if (pl.length < 3) return;
        const lo = pl[0], hi = pl[pl.length - 1];
        let gaps = 0; for (let i = lo; i <= hi; i++) if (cur[i] < 0) gaps++;
        if (gaps > 1) return;
        if (pc(tuning[lo] + cur[lo]) !== root) return;
        const have = new Set(pl.map((i) => pc(tuning[i] + cur[i])));
        if (!need.every((x) => have.has(x))) return;
        const fr = pl.map((i) => cur[i]).filter((f) => f > 0);
        const mn = fr.length ? Math.min(...fr) : 0, mx = fr.length ? Math.max(...fr) : 0;
        if (mx - mn > 3) return;
        if (pl.some((i) => cur[i] === 0) && mx > 3) return;
        const fingers = assignFingers(cur);
        if (!fingers) return;
        const key = cur.join(','); if (seen.has(key)) return; seen.add(key);
        const barre = fingers.barre;
        const used = new Set(fingers.fingers.filter((x) => x > 0)).size;
        const score = pl.length * 3 - gaps * 4 - (mx > 0 ? mn : 0) * 0.35 - used * 0.6 - (mx - mn) * 0.5
          + (have.size === pcs.size ? 2 : 0) + (lo <= 1 ? 2 : 0) + (barre ? 1 : 0);
        out.push({ frets: [...cur], fingers: fingers.fingers, barre, position: mn, score });
        return;
      }
      for (const o of opts[s]) { cur[s] = o; rec(s + 1) }
    };
    rec(0);
  }
  out.sort((a, b) => b.score - a.score);
  const pick: Voicing[] = []; const usedPos: number[] = [];
  for (const v of out) {
    if (pick.length >= max) break;
    if (pick.some((p) => v.frets.every((x, s) => x === -1 || x === p.frets[s]))) continue;
    if (usedPos.filter((x) => Math.abs(x - v.position) < 2).length >= 2) continue;
    pick.push(v); usedPos.push(v.position);
  }
  return pick.sort((a, b) => a.position - b.position);
}

/**
 * Fingersättning. Först prövas ett finger per ton (pekfinger på lägsta bandet). Räcker inte fyra fingrar
 * läggs ett barré med pekfingret på lägsta bandet, och toner på samma band på intilliggande strängar
 * kan dela finger (delbarré, t.ex. ringfingret i A-formade barréackord). Null = ospelbart.
 */
export function assignFingers(frets: number[]): { fingers: number[]; barre: number } | null {
  const pressed = frets.map((f, s) => ({ f, s })).filter((x) => x.f > 0);
  if (!pressed.length) return { fingers: frets.map(() => 0), barre: 0 };
  const mn = Math.min(...pressed.map((x) => x.f));
  type N = { f: number; s: number };
  const place = (notes: N[], first: number, base: number, group: boolean): number[] | null => {
    const out = frets.map(() => 0);
    const sorted = [...notes].sort((x, y) => x.f - y.f || x.s - y.s);
    const units: N[][] = [];
    for (const n of sorted) {
      const last = units[units.length - 1];
      // samma band och närmaste spelade sträng bredvid -> samma finger (bara när det behövs)
      const prevPlayed = last ? last[last.length - 1].s : -9;
      const between = frets.slice(prevPlayed + 1, n.s).every((f) => f < 0);
      if (group && last && last[0].f === n.f && between) last.push(n); else units.push([n]);
    }
    let next = first;
    for (const u of units) {
      const fing = Math.max(next, Math.min(4, first + (u[0].f - base)));
      if (fing > 4) return null;
      u.forEach((n) => (out[n.s] = fing)); next = fing + 1;
    }
    return out;
  };
  if (pressed.length <= 4) { const r = place(pressed, 1, mn, false); if (r) return { fingers: r, barre: 0 } }
  const atMin = pressed.filter((x) => x.f === mn);
  if (atMin.length >= 2) {
    const a = atMin[0].s, b = pressed[pressed.length - 1].s;
    let ok = true; for (let i = a; i <= b; i++) if (frets[i] >= 0 && frets[i] < mn) ok = false;
    if (ok) {
      const rest = pressed.filter((x) => x.f !== mn);
      const r = place(rest, 2, mn + 1, false) ?? place(rest, 2, mn + 1, true);
      if (r) { atMin.forEach((x) => (r[x.s] = 1)); return { fingers: r, barre: mn } }
    }
  }
  const r = place(pressed, 1, mn, true);
  return r ? { fingers: r, barre: 0 } : null;
}

export interface ChordTheory { name: string; notes: string[]; intervals: { label: string; name: string; note: string }[]; scales: string[]; mood: string; formula: string }
export function chordName(root: number, q: ChordQuality) { return keyName(root) + q.sym }
export function chordTheory(root: number, q: ChordQuality): ChordTheory {
  const intervals = q.intervals.map((i) => ({ label: INTERVAL_LABELS[pc(i)], name: INTERVAL_NAMES_SV[pc(i)], note: keyName(root + i) }));
  const cp = q.intervals.map((i) => pc(i));
  const scales = SCALES.filter((s) => cp.every((i) => s.intervals.includes(i))).slice(0, 6).map((s) => `${keyName(root)} ${s.name.toLowerCase()}`);
  return { name: chordName(root, q), notes: intervals.map((x) => x.note), intervals, scales, mood: q.mood, formula: q.formula };
}
/** MIDI-toner i ett grepp, från basen och uppåt. */
export function voicingMidi(frets: number[], tuning: number[]): number[] {
  return frets.map((f, s) => (f < 0 ? -1 : tuning[s] + f)).filter((m) => m >= 0);
}
