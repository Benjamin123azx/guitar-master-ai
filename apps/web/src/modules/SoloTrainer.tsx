import { useEffect, useMemo, useRef, useState } from 'react';
import { SPEEDS, compare, LEVEL_SV, type MidiSong, type RefNote } from '@gma/core';
import { addSong, addPerf, perfs, removeSong, songs as loadSongs } from '../lib/songs';
import { fromAudio, fromGuitarPro, fromMidi, fromTab, midiTracks, type Song } from '../lib/importers';
import { playNote, click } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { TabView } from '../components/TabView';
import { BPM, Bar, celebrate, Section } from '../components/ui';
import { recordTake } from '../lib/takes';
import { micErrorText } from '../lib/mic';
import { logSession } from '../lib/store';
import { useSettings } from '../lib/hooks';

/** Modul 6: Solotränare. Även grunden för John Mayer Master Mode (referenslåt + betyg). */
export function SoloTrainer({ mayer = false }: { mayer?: boolean }) {
  const [list, setList] = useState(loadSongs()); const [sel, setSel] = useState<string | null>(list[0]?.id ?? null);
  const refresh = () => setList(loadSongs());
  const song = list.find((s) => s.id === sel) ?? null;
  return (
    <div>
      {!mayer && <><h1>Solotränare</h1><p className="lead">Lär dig solon takt för takt. Importera en fil du har rätt att använda, välj takter att loopa, sänk farten till 25–90 % och höj den stegvis. Spela in dig själv och få betyg mot förlagan.</p></>}
      <Importer onAdd={(s) => { addSong(s); refresh(); setSel(s.id) }} />
      <Section title="Dina låtar">
        {!list.length && <p className="muted">Inga låtar än. Importera en fil ovan, eller klistra in en tab du skrivit själv.</p>}
        <div className="row">{list.map((s) => <span key={s.id} className="row" style={{ gap: 4 }}><button className={`btn small ${sel === s.id ? 'on' : ''}`} onClick={() => setSel(s.id)}>{s.title} <span className="muted small">({s.notes.length} toner)</span></button><button className="btn small" aria-label={`Ta bort ${s.title}`} onClick={() => { if (confirm(`Ta bort ${s.title}?`)) { removeSong(s.id); refresh() } }}>×</button></span>)}</div>
      </Section>
      {song && <Player key={song.id} song={song} mayer={mayer} />}
    </div>
  );
}

function Importer({ onAdd }: { onAdd: (s: Song) => void }) {
  const [kind, setKind] = useState<'tab' | 'midi' | 'gp' | 'audio'>('tab'); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(''); const [text, setText] = useState('e|-----------5-8-5-------|\nB|-----5-8-------8-5-----|\nG|-5-7---------------7~--|\nD|-----------------------|\nA|-----------------------|\nE|-----------------------|');
  const [bpm, setBpm] = useState(90); const [npb, setNpb] = useState(2);
  const [midi, setMidi] = useState<{ song: MidiSong; name: string } | null>(null); const [gp, setGp] = useState<{ buf: ArrayBuffer; name: string; tracks: string[] } | null>(null);
  const run = async (f: () => Promise<void> | void) => { setErr(''); setBusy(true); try { await f() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } };
  const file = (accept: string, cb: (buf: ArrayBuffer, name: string) => void) => <input type="file" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.arrayBuffer().then((b) => cb(b, f.name.replace(/\.[^.]+$/, ''))) }} />;
  return (
    <div className="card stack">
      <h3>Importera</h3>
      <div className="row">{([['tab', 'Text-tab'], ['midi', 'MIDI'], ['gp', 'Guitar Pro'], ['audio', 'Ljudfil (AI-transkribering)']] as const).map(([k, n]) => <button key={k} className={`btn small ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{n}</button>)}</div>
      <input type="text" placeholder="Namn på låten/övningen" value={title} onChange={(e) => setTitle(e.target.value)} style={{ maxWidth: 420 }} />
      {kind === 'tab' && <>
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="tab" aria-label="Tab-text" style={{ width: "100%" }} />
        <div className="row small"><label>Tempo <input type="number" value={bpm} onChange={(e) => setBpm(+e.target.value)} style={{ width: 70 }} /> <BPM /></label><label>Toner per slag <select value={npb} onChange={(e) => setNpb(+e.target.value)}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>
          <button className="btn primary" disabled={busy} onClick={() => run(() => onAdd(fromTab(title || 'Min tab', text, bpm, npb)))}>Importera tab</button></div>
      </>}
      {kind === 'midi' && <>
        {file('.mid,.midi', (b, n) => run(() => setMidi({ song: midiTracks(b), name: n })))}
        {midi && <div className="row small">Spår: {[...new Set(midi.song.notes.map((n) => n.track))].map((t) => <button key={t} className="btn small" onClick={() => run(() => onAdd(fromMidi(title || midi.name, midi.song, t)))}>{midi.song.trackNames[t] || `Spår ${t + 1}`} ({midi.song.notes.filter((n) => n.track === t).length} toner)</button>)}</div>}
      </>}
      {kind === 'gp' && <>
        <p className="small muted">Guitar Pro 3–7 (.gp3, .gp4, .gp5, .gpx, .gp) och MusicXML läses med alphaTab. Tempoändringar mitt i låten används inte än.</p>
        {file('.gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml', (b, n) => run(async () => { const r = await fromGuitarPro(title || n, b); setGp({ buf: b, name: n, tracks: r.tracks }) }))}
        {gp && <div className="row small">Välj gitarrspår: {gp.tracks.map((t, i) => <button key={i} className="btn small" onClick={() => run(async () => onAdd((await fromGuitarPro(title || gp.name, gp.buf, i)).song))}>{t}</button>)}</div>}
      </>}
      {kind === 'audio' && <>
        <p className="small muted">Fungerar för en ton i taget (solon, melodier), inspelat rent utan band bakom. Ackord och mixade låtar kan inte transkriberas tillförlitligt. Kontrollera alltid resultatet.</p>
        <label className="small">Ungefärligt tempo <input type="number" value={bpm} onChange={(e) => setBpm(+e.target.value)} style={{ width: 70 }} /> <BPM /></label>
        {file('audio/*', (b, n) => run(async () => onAdd(await fromAudio(title || n, b, bpm))))}
      </>}
      {busy && <p className="muted">Läser in ...</p>}
      {err && <p className="fix">{err}</p>}
    </div>
  );
}

function Player({ song, mayer }: { song: Song; mayer: boolean }) {
  const st = useSettings(); const maxBar = Math.max(0, ...song.notes.map((n) => n.bar));
  const [speed, setSpeed] = useState(mayer ? 0.5 : 0.75); const [from, setFrom] = useState(0); const [to, setTo] = useState(Math.min(maxBar, 1));
  const [auto, setAuto] = useState(false); const [withSound, setWithSound] = useState(true); const [cur, setCur] = useState(-1); const [loops, setLoops] = useState(0);
  const [state, setState] = useState(''); const [err, setErr] = useState(''); const [score, setScore] = useState<ReturnType<typeof compare> | null>(null);
  const seq = useRef<Sequencer | null>(null);
  const barDur = (60 / song.bpm) * song.beatsPerBar;
  const range = useMemo(() => { const ns = song.notes.map((n, i) => ({ n, i })).filter((x) => x.n.bar >= from && x.n.bar <= to); return { ns, t0: from * barDur, len: (to - from + 1) * barDur } }, [song, from, to, barDur]);
  useEffect(() => () => seq.current?.stop(), []);
  const stop = () => { seq.current?.stop(); seq.current = null; setCur(-1) };
  const play = (sp = speed) => {
    stop(); setLoops(0);
    const ev = range.ns.map(({ n, i }) => ({ time: n.start - range.t0, fire: (at: number) => { if (withSound) playNote({ midi: n.midi, time: at, dur: (n.end - n.start) / sp, vel: n.velocity ?? 0.8, model: st.model, bend: n.bend ? { semis: n.bend, rise: 0.15 / sp } : undefined, vibrato: n.vibrato ? { rate: 5.5, depthCents: 40 } : undefined }); setTimeout(() => setCur(i), Math.max(0, (at - (performance.now() / 1000)) * 1000)) } }));
    for (let b = 0; b < (to - from + 1) * song.beatsPerBar; b++) ev.push({ time: b * (60 / song.bpm), fire: (at: number) => click(at, b % song.beatsPerBar === 0, withSound ? 0.25 : 0.6) });
    seq.current = new Sequencer(ev, range.len, { loop: true, rate: sp, onLoop: (n) => { setLoops(n); if (auto && n % 3 === 0) { const k = SPEEDS.indexOf(sp as never); if (k >= 0 && k < SPEEDS.length - 1) { const nx = SPEEDS[k + 1]; setSpeed(nx); setTimeout(() => play(nx), 0) } } } });
    seq.current.play();
  };
  const take = async () => {
    stop(); setErr(''); setScore(null);
    try {
      const bpm = song.bpm * speed; const bars = to - from + 1;
      const { analysis, gridStart } = await recordTake(bpm, bars, setState, song.beatsPerBar);
      const ref: RefNote[] = range.ns.map(({ n }) => ({ start: (n.start - range.t0) / speed, end: (n.end - range.t0) / speed, midi: n.midi, bend: n.bend, vibrato: n.vibrato, velocity: n.velocity }));
      const played = analysis.notes.map((n) => ({ ...n, start: n.start - gridStart, end: n.end - gridStart }));
      if (!played.length) throw new Error('Jag hörde inga toner. Spela närmare mikrofonen.');
      const r = compare(ref, played); setScore(r);
      addPerf({ songId: song.id, date: new Date().toISOString(), total: r.total, level: r.level, parts: r.parts, speed });
      const out = await logSession({ module: mayer ? 'mayer' : 'solo', exerciseId: song.id, minutes: Math.max(1, Math.round((bars * barDur) / speed / 60)), bpm: Math.round(bpm), score: r.total, metrics: { precision: r.parts.pitch, timing: r.parts.timing, vibrato: r.parts.vibrato, bending: r.parts.bending, dynamics: r.parts.dynamics } });
      celebrate(out.xp, out.fresh);
    } catch (e) { setErr(micErrorText(e)); setState('') }
  };
  const history = perfs(song.id).slice(-8).reverse();
  return (
    <Section title={song.title} lead={`${song.bpm} BPM i originaltempo, ${maxBar + 1} takter, källa: ${song.source}.`}>
      <div className="card stack">
        <div className="row"><span className="small">Fart:</span>{SPEEDS.map((s) => <button key={s} className={`btn small ${speed === s ? 'on' : ''}`} onClick={() => setSpeed(s)}>{Math.round(s * 100)} %</button>)}<span className="small muted">= {Math.round(song.bpm * speed)} <BPM /></span></div>
        <div className="row small">
          <label>Från takt <select value={from} onChange={(e) => { const v = +e.target.value; setFrom(v); if (to < v) setTo(v) }}>{Array.from({ length: maxBar + 1 }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
          <label>till <select value={to} onChange={(e) => setTo(+e.target.value)}>{Array.from({ length: maxBar + 1 }, (_, i) => i).filter((i) => i >= from).map((i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
          <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Automatisk BPM-progression (ett fartsteg upp var tredje loop)</label>
          <label><input type="checkbox" checked={withSound} onChange={(e) => setWithSound(e.target.checked)} /> Spela förlagan (annars bara klick)</label>
        </div>
        <div className="row">
          {seq.current ? <button className="btn on" onClick={stop}>Stoppa (loop {loops + 1})</button> : <button className="btn primary" onClick={() => play()}>Spela loopen</button>}
          <button className="btn" onClick={take} disabled={!!state}>{state || (mayer ? 'Spela in och få Mayer Accuracy Score' : 'Spela in och få betyg')}</button>
        </div>
        {err && <p className="fix">{err}</p>}
      </div>
      <div style={{ overflowX: 'auto', marginTop: 10 }}><TabView notes={song.notes} bpm={song.bpm} beatsPerBar={song.beatsPerBar} strings={song.tuning.length} fromBar={from} toBar={to} current={cur} onBar={(b) => { if (b < from) setFrom(b); else setTo(b) }} /></div>
      <p className="small muted">Tryck på en takt för att flytta loopens start eller slut dit.</p>
      {score && <ScoreCard r={score} />}
      {history.length > 0 && <div className="card"><h3>Senaste försöken</h3><ul className="steps">{history.map((p, i) => <li key={i}>{new Date(p.date).toLocaleString('sv-SE')}: <b>{p.total}</b> ({LEVEL_SV[p.level] ?? p.level}) på {Math.round(p.speed * 100)} % fart</li>)}</ul></div>}
    </Section>
  );
}

export function ScoreCard({ r }: { r: ReturnType<typeof compare> }) {
  const names: Record<string, [string, number]> = { pitch: ['Tonträffsäkerhet', 30], timing: ['Timing', 25], vibrato: ['Vibrato', 15], bending: ['Bending', 15], dynamics: ['Dynamik', 10], phrasing: ['Frasering', 5] };
  return (
    <div className="card stack" style={{ marginTop: 12 }}>
      <div className="row"><span className="big">{r.total}</span><div><b>{r.level}</b> · {LEVEL_SV[r.level]}<br /><span className="small muted">{r.matched} toner matchade</span></div></div>
      {Object.entries(r.parts).map(([k, v]) => <div key={k}><div className="row small" style={{ justifyContent: 'space-between' }}><span>{names[k][0]} <span className="muted">({names[k][1]} %)</span></span><b>{v}</b></div><Bar value={v} color={v >= 80 ? 'var(--green)' : v >= 60 ? 'var(--gold)' : 'var(--acc)'} /></div>)}
      <p className="small muted">0–59 Beginner · 60–79 Intermediate · 80–89 Advanced · 90–95 Pro · 96–100 Mayer Master</p>
    </div>
  );
}
