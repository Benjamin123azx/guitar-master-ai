import type { Voicing } from '@gma/core';
/** Greppdiagram: strängar lodrätt (tjockaste till vänster), band vågrätt, siffror = vilket finger. */
export function ChordDiagram({ name, v, lefty, onClick, sub }: { name: string; v: Voicing; lefty?: boolean; onClick?: () => void; sub?: string }) {
  const S = v.frets.length; const pl = v.frets.filter((f) => f > 0); const mx = Math.max(0, ...pl);
  const base = mx > 4 ? Math.min(...pl) : 1;
  const W = 110, x0 = 16, sw = (W - 2 * x0) / (S - 1), y0 = 24, fh = 22, rows = 5;
  const sx = (s: number) => x0 + (lefty ? S - 1 - s : s) * sw;
  const fy = (f: number) => y0 + (f - base + 0.5) * fh;
  const barreStrings = v.barre ? v.frets.map((f, s) => (f === v.barre && v.fingers[s] === 1 ? s : -1)).filter((s) => s >= 0) : [];
  const Tag = onClick ? 'button' : 'div';
  const label = `${name}: ${v.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}`;
  return (
    <Tag className="chord" onClick={onClick} aria-label={onClick ? `Spela ${label}` : label} style={onClick ? { cursor: 'pointer' } : undefined}>
      <b>{name}</b>
      <svg viewBox={`0 0 ${W} ${y0 + rows * fh + 8}`} width={W} aria-hidden="true">
        {base === 1 ? <rect x={x0} y={y0 - 4} width={sw * (S - 1)} height={4} fill="var(--ink)" /> : <text x={x0 - 8} y={y0 + fh / 2 + 4} fontSize="11" textAnchor="end" fill="var(--soft)">{base}</text>}
        {Array.from({ length: rows + 1 }, (_, i) => <line key={i} x1={x0} x2={x0 + (S - 1) * sw} y1={y0 + i * fh} y2={y0 + i * fh} stroke="var(--fret)" strokeWidth={1.2} />)}
        {v.frets.map((_, s) => <line key={s} x1={sx(s)} x2={sx(s)} y1={y0} y2={y0 + rows * fh} stroke="var(--string)" strokeWidth={1.8 - s * 0.15} />)}
        {barreStrings.length > 1 && <rect x={Math.min(sx(barreStrings[0]), sx(barreStrings[barreStrings.length - 1])) - 8} y={fy(v.barre) - 8} width={Math.abs(sx(barreStrings[barreStrings.length - 1]) - sx(barreStrings[0])) + 16} height={16} rx={8} fill="var(--acc)" />}
        {v.frets.map((f, s) => f < 0 ? <text key={s} x={sx(s)} y={y0 - 9} fontSize="12" textAnchor="middle" fill="var(--mute)">×</text>
          : f === 0 ? <circle key={s} cx={sx(s)} cy={y0 - 12} r={4.5} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
          : <g key={s}><circle cx={sx(s)} cy={fy(f)} r={8.5} fill="var(--acc)" />{v.fingers[s] > 0 && <text x={sx(s)} y={fy(f) + 4} fontSize="11" fontWeight={700} textAnchor="middle" fill="#fff">{v.fingers[s]}</text>}</g>)}
      </svg>
      <small>{sub ?? v.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}</small>
    </Tag>
  );
}
