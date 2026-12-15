import { useMemo, useState } from 'react';
import { KEYS, QUALITIES, SCALES, detectPitch, findNotes, freqToMidi, getScale, noteName, noteNameOct, pc, scalePositions, voicings, INTERVAL_LABELS } from '@gma/core';
import { Fretboard, type Mark } from '../components/Fretboard';
import { useRaf, useSettings, useTuning } from '../lib/hooks';
import { openMic, releaseMic, micErrorText, type Mic } from '../lib/mic';
import { playNote, now } from '../audio/engine';
import { Section } from '../components/ui';

type Mode = 'notes' | 'scale' | 'chord' | 'find';
/** Modul 8: Interaktiv gitarrhals med toner, skalor, ackord, positioner och live-läge. */
export function FretboardPage() {
  const st = useSettings(); const tuning = useTuning();
  const [mode, setMode] = useState<Mode>('scale'); const [root, setRoot] = useState(9); const [scale, setScale] = useState('moll-pentatonisk'); const [pos, setPos] = useState(0);
  const [q, setQ] = useState('m7'); const [vi, setVi] = useState(0); const [tilt, setTilt] = useState(0); const [findNote, setFindNote] = useState(0);
  const [mic, setMic] = useState<Mic | null>(null); const [heard, setHeard] = useState<number | null>(null); const [err, setErr] = useState('');
  const buf = useMemo(() => new Float32Array(4096), []);
  useRaf(() => { if (!mic) return; mic.analyser.getFloatTimeDomainData(buf); const r = detectPitch(buf, mic.sr); setHeard(r.f && (r.clarity ?? 0) > 0.85 && r.rms > 0.004 ? Math.round(freqToMidi(r.f, st.a4)) : null) }, !!mic);
  const sc = getScale(scale); const positions = useMemo(() => scalePositions(root, sc.intervals, tuning.notes), [root, sc, tuning.notes]);
  const vs = useMemo(() => voicings(root, QUALITIES.find((x) => x.sym === q)!, tuning.notes), [root, q, tuning.notes]);
  let marks: Mark[] = [];
  if (mode === 'scale') { const ns = pos ? positions[pos - 1]?.notes ?? [] : findNotes(sc.intervals.map((i) => root + i), tuning.notes); marks = ns.map((n) => ({ string: n.string, fret: n.fret, label: INTERVAL_LABELS[pc(n.midi - root)], color: pc(n.midi) === pc(root) ? 'var(--acc)' : 'var(--wood)' })) }
  if (mode === 'chord' && vs[vi]) marks = vs[vi].frets.map((f, s) => ({ string: s, fret: f, label: f >= 0 ? String(vs[vi].fingers[s] || 'o') : '' })).filter((m) => m.fret >= 0);
  if (mode === 'find') marks = findNotes([findNote], tuning.notes).map((n) => ({ string: n.string, fret: n.fret, label: noteName(n.midi, st.flats), color: 'var(--blue)' }));
  if (heard !== null) {
    // live: alla ställen där tonen finns; det som ligger närmast markerat läge/position visas starkast
    const spots = tuning.notes.map((o, s) => ({ string: s, fret: heard - o })).filter((x) => x.fret >= 0 && x.fret <= 22);
    const center = pos && positions[pos - 1] ? (positions[pos - 1].span[0] + positions[pos - 1].span[1]) / 2 : 5;
    const best = spots.reduce((a, b) => (Math.abs(b.fret - center) < Math.abs(a.fret - center) ? b : a), spots[0]);
    marks = [...marks, ...spots.map((x) => ({ ...x, ring: x !== best, strong: x === best, color: 'var(--green)', label: x === best ? noteName(heard, st.flats) : '' }))];
  }
  const startMic = async () => { setErr(''); try { setMic(await openMic()) } catch (e) { setErr(micErrorText(e)) } };
  return (
    <div>
      <h1>Gitarrhalsen</h1>
      <p className="lead">Se alla toner, skalor, ackord och positioner. Slå på mikrofonen så lyser tonen du spelar upp i grönt, på alla ställen den finns, och starkast där din hand troligen är.</p>
      <div className="row" role="tablist">{([['notes', 'Alla toner'], ['scale', 'Skalor och positioner'], ['chord', 'Ackord'], ['find', 'Hitta tonen']] as const).map(([k, n]) => <button key={k} className={`btn small ${mode === k ? 'on' : ''}`} onClick={() => setMode(k)}>{n}</button>)}</div>
      <div className="row" style={{ marginTop: 10 }}>
        {mode !== 'notes' && mode !== 'find' && <select value={root} onChange={(e) => setRoot(+e.target.value)} aria-label="Grundton">{KEYS.map((k, i) => <option key={k} value={i}>{k}</option>)}</select>}
        {mode === 'scale' && <><select value={scale} onChange={(e) => { setScale(e.target.value); setPos(0) }} aria-label="Skala">{SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select value={pos} onChange={(e) => setPos(+e.target.value)} aria-label="Position"><option value={0}>Hela halsen</option>{positions.map((p, i) => <option key={i} value={i + 1}>Position {i + 1} (band {p.span[0]}–{p.span[1]})</option>)}</select></>}
        {mode === 'chord' && <><select value={q} onChange={(e) => { setQ(e.target.value); setVi(0) }} aria-label="Ackordtyp">{QUALITIES.map((x) => <option key={x.sym} value={x.sym}>{KEYS[root]}{x.sym || ' dur'}</option>)}</select>
          <select value={vi} onChange={(e) => setVi(+e.target.value)} aria-label="Grepp">{vs.map((v, i) => <option key={i} value={i}>Grepp {i + 1} (band {v.position || 'öppet'})</option>)}</select></>}
        {mode === 'find' && <><select value={findNote} onChange={(e) => setFindNote(+e.target.value)} aria-label="Ton">{KEYS.map((k, i) => <option key={k} value={i}>{k}</option>)}</select><span className="small muted">Övning: hitta alla {KEYS[findNote]} på 30 sekunder, säg dem högt.</span></>}
        <label className="row small">3D-vinkel <input type="range" min={0} max={45} value={tilt} onChange={(e) => setTilt(+e.target.value)} /></label>
        {mic ? <button className="btn on" onClick={() => { releaseMic(); setMic(null); setHeard(null) }}>Stäng av mikrofonen</button> : <button className="btn" onClick={startMic}>Live: visa vad jag spelar</button>}
      </div>
      {err && <p className="fix">{err}</p>}
      <div style={{ marginTop: 12 }}><Fretboard tuning={tuning.notes} marks={marks} showAll={mode === 'notes'} lefty={st.lefty} tilt={tilt} flats={st.flats} onPick={(s, f) => playNote({ midi: tuning.notes[s] + f, time: now() + 0.02, model: st.model, dur: 1.2 })} /></div>
      {heard !== null && <p className="cond" style={{ fontSize: '1.4rem' }}>Du spelar {noteNameOct(heard, st.flats)}</p>}
      <Section title="Tips"><ul className="steps"><li>Tryck var som helst på halsen för att höra tonen.</li><li>Prickar på band 3, 5, 7, 9, 12 hjälper dig hitta rätt. Band 12 = samma ton som öppen sträng, en oktav upp.</li><li>3D-vinkeln lutar halsen så att du ser den ungefär som när du håller gitarren.</li></ul></Section>
    </div>
  );
}
