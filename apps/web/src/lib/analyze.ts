import type { Frame, NoteEvent } from '@gma/core';
export interface Analysis { frames: Frame[]; notes: NoteEvent[]; ring: number }
let worker: Worker | null = null; let seq = 0; const waiting = new Map<number, (a: Analysis) => void>();
/** Analyserar inspelat ljud i bakgrunden. offset = ljudklockans tid för första samplingen. */
export function analyze(samples: Float32Array, sr: number, offset = 0): Promise<Analysis> {
  if (!worker) {
    worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const cb = waiting.get(e.data.id); waiting.delete(e.data.id); cb?.(e.data) };
  }
  const id = ++seq;
  return new Promise((res) => { waiting.set(id, res); worker!.postMessage({ id, samples, sr, offset }) });
}
