import { describe, expect, it } from 'vitest';
import { CORE_SCALE_IDS, SCALES, freqToMidi, getScale, midiToFreq, noteNameOct, parsePc, scalePositions, STANDARD, TUNINGS, applySequence } from '../src';

describe('teori', () => {
  it('räknar frekvenser', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(40)).toBeCloseTo(82.41, 1);
    expect(freqToMidi(110)).toBeCloseTo(45);
    expect(noteNameOct(64)).toBe('E4');
    expect(parsePc('Bb')).toBe(10);
    expect(parsePc('c#')).toBe(1);
  });
  it('har alla skalor som specifikationen kräver', () => {
    for (const id of CORE_SCALE_IDS) expect(getScale(id)).toBeTruthy();
    expect(SCALES.length).toBe(27);
  });
  it('har alla stämningar som specifikationen kräver', () => {
    for (const id of ['standard', 'drop-d', 'drop-c', 'eb-standard', 'open-g', 'open-d']) expect(TUNINGS.find((t) => t.id === id)).toBeTruthy();
  });
});

describe('skalpositioner', () => {
  it('A-moll pentatoniskt läge 1 ligger på band 5–8', () => {
    const p = scalePositions(9, getScale('moll-pentatonisk').intervals, STANDARD);
    const box = p.find((x) => x.startFret === 5)!;
    expect(box.notes.map((n) => n.fret)).toEqual([5, 8, 5, 7, 5, 7, 5, 7, 5, 8, 5, 8]);
    expect(p.length).toBe(5);
  });
  it('sjutonsskalor får tre toner per sträng', () => {
    const p = scalePositions(7, getScale('jonisk').intervals, STANDARD);
    expect(p.length).toBe(7);
    expect(p[0].notes.length).toBe(18);
  });
  it('sekvenser', () => {
    expect(applySequence([1, 2, 3, 4, 5], 'threes')).toEqual([1, 2, 3, 2, 3, 4, 3, 4, 5]);
    expect(applySequence([1, 2, 3], 'updown')).toEqual([1, 2, 3, 2, 1]);
  });
});
