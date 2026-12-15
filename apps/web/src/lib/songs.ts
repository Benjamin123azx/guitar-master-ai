import type { Song } from './importers';
import { load, save, notify } from './store';
import { idbAll, idbDelete, idbPut } from './idb';
import { markDirty } from './dirty';
/**
 * Låtar sparas i webbläsarens IndexedDB (rymmer stora filer) och synkas till servern om du har konto.
 * De lämnar aldrig din enhet annars. Listan hålls i minnet så att sidorna kan läsa den direkt.
 */
let cache: Song[] = [];
export async function initSongs() {
  try {
    cache = (await idbAll<Song>('songs')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    // flytta låtar från den gamla lagringen (etapp 1 sparade i localStorage)
    const old = load<Song[]>('songs', []);
    if (old.length) { for (const s of old) if (!cache.some((c) => c.id === s.id)) { await idbPut('songs', s); cache.push(s) } localStorage.removeItem('gma-songs') }
  } catch { cache = load<Song[]>('songs', []) } // IndexedDB saknas (t.ex. privat läge i vissa webbläsare)
}
export const songs = (): Song[] => cache;
export function addSong(s: Song) { cache = [s, ...cache.filter((x) => x.id !== s.id)]; void idbPut('songs', s).catch(() => {}); markDirty('song', s.id); notify() }
export function removeSong(id: string) { cache = cache.filter((s) => s.id !== id); void idbDelete('songs', id).catch(() => {}); markDirty('song', id); notify() }
/** Används av synken: lägger in eller tar bort en låt utan att markera den som ändrad. */
export function applySong(id: string, s: Song | undefined) {
  cache = s ? [s, ...cache.filter((x) => x.id !== id)] : cache.filter((x) => x.id !== id);
  void (s ? idbPut('songs', s) : idbDelete('songs', id)).catch(() => {});
}
export const songById = (id: string) => cache.find((s) => s.id === id);

export interface Perf { id?: string; songId: string; date: string; total: number; level: string; parts: Record<string, number>; speed: number }
export const perfId = (p: Perf) => p.id ?? `${p.songId}@${p.date}`;
export const perfs = (songId?: string): Perf[] => load<Perf[]>('perfs', []).filter((p) => !songId || p.songId === songId);
export const addPerf = (p: Perf) => { const x = { ...p, id: perfId(p) }; save('perfs', [...load<Perf[]>('perfs', []), x].slice(-2000)); markDirty('perf', x.id) };
