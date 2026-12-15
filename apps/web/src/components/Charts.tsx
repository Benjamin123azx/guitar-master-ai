/** Enkla, tillgängliga SVG-diagram utan extra bibliotek. */
export function LineChart({ series, height = 180, max = 100, unit = '' }: { series: { name: string; color: string; points: { x: string; y: number }[] }[]; height?: number; max?: number; unit?: string }) {
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort();
  const W = 640, H = height, l = 36, r = 10, t = 10, b = 24;
  if (!xs.length) return <p className="muted">Inga mätningar än. Kör en analys i Teknik, AI-coach eller Solotränaren.</p>;
  const X = (x: string) => l + (xs.length === 1 ? (W - l - r) / 2 : (xs.indexOf(x) / (xs.length - 1)) * (W - l - r));
  const Y = (y: number) => t + (1 - y / max) * (H - t - b);
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join(', ')}>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => <g key={k}><line x1={l} x2={W - r} y1={Y(max * k)} y2={Y(max * k)} stroke="var(--line)" /><text x={l - 6} y={Y(max * k) + 4} fontSize="10" textAnchor="end" fill="var(--mute)">{Math.round(max * k)}{unit}</text></g>)}
        {(xs.length > 1 ? [xs[0], xs[xs.length - 1]] : [xs[0]]).map((x, i) => <text key={i} x={X(x)} y={H - 6} fontSize="10" textAnchor={xs.length === 1 ? "middle" : i ? "end" : "start"} fill="var(--mute)">{x}</text>)}
        {series.map((s) => s.points.length > 0 && <g key={s.name}>
          <polyline fill="none" stroke={s.color} strokeWidth={2.5} points={s.points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} />
          {s.points.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r={3} fill={s.color}><title>{`${s.name} ${p.x}: ${p.y}${unit}`}</title></circle>)}
        </g>)}
      </svg>
      <figcaption className="row small">{series.map((s) => <span key={s.name}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: s.color, marginRight: 4 }} />{s.name}</span>)}</figcaption>
    </figure>
  );
}
export function BarChart({ data, height = 150, unit = '' }: { data: { x: string; y: number }[]; height?: number; unit?: string }) {
  const W = 640, H = height, b = 20; const max = Math.max(1, ...data.map((d) => d.y)); const bw = W / Math.max(1, data.length);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Stapeldiagram">
      {data.map((d, i) => { const h = (d.y / max) * (H - b - 14); return <g key={d.x}><rect x={i * bw + 2} y={H - b - h} width={bw - 4} height={h} rx={3} fill="var(--acc)"><title>{`${d.x}: ${Math.round(d.y)}${unit}`}</title></rect></g> })}
      <text x={0} y={H - 4} fontSize="10" fill="var(--mute)">{data[0]?.x}</text><text x={W} y={H - 4} fontSize="10" textAnchor="end" fill="var(--mute)">{data[data.length - 1]?.x}</text>
      <text x={0} y={10} fontSize="10" fill="var(--mute)">max {Math.round(max)}{unit}</text>
    </svg>
  );
}
