import { useRef, useState } from 'react';
import { GENRE_NAMES, KEYS, buildBacking, getScale, progressions, suggestScales, type Genre } from '@gma/core';
import { bassNote, drum, playNote } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { BPM, Section } from '../components/ui';
import { SaveSession } from '../components/SaveSession';
import { Link } from 'react-router-dom';

/** Modul 10: Backing track-generator. */
export function Backing() {
  const [genre, setGenre] = useState<Genre>('blues'); const [key, setKey] = useState(9); const [bpm, setBpm] = useState(80); const [pi, setPi] = useState(0);
  const [chord, setChord] = useState(''); const seq = useRef<Sequencer | null>(null); const [playing, setPlaying] = useState(false);
  const progs = progressions(genre); const prog = progs[pi] ?? progs[0];
  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(false); setChord('') };
  const play = () => {
    stop(); const tr = buildBacking(genre, key, bpm, pi, 1); const model = genre === 'jazz' ? 'lespaul' : genre === 'rock' ? 'lespaul' : genre === 'funk' ? 'strat' : 'strat';
    const ev = tr.events.map((e) => ({ time: e.time, fire: (at: number) => {
      if (e.kind === 'chord') e.midi!.forEach((m, i) => playNote({ midi: m, time: at + i * 0.008, dur: e.dur, vel: e.vel * 0.8, model, art: genre === 'rock' && e.dur < 0.3 ? 'palmMute' : 'normal' }));
      else if (e.kind === 'bass') bassNote(e.midi![0], at, e.dur, e.vel);
      else drum(e.kind, at, e.vel);
    } }));
    for (const c of tr.chords) ev.push({ time: c.time, fire: (at: number) => { setTimeout(() => setChord(c.name), Math.max(0, (at - performance.now() / 1000) * 1000)) } });
    seq.current = new Sequencer(ev, tr.duration, { loop: true }); seq.current.play(); setPlaying(true);
  };
  const scales = suggestScales(genre, prog.minor);
  return (
    <div>
      <h1>Backing tracks</h1>
      <p className="lead">Ett komp med trummor, bas och gitarr att öva till. Välj genre, tonart (vilken ton låten "vilar" på) och tempo. Kompet loopar tills du stoppar.</p>
      <div className="row">{(Object.keys(GENRE_NAMES) as Genre[]).map((g) => <button key={g} className={`btn ${genre === g ? 'on' : ''}`} onClick={() => { setGenre(g); setPi(0) }}>{GENRE_NAMES[g]}</button>)}</div>
      <div className="row" style={{ marginTop: 10 }}>
        <select value={pi} onChange={(e) => setPi(+e.target.value)} aria-label="Ackordföljd">{progs.map((p, i) => <option key={i} value={i}>{p.name}</option>)}</select>
        <select value={key} onChange={(e) => setKey(+e.target.value)} aria-label="Tonart">{KEYS.map((k, i) => <option key={k} value={i}>{k}{prog.minor ? '-moll' : '-dur'}</option>)}</select>
        <label className="row small">Tempo <input type="range" min={50} max={180} value={bpm} onChange={(e) => setBpm(+e.target.value)} /> {bpm} <BPM /></label>
        {playing ? <button className="btn on" onClick={stop}>Stoppa</button> : <button className="btn primary" onClick={play}>Spela</button>}
      </div>
      <div className="card" style={{ marginTop: 14 }}><span className="small muted">Ackord nu</span><div className="big">{chord || '–'}</div><p className="small muted">Följd: {buildBacking(genre, key, bpm, pi, 1).chords.map((c) => c.name).join(' → ')}</p></div>
      <Section title="Vad ska jag spela över det här?">
        <ul className="steps">{scales.map((id) => <li key={id}><Link to="/skalor">{KEYS[key]} {getScale(id).name.toLowerCase()}</Link>: {getScale(id).desc.split('.')[0]}.</li>)}</ul>
        <p className="small">Övning: spela bara grundtonen ({KEYS[key]}) på första slaget i varje takt i 2 minuter. Lägg sedan till en ton till ur skalan. Starta AI-coachen samtidigt för att få koll på timingen.</p>
        <SaveSession module="backing" bpm={bpm} />
      </Section>
    </div>
  );
}
