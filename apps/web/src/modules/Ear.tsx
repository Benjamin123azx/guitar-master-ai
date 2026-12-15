import { useState } from 'react';
import { EAR_MODES, earLevel, earQuestion, type EarMode, type EarQuestion } from '@gma/core';
import { now, playNote } from '../audio/engine';
import { Section, celebrate } from '../components/ui';
import { load, logSession, save } from '../lib/store';
import { markDirty } from '../lib/dirty';
import { useSettings } from '../lib/hooks';

type Stats = Record<EarMode, { level: number; history: boolean[] }>;
const fresh = (): Stats => ({ interval: { level: 1, history: [] }, chord: { level: 1, history: [] }, degree: { level: 1, history: [] }, progression: { level: 1, history: [] } });
const LVL = ['', 'Nivå 1: de vanligaste', 'Nivå 2: fler alternativ', 'Nivå 3: alla'];

/** Gehörsträning: intervall, ackordtyper, skalsteg och progressioner. */
export function Ear() {
  const st = useSettings();
  const [mode, setMode] = useState<EarMode>('interval');
  const [stats, setStats] = useState<Stats>(() => ({ ...fresh(), ...load<Partial<Stats>>('ear', {}) }));
  const [q, setQ] = useState<EarQuestion | null>(null); const [picked, setPicked] = useState<string | null>(null);
  const [round, setRound] = useState({ asked: 0, right: 0, start: Date.now() });
  const s = stats[mode];
  const play = (x: EarQuestion) => { const t0 = now() + 0.08; for (const snd of x.sounds) for (const m of snd.midi) playNote({ midi: m, time: t0 + snd.at, dur: snd.dur, model: st.model, vel: 0.6 }) };
  const next = () => { const x = earQuestion(mode, s.level); setQ(x); setPicked(null); play(x) };
  const answer = (o: string) => {
    if (!q || picked) return; setPicked(o); const ok = o === q.answer;
    const hist = [...s.history, ok].slice(-50); const level = earLevel(hist, s.level);
    const nst = { ...stats, [mode]: { level, history: level > s.level ? [] : hist } };
    setStats(nst); save('ear', nst); markDirty('ear', 'main');
    setRound((r) => ({ ...r, asked: r.asked + 1, right: r.right + (ok ? 1 : 0) }));
  };
  const finish = async () => {
    const minutes = Math.max(1, Math.round((Date.now() - round.start) / 60000));
    const out = await logSession({ module: 'ear', exerciseId: 'gehor-' + mode, minutes, score: Math.round((round.right / Math.max(1, round.asked)) * 100) });
    celebrate(out.xp, out.fresh); setRound({ asked: 0, right: 0, start: Date.now() }); setQ(null);
  };
  const recent = s.history.slice(-20); const pct = recent.length ? Math.round((recent.filter(Boolean).length / recent.length) * 100) : 0;
  return (
    <div>
      <h1>Gehörsträning</h1>
      <p className="lead">Appen spelar något, du svarar. Att höra vad som händer i musiken är det som gör att du kan plocka låtar och solon själv. Tio minuter om dagen räcker långt.</p>
      <div className="row" role="tablist">{EAR_MODES.map((m) => <button key={m.id} role="tab" aria-selected={mode === m.id} className={`btn small ${mode === m.id ? 'on' : ''}`} onClick={() => { setMode(m.id); setQ(null); setPicked(null) }}>{m.name}</button>)}</div>
      <p className="muted" style={{ marginTop: 8 }}>{EAR_MODES.find((m) => m.id === mode)?.desc}</p>
      <div className="card stack" style={{ marginTop: 12 }}>
        <p className="small"><b>{LVL[s.level]}</b>. Senaste {recent.length} svar: {pct} % rätt. 17 rätt av de senaste 20 låser upp nästa nivå.</p>
        <div className="row">
          <button className="btn primary" onClick={next}>{q ? 'Nästa fråga' : 'Starta'}</button>
          {q && <button className="btn" onClick={() => play(q)}>Spela igen</button>}
          {round.asked > 0 && <button className="btn" onClick={finish}>Klar, spara passet ({round.right}/{round.asked} rätt)</button>}
        </div>
        {q && <div className="row" aria-label="Svarsalternativ">{q.options.map((o) => <button key={o} className={`btn ${picked ? (o === q.answer ? 'on' : o === picked ? 'bad' : '') : ''}`} onClick={() => answer(o)} disabled={!!picked && o !== q.answer && o !== picked}>{o}</button>)}</div>}
        {picked && q && <p className={picked === q.answer ? 'good' : 'fix'} role="status">{picked === q.answer ? 'Rätt! ' : `Inte riktigt, det var ${q.answer}. `}{q.explain}</p>}
      </div>
      <Section title="Så tränar du">
        <ol className="steps">
          <li>Sjung eller nynna det du hörde innan du svarar. Rösten är snabbaste vägen från örat till gitarren.</li>
          <li>Spela samma sak på gitarren efteråt: hitta båda tonerna eller ackordet.</li>
          <li>Kör ett läge i 5–10 minuter. Byt läge när du klarat nivå 2.</li>
          <li>Skalsteg är det viktigaste för att plocka solon: varje ton i en melodi har en egen känsla i förhållande till "hemma".</li>
        </ol>
      </Section>
    </div>
  );
}
