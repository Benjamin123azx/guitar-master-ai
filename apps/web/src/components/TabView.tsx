import type { SongNote } from '../lib/importers';
/** Tabulatur ritad takt för takt. Översta linjen = tunnaste strängen (som i vanlig tab). */
export function TabView({ notes, bpm, beatsPerBar, strings, fromBar, toBar, current, onBar }: { notes: SongNote[]; bpm: number; beatsPerBar: number; strings: number; fromBar: number; toBar: number; current?: number; onBar?: (b: number) => void }) {
  const barDur = (60 / bpm) * beatsPerBar; const maxBar = Math.max(0, ...notes.map((n) => n.bar));
  const W = 260, H = 16 + strings * 14;
  return (
    <div className="row" style={{ gap: 0, alignItems: 'stretch' }}>
      {Array.from({ length: maxBar + 1 }, (_, b) => {
        const ns = notes.map((n, i) => ({ n, i })).filter((x) => x.n.bar === b);
        const t0 = Math.min(b * barDur, ...ns.map((x) => x.n.start));
        const inLoop = b >= fromBar && b <= toBar;
        return (
          <svg key={b} viewBox={`0 0 ${W} ${H}`} width={W} style={{ background: inLoop ? 'color-mix(in srgb, var(--acc2) 10%, transparent)' : undefined, cursor: onBar ? 'pointer' : undefined }} onClick={() => onBar?.(b)} role="img" aria-label={`Takt ${b + 1}`}>
            <text x={4} y={10} fontSize="9" fill="var(--mute)">{b + 1}</text>
            {Array.from({ length: strings }, (_, s) => <line key={s} x1={0} x2={W} y1={16 + s * 14} y2={16 + s * 14} stroke="var(--line)" />)}
            <line x1={W - 1} x2={W - 1} y1={16} y2={16 + (strings - 1) * 14} stroke="var(--mute)" />
            {ns.map(({ n, i }) => {
              if (n.string === undefined || n.fret === undefined) return null;
              const x = 10 + ((n.start - t0) / barDur) * (W - 24); const y = 16 + (strings - 1 - n.string) * 14;
              const lab = `${n.hammer ? 'h' : n.pull ? 'p' : n.slide ? '/' : ''}${n.fret}${n.bend ? `b` : ''}${n.vibrato ? '~' : ''}`;
              return <g key={i}><rect x={x - 3} y={y - 6} width={lab.length * 6 + 6} height={12} fill={i === current ? 'var(--acc)' : 'var(--bg)'} rx={3} /><text x={x} y={y + 4} fontSize="11" fontFamily="ui-monospace, monospace" fill={i === current ? '#fff' : 'var(--ink)'}>{lab}</text></g>;
            })}
          </svg>
        );
      })}
    </div>
  );
}
