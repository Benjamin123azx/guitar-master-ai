import { describe, expect, it } from 'vitest';
import { AREAS, CHORD_SHAPES, EXERCISES, STANDARD, isGuided, parseTab, tabFrom, tabToEvents } from '../src';

describe('övningar (etapp 2)', () => {
  it('minst 50 övningar och minst 4 per teknik', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(50);
    for (const a of AREAS.filter((x) => x.group === 'teknik')) expect(EXERCISES.filter((e) => e.area === a.id).length, a.id).toBeGreaterThanOrEqual(4);
    for (const a of AREAS.filter((x) => x.group === 'program')) expect(EXERCISES.some((e) => e.area === a.id), a.id).toBe(true);
  });
  it('unika id och varje övning hör till ett område', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    const ids = new Set(AREAS.map((a) => a.id));
    for (const e of EXERCISES) expect(ids.has(e.area), e.id).toBe(true);
  });
  it('varje analyserad övning har en tab som går att läsa', () => {
    for (const e of EXERCISES.filter((x) => !isGuided(x))) {
      const ev = tabToEvents(parseTab(e.tab), STANDARD, 60);
      expect(ev.length, e.id).toBeGreaterThan(0);
      for (const n of ev) expect(n.midi, e.id).toBeGreaterThanOrEqual(40);
      if (e.metrics.includes('bend')) expect(e.bendTarget, e.id).toBeGreaterThan(0);
    }
  });
  it('tabbar med få strängar hamnar på rätt sträng', () => {
    const ham = EXERCISES.find((e) => e.id === 'ham-1')!; // G-strängen band 5 = C4 (60)
    expect(tabToEvents(parseTab(ham.tab), STANDARD, 60)[0].midi).toBe(60);
    const bend = EXERCISES.find((e) => e.id === 'bend-1')!;
    expect(tabToEvents(parseTab(bend.tab), STANDARD, 60).some((n) => n.bend === 2)).toBe(true);
  });
  it('alla ackord i övningarna har ett grepp', () => {
    for (const e of EXERCISES) for (const c of e.chords ?? []) {
      const v = CHORD_SHAPES[c]; expect(v, c).toBeDefined();
      expect(v.frets.length).toBe(6); expect(v.frets.some((f) => f >= 0)).toBe(true);
    }
    expect(CHORD_SHAPES['C (A-form)'].frets).toEqual([-1, 3, 5, 5, 5, 3]);
    expect(CHORD_SHAPES['C (A-form)'].barre).toBe(3);
  });
  it('tabFrom linjerar kolumnerna', () => {
    const tab = tabFrom('E5 A7 D7h9 | G7b9+B8');
    const t = parseTab(tab); expect(t.notes.map((n) => [n.string, n.fret]).sort((a, b) => a[0] - b[0] || a[1] - b[1])).toEqual([[0, 5], [1, 7], [2, 7], [2, 9], [3, 7], [4, 8]]);
    expect(tab.split('\n').every((l, _, a) => l.length === a[0].length)).toBe(true);
  });
});
