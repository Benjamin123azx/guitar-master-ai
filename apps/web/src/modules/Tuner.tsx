import { useEffect, useRef, useState } from 'react';
import { cents, detectPitch, midiToFreq, newTracker, noteName, noteNameOct, track, STRING_LABELS, validateTuning, freqToMidi } from '@gma/core';
import { openMic, releaseMic, micErrorText, type Mic } from '../lib/mic';
import { useAllTunings, useRaf, useSettings, useTuning } from '../lib/hooks';
import { setSettings } from '../lib/store';
import { playNote, now } from '../audio/engine';
import { CENT, Section, Term } from '../components/ui';

/** Modul 1: Gitarrstämmare. */
export function Tuner() {
  const st = useSettings(); const tuning = useTuning(); const all = useAllTunings();
  const [mic, setMic] = useState<Mic | null>(null); const [err, setErr] = useState('');
  const [lock, setLock] = useState(-1); const [read, setRead] = useState<{ f: number; idx: number; hold: boolean; rough?: boolean } | null>(null);
  const [done, setDone] = useState<boolean[]>([]); const tr = useRef(newTracker()); const buf = useRef(new Float32Array(4096));
  const targets = tuning.notes.map((m) => midiToFreq(m, st.a4));
  useEffect(() => () => { if (mic) releaseMic() }, [mic]);
  useEffect(() => { setDone([]); tr.current = newTracker() }, [tuning.id]);
  useRaf(() => {
    if (!mic) return; mic.analyser.getFloatTimeDomainData(buf.current);
    const r = detectPitch(buf.current, mic.sr, 60, 1000);
    const out = track(tr.current, r, performance.now() / 1000, targets, lock);
    setRead(out);
    if (out && !out.hold && !out.rough && Math.abs(cents(out.f, targets[out.idx])) < 3) setDone((d) => { const n = [...d]; n[out.idx] = true; return n });
  }, !!mic);
  const start = async () => { setErr(''); try { setMic(await openMic()) } catch (e) { setErr(micErrorText(e)) } };
  const stop = () => { releaseMic(); setMic(null); setRead(null) };
  const c = read ? cents(read.f, targets[read.idx]) : 0;
  const pos = 50 + Math.max(-50, Math.min(50, c)); const ok = read && Math.abs(c) < 3;
  const detected = read ? Math.round(freqToMidi(read.f, st.a4)) : null;
  return (
    <div>
      <h1>Stämmare</h1>
      <p className="lead">Spela en sträng i taget och låt den klinga. Stämmaren väntar ut det skarpa anslaget och visar sedan ett stabilt värde. Nålen i mitten och grön färg betyder rätt.</p>
      <div className="row">
        <select value={tuning.id} onChange={(e) => setSettings({ tuningId: e.target.value })} aria-label="Stämning">{all.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <label className="row small">A4 = <input type="number" min={415} max={466} value={st.a4} onChange={(e) => setSettings({ a4: +e.target.value || 440 })} style={{ width: 80 }} /> Hz <Term t="tonen A ovanför mitt-C. 440 är standard; vissa band stämmer till 432 eller 442">?</Term></label>
        {mic ? <button className="btn on" onClick={stop}>Stäng av mikrofonen</button> : <button className="btn primary" onClick={start}>Starta mikrofonen</button>}
      </div>
      <p className="small muted">{tuning.desc}</p>
      {err && <p className="fix">{err}</p>}
      <div className="card stack" style={{ marginTop: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><div className="big" style={{ color: ok ? 'var(--green)' : 'var(--ink)' }}>{detected !== null ? noteName(detected, st.flats) : '–'}</div><div className="small muted">{detected !== null ? noteNameOct(detected, st.flats) : 'Spela en sträng'}</div></div>
          <div style={{ textAlign: 'right' }}>
            <div className="cond" style={{ fontSize: '1.8rem' }}>{read ? `${read.f.toFixed(2)} Hz` : '– Hz'}</div>
            <div className="small">{read ? <>{c > 0 ? '+' : ''}{c.toFixed(1)} <CENT /> {Math.abs(c) < 3 ? '· rätt' : c > 0 ? '· för högt, skruva ner' : '· för lågt, skruva upp'}</> : <>Spela en sträng</>}</div>
            <div className="small muted">{read ? `Sträng ${STRING_LABELS[read.idx] ?? read.idx + 1}, mål ${targets[read.idx].toFixed(2)} Hz${read.hold ? ' (håller senaste värdet)' : read.rough ? ' (anslag, vänta...)' : ''}` : ''}</div>
          </div>
        </div>
        <div className="meter" aria-label="Stämningsmätare"><div className="zone" /><div className={`needle ${ok ? 'ok' : ''}`} style={{ left: `${pos}%` }} /><div className="ticks"><span>−50</span><span>−25</span><span>0</span><span>+25</span><span>+50</span></div></div>
        <div>
          <p className="small muted">Strängarna: tryck för att höra rätt ton. "Lås" gör att stämmaren bara lyssnar efter den strängen.</p>
          <div className="strings">
            {tuning.notes.map((m, i) => <div key={i} className="stack" style={{ textAlign: 'center' }}>
              <button className={`btn ${read?.idx === i ? 'on' : ''} ${done[i] ? 'hit' : ''}`} onClick={() => playNote({ midi: m, time: now() + 0.02, model: 'acoustic', dur: 2.5 })}>{done[i] ? '✓ ' : ''}{noteName(m, st.flats)}<span className="small muted">{i + 1 === 1 ? '' : ''}</span></button>
              <button className={`btn small ${lock === i ? 'on' : ''}`} onClick={() => setLock(lock === i ? -1 : i)}>{lock === i ? 'Låst' : 'Lås'}</button>
            </div>)}
          </div>
        </div>
      </div>
      <CustomTuning />
      <Section title="Så funkar det">
        <ol className="steps">
          <li>Mikrofonen fångar ljudet. Tonhöjden räknas fram med två metoder: YIN (letar efter hur ofta vågformen upprepar sig) och en frekvensanalys (FFT, delar upp ljudet i frekvenser). Värdet godtas bara när båda är överens.</li>
          <li>Strängen väljs automatiskt: den sträng vars rätta ton ligger närmast det du spelar.</li>
          <li>Noggrannhet: i test med syntetiska strängar under 1 cent. En bra stämapparat för scen ligger på ±1 cent.</li>
          <li>Använd inte hörlurar med brusreducering eller Bluetooth-mikrofon, de förvränger ljudet.</li>
        </ol>
      </Section>
    </div>
  );
}

function CustomTuning() {
  const st = useSettings(); const [name, setName] = useState(''); const [notes, setNotes] = useState('E2 A2 D3 G3 B3 E4'); const [err, setErr] = useState('');
  const parse = (s: string) => s.trim().split(/\s+/).map((x) => { const m = /^([A-Ga-g][#b]?)(-?\d)$/.exec(x); if (!m) throw new Error(`Förstår inte "${x}". Skriv t.ex. D2 eller F#3.`); const p = 'C C# D D# E F F# G G# A A# B'.split(' '); const fl: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' }; const n = m[1][0].toUpperCase() + (m[1][1] ?? ''); return p.indexOf(fl[n] ?? n) + 12 * (+m[2] + 1) });
  const add = () => { try { const n = parse(notes); const e = validateTuning(n); if (e) throw new Error(e); if (!name.trim()) throw new Error('Ge stämningen ett namn.'); const id = 'egen-' + Date.now(); setSettings({ customTunings: [...st.customTunings, { id, name: name.trim(), notes: n }], tuningId: id }); setErr(''); setName('') } catch (e) { setErr((e as Error).message) } };
  return (
    <Section title="Egen stämning" lead="Skriv tonerna från tjockaste till tunnaste sträng, med oktavsiffra. Standard är E2 A2 D3 G3 B3 E4.">
      <div className="row"><input type="text" placeholder="Namn, t.ex. Open C" value={name} onChange={(e) => setName(e.target.value)} /><input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ minWidth: 220 }} /><button className="btn" onClick={add}>Spara stämning</button></div>
      {err && <p className="fix">{err}</p>}
      {st.customTunings.length > 0 && <div className="row">{st.customTunings.map((t) => <span key={t.id} className="pill">{t.name} <button className="btn small" onClick={() => setSettings({ customTunings: st.customTunings.filter((x) => x.id !== t.id), tuningId: st.tuningId === t.id ? 'standard' : st.tuningId })} aria-label={`Ta bort ${t.name}`}>×</button></span>)}</div>}
    </Section>
  );
}
