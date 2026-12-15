import { describe, expect, it } from 'vitest';
import { EAR_MODES, INTERVALS, earLevel, earQuestion } from '../src';

const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] };
describe('gehörsträning', () => {
  it('intervallfrågan spelar rätt avstånd', () => {
    for (let k = 0; k < 50; k++) {
      const q = earQuestion('interval', 3);
      const semis = q.sounds[1].midi[0] - q.sounds[0].midi[0];
      expect(INTERVALS.find((i) => i.name === q.answer)!.semis).toBe(semis);
      expect(q.options).toContain(q.answer);
    }
  });
  it('nivå 1 har bara de lätta alternativen', () => {
    const q = earQuestion('interval', 1, seq([0.5]));
    expect(q.options).toEqual(INTERVALS.filter((i) => i.level === 1).map((i) => i.name));
  });
  it('alla lägen ger ljud och ett svar bland alternativen', () => {
    for (const m of EAR_MODES) for (let l = 1; l <= 3; l++) {
      const q = earQuestion(m.id, l);
      expect(q.sounds.length).toBeGreaterThan(0); expect(q.options).toContain(q.answer);
      for (const s of q.sounds) for (const n of s.midi) { expect(n).toBeGreaterThanOrEqual(28); expect(n).toBeLessThanOrEqual(96) }
    }
  });
  it('skalsteg: tonen ligger rätt över grundtonen', () => {
    const q = earQuestion('degree', 3, seq([0.99, 0]));
    const key = q.sounds[0].midi[1]; const note = q.sounds.at(-1)!.midi[0];
    expect(note - key - 12).toBe(11); expect(q.answer).toBe('7 (ti)');
  });
  it('låser upp nästa nivå vid 85 % rätt', () => {
    expect(earLevel(Array(20).fill(true), 1)).toBe(2);
    expect(earLevel([...Array(16).fill(true), ...Array(4).fill(false)], 1)).toBe(1);
    expect(earLevel(Array(10).fill(true), 1)).toBe(1);
  });
});
