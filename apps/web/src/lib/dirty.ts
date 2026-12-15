/**
 * Håller reda på vad som ändrats lokalt och inte skickats till servern än.
 * Nyckel "typ:id" -> tidpunkt för ändringen. Används av synken (sync.ts).
 */
export type SyncKind = 'session' | 'song' | 'perf' | 'goal' | 'bpm' | 'done' | 'settings' | 'ear';
const read = (k: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem('gma-' + k) ?? '{}') } catch { return {} } };
const write = (k: string, v: unknown) => localStorage.setItem('gma-' + k, JSON.stringify(v));
let cb: (() => void) | null = null;
export const onDirty = (f: () => void) => { cb = f };

/** När posten senast ändrades, här eller på en annan enhet. */
export const stamps = () => read('sync-stamps');
export const dirtyMap = () => read('sync-dirty');
export function setStamp(key: string, at: string) { const s = stamps(); s[key] = at; write('sync-stamps', s) }
export function markDirty(kind: SyncKind, id: string, at = new Date().toISOString()) {
  const key = `${kind}:${id}`; const d = dirtyMap(); d[key] = at; write('sync-dirty', d); setStamp(key, at); cb?.();
}
/** Tar bort skickade nycklar, men bara om de inte ändrats igen medan synken pågick. */
export function clearDirty(sent: Record<string, string>) { const d = dirtyMap(); for (const [k, at] of Object.entries(sent)) if (d[k] === at) delete d[k]; write('sync-dirty', d) }
export function resetSyncState() { write('sync-dirty', {}); localStorage.removeItem('gma-sync-cursor'); localStorage.removeItem('gma-sync-last') }
