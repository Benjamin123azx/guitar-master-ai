/**
 * Synk åt båda hållen med servern när du är inloggad.
 * Skickar det som ändrats här (dirty.ts), tar emot det som ändrats på dina andra enheter.
 * Konflikt: den senaste ändringen vinner, per pass och per post. Allt fungerar som vanligt utan nät;
 * ändringarna ligger kvar och skickas nästa gång.
 */
import { api, hasAccount } from './api';
import { clearDirty, dirtyMap, markDirty, onDirty, resetSyncState, setStamp, stamps, type SyncKind } from './dirty';
import { doneMap, goals, load, notify, save, sessions, type Goal, type LocalSession } from './store';
import { applySong, perfId, songById, songs, type Perf } from './songs';
import type { Song } from './importers';

interface Rec { kind: Exclude<SyncKind, 'session'>; id: string; data?: unknown; deleted?: boolean; updatedAt: string }
interface RemoteSession extends LocalSession { updatedAt: string }
interface SyncOut { cursor: number; more: boolean; sessions: RemoteSession[]; records: Rec[] }

/** Hur varje sorts post läses och skrivs lokalt. get ger undefined om posten är borttagen. */
const map = (key: string) => ({
  get: (id: string) => load<Record<string, unknown>>(key, {})[id],
  set: (id: string, v: unknown) => { const m = load<Record<string, unknown>>(key, {}); if (v === undefined) delete m[id]; else m[id] = v; save(key, m) },
  ids: () => Object.keys(load<Record<string, unknown>>(key, {})),
});
const bpmMap = map('bpm'); const done = map('done');
const ADAPTERS: Record<Rec['kind'], { get: (id: string) => unknown; set: (id: string, v: unknown) => void; ids: () => string[] }> = {
  bpm: { get: (id) => { const v = bpmMap.get(id); return v === undefined ? undefined : { bpm: v } }, set: (id, v) => bpmMap.set(id, (v as { bpm?: number } | undefined)?.bpm), ids: bpmMap.ids },
  done: { get: (id) => { const v = done.get(id); return v === undefined ? undefined : { at: v } }, set: (id, v) => done.set(id, (v as { at?: string } | undefined)?.at), ids: () => Object.keys(doneMap()) },
  goal: { get: (id) => goals().find((g) => g.id === id), set: (id, v) => save('goals', [...goals().filter((g) => g.id !== id), ...(v ? [v as Goal] : [])]), ids: () => goals().map((g) => g.id) },
  settings: { get: () => load('settings', undefined), set: (_id, v) => { if (v) save('settings', v) }, ids: () => (localStorage.getItem('gma-settings') ? ['main'] : []) },
  ear: { get: () => load('ear', undefined), set: (_id, v) => { if (v) save('ear', v) }, ids: () => (localStorage.getItem('gma-ear') ? ['main'] : []) },
  perf: { get: (id) => load<Perf[]>('perfs', []).find((p) => perfId(p) === id), set: (id, v) => save('perfs', [...load<Perf[]>('perfs', []).filter((p) => perfId(p) !== id), ...(v ? [v as Perf] : [])].slice(-2000)), ids: () => load<Perf[]>('perfs', []).map(perfId) },
  song: { get: (id) => songById(id), set: (id, v) => applySong(id, v as Song | undefined), ids: () => songs().map((s) => s.id) },
};

export interface SyncStatus { state: 'off' | 'idle' | 'syncing' | 'error'; last?: string; message?: string; pending: number }
let status: SyncStatus = { state: hasAccount() ? 'idle' : 'off', last: localStorage.getItem('gma-sync-last') ?? undefined, pending: Object.keys(dirtyMap()).length };
const statusListeners = new Set<() => void>();
const setStatus = (p: Partial<SyncStatus>) => { status = { ...status, ...p, pending: Object.keys(dirtyMap()).length }; statusListeners.forEach((l) => l()) };
export const syncStatus = () => status;
export const subscribeSync = (l: () => void) => { statusListeners.add(l); return () => { statusListeners.delete(l) } };

let running: Promise<void> | null = null; let again = false;
/** Synkar nu. Om en synk redan pågår körs en till direkt efteråt. */
export function syncNow(): Promise<void> {
  if (!hasAccount()) { setStatus({ state: 'off' }); return Promise.resolve() }
  if (running) { again = true; return running }
  running = run().finally(() => { running = null; if (again) { again = false; void syncNow() } });
  return running;
}

async function run() {
  setStatus({ state: 'syncing', message: undefined });
  try {
    let first = true; let cursor = Number(localStorage.getItem('gma-sync-cursor') ?? 0);
    for (let page = 0; page < 50; page++) {
      const sent = first ? dirtyMap() : {}; first = false;
      const body = { cursor, sessions: [] as unknown[], records: [] as Rec[] };
      const local = sessions();
      for (const [key, at] of Object.entries(sent)) {
        const i = key.indexOf(':'); const kind = key.slice(0, i) as SyncKind; const id = key.slice(i + 1);
        if (kind === 'session') {
          const s = local.find((x) => x.id === id); if (!s) continue;
          body.sessions.push({ id: s.id, module: s.module.slice(0, 40), exerciseId: s.exerciseId?.slice(0, 80), minutes: Math.max(0, Math.min(600, s.minutes)), bpm: s.bpm && s.bpm >= 20 && s.bpm <= 400 ? Math.round(s.bpm) : undefined, score: s.score === undefined ? undefined : Math.max(0, Math.min(100, s.score)), metrics: s.metrics, startedAt: s.date, updatedAt: s.updatedAt ?? at });
        } else if (ADAPTERS[kind]) {
          const data = ADAPTERS[kind].get(id);
          body.records.push(data === undefined ? { kind, id, deleted: true, updatedAt: at } : { kind, id, data, updatedAt: at });
        }
      }
      const out = await api<SyncOut>('/sync', { body });
      clearDirty(sent);
      apply(out);
      cursor = out.cursor; localStorage.setItem('gma-sync-cursor', String(cursor));
      if (!out.more) break;
    }
    const last = new Date().toISOString(); localStorage.setItem('gma-sync-last', last);
    setStatus({ state: 'idle', last });
  } catch (e) {
    const m = (e as Error).message;
    setStatus({ state: hasAccount() ? 'error' : 'off', message: m === 'Failed to fetch' ? 'Servern svarar inte. Ändringarna sparas här och skickas när den går att nå.' : m });
  }
}

/** Lägger in det som kom från servern, utom där det finns en nyare ändring här som inte skickats än. */
function apply(out: SyncOut) {
  const dirty = dirtyMap(); const st = stamps(); let changed = false;
  if (out.sessions.length) {
    const all = sessions();
    for (const r of out.sessions) {
      const key = `session:${r.id}`;
      if (dirty[key] && dirty[key] > r.updatedAt) continue;
      const i = all.findIndex((s) => s.id === r.id);
      const s: LocalSession = { id: r.id, module: r.module, exerciseId: r.exerciseId, date: r.date, minutes: r.minutes, bpm: r.bpm, score: r.score, metrics: r.metrics, xp: i >= 0 ? all[i].xp : r.xp, updatedAt: r.updatedAt };
      if (i >= 0) all[i] = s; else all.push(s);
      changed = true;
    }
    all.sort((a, b) => (a.date < b.date ? -1 : 1)); save('sessions', all.slice(-5000));
  }
  for (const r of out.records) {
    const key = `${r.kind}:${r.id}`; const ad = ADAPTERS[r.kind]; if (!ad) continue;
    if (dirty[key] && dirty[key] > r.updatedAt) continue;
    if (st[key] && st[key] >= r.updatedAt && !dirty[key]) continue; // redan inne
    ad.set(r.id, r.deleted ? undefined : r.data); setStamp(key, r.updatedAt); changed = true;
  }
  if (changed) notify();
}

/** Första synken med ett konto: allt som finns i den här webbläsaren skickas upp. */
export function markAllDirty() {
  for (const s of sessions()) markDirty('session', s.id, s.updatedAt ?? s.date);
  const st = stamps(); const at = new Date().toISOString();
  for (const [kind, ad] of Object.entries(ADAPTERS)) for (const id of ad.ids()) markDirty(kind as SyncKind, id, st[`${kind}:${id}`] ?? at);
}
export function onLogin() { resetSyncState(); markAllDirty(); return syncNow() }
export function onLogout() { resetSyncState(); setStatus({ state: 'off', last: undefined }) }

let timer: ReturnType<typeof setTimeout> | undefined;
/** Startar automatisk synk: strax efter varje ändring, när fönstret får fokus, när nätet kommer tillbaka och varje minut. */
export function startSync() {
  onDirty(() => { setStatus({}); clearTimeout(timer); timer = setTimeout(() => void syncNow(), 1500) });
  addEventListener('focus', () => void syncNow()); addEventListener('online', () => void syncNow());
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow() }, 60_000);
  void syncNow();
}
