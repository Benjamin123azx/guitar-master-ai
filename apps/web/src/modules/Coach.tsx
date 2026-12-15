import { useEffect, useRef, useState } from 'react';
import { cents, detectPitch, freqToMidi, midiToFreq, noteNameOct, type Feedback } from '@gma/core';
import { openMic, record, releaseMic, micErrorText, roundTrip } from '../lib/mic';
import { analyze } from '../lib/analyze';
import { evaluate } from '../lib/evaluate';
import { useMetronome } from '../components/Metronome';
import { FeedbackList, MetricBars } from '../components/Feedback';
import { BPM, celebrate, Section } from '../components/ui';
import { api, hasAccount } from '../lib/api';
import { logSession, type MetricName } from '../lib/store';

type Focus = 'all' | 'timing' | 'vibrato' | 'bending' | 'muting';
const FOCUS: Record<Focus, { name: string; how: string; metrics: MetricName[] }> = {
  all: { name: 'Allt', how: 'Spela vad du vill. Coachen lyssnar på timing, renhet, vibrato, bends och dämpning.', metrics: ['timing', 'clean', 'vibrato', 'bending', 'muting', 'dynamics'] },
  timing: { name: 'Timing', how: 'Starta metronomen och spela en ton på varje klick (eller två per klick om du väljer det).', metrics: ['timing', 'clean'] },
  vibrato: { name: 'Vibrato', how: 'Håll långa toner med vibrato, minst en sekund var.', metrics: ['vibrato', 'clean'] },
  bending: { name: 'Bends', how: 'Gör hela tonsteg-bends. Coachen jämför med målet två halvtoner upp.', metrics: ['bending', 'vibrato'] },
  muting: { name: 'Dämpning', how: 'Spela korta toner med pauser. I pauserna ska det vara tyst.', metrics: ['muting', 'clean'] },
};

/** Modul 5: AI Coach med feedback medan du spelar. */
export function Coach() {
  const [on, setOn] = useState(false); const [focus, setFocus] = useState<Focus>('all'); const [bpm, setBpm] = useState(80); const [perBeat, setPerBeat] = useState(1);
  const [fb, setFb] = useState<Feedback[]>([]); const [metrics, setMetrics] = useState<Partial<Record<MetricName, number>>>({});
  const [live, setLive] = useState<{ note: string; c: number } | null>(null); const [err, setErr] = useState(''); const [ai, setAi] = useState('');
  const met = useMetronome(bpm, 4, 1); const stopRef = useRef<() => void>(() => {}); const started = useRef(0);
  const focusRef = useRef(focus); focusRef.current = focus;
  // intervallet nedan lever länge, så aktuella värden läses via ref
  const live2 = useRef({ met, bpm, perBeat }); live2.current = { met, bpm, perBeat };
  useEffect(() => () => stopRef.current(), []);
  const start = async () => {
    setErr(''); setFb([]); setMetrics({}); setAi('');
    try {
      const mic = await openMic(); const rec = await record(mic); started.current = Date.now();
      let busy = false;
      const timer = window.setInterval(async () => {
        const all = rec.samples(); const n = Math.min(all.length, rec.sr * 4);
        // live ton
        const tail = all.subarray(all.length - 4096); if (tail.length === 4096) { const r = detectPitch(tail, rec.sr); if (r.f && (r.clarity ?? 0) > 0.85) { const m = Math.round(freqToMidi(r.f)); setLive({ note: noteNameOct(m), c: cents(r.f, midiToFreq(m)) }) } else setLive(null) }
        if (busy || n < rec.sr * 1.5) return; busy = true;
        const a = await analyze(all.slice(all.length - n), rec.sr, rec.t0 + (all.length - n) / rec.sr);
        const f = FOCUS[focusRef.current];
        const L = live2.current; const r = evaluate(a, { bpm: L.met.playing ? L.bpm : undefined, gridStart: L.met.playing ? L.met.startTime() + roundTrip(mic) : undefined, notesPerBeat: L.perBeat, bendTarget: f.metrics.includes('bending') ? 2 : undefined, metrics: f.metrics });
        if (a.notes.length) { setFb(r.feedback); setMetrics(r.metrics) }
        busy = false;
      }, 1500);
      stopRef.current = () => { window.clearInterval(timer); rec.stop(); releaseMic(); stopRef.current = () => {} };
      setOn(true);
    } catch (e) { setErr(micErrorText(e)) }
  };
  const stop = async () => {
    stopRef.current(); setOn(false); met.stop();
    const minutes = Math.round((Date.now() - started.current) / 60000);
    if (minutes >= 1) { const r = await logSession({ module: 'coach', minutes, bpm: met.playing ? bpm : undefined, metrics }); celebrate(r.xp, r.fresh) }
  };
  const askAi = async () => {
    setAi('Frågar ...');
    try { const r = await api<{ text: string }>('/coach/feedback', { body: { exercise: `AI-coach, fokus ${FOCUS[focus].name}`, measurements: metrics as Record<string, number>, ruleFeedback: fb.map((f) => f.text + (f.detail ? ' ' + f.detail : '')) } }); setAi(r.text) }
    catch (e) { setAi((e as Error).message) }
  };
  return (
    <div>
      <h1>AI-coach</h1>
      <p className="lead">Spela så lyssnar coachen och ger råd var 1,5 sekund, till exempel "Du spelar före beatet", "Vibratot är för snabbt" eller "Benden når inte rätt ton". Allt mäts från ditt ljud: tonhöjd, anslag, vibratots hastighet och bredd, bendens höjd och hur tyst det är mellan tonerna.</p>
      <div className="row" role="group" aria-label="Fokus">{(Object.keys(FOCUS) as Focus[]).map((k) => <button key={k} className={`btn small ${focus === k ? 'on' : ''}`} onClick={() => setFocus(k)}>{FOCUS[k].name}</button>)}</div>
      <p className="muted">{FOCUS[focus].how}</p>
      <div className="row">
        <label className="row small">Metronom <input type="range" min={40} max={200} value={bpm} onChange={(e) => setBpm(+e.target.value)} /> {bpm} <BPM /></label>
        <select value={perBeat} onChange={(e) => setPerBeat(+e.target.value)} aria-label="Toner per klick"><option value={1}>1 ton per klick</option><option value={2}>2 per klick</option><option value={4}>4 per klick</option></select>
        <button className={`btn ${met.playing ? 'on' : ''}`} onClick={() => (met.playing ? met.stop() : met.start())}>{met.playing ? 'Stoppa metronomen' : 'Starta metronomen'}</button>
        {on ? <button className="btn on" onClick={stop}>Sluta lyssna</button> : <button className="btn primary" onClick={start}>Börja lyssna</button>}
      </div>
      {!met.playing && on && focus === 'timing' && <p className="tip small">Starta metronomen, annars kan coachen inte bedöma timing.</p>}
      {err && <p className="fix">{err}</p>}
      <div className="grid" style={{ marginTop: 14 }}>
        <div className="card"><h3>Just nu</h3><div className="big">{live ? live.note : '–'}</div><p className="small muted">{live ? `${live.c > 0 ? '+' : ''}${live.c.toFixed(0)} cent från ren ton` : on ? 'Spela en ton' : 'Inte igång'}</p></div>
        <div className="card" style={{ gridColumn: 'span 2' }}><h3>Coachen säger</h3><FeedbackList items={fb} /></div>
      </div>
      {Object.keys(metrics).length > 0 && <div className="card" style={{ marginTop: 14 }}><MetricBars m={metrics} /></div>}
      <Section title="Fråga AI-läraren" lead="Valfritt: skickar bara siffrorna ovan (inget ljud) till en språkmodell som formulerar personliga råd. Kräver konto och att servern har en AI-nyckel.">
        <button className="btn" onClick={askAi} disabled={!hasAccount() || !fb.length}>Be om personliga råd</button>
        {!hasAccount() && <p className="small muted">Logga in under Inställningar för att använda det här.</p>}
        {ai && <div className="card"><p style={{ whiteSpace: 'pre-wrap' }}>{ai}</p></div>}
      </Section>
    </div>
  );
}
