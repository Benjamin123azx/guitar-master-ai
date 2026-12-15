import { describe, expect, it } from 'vitest';
import { analyzeBend, coach, cents, detectPitch, midiToFreq, newTracker, segmentNotes, STANDARD, timing, track, vibrato, magnitudeSpectrum } from '../src';
import { concat, frames, pluck, silence } from './helpers';

const SR = 44100;
describe('tonhöjd', () => {
  it('träffar alla sex strängar inom 1 cent', () => {
    for (const m of STANDARD) {
      const f = midiToFreq(m) * 2 ** (7 / 1200); // 7 cent för högt
      const sig = pluck(SR, 1, () => f);
      const r = detectPitch(sig.subarray(SR * 0.5, SR * 0.5 + 4096), SR);
      expect(Math.abs(cents(r.f!, f))).toBeLessThan(1);
    }
  });
  it('stämningsföljaren väljer rätt sträng och håller värdet', () => {
    const f = midiToFreq(45) * 2 ** (-12 / 1200);
    const sig = pluck(SR, 1.2, () => f);
    const S = newTracker(); let last = null as ReturnType<typeof track>;
    for (let i = 0; i + 4096 <= sig.length; i += 1024) last = track(S, detectPitch(sig.subarray(i, i + 4096), SR), i / SR, STANDARD.map((m) => midiToFreq(m))) ?? last;
    expect(last!.idx).toBe(1);
    expect(cents(last!.f, midiToFreq(45))).toBeCloseTo(-12, 0);
  });
  it('FFT hittar grundtonen', () => {
    const sig = pluck(SR, 0.2, () => 441);
    const spec = magnitudeSpectrum(sig.subarray(0, 8192));
    const bin = spec.indexOf(Math.max(...spec));
    expect(Math.abs((bin * SR) / 8192 - 441)).toBeLessThan(6);
  });
});

describe('analys', () => {
  it('delar upp toner och känner igen bend och vibrato', () => {
    const a = pluck(SR, 0.6, () => midiToFreq(57));
    const bend = pluck(SR, 0.9, (t) => midiToFreq(57 + Math.min(2, t * 8)));
    const vib = pluck(SR, 1.2, (t) => midiToFreq(60 + 0.25 * Math.sin(2 * Math.PI * 5.5 * t)));
    const sig = concat(a, silence(SR, 0.15), bend, silence(SR, 0.15), vib);
    const notes = segmentNotes(frames(sig, SR));
    expect(notes.length).toBe(3);
    expect(notes.map((n) => n.midi)).toEqual([57, 57, 60]);
    expect(notes[1].technique).toContain('bend');
    expect(analyzeBend(notes[1], 2).ok).toBe(true);
    expect(analyzeBend(notes[1], 2).reachedCents).toBeGreaterThan(180);
    const v = vibrato(notes[2].curve);
    expect(v.present).toBe(true);
    expect(v.rateHz).toBeGreaterThan(5);
    expect(v.rateHz).toBeLessThan(6);
    expect(v.widthCents).toBeGreaterThan(35);
  });
  it('känner igen hammer-on', () => {
    const sig = pluck(SR, 0.8, (t) => midiToFreq(t < 0.35 ? 62 : 64));
    const notes = segmentNotes(frames(sig, SR));
    expect(notes.map((n) => n.midi)).toEqual([62, 64]);
    expect(notes[1].technique).toContain('hammer');
  });
  it('timing och coachens råd', () => {
    const early = timing([0.97, 1.47, 1.96, 2.47, 2.97], 120, 0);
    expect(early.meanMs).toBeLessThan(-20);
    const fb = coach({ timing: early });
    expect(fb.map((f) => f.text)).toContain('Du spelar före beatet.');
    const late = coach({ timing: timing([1.04, 1.53, 2.04, 2.53], 120, 0) });
    expect(late.map((f) => f.text)).toContain('Du spelar efter beatet.');
    const fast = coach({ vibratos: [{ present: true, rateHz: 8.5, widthCents: 50, regularity: 0.9 }] });
    expect(fast[0].text).toBe('Vibratot är för snabbt.');
    const slow = coach({ vibratos: [{ present: true, rateHz: 3.5, widthCents: 50, regularity: 0.9 }] });
    expect(slow[0].text).toBe('Vibratot är för långsamt.');
    expect(coach({ ringInGaps: 0.3 })[0].text).toBe('Du dämpar inte strängarna korrekt.');
    expect(coach({ pitchErrorsCents: [3, -5, 2, 1] })[0].text).toBe('Tonerna är rena.');
    expect(coach({ timing: timing([1, 1.5, 2.001, 2.5, 3], 120, 0) }).map((f) => f.text)).toContain('Timingen är stabil.');
  });
});

import { refineOnsets } from '../src';
describe('anslagstid', () => {
  it('hittar anslaget inom 3 ms', () => {
    const times = [0.5, 1.25, 2.0, 2.6];
    const sig = new Float32Array(SR * 3.2);
    for (const t0 of times) { const p = pluck(SR, 0.5, () => 196); sig.set(p, Math.round(t0 * SR)) }
    const fr = frames(sig, SR); const notes = refineOnsets(sig, SR, 0, segmentNotes(fr));
    expect(notes.length).toBe(4);
    notes.forEach((n, i) => expect(Math.abs(n.start - times[i]) * 1000).toBeLessThan(3));
  });
});
