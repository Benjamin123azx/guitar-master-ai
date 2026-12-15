/// <reference lib="webworker" />
/** Tung analys körs i en egen tråd så att sidan inte hackar. */
import { detectPitch, segmentNotes, refineOnsets, muting, type Frame } from '@gma/core';

export interface AnalyzeRequest { id: number; samples: Float32Array; sr: number; offset: number; fmin?: number; fmax?: number }
self.onmessage = (e: MessageEvent<AnalyzeRequest>) => {
  const { id, samples, sr, offset, fmin = 75, fmax = 1400 } = e.data;
  const hop = Math.round(sr / 100), win = 2048; const frames: Frame[] = [];
  for (let i = 0; i + win <= samples.length; i += hop) {
    const r = detectPitch(samples.subarray(i, i + win), sr, fmin, fmax);
    frames.push({ t: offset + (i + win / 2) / sr, f: r.f, clarity: r.clarity, rms: r.rms });
  }
  const notes = refineOnsets(samples, sr, offset, segmentNotes(frames));
  (self as unknown as Worker).postMessage({ id, frames, notes, ring: muting(frames, notes) });
};
