import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AREAS, CHORD_SHAPES, EXERCISES, STANDARD, isGuided, nextProgression, parseTab, tabToEvents, type Exercise } from '@gma/core';
import { ChordDiagram } from '../components/ChordDiagram';
import { playChord } from '../audio/engine';
import { playNote } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { Metronome } from '../components/Metronome';
import { FeedbackList, MetricBars } from '../components/Feedback';
import { BPM, celebrate, Section } from '../components/ui';
import { doneMap, exerciseBpm, logSession, setDone, setExerciseBpm, type MetricName } from '../lib/store';
import { evaluate, type Evaluation } from '../lib/evaluate';
import { recordTake } from '../lib/takes';
import { micErrorText } from '../lib/mic';
import { useSessions, useSettings } from '../lib/hooks';

const LVL = ['', 'Nybörjare', 'Mellannivå', 'Avancerad'];
export const toMetricNames = (ms: string[]) => ms.map((m) => (m === 'bend' ? 'bending' : m)) as MetricName[];
export function exerciseNotes(ex: Exercise) {
  try { return tabToEvents(parseTab(ex.tab), STANDARD, 60, 1) } catch { return [] }
}

/** Modul 4: Teknikträning med AI-analys. */
export function Technique() {
  const [params] = useSearchParams(); const start = EXERCISES.find((e) => e.id === params.get('ovning'));
  const [area, setArea] = useState(start?.area ?? 'alternate'); const [exId, setExId] = useState<string | null>(start?.id ?? null);
  useEffect(() => { if (start) { setArea(start.area); setExId(start.id) } }, [start]);
  useSessions(); const done = doneMap();
  const ex = EXERCISES.find((e) => e.id === exId); const a = AREAS.find((x) => x.id === area);
  const tabs = (g: 'teknik' | 'program') => <div className="row" role="tablist" aria-label={g === 'teknik' ? 'Tekniker' : 'Träningsprogrammet'}>{AREAS.filter((x) => x.group === g).map((x) => <button key={x.id} role="tab" aria-selected={area === x.id} className={`btn small ${area === x.id ? 'on' : ''}`} onClick={() => { setArea(x.id); setExId(null) }}>{x.name} <span className="muted small">{EXERCISES.filter((e) => e.area === x.id).length}</span></button>)}</div>;
  return (
    <div>
      <h1>Teknikträning</h1>
      <p className="lead">{EXERCISES.length} exakta övningar. Varje övning säger vad du spelar, hur länge, i vilket tempo och när du är klar. Övningar med enstämmig tab analyseras med mikrofonen; ackord-, rytm- och gehörsövningar följer du steg för steg och bockar av.</p>
      <h3 style={{ marginBottom: 6 }}>Tekniker</h3>{tabs('teknik')}
      <h3 style={{ margin: '14px 0 6px' }}>Träningsprogrammet (från mellannivå till expert)</h3>{tabs('program')}
      <p className="muted" style={{ marginTop: 8 }}>{a?.desc}{a?.levels ? ` (${a.levels})` : ''}</p>
      {!ex && <div className="grid" style={{ marginTop: 12 }}>{EXERCISES.filter((e) => e.area === area).map((e) => <button key={e.id} className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setExId(e.id)}><span className="pill">{LVL[e.level]}</span> {isGuided(e) ? <span className="pill">Steg för steg</span> : <span className="pill">Analyseras</span>} {done[e.id] && <span className="pill good">✓ Klar</span>}<h3 style={{ marginTop: 6 }}>{e.name}</h3><p className="small">{e.what}</p><p className="small muted">{e.minutes} min{e.startBpm ? ` · ${e.startBpm === e.targetBpm ? e.startBpm : `${e.startBpm}→${e.targetBpm}`} BPM` : ''}{e.chords?.length ? ` · ${e.chords.length} ackord` : ''}</p></button>)}</div>}
      {ex && <ExerciseView key={ex.id} ex={ex} back={() => setExId(null)} />}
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
  const guided = isGuided(ex); const [isDone, setIsDone] = useState(!!doneMap()[ex.id]);
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      <button className="btn small" onClick={back}>← Alla övningar</button>
      <h2 style={{ margin: 0 }}>{ex.name}</h2>
      <p>{ex.what}</p>
      {!!ex.chords?.length && <div className="chords" aria-label="Ackordgrepp">{ex.chords.map((c) => CHORD_SHAPES[c] && <ChordDiagram key={c} name={c} v={CHORD_SHAPES[c]} lefty={st.lefty} onClick={() => playChord(CHORD_SHAPES[c].frets.map((f, i) => (f < 0 ? -1 : STANDARD[i] + f)).filter((m) => m > 0), 'down', st.model)} />)}</div>}
      {!!ex.chords?.length && <p className="small muted">Greppdiagram: strängarna står lodrätt (tjockaste till vänster), siffrorna är vilket finger (1 pekfinger, 2 långfinger, 3 ringfinger, 4 lillfinger). × = spela inte strängen. Klicka på ett diagram för att höra ackordet.</p>}
      {ex.tab && <><div className="tab" aria-label="Tabulatur">{ex.tab}</div>
      <p className="small muted">Tab: varje rad är en sträng (överst = tunnaste, höga e). Siffran = vilket band du trycker. h = hammer-on, p = pull-off, b = bend, r = släpp bendet, / och \ = slide, ~ = vibrato, t = tappa med högerhanden. Siffror rakt ovanför varandra spelas samtidigt.</p></>}
      {ex.tool && <p><Link className="btn" to={ex.tool}>Öppna {ex.tool === '/gehor' ? 'Gehörsträningen' : ex.tool === '/solo' ? 'Solotränaren (transkribering)' : 'Backing tracks'} →</Link></p>}
      <Section title="Gör så här">
        <ol className="steps">{ex.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <p><b>Klart när:</b> {ex.doneWhen}</p>
        {guided ? <p className="small muted">Tid: {ex.minutes} minuter.{ex.startBpm ? <> Tempo {ex.startBpm} <BPM />{ex.targetBpm > ex.startBpm ? <>, mål {ex.targetBpm} <BPM /></> : null}.</> : null}{ex.source ? ` Källa till metoden: ${ex.source}.` : ''}</p>
          : <p className="small muted">Tid: {ex.minutes} minuter. Start {ex.startBpm} <BPM />, mål {ex.targetBpm} <BPM />. Automatisk progression: tre godkända analyser i rad (alla värden minst 80) höjer tempot 4 BPM; två underkända i rad sänker det.</p>}
      </Section>
      {(!guided || ex.startBpm > 0) && <Metronome bpm={bpm || 60} setBpm={setBpm} />}
      {guided && <GuidedControls ex={ex} done={isDone} setDoneS={(v) => { setIsDone(v); setDone(ex.id, v) }} />}
      {!guided && <>
      <div className="row">
        <button className="btn" onClick={demo}>Lyssna på exemplet</button>
        <button className="btn primary" onClick={analyzeNow} disabled={!!state}>{state || 'Analysera mitt spel'}</button>
        <span className="small muted">Inräkning en takt, sedan spelar du medan metronomen klickar. Godkända i rad: {prog.cleanRuns}/3</span>
      </div>
      {err && <p className="fix">{err}</p>}
      {res && <div className="card stack"><h3>Resultat</h3><MetricBars m={res.metrics} /><FeedbackList items={res.feedback} /><p className="small muted">{res.notes.length} toner hittade. {res.details.timingStdMs !== undefined ? `Timing: snitt ${res.details.timingMeanMs} ms, spridning ${res.details.timingStdMs} ms.` : ''}</p></div>}
      </>}
    </div>
  );
}

/** Tidtagare och avbockning för övningar utan automatisk analys. */
function GuidedControls({ ex, done, setDoneS }: { ex: Exercise; done: boolean; setDoneS: (v: boolean) => void }) {
  const total = ex.timer ?? ex.minutes * 60; const [left, setLeft] = useState<number | null>(null); const [count, setCount] = useState('');
  useEffect(() => { if (left === null || left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) }, [left]);
  const log = async () => { const out = await logSession({ module: 'technique', exerciseId: ex.id, minutes: ex.minutes, score: count ? Math.min(100, Number(count)) : undefined }); celebrate(out.xp, out.fresh) };
  const mm = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  return (
    <div className="card stack">
      <div className="row">
        <button className="btn primary" onClick={() => setLeft(left && left > 0 ? null : total)}>{left && left > 0 ? `Stoppa (${mm(left)} kvar)` : `Starta ${ex.timer ? `${ex.timer} sekunder` : `${ex.minutes} minuter`}`}</button>
        {left === 0 && <span className="good" role="status">Tiden är slut!</span>}
        {ex.timer && <label className="row">Antal rena byten: <input type="number" min={0} max={200} value={count} onChange={(e) => setCount(e.target.value)} style={{ width: 80 }} /></label>}
        <button className="btn" onClick={log}>Logga passet ({ex.minutes} min)</button>
      </div>
      <label className="check"><input type="checkbox" checked={done} onChange={(e) => setDoneS(e.target.checked)} /> Jag klarar det som står under "Klart när"</label>
    </div>
  );
}
