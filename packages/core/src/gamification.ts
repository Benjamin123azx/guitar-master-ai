/** XP, nivåer, prestationer och märken (modul 12). */
export interface PracticeSession { date: string; minutes: number; module: string; bpm?: number; accuracy?: number; timing?: number; score?: number }

/** XP: 10 per övad minut, bonus för precision och nya tempo-rekord. */
export function xpForSession(s: PracticeSession, prevBestBpm = 0): number {
  let xp = Math.round(s.minutes * 10);
  if (s.accuracy !== undefined) xp += Math.round(s.accuracy / 2);
  if (s.bpm && s.bpm > prevBestBpm && prevBestBpm > 0) xp += 50;
  if (s.score !== undefined && s.score >= 90) xp += 100;
  return xp;
}
/** Nivå n kräver 100·n^1.5 XP totalt räknat från föregående nivå. */
export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1, rest = xp;
  for (;;) { const need = Math.round(100 * level ** 1.5); if (rest < need) return { level, into: rest, need }; rest -= need; level++ }
}
export const LEVEL_TITLES = ['Nybörjare', 'Lägereldsgitarrist', 'Garagerockare', 'Klubbgitarrist', 'Studiomusiker', 'Turnégitarrist', 'Gitarrhjälte', 'Virtuos', 'Legend', 'Gitarrgud'];
export const levelTitle = (level: number) => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 3))];

export interface Achievement { id: string; name: string; desc: string; badge: string; test: (s: Stats) => boolean }
export interface Stats { totalMinutes: number; sessions: number; streakDays: number; bestBpm: Record<string, number>; bestScore: number; modulesUsed: string[]; daysThisWeek: number }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: 'Första tonen', desc: 'Slutför ditt första övningspass.', badge: '🎸', test: (s) => s.sessions >= 1 },
  { id: 'hour', name: 'En timme', desc: 'Öva sammanlagt 60 minuter.', badge: '⏱️', test: (s) => s.totalMinutes >= 60 },
  { id: 'ten-hours', name: 'Tio timmar', desc: 'Öva sammanlagt 10 timmar.', badge: '🔥', test: (s) => s.totalMinutes >= 600 },
  { id: 'hundred-hours', name: 'Hundra timmar', desc: 'Öva sammanlagt 100 timmar.', badge: '🏆', test: (s) => s.totalMinutes >= 6000 },
  { id: 'week5', name: 'Fem dagar', desc: 'Öva fem olika dagar samma vecka.', badge: '📅', test: (s) => s.daysThisWeek >= 5 },
  { id: 'streak7', name: 'Hel vecka', desc: 'Öva sju dagar i följd.', badge: '⚡', test: (s) => s.streakDays >= 7 },
  { id: 'pick120', name: 'Snabb plektrumhand', desc: 'Alternate picking i sextondelar på 120 BPM.', badge: '🎯', test: (s) => (s.bestBpm['alternate-picking'] ?? 0) >= 120 },
  { id: 'explorer', name: 'Upptäcktsresande', desc: 'Använd sex olika moduler.', badge: '🧭', test: (s) => new Set(s.modulesUsed).size >= 6 },
  { id: 'adv', name: 'Avancerad', desc: 'Nå 80 i Mayer Accuracy Score.', badge: '🎼', test: (s) => s.bestScore >= 80 },
  { id: 'pro', name: 'Proffs', desc: 'Nå 90 i Mayer Accuracy Score.', badge: '💎', test: (s) => s.bestScore >= 90 },
  { id: 'master', name: 'Mayer-mästare', desc: 'Nå 96 i Mayer Accuracy Score.', badge: '👑', test: (s) => s.bestScore >= 96 },
];
export function unlocked(stats: Stats): Achievement[] { return ACHIEVEMENTS.filter((a) => a.test(stats)) }

/** Statistik från en lista pass (för lokalt läge utan server). */
export function computeStats(sessions: PracticeSession[], today = new Date()): Stats {
  const days = new Set(sessions.map((s) => s.date.slice(0, 10)));
  let streak = 0; const d = new Date(today);
  for (;;) { const k = d.toISOString().slice(0, 10); if (days.has(k)) { streak++; d.setUTCDate(d.getUTCDate() - 1) } else if (streak === 0 && k === today.toISOString().slice(0, 10)) { d.setUTCDate(d.getUTCDate() - 1) } else break }
  const monday = new Date(today); monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  const wk = monday.toISOString().slice(0, 10);
  const bestBpm: Record<string, number> = {};
  for (const s of sessions) if (s.bpm) bestBpm[s.module] = Math.max(bestBpm[s.module] ?? 0, s.bpm);
  return {
    totalMinutes: sessions.reduce((a, s) => a + s.minutes, 0), sessions: sessions.length, streakDays: streak, bestBpm,
    bestScore: Math.max(0, ...sessions.map((s) => s.score ?? 0)), modulesUsed: [...new Set(sessions.map((s) => s.module))],
    daysThisWeek: [...days].filter((x) => x >= wk).length,
  };
}
