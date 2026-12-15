import { describe, expect, it } from 'vitest';
import { parseMidi, parseTab, tabToEvents, placeOnFretboard, STANDARD, nextProgression, buildBacking, computeStats, levelFromXp, unlocked, EXERCISES, AREAS } from '../src';

function midiFile(): Uint8Array {
  const trk = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // 120 BPM
    0x00, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 0, // C4 en fjärdedel (480 ticks)
    0x00, 0x90, 64, 90, 0x83, 0x60, 0x90, 64, 0, // E4 note-on vel 0 som off
    0x00, 0xff, 0x2f, 0x00];
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, trk.length, ...trk]);
}
describe('filimport', () => {
  it('läser MIDI', () => {
    const s = parseMidi(midiFile());
    expect(s.bpm).toBe(120);
    expect(s.notes.map((n) => [n.midi, n.start, n.end])).toEqual([[60, 0, 0.5], [64, 0.5, 1]]);
  });
  it('läser text-tab med tekniker', () => {
    const t = parseTab(`e|-----5-8b10-|\nB|---5h8------|\nG|-7~--------|\nD|-----------|\nA|-----------|\nE|-----------|`);
    expect(t.notes.map((n) => [n.string, n.fret])).toEqual([[3, 7], [4, 5], [5, 5], [4, 8], [5, 8]]);
    expect(t.notes[0].techniques).toContain('vibrato');
    expect(t.notes[3].techniques).toContain('hammer');
    expect(t.notes[4].bend).toBe(2);
    const ev = tabToEvents(t, STANDARD, 60);
    expect(ev[0].midi).toBe(62);
  });
  it('lägger ut toner på greppbrädan nära varandra', () => {
    const p = placeOnFretboard([69, 72, 74, 76].map((m, i) => ({ midi: m, start: i, end: i + 1 })), STANDARD);
    const frets = p.map((x) => x.fret);
    expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(4);
  });
});
describe('övning och progression', () => {
  it('höjer tempot efter rena genomspelningar', () => {
    const p = { startBpm: 60, targetBpm: 70, step: 5, cleanRunsNeeded: 2 };
    let s = { bpm: 60, cleanRuns: 0, done: false, fails: 0 };
    s = nextProgression(p, s, true); expect(s.bpm).toBe(60);
    s = nextProgression(p, s, true); expect(s.bpm).toBe(65);
    s = nextProgression(p, s, false); s = nextProgression(p, s, false); expect(s.bpm).toBe(60);
  });
  it('backing track för alla genrer', () => {
    for (const g of ['blues', 'rock', 'pop', 'funk', 'jazz', 'fusion'] as const) {
      const b = buildBacking(g, 2, 90);
      expect(b.events.length).toBeGreaterThan(20);
      expect(b.chords.some((c) => /^D(?![b#])/.test(c.name))).toBe(true);
    }
  });
  it('XP, nivåer och prestationer', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    const st = computeStats([{ date: '2026-12-14', minutes: 30, module: 'tuner' }, { date: '2026-12-15', minutes: 40, module: 'chords' }], new Date('2026-12-15T12:00:00Z'));
    expect(st.streakDays).toBe(2);
    expect(unlocked(st).map((a) => a.id)).toEqual(['first', 'hour']);
  });
  it('alla tolv teknikområden har övningar', () => {
    for (const a of AREAS) expect(EXERCISES.some((e) => e.area === a.id), a.id).toBe(true);
  });
});

import { dailyPlan, weakest } from '../src';
describe('personlig plan', () => {
  it('väljer övningar efter svagaste mätvärde', () => {
    const today = new Date('2026-12-15T10:00:00Z');
    const ss = [{ date: '2026-12-14T10:00:00Z', metrics: { timing: 90, vibrato: 40 } }, { date: '2026-12-13T10:00:00Z', metrics: { vibrato: 50 } }];
    expect(weakest(ss, today)[0]).toEqual({ metric: 'vibrato', avg: 45 });
    const plan = dailyPlan(ss, 30, today);
    expect(EXERCISES.find((e) => e.id === plan[1].exerciseId)?.metrics).toContain('vibrato');
    expect(plan[1].reason).toMatch(/vibrato ligger på 45/);
    expect(plan.reduce((a, p) => a + p.minutes, 0)).toBeGreaterThanOrEqual(30);
  });
});
