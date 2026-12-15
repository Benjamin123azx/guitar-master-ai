import { useEffect, useRef, useState } from 'react';
import { click } from '../audio/engine';
import { Sequencer } from '../audio/scheduler';
import { BPM } from './ui';

/** Metronom som hook, så att analysen vet exakt när slagen ligger (startTime). */
export function useMetronome(bpm: number, beats = 4, sub = 1) {
  const seq = useRef<Sequencer | null>(null); const [playing, setPlaying] = useState(false); const [beat, setBeat] = useState(-1);
  const stop = () => { seq.current?.stop(); seq.current = null; setPlaying(false); setBeat(-1) };
  const start = () => {
    stop(); const step = 60 / bpm / sub; const ev = [];
    for (let i = 0; i < beats * sub; i++) ev.push({ time: i * step, fire: (at: number) => { click(at, i === 0, i % sub ? 0.25 : 0.6); setBeat(Math.floor(i / sub)) } });
    seq.current = new Sequencer(ev, beats * sub * step, { loop: true }); seq.current.play(0.1); setPlaying(true);
    return seq.current.startTime;
  };
  useEffect(() => () => seq.current?.stop(), []);
  useEffect(() => { if (playing) start() }, [bpm, beats, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  return { start, stop, playing, beat, startTime: () => seq.current?.startTime ?? 0 };
}

export function Metronome({ bpm, setBpm, beats = 4, min = 30, max = 240 }: { bpm: number; setBpm: (n: number) => void; beats?: number; min?: number; max?: number }) {
  const [sub, setSub] = useState(1); const m = useMetronome(bpm, beats, sub); const taps = useRef<number[]>([]);
  const tap = () => { const t = performance.now(); taps.current = [...taps.current.filter((x) => t - x < 3000), t]; if (taps.current.length >= 3) { const d = (taps.current[taps.current.length - 1] - taps.current[0]) / (taps.current.length - 1); setBpm(Math.round(60000 / d)) } };
  return (
    <div className="card stack">
      <div className="row"><span className="big">{bpm}</span><span><BPM /><br /><span className="small muted">{(60 / bpm).toFixed(2)} s mellan klicken</span></span></div>
      <input type="range" min={min} max={max} value={bpm} onChange={(e) => setBpm(+e.target.value)} aria-label="Tempo" style={{ width: '100%' }} />
      <div className="row">
        <button className="btn small" onClick={() => setBpm(Math.max(min, bpm - 5))}>−5</button>
        <button className="btn small" onClick={() => setBpm(Math.min(max, bpm + 5))}>+5</button>
        <button className="btn small" onClick={tap}>Knacka takten</button>
        <select value={sub} onChange={(e) => setSub(+e.target.value)} aria-label="Indelning">
          <option value={1}>Bara slagen</option><option value={2}>Åttondelar (2 per slag)</option><option value={3}>Trioler (3 per slag)</option><option value={4}>Sextondelar (4 per slag)</option>
        </select>
        <button className={`btn ${m.playing ? 'on' : 'primary'}`} onClick={() => (m.playing ? m.stop() : m.start())}>{m.playing ? 'Stoppa' : 'Starta metronom'}</button>
      </div>
    </div>
  );
}
