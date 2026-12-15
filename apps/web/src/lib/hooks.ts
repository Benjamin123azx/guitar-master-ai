import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TUNINGS } from '@gma/core';
import { settings, subscribe, sessions } from './store';

let cacheS = settings(); let cacheSess = sessions();
subscribe(() => { cacheS = settings(); cacheSess = sessions() });
export const useSettings = () => useSyncExternalStore(subscribe, () => cacheS);
export const useSessions = () => useSyncExternalStore(subscribe, () => cacheSess);
export function useTuning() {
  const s = useSettings();
  return [...TUNINGS, ...s.customTunings.map((t) => ({ ...t, desc: 'Egen stämning', custom: true }))].find((t) => t.id === s.tuningId) ?? TUNINGS[0];
}
export function useAllTunings() {
  const s = useSettings();
  return [...TUNINGS, ...s.customTunings.map((t) => ({ ...t, desc: 'Egen stämning', custom: true }))];
}
/** Räknar övningstid medan sidan är öppen och aktiv (för att logga pass). */
export function usePracticeClock() {
  const [sec, setSec] = useState(0); const [running, setRunning] = useState(false);
  useEffect(() => { if (!running) return; const t = setInterval(() => { if (document.visibilityState === 'visible') setSec((s) => s + 1) }, 1000); return () => clearInterval(t) }, [running]);
  return { sec, running, start: () => setRunning(true), stop: () => setRunning(false), reset: () => setSec(0) };
}
export function useRaf(cb: (t: number) => void, active: boolean) {
  const ref = useRef(cb); ref.current = cb;
  useEffect(() => { if (!active) return; let id = 0; const loop = (t: number) => { ref.current(t); id = requestAnimationFrame(loop) }; id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id) }, [active]);
}
