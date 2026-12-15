import { describe, expect, it } from 'vitest';
import { QUALITIES, STANDARD, assignFingers, chordTheory, getQuality, voicings, CATEGORY_NAMES } from '../src';

const fr = (s: string) => [...s].map((c) => (c === 'x' ? -1 : parseInt(c, 36)));
describe('ackord', () => {
  it('hittar öppna C och barré-F', () => {
    const c = voicings(0, getQuality(''), STANDARD).map((v) => v.frets.join(','));
    expect(c).toContain(fr('x32010').join(','));
    const f = voicings(5, getQuality(''), STANDARD).map((v) => v.frets.join(','));
    expect(f).toContain(fr('133211').join(','));
    const bb = voicings(10, getQuality(''), STANDARD).map((v) => v.frets.join(','));
    expect(bb).toContain(fr('x13331').join(','));
  });
  it('alla ackordtyper har grepp i alla tonarter', () => {
    for (const q of QUALITIES) for (let r = 0; r < 12; r++) expect(voicings(r, q, STANDARD).length, `${r}${q.sym}`).toBeGreaterThan(0);
  });
  it('täcker alla ackordkategorier', () => {
    const cats = new Set(QUALITIES.map((q) => q.category));
    for (const c of Object.keys(CATEGORY_NAMES)) expect(cats.has(c as never)).toBe(true);
  });
  it('fingersättning för barré-F', () => {
    expect(assignFingers(fr('133211'))).toEqual({ fingers: [1, 3, 4, 2, 1, 1], barre: 1 });
    expect(assignFingers(fr('x32010'))!.fingers).toEqual([0, 3, 2, 0, 1, 0]);
    expect(assignFingers(fr('x13331'))).toEqual({ fingers: [0, 1, 3, 3, 3, 1], barre: 1 });
    expect(assignFingers(fr('xx0232'))!.fingers).toEqual([0, 0, 0, 1, 3, 2]);
  });
  it('teori för Am7', () => {
    const t = chordTheory(9, getQuality('m7'));
    expect(t.notes).toEqual(['A', 'C', 'E', 'G']);
    expect(t.scales.join(' ')).toMatch(/dorisk/);
  });
});
