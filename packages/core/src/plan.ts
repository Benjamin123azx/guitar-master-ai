/**
 * Personlig träningsplan: väljer dagens övningar efter dina svagaste mätvärden senaste två veckorna.
 * Utan mätningar blir det en bred grundplan.
 */
import { EXERCISES, type Exercise } from './technique';

export interface PlanItem { minutes: number; title: string; route: string; how: string; exerciseId?: string; reason?: string }
type M = 'precision' | 'timing' | 'technique' | 'bending' | 'vibrato' | 'dynamics' | 'clean' | 'muting';
const METRIC_TO_EX: Record<M, string> = { precision: 'precision', timing: 'timing', technique: 'technique', bending: 'bend', vibrato: 'vibrato', dynamics: 'dynamics', clean: 'clean', muting: 'muting' };
export const METRIC_NAMES_SV: Record<M, string> = { precision: 'precision', timing: 'timing', technique: 'teknikutförande', bending: 'bends', vibrato: 'vibrato', dynamics: 'dynamik', clean: 'renhet', muting: 'dämpning' };

export function weakest(sessions: { date: string; metrics?: Partial<Record<M, number>> }[], today = new Date(), days = 14): { metric: M; avg: number }[] {
  const since = today.getTime() - days * 864e5; const sum: Partial<Record<M, number[]>> = {};
  for (const s of sessions) if (new Date(s.date).getTime() >= since) for (const [k, v] of Object.entries(s.metrics ?? {})) (sum[k as M] ??= []).push(v as number);
  return (Object.entries(sum) as [M, number[]][]).map(([metric, v]) => ({ metric, avg: v.reduce((a, b) => a + b, 0) / v.length })).sort((a, b) => a.avg - b.avg);
}

export function dailyPlan(sessions: { date: string; metrics?: Partial<Record<M, number>>; exerciseId?: string }[], minutes = 30, today = new Date(), level = 2): PlanItem[] {
  const weak = weakest(sessions, today).filter((w) => w.avg < 85).slice(0, 2);
  const day = Math.floor(today.getTime() / 864e5);
  const pick = (pred: (e: Exercise) => boolean, salt: number) => { const xs = EXERCISES.filter((e) => pred(e) && e.level <= level + 1); return xs.length ? xs[(day + salt) % xs.length] : undefined };
  const items: PlanItem[] = [{ minutes: 3, title: 'Stäm gitarren', route: '/stamning', how: 'Alla sex strängar tills de lyser grönt.' }];
  const used = new Set<string>();
  weak.forEach((w, i) => {
    const ex = pick((e) => e.metrics.includes(METRIC_TO_EX[w.metric] as never) && !used.has(e.id), i);
    if (ex) { used.add(ex.id); items.push({ minutes: Math.max(5, ex.minutes), title: `Teknik: ${ex.name}`, route: `/teknik?ovning=${ex.id}`, exerciseId: ex.id, how: `${ex.steps[0]} Analysera i slutet.`, reason: `Din ${METRIC_NAMES_SV[w.metric]} ligger på ${Math.round(w.avg)} av 100, det svagaste området just nu.` }) }
  });
  if (items.length < 3) { const ex = pick((e) => !used.has(e.id), 7); if (ex) items.push({ minutes: ex.minutes, title: `Teknik: ${ex.name}`, route: `/teknik?ovning=${ex.id}`, exerciseId: ex.id, how: `${ex.steps[0]} Analysera i slutet.` }) }
  items.push({ minutes: 5, title: 'Skala: moll-pentatoniskt, position 1 och 2', route: '/skalor', how: 'Upp och ner med metronom, två toner per klick.' });
  const used2 = items.reduce((a, x) => a + x.minutes, 0);
  items.push({ minutes: Math.max(5, minutes - used2), title: 'Improvisera över backing track', route: '/backing', how: 'Blues i A, 80 BPM. Korta fraser med pauser, AI-coachen igång.' });
  return items;
}
