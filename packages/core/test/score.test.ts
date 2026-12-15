import { describe, expect, it } from 'vitest';
import { compare, levelFor, totalScore, MAYER_WEIGHTS, type NoteEvent, type RefNote } from '../src';

const note = (start: number, midi: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({ start, end: start + 0.4, midi, cents: 0, peakRms: 0.1, technique: ['pick'], curve: Array.from({ length: 30 }, (_, i) => ({ t: start + i * 0.01, c: 0 })), ...extra });
describe('Mayer Accuracy Score', () => {
  it('viktningen summerar till 100 %', () => {
    expect(Object.values(MAYER_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('nivågränser', () => {
    expect(levelFor(59)).toBe('Beginner'); expect(levelFor(60)).toBe('Intermediate'); expect(levelFor(85)).toBe('Advanced');
    expect(levelFor(92)).toBe('Pro'); expect(levelFor(96)).toBe('Mayer Master');
    expect(totalScore({ pitch: 100, timing: 100, vibrato: 100, bending: 100, dynamics: 100, phrasing: 100 })).toBe(100);
    expect(totalScore({ pitch: 100, timing: 0, vibrato: 0, bending: 0, dynamics: 0, phrasing: 0 })).toBe(30);
  });
  it('perfekt framförande ger högt betyg, fel toner sänker', () => {
    const ref: RefNote[] = [0, 0.5, 1, 1.5, 2].map((t, i) => ({ start: t, end: t + 0.4, midi: 60 + i }));
    const good = compare(ref, ref.map((r) => note(r.start + 3, r.midi)));
    expect(good.parts.pitch).toBe(100);
    expect(good.total).toBeGreaterThan(90);
    const bad = compare(ref, ref.map((r, i) => note(r.start + 0.08 * i, i % 2 ? r.midi + 1 : r.midi)));
    expect(bad.total).toBeLessThan(good.total);
    expect(bad.parts.pitch).toBe(60);
  });
});
