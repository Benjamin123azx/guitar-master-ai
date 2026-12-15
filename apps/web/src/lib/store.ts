/**
 * Lokal lagring (fungerar utan konto) + synk till servern när användaren är inloggad.
 * Allt övande loggas som pass med valfria mätvärden 0–100.
 */
import { computeStats, levelFromXp, levelTitle, unlocked, xpForSession, type Achievement, type PracticeSession } from '@gma/core';
import { markDirty } from './dirty';

export type MetricName = 'precision' | 'timing' | 'technique' | 'bending' | 'vibrato' | 'dynamics' | 'clean' | 'muting';
export interface LocalSession extends PracticeSession { id: string; exerciseId?: string; metrics?: Partial<Record<MetricName, number>>; xp: number; updatedAt?: string }
export interface Goal { id: string; period: 'daily' | 'weekly' | 'monthly'; kind: 'minutes' | 'sessions' | 'bpm' | 'score'; target: number; exerciseId?: string }

export function load<T>(key: string, fallback: T): T { try { const v = localStorage.getItem('gma-' + key); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback } }
export function save(key: string, v: unknown) { localStorage.setItem('gma-' + key, JSON.stringify(v)) }

type Listener = () => void; const listeners = new Set<Listener>();
export const subscribe = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l) } };
const emit = () => listeners.forEach((l) => l());
/** Säger till sidorna att data ändrats (t.ex. efter synk). */
export const notify = emit;

export function sessions(): LocalSession[] { return load<LocalSession[]>('sessions', []) }
export function exerciseBpm(id: string, fallback: number): number { return load<Record<string, number>>('bpm', {})[id] ?? fallback }
export function setExerciseBpm(id: string, bpm: number) { const m = load<Record<string, number>>('bpm', {}); m[id] = bpm; save('bpm', m); markDirty('bpm', id) }

/** Guidade övningar som du bockat av: övnings-id -> datum. */
export const doneMap = () => load<Record<string, string>>('done', {});
export function setDone(id: string, on: boolean) { const m = doneMap(); if (on) m[id] = new Date().toISOString(); else delete m[id]; save('done', m); markDirty('done', id); emit() }

/** Loggar ett pass. Returnerar XP och nya prestationer så att UI:t kan fira. */
export async function logSession(s: Omit<LocalSession, 'id' | 'xp' | 'date'> & { date?: string }): Promise<{ xp: number; fresh: Achievement[] }> {
  const all = sessions();
  const before = new Set(unlocked(computeStats(all)).map((a) => a.id));
  const prevBest = Math.max(0, ...all.filter((x) => x.exerciseId && x.exerciseId === s.exerciseId).map((x) => x.bpm ?? 0));
  const date = s.date ?? new Date().toISOString();
  const xp = xpForSession({ ...s, date, accuracy: s.metrics?.precision }, prevBest);
  const entry: LocalSession = { ...s, date, id: crypto.randomUUID(), xp };
  all.push(entry); save('sessions', all.slice(-5000));
  const fresh = unlocked(computeStats(all, new Date())).filter((a) => !before.has(a.id));
  markDirty('session', entry.id, date);
  emit(); return { xp: xp + fresh.length * 100, fresh };
}

export function totalXp(): number { const all = sessions(); return all.reduce((a, s) => a + s.xp, 0) + unlocked(computeStats(all)).length * 100 }
export function levelInfo() { const xp = totalXp(); const l = levelFromXp(xp); return { xp, ...l, title: levelTitle(l.level) } }

export function goals(): Goal[] { return load<Goal[]>('goals', [{ id: 'g1', period: 'daily', kind: 'minutes', target: 30 }, { id: 'g2', period: 'weekly', kind: 'sessions', target: 5 }, { id: 'g3', period: 'monthly', kind: 'minutes', target: 600 }]) }
export function setGoals(g: Goal[]) {
  const old = goals(); save('goals', g);
  for (const x of g) if (JSON.stringify(old.find((o) => o.id === x.id)) !== JSON.stringify(x)) markDirty('goal', x.id);
  for (const o of old) if (!g.some((x) => x.id === o.id)) markDirty('goal', o.id);
  emit();
}
export function goalProgress(g: Goal, list = sessions(), today = new Date()): number {
  const d = new Date(today); d.setHours(0, 0, 0, 0);
  if (g.period === 'weekly') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (g.period === 'monthly') d.setDate(1);
  const xs = list.filter((s) => new Date(s.date) >= d && (!g.exerciseId || s.exerciseId === g.exerciseId));
  if (g.kind === 'minutes') return xs.reduce((a, s) => a + s.minutes, 0);
  if (g.kind === 'sessions') return xs.length;
  if (g.kind === 'bpm') return Math.max(0, ...xs.map((s) => s.bpm ?? 0));
  return Math.max(0, ...xs.map((s) => s.score ?? 0));
}

export interface Settings { theme: 'dark' | 'light'; a4: number; lefty: boolean; model: 'acoustic' | 'strat' | 'tele' | 'lespaul'; tuningId: string; customTunings: { id: string; name: string; notes: number[] }[]; flats: boolean }
export const defaultSettings: Settings = { theme: 'dark', a4: 440, lefty: false, model: 'strat', tuningId: 'standard', customTunings: [], flats: false };
export function settings(): Settings { return { ...defaultSettings, ...load<Partial<Settings>>('settings', {}) } }
export function setSettings(p: Partial<Settings>) { save('settings', { ...settings(), ...p }); markDirty('settings', 'main'); emit() }

/** Uppmätt fördröjning för just den här enheten (synkas inte, den skiljer sig mellan datorer). */
export interface Latency { ms: number; method: 'loopback' | 'tap'; spreadMs: number; at: string }
export const latencySetting = () => load<Latency | null>('latency', null);
export function setLatency(l: Latency | null) { if (l) save('latency', l); else localStorage.removeItem('gma-latency'); emit() }
