import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AREAS, EXERCISES, STANDARD, nextProgression, parseTab, tabToEvents, type Exercise } from '@gma/core';
import { playNote } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { Metronome } from '../components/Metronome';
import { FeedbackList, MetricBars } from '../components/Feedback';
import { BPM, celebrate, Section } from '../components/ui';
import { exerciseBpm, logSession, setExerciseBpm, type MetricName } from '../lib/store';
import { evaluate, type Evaluation } from '../lib/evaluate';
import { recordTake } from '../lib/takes';
import { micErrorText } from '../lib/mic';
import { useSettings } from '../lib/hooks';

const LVL = ['', 'Nybörjare', 'Mellannivå', 'Avancerad'];
export const toMetricNames = (ms: string[]) => ms.map((m) => (m === 'bend' ? 'bending' : m)) as MetricName[];
export function exerciseNotes(ex: Exercise) {
  try { return tabToEvents(parseTab(ex.tab), STANDARD, 60, 1) } catch { return [] }
}

/** Modul 4: Teknikträning med AI-analys. */
export function Technique() {
  const [params] = useSearchParams(); const start = EXERCISES.find((e) => e.id === params.get('ovning'));
  const [area, setArea] = useState(start?.area ?? 'alternate'); const [exId, setExId] = useState<string | null>(start?.id ?? null);
  const ex = EXERCISES.find((e) => e.id === exId);
  return (
    <div>
      <h1>Teknikträning</h1>
      <p className="lead">Tolv tekniker med exakta övningar. Välj en övning, lyssna på exemplet, spela med metronomen och låt appen analysera: precision, renhet, timing, dynamik och teknikutförande.</p>
      <div className="row" role="tablist">{AREAS.map((a) => <button key={a.id} role="tab" aria-selected={area === a.id} className={`btn small ${area === a.id ? 'on' : ''}`} onClick={() => { setArea(a.id); setExId(null) }}>{a.name}</button>)}</div>
      <p className="muted" style={{ marginTop: 8 }}>{AREAS.find((a) => a.id === area)?.desc}</p>
      {!ex && <div className="grid" style={{ marginTop: 12 }}>{EXERCISES.filter((e) => e.area === area).map((e) => <button key={e.id} className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setExId(e.id)}><span className="pill">{LVL[e.level]}</span><h3 style={{ marginTop: 6 }}>{e.name}</h3><p className="small">{e.what}</p><p className="small muted">{e.minutes} min · {e.startBpm}→{e.targetBpm} BPM</p></button>)}
        {!EXERCISES.some((e) => e.area === area) && <p className="muted">Övningar för det här området kommer i nästa etapp.</p>}</div>}
      {ex && <ExerciseView ex={ex} back={() => setExId(null)} />}
    </div>
  );
}

function ExerciseView({ ex, back }: { ex: Exercise; back: () => void }) {
  const st = useSettings();
  const [bpm, setBpmS] = useState(() => exerciseBpm(ex.id, ex.startBpm));
  const setBpm = (n: number) => { setBpmS(n); setExerciseBpm(ex.id, n) };
  const [prog, setProg] = useState({ bpm, cleanRuns: 0, done: false, fails: 0 });
  const [state, setState] = useState(''); const [res, setRes] = useState<Evaluation | null>(null); const [err, setErr] = useState('');
  const notes = useMemo(() => exerciseNotes(ex), [ex]);
  const mNames = toMetricNames(ex.metrics);
  const demo = () => {
    const step = 60 / bpm / ex.notesPerBeat;
    const ev = notes.map((n, i) => ({ time: i * step, fire: (at: number) => playNote({ midi: n.midi, time: at, dur: n.vibrato || n.bend ? step * 4 : step * 1.5, model: st.model, bend: n.bend ? { semis: n.bend, rise: 0.15 } : undefined, vibrato: n.vibrato ? { rate: 5.5, depthCents: 35 } : undefined }) }));
    new Sequencer(ev, notes.length * step).play();
  };
  const analyzeNow = async () => {
    setErr(''); setRes(null);
    try {
      const bars = Math.max(2, Math.ceil((notes.length / ex.notesPerBeat) / 4) * 2);
      const { analysis, gridStart } = await recordTake(bpm, Math.min(8, bars), setState);
      const r = evaluate(analysis, { bpm, gridStart, notesPerBeat: ex.notesPerBeat, expected: notes.map((n) => n.midi), bendTarget: ex.bendTarget, techniques: ex.metrics.includes('technique') ? [...new Set(notes.flatMap((n) => n.techniques))].filter((t) => ['hammer', 'pull', 'slide'].includes(t)) : undefined, metrics: [...mNames, 'clean'] });
      setRes(r);
      const vals = Object.values(r.metrics); const clean = vals.length > 0 && vals.every((v) => v! >= 80) && r.notes.length > 0;
      const next = nextProgression({ startBpm: ex.startBpm, targetBpm: ex.targetBpm, step: 4, cleanRunsNeeded: 3 }, { ...prog, bpm }, clean);
      setProg(next); if (next.bpm !== bpm) setBpm(next.bpm);
      const out = await logSession({ module: 'technique', exerciseId: ex.id, minutes: 1, bpm, metrics: r.metrics }); celebrate(out.xp, out.fresh);
    } catch (e) { setErr(micErrorText(e)); setState('') }
  };
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      <button className="btn small" onClick={back}>← Alla övningar</button>
      <h2 style={{ margin: 0 }}>{ex.name}</h2>
      <p>{ex.what}</p>
      <div className="tab" aria-label="Tabulatur">{ex.tab}</div>
      <p className="small muted">Tab: varje rad är en sträng (överst = tunnaste, höga e). Siffran = vilket band du trycker. h = hammer-on, p = pull-off, b = bend, r = släpp bendet, / \ = slide, ~ = vibrato.</p>
      <Section title="Gör så här">
        <ol className="steps">{ex.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <p><b>Klart när:</b> {ex.doneWhen}</p>
        <p className="small muted">Tid: {ex.minutes} minuter. Start {ex.startBpm} <BPM />, mål {ex.targetBpm} <BPM />. Automatisk progression: tre godkända analyser i rad (alla värden minst 80) höjer tempot 4 BPM; två underkända i rad sänker det.</p>
      </Section>
      <Metronome bpm={bpm} setBpm={setBpm} />
      <div className="row">
        <button className="btn" onClick={demo}>Lyssna på exemplet</button>
        <button className="btn primary" onClick={analyzeNow} disabled={!!state}>{state || 'Analysera mitt spel'}</button>
        <span className="small muted">Inräkning en takt, sedan spelar du medan metronomen klickar. Godkända i rad: {prog.cleanRuns}/3</span>
      </div>
      {err && <p className="fix">{err}</p>}
      {res && <div className="card stack"><h3>Resultat</h3><MetricBars m={res.metrics} /><FeedbackList items={res.feedback} /><p className="small muted">{res.notes.length} toner hittade. {res.details.timingStdMs !== undefined ? `Timing: snitt ${res.details.timingMeanMs} ms, spridning ${res.details.timingStdMs} ms.` : ''}</p></div>}
    </div>
  );
}
