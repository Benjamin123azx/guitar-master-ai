/** Övningslogik: hastighetssteg, automatisk BPM-progression och loopar. */
export const SPEEDS = [0.25, 0.5, 0.75, 0.9, 1] as const;

export interface Progression { startBpm: number; targetBpm: number; step: number; cleanRunsNeeded: number }
export interface ProgressionState { bpm: number; cleanRuns: number; done: boolean }

/**
 * Automatisk BPM-progression: efter N rena genomspelningar höjs tempot ett steg.
 * Vid en misslyckad genomspelning nollställs räknaren; två misslyckade i rad sänker ett steg.
 */
export function nextProgression(p: Progression, s: ProgressionState & { fails?: number }, clean: boolean): ProgressionState & { fails: number } {
  if (s.done) return { ...s, fails: 0 };
  if (clean) {
    const runs = s.cleanRuns + 1;
    if (runs >= p.cleanRunsNeeded) {
      const bpm = Math.min(p.targetBpm, s.bpm + p.step);
      return { bpm, cleanRuns: 0, done: bpm >= p.targetBpm && s.bpm >= p.targetBpm, fails: 0 };
    }
    return { ...s, cleanRuns: runs, fails: 0 };
  }
  const fails = (s.fails ?? 0) + 1;
  if (fails >= 2) return { bpm: Math.max(p.startBpm, s.bpm - p.step), cleanRuns: 0, done: false, fails: 0 };
  return { bpm: s.bpm, cleanRuns: 0, done: false, fails };
}

export interface Loop { fromBar: number; toBar: number }
export function barTimes(bar: number, bpm: number, beatsPerBar = 4) { const d = (60 / bpm) * beatsPerBar; return { start: bar * d, end: (bar + 1) * d } }
export function loopRange(loop: Loop, bpm: number, beatsPerBar = 4) { return { start: barTimes(loop.fromBar, bpm, beatsPerBar).start, end: barTimes(loop.toBar, bpm, beatsPerBar).end } }
