import type { Song } from './importers';
import { load, save } from './store';
import { api, hasAccount } from './api';
/** Låtar sparas lokalt i webbläsaren (och på servern om du har konto). De lämnar aldrig din enhet annars. */
export const songs = (): Song[] => load<Song[]>('songs', []);
export function addSong(s: Song) {
  save('songs', [s, ...songs()]);
  if (hasAccount()) void api('/songs', { body: { title: s.title, sourceType: s.source, bpm: s.bpm, tuning: s.tuning, notes: s.notes } }).catch(() => {});
}
export const removeSong = (id: string) => save('songs', songs().filter((s) => s.id !== id));
export interface Perf { songId: string; date: string; total: number; level: string; parts: Record<string, number>; speed: number }
export const perfs = (songId?: string): Perf[] => load<Perf[]>('perfs', []).filter((p) => !songId || p.songId === songId);
export const addPerf = (p: Perf) => save('perfs', [...load<Perf[]>('perfs', []), p].slice(-2000));
