/** Spelar in en tagning med metronom (inräkning en takt) och analyserar den. */
import { click } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { openMic, record, releaseMic, roundTrip } from './mic';
import { analyze, type Analysis } from './analyze';

export interface TakeResult { analysis: Analysis; gridStart: number }
export async function recordTake(bpm: number, bars: number, onState: (s: string) => void, beats = 4, withClick = true): Promise<TakeResult> {
  const mic = await openMic();
  try {
    const beat = 60 / bpm; const total = (bars + 1) * beats;
    const ev = Array.from({ length: total }, (_, i) => ({ time: i * beat, fire: (at: number) => withClick && click(at, i % beats === 0, i < beats ? 0.8 : 0.5) }));
    const seq = new Sequencer(ev, total * beat); const rec = await record(mic);
    seq.play(0.15);
    // klicket hörs först efter utgångens fördröjning och ditt spel når inspelningen efter ingångens fördröjning
    const gridStart = seq.startTime + beats * beat + roundTrip(mic);
    onState('Inräkning ...');
    await wait((beats * beat + 0.15) * 1000); onState('Spela nu!');
    await wait(bars * beats * beat * 1000 + 300);
    seq.stop(); const samples = rec.stop(); onState('Analyserar ...');
    const analysis = await analyze(samples, rec.sr, rec.t0);
    // bara det som spelades efter inräkningen
    analysis.notes = analysis.notes.filter((n) => n.start >= gridStart - 0.15);
    analysis.frames = analysis.frames.filter((f) => f.t >= gridStart - 0.15);
    onState(''); return { analysis, gridStart };
  } finally { releaseMic() }
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
