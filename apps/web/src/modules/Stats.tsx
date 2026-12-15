import { useMemo, useState } from 'react';
import { EXERCISES } from '@gma/core';
import { useSessions } from '../lib/hooks';
import { goalProgress, goals, setGoals, type Goal } from '../lib/store';
import { BarChart, LineChart } from '../components/Charts';
import { Bar, Section } from '../components/ui';
import { METRIC_SV } from '../lib/evaluate';

const PERIOD = { daily: 'Dagligt', weekly: 'Veckomål', monthly: 'Månadsmål' } as const;
const KIND = { minutes: 'minuter övning', sessions: 'pass', bpm: 'BPM i en övning', score: 'i betyg' } as const;
const COLORS = { precision: '#e5432f', timing: '#35b3c4', technique: '#e8a33d', bending: '#8fc46a', vibrato: '#c77dd8', dynamics: '#ff8a5c', clean: '#6f9ff0', muting: '#b5a698' } as const;

/** Modul 11: Statistik och progression. */
export function Stats() {
  const ss = useSessions(); const gs = goals();
  const days = useMemo(() => Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 29 + i); const k = d.toISOString().slice(0, 10); return { x: k.slice(5), y: ss.filter((s) => s.date.slice(0, 10) === k).reduce((a, s) => a + s.minutes, 0) } }), [ss]);
  const series = (['precision', 'timing', 'technique', 'bending', 'vibrato'] as const).map((m) => {
    const by = new Map<string, number[]>(); for (const s of ss) { const v = s.metrics?.[m]; if (v !== undefined) { const k = s.date.slice(0, 10); by.set(k, [...(by.get(k) ?? []), v]) } }
    return { name: METRIC_SV[m], color: COLORS[m], points: [...by.entries()].sort().map(([x, v]) => ({ x, y: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })) };
  });
  const exIds = [...new Set(ss.filter((s) => s.bpm && s.exerciseId).map((s) => s.exerciseId!))];
  const [ex, setEx] = useState(exIds[0] ?? '');
  const bpmSeries = useMemo(() => { const by = new Map<string, number>(); for (const s of ss) if (s.exerciseId === ex && s.bpm) { const k = s.date.slice(0, 10); by.set(k, Math.max(by.get(k) ?? 0, s.bpm)) } return [...by.entries()].sort().map(([x, y]) => ({ x, y })) }, [ss, ex]);
  const total = ss.reduce((a, s) => a + s.minutes, 0);
  return (
    <div>
      <h1>Statistik och mål</h1>
      <div className="grid">
        <div className="card"><span className="small muted">Total övningstid</span><div className="big">{Math.floor(total / 60)} h {Math.round(total % 60)} min</div></div>
        <div className="card"><span className="small muted">Antal pass</span><div className="big">{ss.length}</div></div>
        <div className="card"><span className="small muted">Senaste 7 dagarna</span><div className="big">{days.slice(-7).reduce((a, d) => a + d.y, 0)} min</div></div>
      </div>
      <Section title="Mål"><Goals gs={gs} /></Section>
      <Section title="Övningstid per dag (30 dagar)"><div className="card"><BarChart data={days} unit=" min" /></div></Section>
      <Section title="Precision, timing, teknik, bending och vibrato" lead="Snittet per dag från alla analyser (0–100)."><div className="card"><LineChart series={series} /></div></Section>
      <Section title="BPM-utveckling" lead="Högsta tempo per dag i en övning.">
        {exIds.length ? <><select value={ex} onChange={(e) => setEx(e.target.value)} aria-label="Övning">{exIds.map((id) => <option key={id} value={id}>{EXERCISES.find((e) => e.id === id)?.name ?? id}</option>)}</select>
          <div className="card" style={{ marginTop: 8 }}><LineChart series={[{ name: 'BPM', color: 'var(--acc)', points: bpmSeries }]} max={Math.max(120, ...bpmSeries.map((p) => p.y))} unit="" /></div></> : <p className="muted">Kör en övning i Teknik för att se tempot växa.</p>}
      </Section>
    </div>
  );
}

function Goals({ gs }: { gs: Goal[] }) {
  const [period, setPeriod] = useState<Goal['period']>('daily'); const [kind, setKind] = useState<Goal['kind']>('minutes'); const [target, setTarget] = useState(20);
  return (
    <div className="stack">
      <div className="grid">{gs.map((g) => { const v = goalProgress(g); return <div key={g.id} className="card"><div className="row" style={{ justifyContent: 'space-between' }}><b>{PERIOD[g.period]}</b><button className="btn small" aria-label="Ta bort mål" onClick={() => setGoals(gs.filter((x) => x.id !== g.id))}>×</button></div><p>{Math.round(v)} av {g.target} {KIND[g.kind]}</p><Bar value={v} max={g.target} color={v >= g.target ? 'var(--green)' : undefined} />{v >= g.target && <p className="good small">Klart! 🎉</p>}</div> })}</div>
      <div className="row small">Nytt mål:
        <select value={period} onChange={(e) => setPeriod(e.target.value as Goal['period'])}>{Object.entries(PERIOD).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <input type="number" min={1} value={target} onChange={(e) => setTarget(+e.target.value)} style={{ width: 80 }} />
        <select value={kind} onChange={(e) => setKind(e.target.value as Goal['kind'])}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn small" onClick={() => setGoals([...gs, { id: crypto.randomUUID(), period, kind, target }])}>Lägg till</button>
      </div>
    </div>
  );
}
