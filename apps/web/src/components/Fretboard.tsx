import { noteName, pc } from '@gma/core';
export interface Mark { string: number; fret: number; label?: string; color?: string; ring?: boolean; strong?: boolean }
/**
 * Greppbrädan som SVG. Sträng 0 = tjockaste (ritas längst ner, som när du tittar ner på gitarren).
 * tilt > 0 ger en 3D-vinklad vy.
 */
export function Fretboard({ tuning, marks, frets = 22, lefty, tilt = 0, showAll, flats, onPick, highlightFrom, highlightTo }: {
  tuning: number[]; marks: Mark[]; frets?: number; lefty?: boolean; tilt?: number; showAll?: boolean; flats?: boolean;
  onPick?: (s: number, f: number) => void; highlightFrom?: number; highlightTo?: number;
}) {
  const S = tuning.length; const W = 1100, H = 40 + S * 26, nutX = 50, left = 16;
  // bandavstånd enligt 12:e roten ur 2, som på en riktig gitarr
  const scale = (W - nutX - 20) / (1 - 2 ** (-(frets + 0.5) / 12));
  const fx = (f: number) => nutX + scale * (1 - 2 ** (-f / 12));
  const mid = (f: number) => (f === 0 ? nutX - 12 : (fx(f - 1) + fx(f)) / 2);
  const X = (x: number) => (lefty ? W - x : x);
  const sy = (s: number) => 20 + (S - 1 - s) * 26 + 13;
  const dots = [3, 5, 7, 9, 15, 17, 19, 21].filter((f) => f <= frets);
  const transform = tilt ? `rotateX(${tilt}deg) rotateZ(${-tilt / 6}deg)` : undefined;
  return (
    <div className="fb-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ transform, transformOrigin: '50% 60%' }} role="img" aria-label="Greppbräda">
        <defs><linearGradient id="wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--wood)" /><stop offset="1" stopColor="color-mix(in srgb, var(--wood) 70%, black)" /></linearGradient></defs>
        <rect x={Math.min(X(nutX), X(W - 20))} y={20} width={W - 20 - nutX} height={S * 26} fill="url(#wood)" rx={4} />
        {highlightFrom !== undefined && highlightTo !== undefined && <rect x={Math.min(X(fx(Math.max(0, highlightFrom - 1))), X(fx(highlightTo)))} y={18} width={Math.abs(fx(highlightTo) - fx(Math.max(0, highlightFrom - 1)))} height={S * 26 + 4} fill="var(--acc2)" opacity={0.12} />}
        {dots.map((f) => <circle key={f} cx={X(mid(f))} cy={20 + (S * 26) / 2} r={6} fill="var(--dot)" />)}
        {frets >= 12 && [-1, 1].map((k) => <circle key={k} cx={X(mid(12))} cy={20 + (S * 26) / 2 + k * 26} r={6} fill="var(--dot)" />)}
        <rect x={Math.min(X(nutX - 4), X(nutX))} y={18} width={5} height={S * 26 + 4} fill="var(--string)" />
        {Array.from({ length: frets }, (_, i) => <line key={i} x1={X(fx(i + 1))} x2={X(fx(i + 1))} y1={20} y2={20 + S * 26} stroke="var(--fret)" strokeWidth={2} />)}
        {Array.from({ length: frets }, (_, i) => <text key={i} x={X(mid(i + 1))} y={14} fontSize="10" textAnchor="middle" fill="var(--mute)">{i + 1}</text>)}
        {tuning.map((m, s) => <g key={s}><line x1={X(nutX)} x2={X(W - 20)} y1={sy(s)} y2={sy(s)} stroke="var(--string)" strokeWidth={0.8 + (S - 1 - s) * 0.35} /><text x={X(9)} y={sy(s) + 4} fontSize="11" fill="var(--soft)" textAnchor="middle">{noteName(m, flats)}</text></g>)}
        {showAll && tuning.flatMap((m, s) => Array.from({ length: frets + 1 }, (_, f) => <text key={`${s}-${f}`} x={X(mid(f))} y={sy(s) + 4} fontSize="10" textAnchor="middle" fill="var(--soft)" opacity={0.7}>{noteName(m + f, flats)}</text>))}
        {onPick && tuning.flatMap((_, s) => Array.from({ length: frets + 1 }, (_, f) => <rect key={`p${s}-${f}`} x={Math.min(X(f === 0 ? left : fx(f - 1)), X(f === 0 ? nutX : fx(f)))} y={sy(s) - 13} width={Math.abs((f === 0 ? nutX - left : fx(f) - fx(f - 1)))} height={26} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onPick(s, f)}><title>{noteName(tuning[s] + f, flats)}</title></rect>))}
        {marks.map((mk, i) => (
          <g key={i} pointerEvents="none">
            <circle cx={X(mid(mk.fret))} cy={sy(mk.string)} r={mk.strong ? 12 : 10} fill={mk.ring ? 'none' : mk.color ?? 'var(--acc)'} stroke={mk.ring ? mk.color ?? 'var(--acc)' : 'var(--bg)'} strokeWidth={mk.ring ? 3 : 1.5} />
            {mk.label && <text x={X(mid(mk.fret))} y={sy(mk.string) + 4} fontSize="10" fontWeight={700} textAnchor="middle" fill={mk.ring ? 'var(--ink)' : '#fff'}>{mk.label}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}
export const pcOf = (tuning: number[], s: number, f: number) => pc(tuning[s] + f);
