import { useEffect } from 'react';
import { usePracticeClock } from '../lib/hooks';
import { logSession, type MetricName } from '../lib/store';
import { celebrate } from './ui';

/** Visar övad tid på sidan och sparar den som ett pass. */
export function SaveSession({ module, exerciseId, bpm, metrics, score, autoStart = true }: { module: string; exerciseId?: string; bpm?: number; metrics?: Partial<Record<MetricName, number>>; score?: number; autoStart?: boolean }) {
  const c = usePracticeClock();
  useEffect(() => { if (autoStart) c.start() }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const mm = Math.floor(c.sec / 60), ss = c.sec % 60;
  const save = async () => { const r = await logSession({ module, exerciseId, minutes: Math.max(1, Math.round(c.sec / 60)), bpm, metrics, score }); celebrate(r.xp, r.fresh); c.reset() };
  return (
    <div className="row small">
      <span className="pill" aria-live="off">Övat här: {mm}:{String(ss).padStart(2, '0')}</span>
      <button className="btn small" onClick={() => (c.running ? c.stop() : c.start())}>{c.running ? 'Pausa klockan' : 'Starta klockan'}</button>
      <button className="btn small primary" onClick={save} disabled={c.sec < 30}>Spara passet</button>
    </div>
  );
}
