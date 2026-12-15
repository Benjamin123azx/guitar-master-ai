import { useEffect, useState } from 'react';
import { ACHIEVEMENTS, LEVEL_TITLES, computeStats, unlocked } from '@gma/core';
import { useSessions } from '../lib/hooks';
import { levelInfo } from '../lib/store';
import { api, hasAccount } from '../lib/api';
import { Bar, Section } from '../components/ui';

/** Modul 12: Gamification. */
export function Progress() {
  const ss = useSessions(); const lv = levelInfo(); const got = new Set(unlocked(computeStats(ss)).map((a) => a.id));
  const [board, setBoard] = useState<{ rank: number; displayName: string; xp: number; me: boolean }[] | null>(null); const [err, setErr] = useState('');
  useEffect(() => { if (hasAccount()) api<typeof board>('/leaderboard').then(setBoard).catch((e) => setErr(e.message)) }, []);
  return (
    <div>
      <h1>XP och prestationer</h1>
      <div className="card stack">
        <div className="row"><span className="big">Nivå {lv.level}</span><span className="cond" style={{ fontSize: '1.5rem' }}>{lv.title}</span></div>
        <Bar value={lv.into} max={lv.need} /><p className="small muted">{lv.into} av {lv.need} XP till nästa nivå · totalt {lv.xp} XP</p>
        <p className="small">Så får du XP: 10 per övad minut, upp till 50 extra för precision, 50 för nytt tempo-rekord, 100 för ett betyg över 90 och 100 per prestation.</p>
      </div>
      <Section title="Märken"><div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>{ACHIEVEMENTS.map((a) => <div key={a.id} className={`card badge ${got.has(a.id) ? '' : 'locked'}`}><div className="icon" aria-hidden="true">{a.badge}</div><b>{a.name}</b><p className="small muted">{a.desc}</p></div>)}</div></Section>
      <Section title="Titlar" lead="Var tredje nivå ger en ny titel."><p>{LEVEL_TITLES.map((t, i) => <span key={t} className="pill" style={{ margin: 2, borderColor: lv.title === t ? 'var(--acc2)' : undefined }}>{i * 3 + 1}: {t}</span>)}</p></Section>
      <Section title="Topplista (XP senaste 7 dagarna)">
        {!hasAccount() ? <p className="muted">Topplistan kräver konto och fler användare på samma server. Logga in under Inställningar och slå på "Visa mig på topplistan".</p>
          : err ? <p className="fix">{err}</p> : !board ? <p className="muted">Laddar ...</p> : !board.length ? <p className="muted">Ingen på listan än. Slå på "Visa mig på topplistan" under Inställningar.</p>
          : <ol className="steps">{board.map((r) => <li key={r.rank} style={{ fontWeight: r.me ? 700 : 400 }}>{r.displayName}: {r.xp} XP{r.me ? ' (du)' : ''}</li>)}</ol>}
      </Section>
    </div>
  );
}
