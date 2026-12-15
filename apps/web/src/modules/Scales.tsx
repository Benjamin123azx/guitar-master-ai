import { useMemo, useRef, useState } from 'react';
import { CORE_SCALE_IDS, GENRES, KEYS, SCALES, SCALE_FAMILIES, applySequence, findNotes, getScale, positionSequence, scalePositions, INTERVAL_LABELS, pc, type SequenceKind } from '@gma/core';
import { Fretboard } from '../components/Fretboard';
import { useSettings, useTuning } from '../lib/hooks';
import { playNote } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { SaveSession } from '../components/SaveSession';
import { BPM, Section } from '../components/ui';

const SEQ: Record<SequenceKind, string> = { up: 'Uppåt', down: 'Nedåt', updown: 'Upp och ner', threes: 'Sekvens i tretal (1-2-3, 2-3-4 ...)', fours: 'Sekvens i fyrtal', thirds: 'Tersar (1-3, 2-4 ...)' };

/** Modul 3: Skalbibliotek med alla positioner över hela halsen och uppspelning. */
export function Scales() {
  const st = useSettings(); const tuning = useTuning();
  const [id, setId] = useState('moll-pentatonisk'); const [root, setRoot] = useState(9); const [pos, setPos] = useState(0);
  const [bpm, setBpm] = useState(80); const [kind, setKind] = useState<SequenceKind>('updown'); const [loop, setLoop] = useState(false); const [perBeat, setPerBeat] = useState(2);
  const [playing, setPlaying] = useState(-1); const seq = useRef<Sequencer | null>(null); const [onlyCore, setOnlyCore] = useState(true);
  const sc = getScale(id);
  const positions = useMemo(() => scalePositions(root, sc.intervals, tuning.notes), [root, sc, tuning.notes]);
  const p = pos > 0 ? positions[pos - 1] : null;
  const all = useMemo(() => findNotes(sc.intervals.map((i) => root + i), tuning.notes), [sc, root, tuning.notes]);
  const label = (m: number) => INTERVAL_LABELS[pc(m - root)];
  const notes = p ? p.notes : all;
  const shown = notes.map((n, i) => ({ string: n.string, fret: n.fret, label: label(n.midi), color: pc(n.midi) === pc(root) ? 'var(--acc)' : sc.intervals.includes(6) && pc(n.midi - root) === 6 ? 'var(--blue)' : 'var(--wood)', strong: i === playing }));
  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(-1) };
  const play = () => {
    stop(); const base = p ? positionSequence(p) : positionSequence(positions[0]);
    const order = applySequence(base.map((_, i) => i), kind); const step = 60 / bpm / perBeat;
    const ev = order.map((k, i) => ({ time: i * step, fire: (at: number) => { playNote({ midi: base[k].midi, time: at, dur: step * 1.6, model: st.model, vel: i % perBeat ? 0.6 : 0.8 }); const idx = notes.findIndex((n) => n.string === base[k].string && n.fret === base[k].fret); setTimeout(() => setPlaying(idx), Math.max(0, (at - performance.now() / 1000) * 1000)) } }));
    seq.current = new Sequencer(ev, order.length * step, { loop, onEnd: () => setPlaying(-1) }); seq.current.play();
  };
  const list = SCALES.filter((s) => !onlyCore || CORE_SCALE_IDS.includes(s.id));
  return (
    <div>
      <h1>Skalbibliotek</h1>
      <p className="lead">En skala är en uppsättning toner som låter bra ihop. Röd prick = grundtonen (skalans "hem"). Siffrorna visar vilket steg i skalan tonen är. Välj "Alla" för hela halsen eller en position (ett område på 4–5 band där du spelar utan att flytta handen).</p>
      <div className="row">
        <select value={id} onChange={(e) => { setId(e.target.value); setPos(0) }} aria-label="Skala">{Object.entries(SCALE_FAMILIES).map(([f, n]) => <optgroup key={f} label={n}>{list.filter((s) => s.family === f).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.en})</option>)}</optgroup>)}</select>
        <label className="row small"><input type="checkbox" checked={!onlyCore} onChange={(e) => setOnlyCore(!e.target.checked)} /> Visa alla 27 skalor</label>
      </div>
      <div className="row" style={{ marginTop: 10 }}>{KEYS.map((k, i) => <button key={k} className={`btn small ${root === i ? 'on' : ''}`} onClick={() => setRoot(i)}>{k}</button>)}</div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className={`btn small ${pos === 0 ? 'on' : ''}`} onClick={() => setPos(0)}>Alla toner</button>
        {positions.map((x, i) => <button key={i} className={`btn small ${pos === i + 1 ? 'on' : ''}`} onClick={() => setPos(i + 1)}>Position {i + 1} (band {x.span[0]}–{x.span[1]})</button>)}
      </div>
      <div style={{ marginTop: 12 }}><Fretboard tuning={tuning.notes} marks={shown} lefty={st.lefty} flats={st.flats} highlightFrom={p?.span[0]} highlightTo={p?.span[1]} /></div>
      <div className="card stack" style={{ marginTop: 12 }}>
        <h3>Uppspelning</h3>
        <div className="row">
          <label className="row small">Tempo <input type="range" min={40} max={200} value={bpm} onChange={(e) => setBpm(+e.target.value)} /> {bpm} <BPM /></label>
          <select value={perBeat} onChange={(e) => setPerBeat(+e.target.value)} aria-label="Toner per slag"><option value={1}>1 ton per slag</option><option value={2}>2 toner per slag</option><option value={3}>3 toner per slag</option><option value={4}>4 toner per slag</option></select>
          <select value={kind} onChange={(e) => setKind(e.target.value as SequenceKind)} aria-label="Mönster">{(Object.keys(SEQ) as SequenceKind[]).map((k) => <option key={k} value={k}>{SEQ[k]}</option>)}</select>
          <label className="row small"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> Loopa</label>
          {seq.current ? <button className="btn on" onClick={stop}>Stoppa</button> : <button className="btn primary" onClick={play}>Spela {p ? `position ${pos}` : 'position 1'}</button>}
        </div>
      </div>
      <Section title={`${KEYS[root]} ${sc.name.toLowerCase()}`}>
        <p>{sc.desc}</p><p className="small"><b>Tips:</b> {sc.tip}</p><p className="small"><b>Ackord:</b> {sc.chords}</p>
        <p className="small"><b>Genrer:</b> {sc.genres.map((g) => GENRES[g]).join(', ')}</p>
        <ol className="steps"><li>Välj position 1 och tryck Spela. Lyssna en gång.</li><li>Spela med på {bpm} BPM, en ton per klick, 2 minuter.</li><li>När det går utan fel: två toner per klick. Sedan nästa position.</li><li>Sist: koppla ihop två positioner genom att glida mellan dem.</li></ol>
        <SaveSession module="scales" bpm={bpm} />
      </Section>
    </div>
  );
}
